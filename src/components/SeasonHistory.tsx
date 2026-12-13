import styles from "../app/page.module.css";
import type { SeasonUptime } from "@/db/query";
import { formatTahoe, percent } from "@/lib/tahoeTime";

// "2025–26"
function seasonName(year: number) {
  return `${year}–${String(year + 1).slice(-2)}`;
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
        // Only call out partial coverage when tracking started after the season did
        const startedLate = s.firstStatusDate && formatTahoe(s.firstStatusDate, "yyyy-MM") > `${s.season}-11`;
        const note = current
          ? "So far"
          : startedLate
            ? `Tracked from ${formatTahoe(s.firstStatusDate, "MMM d")}`
            : "Full season";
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
              {s.openCount.toLocaleString("en-US")} / {s.withinHoursCount.toLocaleString("en-US")} checks open
            </span>
          </li>
        );
      })}
    </ul>
  );
}
