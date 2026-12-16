import Link from "next/link";

import styles from "../app/page.module.css";
import type { UptimeStats } from "@/db/query";
import { ON_TIME_MINUTES, type LiftOpeningDay, type LiftOpeningStats } from "@/lib/liftStats";
import { clock, duration, type Tone } from "@/lib/liftFormat";
import { percent } from "@/lib/tahoeTime";

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

const BUCKETS: { label: string; tone: Tone; test: (late: number | null) => boolean }[] = [
  { label: "On time", tone: "good", test: (d) => d !== null && d <= ON_TIME_MINUTES },
  { label: "Up to 30 min late", tone: "warning", test: (d) => d !== null && d > ON_TIME_MINUTES && d <= 30 },
  { label: "30–60 min late", tone: "critical", test: (d) => d !== null && d > 30 && d <= 60 },
  { label: "Over an hour late", tone: "critical", test: (d) => d !== null && d > 60 },
];

// How a lift's openings spread out over the season, plus a few headline facts
export function OpeningBreakdown({ lift }: { lift: LiftOpeningStats }) {
  const days: LiftOpeningDay[] = lift.days;
  if (days.length === 0) return <p className={styles.emptyState}>No full days tracked yet.</p>;

  // Lateness vs the lift's own plan, or vs the resort when it has no posted hours
  const lateness = (d: LiftOpeningDay) => {
    const ref = d.planned ?? d.resortOpen;
    return d.opened !== null && ref !== null ? d.opened - ref : null;
  };
  const rows = [
    ...BUCKETS.map((b) => ({ ...b, count: days.filter((d) => b.test(lateness(d))).length })),
    { label: "Didn't open", tone: "neutral" as Tone, count: days.filter((d) => d.opened === null).length },
  ];

  const opens = days.flatMap((d) => (d.opened !== null ? [d.opened] : []));
  const weekend = (d: LiftOpeningDay) => [0, 6].includes(new Date(`${d.day}T12:00:00Z`).getUTCDay());
  const opensOn = (want: boolean) =>
    median(days.filter((d) => d.opened !== null && weekend(d) === want).map((d) => d.opened!));
  const weekdays = opensOn(false);
  const weekends = opensOn(true);
  const lates = days.flatMap((d) => {
    const l = lateness(d);
    return l !== null && l > ON_TIME_MINUTES ? [l] : [];
  });
  const typicalDelay = median(lates);

  const facts = [
    { label: "Earliest", value: opens.length ? clock(Math.min(...opens)) : "—" },
    { label: "Latest", value: opens.length ? clock(Math.max(...opens)) : "—" },
    { label: "Weekdays usually", value: weekdays !== null ? clock(weekdays) : "—" },
    { label: "Weekends usually", value: weekends !== null ? clock(weekends) : "—" },
  ];

  return (
    <>
      <ul className={`${styles.seasons} ${styles.breakdown}`}>
        {rows.map((r) => {
          const pct = percent(r.count, days.length) ?? 0;
          return (
            <li key={r.label} className={styles.seasonRow}>
              <span className={styles.seasonName}>{r.label}</span>
              <span className={styles.seasonTrack} aria-hidden="true">
                <span className={`${styles.seasonBar} ${styles[`bg_tone_${r.tone}`]}`} style={{ width: `${pct}%` }} />
              </span>
              <span className={styles.seasonPct}>{pct}%</span>
              <span className={styles.seasonChecks}>
                {r.count} of {days.length} days
              </span>
            </li>
          );
        })}
      </ul>
      <dl className={styles.factRow}>
        {facts.map((f) => (
          <div key={f.label}>
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.liftFootnote}>
        {lift.hasHours ? "Compared with its planned opening" : "No posted hours, so compared with the resort opening"}.
        {typicalDelay !== null && ` When it's late, it's usually ${duration(typicalDelay)} late.`}
      </p>
    </>
  );
}

// Three standout lifts for the All lifts page
export function LiftHighlights({
  lifts,
  uptime,
}: {
  lifts: LiftOpeningStats[];
  uptime: Map<number, UptimeStats>;
}) {
  const opened = lifts.filter((l) => l.daysOpened >= 3);
  if (opened.length < 2) return null;

  const onTimeRate = (l: LiftOpeningStats) => (l.plannedDays ? l.onTimeDays / l.plannedDays : -1);
  const mostOnTime = [...opened].sort((a, b) => onTimeRate(b) - onTimeRate(a) || b.plannedDays - a.plannedDays)[0];
  const lastToOpen = [...opened].sort((a, b) => (b.typicalOpen ?? 0) - (a.typicalOpen ?? 0))[0];
  const pctOf = (l: LiftOpeningStats) => {
    const u = uptime.get(l.liftId);
    return u ? percent(u.openCount, u.withinHoursCount) ?? -1 : -1;
  };
  const leastUptime = [...opened].sort((a, b) => pctOf(a) - pctOf(b))[0];

  const tiles = [
    {
      label: "Most on time",
      lift: mostOnTime,
      note: `On time ${mostOnTime.onTimeDays} of ${mostOnTime.plannedDays} days`,
    },
    {
      label: "Last to open",
      lift: lastToOpen,
      note: lastToOpen.typicalOpen !== null ? `Usually ${clock(lastToOpen.typicalOpen)}` : "",
    },
    {
      label: "Down the most",
      lift: leastUptime,
      note: `Running ${pctOf(leastUptime)}% of planned hours`,
    },
  ];

  return (
    <section className={styles.tiles} aria-label="Highlights this season">
      {tiles.map((t) => (
        <Link key={t.label} href={`/lifts/${t.lift.liftId}`} className={`${styles.tile} ${styles.tileLink}`}>
          <p className={styles.tileLabel}>{t.label}</p>
          <p className={`${styles.tileValue} ${styles.tileName}`}>{t.lift.name}</p>
          <p className={styles.tileNote}>{t.note}</p>
        </Link>
      ))}
    </section>
  );
}
