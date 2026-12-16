import styles from "../app/page.module.css";
import type { SeasonUptime } from "@/db/query";
import { formatTahoeMonthDay, percent, tahoeDayKey } from "@/lib/tahoeTime";

// Resort opening day for seasons where it came after November, so tracking
// that started in December can still cover the whole season. 2025–26 opened
// late for lack of snow (target Sat Dec 27, 2025).
const OPENING_DAYS: Record<number, string> = {
  2025: "2025-12-27",
};

// "2025–26"
function seasonName(year: number) {
  return `${year}–${String(year + 1).slice(-2)}`;
}

// Only call out partial coverage when tracking started after the season did
// (before opening day, or after November when we don't know it)
function seasonNote(s: SeasonUptime, current: boolean) {
  if (current) return "So far";
  if (!s.firstStatusDate) return "Full season";
  const firstDay = tahoeDayKey(s.firstStatusDate);
  const openingDay = OPENING_DAYS[s.season] ?? `${s.season}-11-30`;
  if (firstDay > openingDay) {
    return `Tracked from ${formatTahoeMonthDay(s.firstStatusDate)}`;
  }
  return "Full season";
}

export default function SeasonHistory({
  seasons,
  currentSeason,
}: {
  seasons: SeasonUptime[];
  currentSeason: number;
}) {
  // Skip seasons with no planned-hours checks (e.g. a summer-only stub)
  const rows = seasons
    .map((s) => ({ ...s, pct: percent(s.openCount, s.withinHoursCount) }))
    .filter((s) => s.pct !== null);

  if (rows.length === 0) {
    return <p className={styles.emptyState}>No season history yet.</p>;
  }

  return (
    <ul className={styles.seasons}>
      {rows.map((s) => {
        const current = s.season === currentSeason;
        const note = seasonNote(s, current);
        return (
          <li key={s.season} className={styles.seasonRow}>
            <span className={styles.seasonName}>
              {seasonName(s.season)}
              <small>{note}</small>
            </span>
            <span className={styles.seasonTrack} aria-hidden="true">
              <span
                className={`${styles.seasonBar} ${current ? styles.seasonBarCurrent : ""}`}
                style={{ width: `${s.pct}%` }}
              />
            </span>
            <span className={styles.seasonPct}>{s.pct}%</span>
            <span className={styles.seasonChecks}>
              {s.openCount.toLocaleString("en-US")} /{" "}
              {s.withinHoursCount.toLocaleString("en-US")} checks open
            </span>
          </li>
        );
      })}
    </ul>
  );
}
