import styles from "./page.module.css";
import { getStatusSafe } from "@/lib/getStatus";
import { getPlannedHours, isWithinOperatingHours } from "@/lib/operatingHours";
import { prettyStatus, statusKind, type StatusKind } from "@/lib/statusKinds";
import { formatTahoe, percent } from "@/lib/tahoeTime";
import {
  getDailyUptime,
  getRecentStatuses,
  getTodayStatuses,
  getUptimeStats,
  type DailyUptime,
  type UptimeStats,
} from "@/db/query";
import type { SelectStatus } from "@/db/schema";
import BehindTheScenesInfo from "@/components/BehindTheScenesInfo";
import Ridgeline from "@/components/Ridgeline";
import StatTiles from "@/components/StatTiles";
import TodayTimeline from "@/components/TodayTimeline";
import DailyHistory from "@/components/DailyHistory";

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
  const [current, [stats], [recent], [today], [daily, historyOk]] = await Promise.all([
    getStatusSafe(),
    safe(getUptimeStats(), EMPTY_STATS),
    safe(getRecentStatuses(), [] as SelectStatus[]),
    safe(getTodayStatuses(), [] as SelectStatus[]),
    safe(getDailyUptime(30), [] as DailyUptime[]),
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

  const last7 = daily.slice(-7);
  const last7Pct = percent(
    last7.reduce((n, d) => n + d.openCount, 0),
    last7.reduce((n, d) => n + d.withinHoursCount, 0)
  );
  const todayKey = formatTahoe(now, "yyyy-MM-dd");
  const todayRow = daily.find((d) => d.day === todayKey);

  return (
    <>
      <header className={styles.topbar}>
        <div className={styles.wrap}>
          <span className={styles.wordmark}>
            Gone<span>Down</span>La
          </span>
          <span className={styles.tagline}>Unofficial Base to Base gondola tracker</span>
        </div>
      </header>

      <section className={styles.hero}>
        <Ridgeline className={styles.ridge} />
        <div className={`${styles.wrap} ${styles.heroInner}`}>
          <p className={styles.eyebrow}>Base to Base Gondola · Olympic Valley ↔ Alpine</p>
          <h1 className={styles.headline}>
            <span className={styles.headlineLead}>Right now it&apos;s</span>
            <span className={`${styles.headlineStatus} ${styles[`kind_${kind}`]}`}>
              {actualRaw ? HEADLINES[kind] : "Unknown"}
            </span>
          </h1>
          <p className={`${styles.verdict} ${styles[`tone_${v.tone}`]}`}>
            <span aria-hidden="true" className={styles.verdictIcon}>
              {v.tone === "good" ? "✓" : v.tone === "critical" ? "✕" : v.tone === "warning" ? "!" : "•"}
            </span>
            {v.text}
          </p>

          <div className={styles.compare}>
            <div className={styles.compareCard}>
              <h2 className={styles.compareLabel}>Planned</h2>
              <p className={styles.compareValue}>
                {planned.closedForSeason ? "Closed for season" : `${planned.open} – ${planned.close}`}
              </p>
              <p className={styles.compareNote}>
                {plannedNow ? "Should be running now" : "Outside today's planned hours"}
                {!planned.fromFeed && !planned.closedForSeason ? " · typical hours" : ""}
              </p>
            </div>
            <div className={styles.compareCard}>
              <h2 className={styles.compareLabel}>Actual</h2>
              <p className={styles.compareValue}>
                <span className={`${styles.dot} ${styles[`bg_${kind}`]}`} aria-hidden="true" />
                {actualLabel}
              </p>
              <p className={styles.compareNote}>
                {lift
                  ? `Live from the lift feed · ${formatTahoe(now, "h:mm a")}`
                  : actualAsOf
                    ? `Feed unavailable · last seen ${formatTahoe(actualAsOf, "MMM d, h:mm a")}`
                    : "Feed unavailable and no history yet"}
              </p>
            </div>
          </div>
        </div>
      </section>

      <main className={`${styles.wrap} ${styles.main}`}>
        {!historyOk && (
          <p className={styles.banner} role="status">
            History is temporarily unavailable. Live status above still works.
          </p>
        )}

        <StatTiles
          allTime={percent(stats.openCount, stats.withinHoursCount)}
          last7={last7Pct}
          today={todayRow ? percent(todayRow.openCount, todayRow.withinHoursCount) : null}
          count={stats.count}
          since={stats.firstStatusDate}
        />

        <section className={styles.card}>
          <div className={styles.cardHead}>
            <h2 className={styles.sectionTitle}>Today: planned vs actual</h2>
            <p className={styles.sectionNote}>{formatTahoe(now, "EEEE, MMM d")}</p>
          </div>
          <TodayTimeline
            polls={today}
            plannedOpen={planned.closedForSeason ? null : planned.open}
            plannedClose={planned.closedForSeason ? null : planned.close}
            now={now.toISOString()}
          />
        </section>

        <section className={styles.card}>
          <div className={styles.cardHead}>
            <h2 className={styles.sectionTitle}>Last 30 days</h2>
            <p className={styles.sectionNote}>Share of planned hours the gondola was open</p>
          </div>
          <DailyHistory days={daily} todayKey={todayKey} />
        </section>

        <BehindTheScenesInfo
          count={stats.count}
          withinHoursCount={stats.withinHoursCount}
          openCount={stats.openCount}
          firstStatusDate={stats.firstStatusDate}
          statuses={recent}
        />
      </main>

      <footer className={styles.footer}>
        <div className={styles.wrap}>
          <p>
            GoneDownLa is an unofficial fan project and isn&apos;t affiliated with or endorsed by Palisades Tahoe.
            Status comes from the resort&apos;s public lift feed, checked every 5 minutes. &quot;Planned&quot; uses
            the feed&apos;s posted hours for the day.
          </p>
        </div>
      </footer>
    </>
  );
}
