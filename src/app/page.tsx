import styles from "./page.module.css";
import { getStatusSafe } from "@/lib/getStatus";
import { getPlannedHours, isWithinOperatingHours } from "@/lib/operatingHours";
import { prettyStatus, statusKind, type StatusKind } from "@/lib/statusKinds";
import {
  formatTahoeClock,
  formatTahoeDateTime,
  formatTahoeFullDate,
  formatTahoeLongDay,
  percent,
  seasonStart,
  seasonStartYear,
  tahoeDayKey,
} from "@/lib/tahoeTime";
import {
  getDailyUptime,
  getSeasonUptime,
  getLatestStatus,
  getTodayStatuses,
  getUptimeStats,
  type DailyUptime,
  type SeasonUptime,
  type UptimeStats,
} from "@/db/query";
import type { SelectStatus } from "@/db/schema";
import Logo from "@/components/Logo";
import StatTiles from "@/components/StatTiles";
import TodayTimeline from "@/components/TodayTimeline";
import DailyHistory from "@/components/DailyHistory";
import SeasonHistory from "@/components/SeasonHistory";

export const dynamic = "force-dynamic";

const EMPTY_STATS: UptimeStats = {
  count: 0,
  withinHoursCount: 0,
  openCount: 0,
  firstStatusDate: "",
};

// History should still render if one query fails, and vice versa
async function safe<T>(
  promise: Promise<T>,
  fallback: T,
): Promise<[T, boolean]> {
  try {
    return [await promise, true];
  } catch (error) {
    console.error("Query failed", error);
    return [fallback, false];
  }
}

type Tone = "good" | "warning" | "critical" | "neutral";

function verdict(
  plannedNow: boolean,
  kind: StatusKind,
): { text: string; tone: Tone } {
  if (plannedNow) {
    if (kind === "open") return { text: "Running as planned", tone: "good" };
    if (kind === "scheduled")
      return { text: "Should open any minute", tone: "neutral" };
    if (kind === "hold")
      return { text: "On hold during planned hours", tone: "warning" };
    return { text: "Down during planned hours", tone: "critical" };
  }
  if (kind === "open")
    return { text: "Running outside planned hours", tone: "good" };
  return { text: "Outside planned hours", tone: "neutral" };
}

// The feed's own wording when it's live, else our version of the last poll's
function statusLabel(liveStatus: string | null, raw: string | null) {
  if (liveStatus) return liveStatus;
  if (raw) return prettyStatus(raw);
  return "Unknown";
}

// Where the "Right now" status came from, and when
function updatedText({
  live,
  actualLabel,
  actualAsOf,
  now,
}: {
  live: boolean;
  actualLabel: string;
  actualAsOf: Date | null;
  now: Date;
}) {
  if (live) {
    return `${actualLabel} · live from the lift feed at ${formatTahoeClock(now)}`;
  }
  if (actualAsOf) {
    return `Feed unavailable · last seen ${actualLabel.toLowerCase()} at ${formatTahoeDateTime(actualAsOf)}`;
  }
  return "Feed unavailable and no history yet";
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
  const [
    current,
    [stats],
    [seasonStats],
    [lastPoll],
    [today],
    [daily, historyOk],
    [bySeason],
  ] = await Promise.all([
    getStatusSafe(),
    safe(getUptimeStats(), EMPTY_STATS),
    safe(getUptimeStats(season), EMPTY_STATS),
    safe(getLatestStatus(), null),
    safe(getTodayStatuses(), [] as SelectStatus[]),
    safe(getDailyUptime(30), [] as DailyUptime[]),
    safe(getSeasonUptime(), [] as SeasonUptime[]),
  ]);

  const lift = current.ok ? current.lift : null;
  const planned = getPlannedHours(now, lift);
  const plannedNow = lift
    ? isWithinOperatingHours(now, lift)
    : // Feed down: fall back to the most recent poll's view of the hours
      Boolean(lastPoll?.within_hours);

  // When the feed is down, show the most recent recorded poll instead
  const actualRaw = lift?.StatusEnglish ?? lastPoll?.status ?? null;
  const kind: StatusKind = actualRaw ? statusKind(actualRaw) : "scheduled"; // neutral styling when unknown
  const actualLabel = statusLabel(lift?.Status ?? null, actualRaw);
  const actualAsOf = lift ? now : (lastPoll?.created_at ?? null);
  const statusVerdict = actualRaw
    ? verdict(plannedNow, kind)
    : { text: "Live status unavailable", tone: "neutral" as Tone };

  const todayKey = tahoeDayKey(now);

  const todayRow = daily.find((d) => d.day === todayKey);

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
              <span
                className={`${styles.dot} ${styles[`tone_${statusVerdict.tone}`]}`}
                aria-hidden="true"
              />
              {statusVerdict.text}
            </p>
            <p className={styles.updated}>
              {updatedText({
                live: Boolean(lift),
                actualLabel,
                actualAsOf,
                now,
              })}
            </p>
          </div>
        </section>

        <StatTiles
          allTime={percent(stats.openCount, stats.withinHoursCount)}
          season={percent(seasonStats.openCount, seasonStats.withinHoursCount)}
          seasonLabel={`Since ${formatTahoeFullDate(season)}`}
          today={
            todayRow
              ? percent(todayRow.openCount, todayRow.withinHoursCount)
              : null
          }
          count={stats.count}
          since={stats.firstStatusDate}
        />

        <section className={styles.section}>
          <h2 className={styles.bar}>
            Today: planned vs actual
            <span className={styles.barNote}>{formatTahoeLongDay(now)}</span>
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
              <span className={styles.barNote}>
                Share of planned hours open
              </span>
            </h2>
            <div className={styles.panel}>
              <SeasonHistory
                seasons={bySeason}
                currentSeason={seasonStartYear(now)}
              />
            </div>
          </section>
        )}
      </main>

      <footer className={styles.footer}>
        <div className={styles.wrap}>
          <p>
            GoneDownLa is an unofficial fan project, not affiliated with
            Palisades Tahoe. Status is checked every 5 minutes from the
            resort&apos;s public lift feed.
          </p>
        </div>
      </footer>
    </>
  );
}
