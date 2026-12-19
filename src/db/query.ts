import {
  count,
  desc,
  eq,
  and,
  gte,
  inArray,
  min,
  notIlike,
  sql,
} from "drizzle-orm";
import { db } from "./index";
import {
  statuses,
  liftStatuses,
  type SelectStatus,
  type InsertLiftStatus,
} from "./schema";
import { OPEN_STATUSES, RUNNING_STATUSES } from "@/lib/statusKinds";
import { TAHOE_TZ as TAHOE_TIME_ZONE } from "@/lib/tahoeTime";

// Inlined (not a bind param) so GROUP BY sees identical expressions
const TAHOE_TZ = sql.raw(`'${TAHOE_TIME_ZONE}'`);

// The most recent poll, or null before the first one
export async function getLatestStatus(): Promise<SelectStatus | null> {
  const [row] = await db
    .select()
    .from(statuses)
    .orderBy(desc(statuses.created_at))
    .limit(1);
  return row ?? null;
}

export interface UptimeStats {
  count: number;
  withinHoursCount: number;
  openCount: number;
  firstStatusDate: string;
}

// "scheduled" means the lift hasn't reached its opening time yet (e.g. the
// 8:45 poll most mornings, and Friday's later start), so it isn't downtime.
const withinHours = and(
  eq(statuses.within_hours, true),
  notIlike(statuses.status, "scheduled"),
);
const isOpen = and(withinHours, inArray(statuses.status, OPEN_STATUSES));

// Pass `since` to only count polls from that moment on
export async function getUptimeStats(since?: Date): Promise<UptimeStats> {
  const [result] = await db
    .select({
      count: count(),
      withinHoursCount:
        sql<number>`count(*) filter (where ${withinHours})`.mapWith(Number),
      openCount: sql<number>`count(*) filter (where ${isOpen})`.mapWith(Number),
      firstStatusDate: min(statuses.created_at),
    })
    .from(statuses)
    .where(since ? gte(statuses.created_at, since) : undefined);

  return {
    count: result?.count ?? 0,
    withinHoursCount: result?.withinHoursCount ?? 0,
    openCount: result?.openCount ?? 0,
    firstStatusDate: result?.firstStatusDate?.toISOString() ?? "",
  };
}

export async function insertStatus(
  status: string,
  within_hours: boolean,
): Promise<SelectStatus> {
  const result = await db
    .insert(statuses)
    .values({
      status,
      within_hours,
    })
    .returning();

  return result[0];
}

export interface DailyUptime {
  /** Tahoe calendar date, YYYY-MM-DD */
  day: string;
  withinHoursCount: number;
  openCount: number;
}

// Per-day uptime for the last `days` Tahoe calendar days (only days with polls)
export async function getDailyUptime(days = 30): Promise<DailyUptime[]> {
  const localDay = sql<string>`to_char(${statuses.created_at} at time zone ${TAHOE_TZ}, 'YYYY-MM-DD')`;

  const rows = await db
    .select({
      day: localDay,
      withinHoursCount:
        sql<number>`count(*) filter (where ${withinHours})`.mapWith(Number),
      openCount: sql<number>`count(*) filter (where ${isOpen})`.mapWith(Number),
    })
    .from(statuses)
    .where(
      gte(
        statuses.created_at,
        sql`(date_trunc('day', now() at time zone ${TAHOE_TZ}) - make_interval(days => ${days - 1})) at time zone ${TAHOE_TZ}`,
      ),
    )
    .groupBy(localDay)
    .orderBy(localDay);

  return rows;
}

// Every poll since midnight Tahoe time, oldest first
export async function getTodayStatuses(): Promise<SelectStatus[]> {
  return await db
    .select()
    .from(statuses)
    .where(
      gte(
        statuses.created_at,
        sql`date_trunc('day', now() at time zone ${TAHOE_TZ}) at time zone ${TAHOE_TZ}`,
      ),
    )
    .orderBy(statuses.created_at);
}

export interface SeasonUptime {
  /** Year the season starts in: 2025 = Nov 1 2025 to Oct 31 2026 */
  season: number;
  withinHoursCount: number;
  openCount: number;
  firstStatusDate: string;
  lastStatusDate: string;
}

// Uptime per ski season, newest first. Seasons start Nov 1 Tahoe time, the
// same boundary as seasonStart() and the Season tile.
export async function getSeasonUptime(): Promise<SeasonUptime[]> {
  const season = sql<number>`extract(year from (${statuses.created_at} at time zone ${TAHOE_TZ}) - interval '10 months')::int`;

  const rows = await db
    .select({
      season,
      withinHoursCount:
        sql<number>`count(*) filter (where ${withinHours})`.mapWith(Number),
      openCount: sql<number>`count(*) filter (where ${isOpen})`.mapWith(Number),
      firstStatusDate: min(statuses.created_at),
      lastStatusDate: sql<Date>`max(${statuses.created_at})`,
    })
    .from(statuses)
    .groupBy(season)
    .orderBy(desc(season));

  return rows.map((r) => ({
    season: Number(r.season),
    withinHoursCount: r.withinHoursCount,
    openCount: r.openCount,
    firstStatusDate: r.firstStatusDate
      ? new Date(r.firstStatusDate).toISOString()
      : "",
    lastStatusDate: r.lastStatusDate
      ? new Date(r.lastStatusDate).toISOString()
      : "",
  }));
}

