import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";

import styles from "../../page.module.css";
import {
  getLatestLiftStatus,
  getLiftDailyUptime,
  getLiftDays,
  getLiftTodayStatuses,
  getLiftUptime,
  type DailyUptime,
  type LiftDay,
  type LiftPoll,
  type UptimeStats,
} from "@/db/query";
import { OpeningBreakdown } from "@/components/LiftOverview";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import TodayTimeline from "@/components/TodayTimeline";
import DailyHistory from "@/components/DailyHistory";
import { liftPagesEnabled } from "@/lib/features";
import { recordVisit } from "@/lib/recordVisit";
import { computeLiftStats, type LiftOpeningStats } from "@/lib/liftStats";
import { afterResort, lateness } from "@/lib/liftFormat";
import { safe } from "@/lib/safe";
import { liftKind, prettyStatus, STATUS_HEADLINES } from "@/lib/statusKinds";
import {
  formatTahoeClock,
  formatTahoeLongDay,
  minutesToClock,
  percent,
  seasonStart,
  tahoeDayKey,
} from "@/lib/tahoeTime";

export const dynamic = "force-dynamic";

// Cached per request, so the metadata and the page share one query
const latestLiftStatus = cache(async (liftId: number) => {
  const [lift] = await safe(getLatestLiftStatus(liftId), null);
  return lift;
});

// The note under the "Vs planned" tile
function vsPlannedNote(stats: LiftOpeningStats | undefined) {
  if (stats?.plannedDays) {
    return `On time ${stats.onTimeDays} of ${stats.plannedDays} days`;
  }
  if (stats && !stats.hasHours) return "No posted hours";
  return "Typical day";
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!liftPagesEnabled()) return {};
  const lift = await latestLiftStatus(Number((await params).id));
  return {
    title: lift ? `${lift.lift_name} · GoneDownLa` : "Lift · GoneDownLa",
  };
}

export default async function LiftPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!liftPagesEnabled()) notFound();
  const liftId = Number((await params).id);
  if (!Number.isInteger(liftId)) notFound();

  const now = new Date();
  const season = seasonStart(now);
  const todayKey = tahoeDayKey(now);
  const [latest, [today], [daily], [days], [uptime]] = await Promise.all([
    latestLiftStatus(liftId),
    safe(getLiftTodayStatuses(liftId), [] as LiftPoll[]),
    safe(getLiftDailyUptime(liftId, 30), [] as DailyUptime[]),
    safe(getLiftDays(season), [] as LiftDay[]),
    safe(getLiftUptime(season), new Map<number, UptimeStats>()),
  ]);
  if (!latest) notFound();
  await recordVisit(`/lifts/${liftId}`);

  const stats = computeLiftStats(days, todayKey).lifts.find(
    (l) => l.liftId === liftId,
  );
  const kind = liftKind(latest.status);
  const up = uptime.get(liftId);
  const seasonPct = up ? percent(up.openCount, up.withinHoursCount) : null;
  const daysPct = stats ? percent(stats.daysOpened, stats.daysTracked) : null;
  const todayRow = daily.find((d) => d.day === todayKey);
  const late = stats?.vsPlanned != null ? lateness(stats.vsPlanned) : null;

  return (
    <>
      <SiteHeader active="lifts" />

      <main className={`${styles.wrap} ${styles.main}`}>
        <Link href="/lifts" className={styles.backLink}>
          &lsaquo; All lifts
        </Link>
        <h1 className={styles.pageTitle}>{latest.lift_name}</h1>
        {latest.mountain_area_name && (
          <p className={styles.pageSub}>{latest.mountain_area_name}</p>
        )}

        <section className={styles.section}>
          <h2 className={styles.bar}>Right now</h2>
          <div className={styles.panel}>
            <p className={`${styles.statusWord} ${styles[`kind_${kind}`]}`}>
              {STATUS_HEADLINES[kind]}
            </p>
            <p className={styles.updated}>
              {prettyStatus(latest.status)}
              {latest.created_at &&
                ` · from the lift feed at ${formatTahoeClock(latest.created_at)}`}
              {latest.planned_open && latest.planned_close
                ? ` · planned ${latest.planned_open} to ${latest.planned_close} today`
                : " · no posted hours today"}
            </p>
          </div>
        </section>

        <section
          className={`${styles.tiles} ${styles.tiles2}`}
          aria-label="This season"
        >
          <div className={styles.tile}>
            <p className={styles.tileLabel}>Of the season</p>
            <p className={styles.tileValue}>
              {daysPct === null ? "—" : `${daysPct}%`}
            </p>
            <p className={styles.tileNote}>
              {stats
                ? `Open ${stats.daysOpened} of ${stats.daysTracked} days the resort ran`
                : "No full days yet"}
            </p>
          </div>
          <div className={styles.tile}>
            <p className={styles.tileLabel}>Of planned hours</p>
            <p className={styles.tileValue}>
              {seasonPct === null ? "—" : `${seasonPct}%`}
            </p>
            <p className={styles.tileNote}>
              Running during its planned hours this season
            </p>
          </div>
        </section>

        <section
          className={styles.tiles}
          aria-label="Opening times this season"
        >
          <div className={styles.tile}>
            <p className={styles.tileLabel}>Usually opens</p>
            <p className={`${styles.tileValue} ${styles.tileValueSm}`}>
              {stats?.typicalOpen != null
                ? minutesToClock(stats.typicalOpen)
                : "—"}
            </p>
            <p className={styles.tileNote}>Median first open time</p>
          </div>
          <div className={styles.tile}>
            <p className={styles.tileLabel}>Vs planned</p>
            <p
              className={`${styles.tileValue} ${styles.tileValueSm} ${late ? styles[`text_${late.tone}`] : ""}`}
            >
              {late ? late.text : "—"}
            </p>
            <p className={styles.tileNote}>{vsPlannedNote(stats)}</p>
          </div>
          <div className={styles.tile}>
            <p className={styles.tileLabel}>Vs resort</p>
            <p className={`${styles.tileValue} ${styles.tileValueSm}`}>
              {stats?.vsResort != null
                ? afterResort(stats.vsResort, { short: true })
                : "—"}
            </p>
            <p className={styles.tileNote}>Compared with the resort opening</p>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.bar}>
            Today: planned vs actual
            <span className={styles.barNote}>{formatTahoeLongDay(now)}</span>
          </h2>
          <div className={styles.panel}>
            <TodayTimeline
              polls={today}
              kindOf={liftKind}
              plannedOpen={latest.planned_open}
              plannedClose={latest.planned_close}
              now={now.toISOString()}
              openPolls={todayRow?.openCount ?? 0}
            />
          </div>
        </section>

        {stats && (
          <section className={styles.section}>
            <h2 className={styles.bar}>
              How it opens
              <span className={styles.barNote}>This season</span>
            </h2>
            <div className={styles.panel}>
              <OpeningBreakdown lift={stats} />
            </div>
          </section>
        )}

        <section className={styles.section}>
          <h2 className={styles.bar}>
            Last 30 days
            <span className={styles.barNote}>Share of planned hours open</span>
          </h2>
          <div className={styles.panel}>
            <DailyHistory days={daily} todayKey={todayKey} />
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
