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
import Logo from "@/components/Logo";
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

  const allTimePct = percent(stats.openCount, stats.withinHoursCount);

  return (
    <>
      <header className={styles.topbar}>
        <div className={styles.wrap}>
          <span className={styles.brand}>
            <Logo size={44} />
            <span className={styles.wordmark}>GoneDownLa</span>
          </span>
        </div>
      </header>

      <section className={styles.hero}>
        <div className={styles.wrap}>
          <p className={styles.eyebrow}>The Base to Base gondola is</p>
          <h1 className={`${styles.headline} ${styles[`kind_${kind}`]}`}>
            {actualRaw ? HEADLINES[kind] : "Unknown"}
          </h1>
          <p className={styles.verdict}>
            <span className={`${styles.verdictDot} ${styles[`tone_${v.tone}`]}`} aria-hidden="true" />
            {v.text}
          </p>
          <dl className={styles.facts}>
            <div>
              <dt>Planned</dt>
              <dd>{planned.closedForSeason ? "Closed for season" : `${planned.open} – ${planned.close}`}</dd>
            </div>
            <div>
              <dt>Actual</dt>
              <dd>{actualLabel}</dd>
            </div>
            <div>
              <dt>Updated</dt>
              <dd>
                {lift
                  ? formatTahoe(now, "h:mm a")
                  : actualAsOf
                    ? `${formatTahoe(actualAsOf, "MMM d, h:mm a")} (feed down)`
                    : "Feed down"}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <main className={`${styles.wrap} ${styles.main}`}>
        {!historyOk && (
          <p className={styles.banner} role="status">
            History is temporarily unavailable.
          </p>
        )}

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Today</h2>
          <TodayTimeline
            polls={today}
            plannedOpen={planned.closedForSeason ? null : planned.open}
            plannedClose={planned.closedForSeason ? null : planned.close}
            now={now.toISOString()}
          />
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>Uptime</h2>
            <p className={styles.uptimeNumbers}>
              <span>
                <strong>{allTimePct === null ? "—" : `${allTimePct}%`}</strong> all time
              </span>
              <span>
                <strong>{last7Pct === null ? "—" : `${last7Pct}%`}</strong> last 7 days
              </span>
            </p>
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
            Unofficial fan project, not affiliated with Palisades Tahoe. Checked every 5 minutes from the
            resort&apos;s public lift feed.
          </p>
        </div>
      </footer>
    </>
  );
}
