import styles from "../app/page.module.css";
import type { SelectStatus } from "@/db/schema";
import { prettyStatus, statusKind, type StatusKind } from "@/lib/statusKinds";
import { POLL_MINUTES } from "@/lib/polling";
import { clockToMinutes, minutesToClock, tahoeMinutes } from "@/lib/tahoeTime";

// The timeline shows at least 7 AM to 6 PM, with an axis tick every 2 hours
const DEFAULT_START_MIN = 7 * 60;
const DEFAULT_END_MIN = 18 * 60;
const TICK_EVERY_MIN = 2 * 60;

// "off" = not running outside planned hours. Overnight the feed reports things
// like "anticipated_weather_impact" or "scheduled", which aren't downtime.
type RunKind = StatusKind | "off";

const KIND_LABEL: Record<RunKind, string> = {
  open: "Open",
  hold: "On hold",
  closed: "Closed",
  scheduled: "Not open yet",
  off: "Outside planned hours",
};

function fmtDuration(min: number) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

interface Run {
  kind: RunKind;
  label: string;
  start: number;
  end: number;
}

// One line on how much of the planned window so far was actually open. Counted
// from checks (5 min each) like the uptime tile, so the two always agree; the
// drawn runs start at the first check, which can be a few minutes after opening.
function summaryText({
  polls,
  runs,
  open,
  close,
  plannedOpen,
  nowMin,
  openPolls,
  kindOf,
}: {
  polls: SelectStatus[];
  runs: Run[];
  open: number | null;
  close: number | null;
  plannedOpen: string | null;
  nowMin: number;
  openPolls: number;
  kindOf: (status: string) => StatusKind;
}) {
  if (open === null || close === null) return "No planned hours today.";

  // Like the tile, skip in-hours checks that still say "scheduled": the feed
  // usually lags a few minutes behind the opening time.
  const lagging = polls.filter(
    (p) => p.within_hours && kindOf(p.status) === "scheduled",
  ).length;
  const plannedSoFar = Math.max(
    0,
    Math.min(nowMin, close) - open - lagging * POLL_MINUTES,
  );
  if (plannedSoFar === 0) return `Planned to open at ${plannedOpen}.`;
  if (runs.length === 0) return "No checks recorded today.";

  const openInPlanned = Math.min(openPolls * POLL_MINUTES, plannedSoFar);
  const soFar = nowMin < close ? " so far" : "";
  return `Open ${fmtDuration(openInPlanned)} of ${fmtDuration(plannedSoFar)} planned${soFar}.`;
}

export default function TodayTimeline({
  polls,
  plannedOpen,
  plannedClose,
  now,
  openPolls,
  kindOf = statusKind,
}: {
  polls: SelectStatus[];
  plannedOpen: string | null;
  plannedClose: string | null;
  now: string;
  /** Today's open checks during planned hours, the same count the uptime tile uses */
  openPolls: number;
  /** How to read a status; lifts pass liftKind so mid-station runs count as open */
  kindOf?: (status: string) => StatusKind;
}) {
  const open = plannedOpen ? clockToMinutes(plannedOpen) : null;
  const close = plannedClose ? clockToMinutes(plannedClose) : null;
  const nowMin = tahoeMinutes(now);

  // Widen the default window to fit the planned hours if needed
  const start = Math.min(DEFAULT_START_MIN, open ?? Infinity);
  const end = Math.max(DEFAULT_END_MIN, close ?? -Infinity);
  const span = end - start;
  const pos = (min: number) =>
    `${((Math.min(Math.max(min, start), end) - start) / span) * 100}%`;
  const width = (a: number, b: number) =>
    `${((Math.min(b, end) - Math.max(a, start)) / span) * 100}%`;

  // Collapse consecutive polls with the same status into runs
  const runs: Run[] = [];
  polls.forEach((poll, i) => {
    if (!poll.created_at) return;
    const t = tahoeMinutes(poll.created_at);
    const next = polls[i + 1]?.created_at;
    const tEnd = next
      ? Math.min(tahoeMinutes(next), t + POLL_MINUTES * 3)
      : Math.min(t + POLL_MINUTES, nowMin);
    if (tEnd <= start || t >= end) return;
    const statusK = kindOf(poll.status);
    const kind: RunKind =
      statusK !== "open" && poll.within_hours === false ? "off" : statusK;
    const last = runs[runs.length - 1];
    if (last && last.kind === kind && Math.abs(last.end - t) < 1)
      last.end = tEnd;
    else
      runs.push({
        kind,
        label: kind === "off" ? "Not running" : prettyStatus(poll.status),
        start: t,
        end: tEnd,
      });
  });

  const ticks: number[] = [];
  const firstTick = Math.ceil(start / TICK_EVERY_MIN) * TICK_EVERY_MIN;
  for (let m = firstTick; m <= end; m += TICK_EVERY_MIN) ticks.push(m);

  const kindsShown = Array.from(new Set(runs.map((r) => r.kind)));

  return (
    <div>
      <p className={styles.timelineSummary}>
        {summaryText({
          polls,
          runs,
          open,
          close,
          plannedOpen,
          nowMin,
          openPolls,
          kindOf,
        })}
      </p>

      <div className={styles.timeline}>
        <div className={styles.timelineRow}>
          <span className={styles.timelineRowLabel}>Planned</span>
          <div className={styles.timelineTrack}>
            {open !== null && close !== null && (
              <div
                className={styles.plannedBand}
                style={{ left: pos(open), width: width(open, close) }}
                tabIndex={0}
                data-tip={`Planned: ${plannedOpen} – ${plannedClose}`}
              >
                <span>
                  {plannedOpen} – {plannedClose}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className={styles.timelineRow}>
          <span className={styles.timelineRowLabel}>Actual</span>
          <div className={styles.timelineTrack}>
            {runs.map((r) => (
              <div
                key={r.start}
                className={`${styles.actualRun} ${styles[`bg_${r.kind}`]}`}
                style={{ left: pos(r.start), width: width(r.start, r.end) }}
                tabIndex={0}
                data-tip={`${r.label} · ${minutesToClock(r.start)} – ${minutesToClock(r.end)}`}
              />
            ))}
            {runs.length > 0 && open !== null && close !== null && (
              <>
                {/* Fade the parts of the day outside planned hours */}
                <div
                  className={styles.offHours}
                  style={{ left: 0, width: pos(open) }}
                />
                <div
                  className={styles.offHours}
                  style={{ left: pos(close), right: 0 }}
                />
              </>
            )}
            {runs.length === 0 && (
              <span className={styles.timelineEmpty}>No checks yet today</span>
            )}
          </div>
        </div>

        <div className={styles.timelineAxis}>
          {ticks.map((m) => (
            <span key={m} style={{ left: pos(m) }}>
              {minutesToClock(m).replace(":00", "")}
            </span>
          ))}
        </div>

        {nowMin > start && nowMin < end && (
          <div
            className={styles.nowLine}
            style={{
              left: `calc(var(--label-w) + (100% - var(--label-w)) * ${(nowMin - start) / span})`,
            }}
          >
            <span>Now</span>
          </div>
        )}
      </div>

      {kindsShown.length > 0 && (
        <ul className={styles.legend} aria-label="Legend">
          {(["open", "hold", "closed", "scheduled", "off"] as RunKind[])
            .filter((k) => kindsShown.includes(k))
            .map((k) => (
              <li key={k}>
                <span
                  className={`${styles.legendSwatch} ${styles[`bg_${k}`]}`}
                  aria-hidden="true"
                />
                {KIND_LABEL[k]}
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
