import styles from "./page.module.css";
import { getStatusSafe } from "@/lib/getStatus";
import { getPlannedHours, isWithinOperatingHours } from "@/lib/operatingHours";
import { prettyStatus, statusKind, type StatusKind } from "@/lib/statusKinds";
import { formatTahoe, percent, seasonStart } from "@/lib/tahoeTime";
import {
  getDailyUptime,
  getSeasonUptime,
  getRecentStatuses,
  getTodayStatuses,
  getUptimeStats,
  getLiftDays,
  type DailyUptime,
  type LiftDay,
  type SeasonUptime,
  type UptimeStats,
} from "@/db/query";
import type { SelectStatus } from "@/db/schema";
import Logo from "@/components/Logo";
import StatTiles from "@/components/StatTiles";
import TodayTimeline from "@/components/TodayTimeline";
import DailyHistory from "@/components/DailyHistory";
import SeasonHistory from "@/components/SeasonHistory";
import LiftStats from "@/components/LiftStats";
import { computeLiftStats } from "@/lib/liftStats";

export const dynamic = "force-dynamic";

const EMPTY_STATS: UptimeStats = { count: 0, withinHoursCount: 0, openCount: 0, firstStatusDate: "" };

// History should still render if one query fails, and vice versa
async function safe<T>(promise: Promise<T>, fallback: T): Promise<[T, boolean]> {
  try {
    return [await promise, true];
  } catch (error) {
    console.error("Query failed", error);
    return [fallback, false];
  }
}

type Tone = "good" | "warning" | "critical" | "neutral";

function verdict(plannedNow: boolean, kind: StatusKind): { text: string; tone: Tone } {
  if (plannedNow) {
    if (kind === "open") return { text: "Running as planned", tone: "good" };
    if (kind === "scheduled") return { text: "Should open any minute", tone: "neutral" };
    if (kind === "hold") return { text: "On hold during planned hours", tone: "warning" };
    return { text: "Down during planned hours", tone: "critical" };
  }
  if (kind === "open") return { text: "Running outside planned hours", tone: "good" };
  return { text: "Outside planned hours", tone: "neutral" };
}

const HEADLINES: Record<StatusKind, string> = {
  open: "Open",
  hold: "On hold",
  closed: "Closed",
  scheduled: "Not open yet",
};

export default async function Home() {
  const now = new Date();
  const season = seasonStart(now);
  const [current, [stats], [seasonStats], [recent], [today], [daily, historyOk], [bySeason], [liftDays]] = await Promise.all([
    getStatusSafe(),
    safe(getUptimeStats(), EMPTY_STATS),
    safe(getUptimeStats(season), EMPTY_STATS),
    safe(getRecentStatuses(), [] as SelectStatus[]),
    safe(getTodayStatuses(), [] as SelectStatus[]),
    safe(getDailyUptime(30), [] as DailyUptime[]),
    safe(getSeasonUptime(), [] as SeasonUptime[]),
    safe(getLiftDays(season), [] as LiftDay[]),
  ]);

  const lift = current.ok ? current.lift : null;
  const planned = getPlannedHours(now, lift);
  const plannedNow = lift
    ? isWithinOperatingHours(now, lift)
    : // Feed down: fall back to the most recent poll's view of the hours
      Boolean(recent[0]?.within_hours);

  // When the feed is down, show the most recent recorded poll instead
  const lastPoll = recent[0];
  const actualRaw = lift?.StatusEnglish ?? lastPoll?.status ?? null;
  const kind: StatusKind = actualRaw ? statusKind(actualRaw) : "scheduled"; // neutral styling when unknown
  const actualLabel = lift ? String(lift.Status) : actualRaw ? prettyStatus(actualRaw) : "Unknown";
  const actualAsOf = lift ? now : lastPoll?.created_at ?? null;
  const v = actualRaw ? verdict(plannedNow, kind) : { text: "Live status unavailable", tone: "neutral" as Tone };

  const todayKey = formatTahoe(now, "yyyy-MM-dd");

  const todayRow = daily.find((d) => d.day === todayKey);
  const liftStats = computeLiftStats(liftDays, todayKey);

  return (
    <>
      <div className={styles.notice}>
        Unofficial tracker. Not affiliated with or endorsed by Palisades Tahoe.
      </div>
      <header className={styles.topbar}>
        <div className={styles.wrap}>
          <span className={styles.brand}>
            <Logo size={46} />
            <span className={styles.wordmark}>
              GoneDown<span>La</span>
            </span>
          </span>
        </div>
      </header>

      <main className={`${styles.wrap} ${styles.main}`}>
        <h1 className={styles.pageTitle}>Base to Base Gondola</h1>

        {!historyOk && (
          <p className={styles.banner} role="status">
            History is temporarily unavailable.
          </p>
        )}

        <section className={styles.section}>
          <h2 className={styles.bar}>Right now</h2>
          <div className={styles.panel}>
            <p className={`${styles.statusWord} ${styles[`kind_${kind}`]}`}>
              {actualRaw ? HEADLINES[kind] : "Unknown"}
            </p>
            <p className={styles.verdict}>
              <span className={`${styles.dot} ${styles[`tone_${v.tone}`]}`} aria-hidden="true" />
              {v.text}
            </p>
            <p className={styles.updated}>
              {lift
                ? `${actualLabel} · live from the lift feed at ${formatTahoe(now, "h:mm a")}`
                : actualAsOf
                  ? `Feed unavailable · last seen ${actualLabel.toLowerCase()} at ${formatTahoe(actualAsOf, "MMM d, h:mm a")}`
                  : "Feed unavailable and no history yet"}
            </p>
          </div>
        </section>

        <StatTiles
          allTime={percent(stats.openCount, stats.withinHoursCount)}
          season={percent(seasonStats.openCount, seasonStats.withinHoursCount)}
          seasonLabel={`Since ${formatTahoe(season, "MMM d, yyyy")}`}
          today={todayRow ? percent(todayRow.openCount, todayRow.withinHoursCount) : null}
          count={stats.count}
          since={stats.firstStatusDate}
        />

        <section className={styles.section}>
          <h2 className={styles.bar}>
            Today: planned vs actual
            <span className={styles.barNote}>{formatTahoe(now, "EEEE, MMM d")}</span>
          </h2>
          <div className={styles.panel}>
            <TodayTimeline
              polls={today}
              plannedOpen={planned.closedForSeason ? null : planned.open}
              plannedClose={planned.closedForSeason ? null : planned.close}
              now={now.toISOString()}
              openPolls={todayRow?.openCount ?? 0}
            />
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

        {bySeason.length > 0 && (
          <section className={styles.section}>
            <h2 className={styles.bar}>
              By season
              <span className={styles.barNote}>Share of planned hours open</span>
            </h2>
            <div className={styles.panel}>
              <SeasonHistory seasons={bySeason} currentSeason={Number(formatTahoe(season, "yyyy"))} />
            </div>
          </section>
        )}

        {liftStats.lifts.length > 0 && (
          <section className={styles.section}>
            <h2 className={styles.bar}>
              Every lift: opening times
              <span className={styles.barNote}>This season</span>
            </h2>
            <div className={styles.panel}>
              <LiftStats summary={liftStats} />
            </div>
          </section>
        )}
      </main>

      <footer className={styles.footer}>
        <div className={styles.wrap}>
          <p>
            GoneDownLa is an unofficial fan project, not affiliated with Palisades Tahoe. Status is checked every
            5 minutes from the resort&apos;s public lift feed.
          </p>
        </div>
      </footer>
    </>
  );
}
