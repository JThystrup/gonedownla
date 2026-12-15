import Link from "next/link";
import { notFound } from "next/navigation";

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
import { liftKind } from "@/components/LiftStats";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import TodayTimeline from "@/components/TodayTimeline";
import DailyHistory from "@/components/DailyHistory";
import { computeLiftStats } from "@/lib/liftStats";
import { afterResort, clock, lateness } from "@/lib/liftFormat";
import { prettyStatus, type StatusKind } from "@/lib/statusKinds";
import { formatTahoe, percent, seasonStart } from "@/lib/tahoeTime";

export const dynamic = "force-dynamic";

const HEADLINES: Record<StatusKind, string> = {
  open: "Open",
  hold: "On hold",
  closed: "Closed",
  scheduled: "Not open yet",
};

async function safe<T>(promise: Promise<T>, fallback: T): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    console.error("Query failed", error);
    return fallback;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const lift = await safe(getLatestLiftStatus(Number((await params).id)), null);
  return { title: lift ? `${lift.lift_name} · GoneDownLa` : "Lift · GoneDownLa" };
}

export default async function LiftPage({ params }: { params: Promise<{ id: string }> }) {
  const liftId = Number((await params).id);
  if (!Number.isInteger(liftId)) notFound();

  const now = new Date();
  const season = seasonStart(now);
  const todayKey = formatTahoe(now, "yyyy-MM-dd");
  const [latest, today, daily, days, uptime] = await Promise.all([
    safe(getLatestLiftStatus(liftId), null),
    safe(getLiftTodayStatuses(liftId), [] as LiftPoll[]),
    safe(getLiftDailyUptime(liftId, 30), [] as DailyUptime[]),
    safe(getLiftDays(season), [] as LiftDay[]),
    safe(getLiftUptime(season), new Map<number, UptimeStats>()),
  ]);
  if (!latest) notFound();

  const stats = computeLiftStats(days, todayKey).lifts.find((l) => l.liftId === liftId);
  const kind = liftKind(latest.status);
  const up = uptime.get(liftId);
  const seasonPct = up && stats?.daysOpened ? percent(up.openCount, up.withinHoursCount) : null;
  const todayRow = daily.find((d) => d.day === todayKey);
  const late = stats?.vsPlanned != null ? lateness(stats.vsPlanned) : null;
  const opened = (stats?.days ?? []).slice().reverse().slice(0, 30);
  // Timeline treats only the gondola's open statuses as open; mid-station runs count here too
  const timelinePolls = today.map((p) => ({ ...p, status: liftKind(p.status) === "open" ? "open" : p.status }));

  return (
    <>
      <SiteHeader active="lifts" />

      <main className={`${styles.wrap} ${styles.main}`}>
        <Link href="/lifts" className={styles.backLink}>
          &lsaquo; All lifts
        </Link>
        <h1 className={styles.pageTitle}>{latest.lift_name}</h1>
        {latest.mountain_area_name && <p className={styles.pageSub}>{latest.mountain_area_name}</p>}

        <section className={styles.section}>
          <h2 className={styles.bar}>Right now</h2>
          <div className={styles.panel}>
            <p className={`${styles.statusWord} ${styles[`kind_${kind}`]}`}>{HEADLINES[kind]}</p>
            <p className={styles.updated}>
              {prettyStatus(latest.status)}
              {latest.created_at && ` · from the lift feed at ${formatTahoe(latest.created_at, "h:mm a")}`}
              {latest.planned_open && latest.planned_close
                ? ` · planned ${latest.planned_open} to ${latest.planned_close} today`
                : " · no posted hours today"}
            </p>
          </div>
        </section>

        <section className={`${styles.tiles} ${styles.tiles4}`} aria-label="This season">
          <div className={styles.tile}>
            <p className={styles.tileLabel}>Usually opens</p>
            <p className={styles.tileValue}>{stats?.typicalOpen != null ? clock(stats.typicalOpen) : "—"}</p>
            <p className={styles.tileNote}>
              {stats ? `Open ${stats.daysOpened} of ${stats.daysTracked} days` : "No full days yet"}
            </p>
          </div>
          <div className={styles.tile}>
            <p className={styles.tileLabel}>Vs planned</p>
            <p className={`${styles.tileValue} ${late ? styles[`text_${late.tone}`] : ""}`}>
              {late ? late.text : "—"}
            </p>
            <p className={styles.tileNote}>
              {stats?.plannedDays
                ? `On time ${stats.onTimeDays} of ${stats.plannedDays} days`
                : stats && !stats.hasHours
                  ? "No posted hours"
                  : "Typical day"}
            </p>
          </div>
          <div className={styles.tile}>
            <p className={styles.tileLabel}>Vs resort</p>
            <p className={styles.tileValue}>
              {stats?.vsResort != null ? afterResort(stats.vsResort).replace(" the resort", "") : "—"}
            </p>
            <p className={styles.tileNote}>
              {stats?.vsResort != null ? "Compared with the resort opening" : "Typical day"}
            </p>
          </div>
          <div className={styles.tile}>
            <p className={styles.tileLabel}>Uptime</p>
            <p className={styles.tileValue}>{seasonPct === null ? "—" : `${seasonPct}%`}</p>
            <p className={styles.tileNote}>This season, planned hours</p>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.bar}>
            Today: planned vs actual
            <span className={styles.barNote}>{formatTahoe(now, "EEEE, MMM d")}</span>
          </h2>
          <div className={styles.panel}>
            <TodayTimeline
              polls={timelinePolls}
              plannedOpen={latest.planned_open}
              plannedClose={latest.planned_close}
              now={now.toISOString()}
              openPolls={todayRow?.openCount ?? 0}
            />
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.bar}>
            Opening, day by day
            <span className={styles.barNote}>First seen open vs planned</span>
          </h2>
          <div className={styles.panel}>
            {opened.length === 0 ? (
              <p className={styles.emptyState}>No full days tracked yet.</p>
            ) : (
              <ul className={styles.openDays}>
                {opened.map((d) => {
                  const diff = d.opened !== null && d.planned !== null ? d.opened - d.planned : null;
                  const t = diff !== null ? lateness(diff) : null;
                  // Bar: 0 to 2 hours late
                  const width = diff !== null ? Math.min(100, Math.max(0, (diff / 120) * 100)) : 0;
                  return (
                    <li key={d.day} className={styles.openDay}>
                      <span className={styles.openDayDate}>
                        {formatTahoe(`${d.day}T12:00:00-08:00`, "EEE, MMM d")}
                        <small>{d.planned !== null ? `Planned ${clock(d.planned)}` : "No posted hours"}</small>
                      </span>
                      <span className={styles.openDayTime}>{d.opened !== null ? clock(d.opened) : "—"}</span>
                      <span className={styles.seasonTrack} aria-hidden="true">
                        {t && <span className={`${styles.seasonBar} ${styles[`bg_tone_${t.tone}`]}`} style={{ width: `${Math.max(width, 2)}%` }} />}
                      </span>
                      <span className={`${styles.openDayDiff} ${t ? styles[`text_${t.tone}`] : styles.liftMuted}`}>
                        {t ? t.text : d.opened === null ? "Didn't open" : "—"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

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