// Same DDL as drizzle/0001_all_lift_statuses.sql. The live database was created
// from 0000 only, so the first poll after a deploy creates the table itself.
let liftStatusesTableReady: Promise<unknown> | null = null;
function ensureLiftStatusesTable() {
  liftStatusesTableReady ??= (async () => {
    await db.execute(sql`CREATE TABLE IF NOT EXISTS "lift_statuses" (
      "id" serial PRIMARY KEY NOT NULL,
      "lift_id" integer NOT NULL,
      "lift_name" varchar(255) NOT NULL,
      "mountain_area_id" integer,
      "mountain_area_name" varchar(255),
      "lift_type" varchar(255),
      "status" varchar(255) NOT NULL,
      "within_hours" boolean,
      "planned_open" varchar(32),
      "planned_close" varchar(32),
      "wait_time" varchar(64),
      "created_at" timestamp with time zone DEFAULT now()
    )`);
    await db.execute(
      sql`CREATE INDEX IF NOT EXISTS "lift_statuses_lift_id_created_at_idx" ON "lift_statuses" USING btree ("lift_id","created_at")`,
    );
  })().catch((error) => {
    liftStatusesTableReady = null; // try again on the next poll
    throw error;
  });
  return liftStatusesTableReady;
}

// Records one poll of every lift. Each row carries the poll's timestamp.
export async function insertLiftStatuses(
  rows: InsertLiftStatus[],
): Promise<number> {
  if (rows.length === 0) return 0;
  await ensureLiftStatusesTable();
  try {
    const inserted = await db
      .insert(liftStatuses)
      .values(rows)
      .returning({ id: liftStatuses.id });
    return inserted.length;
  } catch (error) {
    liftStatusesTableReady = null; // re-check the table on the next poll
    throw error;
  }
}
export interface LiftDay {
  liftId: number;
  liftName: string;
  areaName: string | null;
  /** Tahoe calendar date, YYYY-MM-DD */
  day: string;
  /** The feed's planned opening that day, e.g. "9:00 AM"; null when the lift has no posted hours */
  plannedOpen: string | null;
  /** Status at the first poll of the day, to tell a full morning from one that was already open */
  firstStatus: string;
  /** First poll of the day that found the lift open, or null if it never opened */
  firstOpenAt: string | null;
  /** First poll of the day at all, to spot days where tracking started mid-morning */
  firstPollAt: string;
  /** The last poll before firstOpenAt, to spot a gap in polling right before the opening */
  pollBeforeOpenAt: string | null;
}

// RUNNING_STATUSES as a SQL list, for raw queries
const runningList = sql.join(
  RUNNING_STATUSES.map((s) => sql`${s}`),
  sql`, `,
);

// One row per lift per Tahoe day: when it was planned to open and when it first did
export async function getLiftDays(since: Date): Promise<LiftDay[]> {
  const rows = await db.execute<{
    lift_id: number;
    lift_name: string;
    area_name: string | null;
    day: string;
    planned_open: string | null;
    first_status: string;
    first_open_at: Date | string | null;
    first_poll_at: Date | string;
    poll_before_open_at: Date | string | null;
  }>(sql`
    with days as (
      select
        lift_id,
        (array_agg(lift_name order by created_at desc))[1] as lift_name,
        (array_agg(mountain_area_name order by created_at desc))[1] as area_name,
        to_char(created_at at time zone ${TAHOE_TZ}, 'YYYY-MM-DD') as day,
        (array_agg(planned_open order by created_at) filter (where planned_open is not null))[1] as planned_open,
        (array_agg(status order by created_at))[1] as first_status,
        min(created_at) filter (where status in (${runningList})) as first_open_at,
        min(created_at) as first_poll_at
      from lift_statuses
      where created_at >= ${since.toISOString()}
      group by lift_id, to_char(created_at at time zone ${TAHOE_TZ}, 'YYYY-MM-DD')
    )
    select
      days.*,
      (
        select max(s.created_at)
        from lift_statuses s
        where s.lift_id = days.lift_id
          and s.created_at >= days.first_poll_at
          and s.created_at < days.first_open_at
      ) as poll_before_open_at
    from days
    order by day, lift_id
  `);

  return rows.map((r) => ({
    liftId: Number(r.lift_id),
    liftName: r.lift_name,
    areaName: r.area_name,
    day: r.day,
    plannedOpen: r.planned_open,
    firstStatus: r.first_status,
    firstOpenAt: r.first_open_at
      ? new Date(r.first_open_at).toISOString()
      : null,
    firstPollAt: new Date(r.first_poll_at).toISOString(),
    pollBeforeOpenAt: r.poll_before_open_at
      ? new Date(r.poll_before_open_at).toISOString()
      : null,
  }));
}

