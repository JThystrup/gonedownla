import { sql } from "drizzle-orm";

import { db } from "./index";
import { TAHOE_TZ as TAHOE_TIME_ZONE } from "@/lib/tahoeTime";

const TAHOE_TZ = sql.raw(`'${TAHOE_TIME_ZONE}'`);
const day = sql`(created_at at time zone ${TAHOE_TZ})::date`;

export interface VisitDay {
  day: string; // yyyy-MM-dd, Tahoe time
  visitors: number;
  newVisitors: number;
  views: number;
}

export interface Ranked {
  name: string;
  visitors: number;
  views: number;
}

export interface VisitTotals {
  visitorsToday: number;
  visitors7: number;
  visitors30: number;
  viewsToday: number;
  views30: number;
  firstView: string | null;
}

// One row per Tahoe day with views, newest first. A "new" visitor is one whose
// first view ever was that day.
export async function getVisitDays(days: number): Promise<VisitDay[]> {
  const rows = await db.execute<{
    day: string;
    visitors: number;
    new_visitors: number;
    views: number;
  }>(sql`
    with firsts as (
      select visitor, min(${day}) as first_day from page_views group by visitor
    )
    select to_char(${day}, 'YYYY-MM-DD') as day,
           count(distinct p.visitor)::int as visitors,
           count(distinct p.visitor) filter (where f.first_day = ${day})::int as new_visitors,
           count(*)::int as views
    from page_views p join firsts f using (visitor)
    where ${day} > (now() at time zone ${TAHOE_TZ})::date - ${days}::int
    group by ${day}
    order by ${day} desc
  `);
  return rows.map((r) => ({
    day: r.day,
    visitors: Number(r.visitors),
    newVisitors: Number(r.new_visitors),
    views: Number(r.views),
  }));
}

export async function getVisitTotals(): Promise<VisitTotals> {
  const [r] = await db.execute<Record<string, number | string | null>>(sql`
    with t as (select (now() at time zone ${TAHOE_TZ})::date as today)
    select
      count(distinct visitor) filter (where ${day} = t.today)::int as visitors_today,
      count(distinct visitor) filter (where ${day} > t.today - 7)::int as visitors_7,
      count(distinct visitor) filter (where ${day} > t.today - 30)::int as visitors_30,
      count(*) filter (where ${day} = t.today)::int as views_today,
      count(*) filter (where ${day} > t.today - 30)::int as views_30,
      min(created_at)::text as first_view
    from page_views, t
  `);
  return {
    visitorsToday: Number(r?.visitors_today ?? 0),
    visitors7: Number(r?.visitors_7 ?? 0),
    visitors30: Number(r?.visitors_30 ?? 0),
    viewsToday: Number(r?.views_today ?? 0),
    views30: Number(r?.views_30 ?? 0),
    firstView: (r?.first_view as string | null) ?? null,
  };
}

// The top values of one column over the last `days` days, by unique visitors
export async function getTop(
  column: "path" | "referrer" | "country",
  days: number,
  limit = 10,
): Promise<Ranked[]> {
  const col = sql.identifier(column);
  const rows = await db.execute<{
    name: string;
    visitors: number;
    views: number;
  }>(sql`
    select ${col} as name,
           count(distinct visitor)::int as visitors,
           count(*)::int as views
    from page_views
    where ${col} is not null
      and ${day} > (now() at time zone ${TAHOE_TZ})::date - ${days}::int
    group by ${col}
    order by visitors desc, views desc
    limit ${limit}
  `);
  return rows.map((r) => ({
    name: r.name,
    visitors: Number(r.visitors),
    views: Number(r.views),
  }));
}