// ---------- Per-lift pages ----------

const liftWithinHours = and(
  eq(liftStatuses.within_hours, true),
  notIlike(liftStatuses.status, "scheduled"),
);
const liftIsOpen = and(
  liftWithinHours,
  inArray(liftStatuses.status, RUNNING_STATUSES),
);

export type LiftPoll = typeof liftStatuses.$inferSelect;

// Every lift as of the most recent poll
export async function getLatestLiftStatuses(): Promise<LiftPoll[]> {
  return await db
    .select()
    .from(liftStatuses)
    .where(
      sql`${liftStatuses.created_at} = (select max(created_at) from lift_statuses)`,
    )
    .orderBy(liftStatuses.lift_name);
}

// The lift's most recent poll, or null if we've never seen it
export async function getLatestLiftStatus(
  liftId: number,
): Promise<LiftPoll | null> {
  const [row] = await db
    .select()
    .from(liftStatuses)
    .where(eq(liftStatuses.lift_id, liftId))
    .orderBy(desc(liftStatuses.created_at))
    .limit(1);
  return row ?? null;
}

// Every poll of one lift since midnight Tahoe time, oldest first
export async function getLiftTodayStatuses(
  liftId: number,
): Promise<LiftPoll[]> {
  return await db
    .select()
    .from(liftStatuses)
    .where(
      and(
        eq(liftStatuses.lift_id, liftId),
        gte(
          liftStatuses.created_at,
          sql`date_trunc('day', now() at time zone ${TAHOE_TZ}) at time zone ${TAHOE_TZ}`,
        ),
      ),
    )
    .orderBy(liftStatuses.created_at);
}

const liftDay = sql`to_char(${liftStatuses.created_at} at time zone ${TAHOE_TZ}, 'YYYY-MM-DD')`;
const liftDayRaw = sql`to_char(created_at at time zone ${TAHOE_TZ}, 'YYYY-MM-DD')`;

// Same as getUptimeStats, for every lift (keyed by lift id)
export async function getLiftUptime(
  since: Date,
): Promise<Map<number, UptimeStats>> {
  const rows = await db
    .select({
      liftId: liftStatuses.lift_id,
      count: count(),
      withinHoursCount:
        sql<number>`count(*) filter (where ${liftWithinHours})`.mapWith(Number),
      openCount: sql<number>`count(*) filter (where ${liftIsOpen})`.mapWith(
        Number,
      ),
      firstStatusDate: min(liftStatuses.created_at),
    })
    .from(liftStatuses)
    .where(
      and(
        gte(liftStatuses.created_at, since),
        // Only days the lift ran at some point. Days it never opened (still
        // closed for the season) are what "of season" counts; here they'd
        // turn a lift that ran perfectly once it opened into 38%.
        sql`(${liftStatuses.lift_id}, ${liftDay}) in (
          select lift_id, ${liftDayRaw}
          from lift_statuses
          where status in (${runningList}) and created_at >= ${since.toISOString()}
        )`,
      ),
    )
    .groupBy(liftStatuses.lift_id);

  return new Map(
    rows.map((r) => [
      r.liftId,
      {
        count: r.count,
        withinHoursCount: r.withinHoursCount,
        openCount: r.openCount,
        firstStatusDate: r.firstStatusDate
          ? new Date(r.firstStatusDate).toISOString()
          : "",
      },
    ]),
  );
}

// Same as getDailyUptime, for one lift
export async function getLiftDailyUptime(
  liftId: number,
  days = 30,
): Promise<DailyUptime[]> {
  const localDay = sql<string>`to_char(${liftStatuses.created_at} at time zone ${TAHOE_TZ}, 'YYYY-MM-DD')`;

  return await db
    .select({
      day: localDay,
      withinHoursCount:
        sql<number>`count(*) filter (where ${liftWithinHours})`.mapWith(Number),
      openCount: sql<number>`count(*) filter (where ${liftIsOpen})`.mapWith(
        Number,
      ),
    })
    .from(liftStatuses)
    .where(
      and(
        eq(liftStatuses.lift_id, liftId),
        gte(
          liftStatuses.created_at,
          sql`(date_trunc('day', now() at time zone ${TAHOE_TZ}) - make_interval(days => ${days - 1})) at time zone ${TAHOE_TZ}`,
        ),
      ),
    )
    .groupBy(localDay)
    .orderBy(localDay);
}
