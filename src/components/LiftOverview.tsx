import Link from "next/link";

import styles from "../app/page.module.css";
import type { UptimeStats } from "@/db/query";
import {
  LATE_MINUTES,
  median,
  ON_TIME_MINUTES,
  VERY_LATE_MINUTES,
  type LiftOpeningDay,
  type LiftOpeningStats,
} from "@/lib/liftStats";
import { duration, openingTime } from "@/lib/liftFormat";
import { countsInResortTotals } from "@/lib/liftSides";
import type { Tone } from "@/lib/statusKinds";
import { percent } from "@/lib/tahoeTime";

// Sunday and Saturday, as Date.getUTCDay() numbers them
const WEEKEND_DAYS = [0, 6];

const BUCKETS: {
  label: string;
  tone: Tone;
  test: (late: number | null) => boolean;
}[] = [
  {
    label: "On time",
    tone: "good",
    test: (d) => d !== null && d <= ON_TIME_MINUTES,
  },
  {
    label: `Up to ${LATE_MINUTES} min late`,
    tone: "warning",
    test: (d) => d !== null && d > ON_TIME_MINUTES && d <= LATE_MINUTES,
  },
  {
    label: `${LATE_MINUTES}–${VERY_LATE_MINUTES} min late`,
    tone: "critical",
    test: (d) => d !== null && d > LATE_MINUTES && d <= VERY_LATE_MINUTES,
  },
  {
    label: "Over an hour late",
    tone: "critical",
    test: (d) => d !== null && d > VERY_LATE_MINUTES,
  },
];

// How a lift's openings spread out over the season, plus a few headline facts
export function OpeningBreakdown({ lift }: { lift: LiftOpeningStats }) {
  const days: LiftOpeningDay[] = lift.days;
  if (days.length === 0)
    return <p className={styles.emptyState}>No full days tracked yet.</p>;

  // Lateness vs the lift's own plan, or vs the resort when it has no posted hours
  const minutesLate = (d: LiftOpeningDay) => {
    const ref = d.planned ?? d.resortOpen;
    return d.opened !== null && ref !== null ? d.opened - ref : null;
  };
  // Days it opened with neither its own nor a resort opening to compare
  // against. Rare, but without this row the bars wouldn't add up to 100%.
  const noCompare = days.filter(
    (d) => d.opened !== null && minutesLate(d) === null,
  ).length;
  const rows = [
    ...BUCKETS.map((b) => ({
      ...b,
      count: days.filter((d) => b.test(minutesLate(d))).length,
    })),
    ...(noCompare > 0
      ? [
          {
            label: "Opened, nothing to compare",
            tone: "neutral" as Tone,
            count: noCompare,
          },
        ]
      : []),
    {
      label: "Didn't open",
      tone: "neutral" as Tone,
      count: days.filter((d) => d.opened === null).length,
    },
  ];

  const opens = days.flatMap((d) => (d.opened !== null ? [d.opened] : []));
  const weekend = (d: LiftOpeningDay) =>
    WEEKEND_DAYS.includes(new Date(`${d.day}T12:00:00Z`).getUTCDay());
  const opensOn = (want: boolean) =>
    median(
      days
        .filter((d) => d.opened !== null && weekend(d) === want)
        .map((d) => d.opened!),
    );
  const weekdays = opensOn(false);
  const weekends = opensOn(true);
  const lates = days.flatMap((d) => {
    const l = minutesLate(d);
    return l !== null && l > ON_TIME_MINUTES ? [l] : [];
  });
  const typicalDelay = median(lates);

  const facts = [
    {
      label: "Earliest",
      value: opens.length
        ? openingTime(Math.min(...opens), lift.typicalPlanned)
        : "—",
    },
    {
      label: "Latest",
      value: opens.length
        ? openingTime(Math.max(...opens), lift.typicalPlanned)
        : "—",
    },
    {
      label: "Weekdays usually",
      value:
        weekdays !== null ? openingTime(weekdays, lift.typicalPlanned) : "—",
    },
    {
      label: "Weekends usually",
      value:
        weekends !== null ? openingTime(weekends, lift.typicalPlanned) : "—",
    },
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
                <span
                  className={`${styles.seasonBar} ${styles[`bg_tone_${r.tone}`]}`}
                  style={{ width: `${pct}%` }}
                />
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
        {lift.hasHours
          ? "Compared with its planned opening"
          : "No posted hours, so compared with the resort opening"}
        .
        {typicalDelay !== null &&
          ` When it's late, it's usually ${duration(typicalDelay)} late.`}
      </p>
    </>
  );
}

// Resort-wide percentages and standout lifts for the All lifts page
export function LiftHighlights({
  lifts,
  uptime,
}: {
  lifts: LiftOpeningStats[];
  uptime: Map<number, UptimeStats>;
}) {
  // Only lifts that have opened this season, so lifts still waiting on snow
  // don't drag it down, and the gondola once rather than once per side
  const opened = lifts.filter(
    (l) => l.daysOpened > 0 && countsInResortTotals(l.liftId),
  );
  if (opened.length === 0) return null;

  const hoursPct = (l: LiftOpeningStats) => {
    const u = uptime.get(l.liftId);
    return u ? (percent(u.openCount, u.withinHoursCount) ?? 0) : 0;
  };
  const daysPct = (l: LiftOpeningStats) =>
    percent(l.daysOpened, l.daysTracked) ?? 0;

  // Both tiles pool every lift's days or checks, so they're the same kind of average
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const allDays = percent(
    sum(opened.map((l) => l.daysOpened)),
    sum(opened.map((l) => l.daysTracked)),
  );
  const allHours = percent(
    sum(opened.map((l) => uptime.get(l.liftId)?.openCount ?? 0)),
    sum(opened.map((l) => uptime.get(l.liftId)?.withinHoursCount ?? 0)),
  );

  const byHours = [...opened].sort(
    (a, b) => hoursPct(b) - hoursPct(a) || daysPct(b) - daysPct(a),
  );
  const byDays = [...opened].sort(
    (a, b) => daysPct(a) - daysPct(b) || hoursPct(a) - hoursPct(b),
  );
  // Different lifts in each tile, so one bad lift doesn't fill two of them
  const downMost = [...byHours]
    .reverse()
    .find((l) => l !== byDays[0] && l !== byHours[0]);
  const tiles =
    opened.length >= 3 && downMost
      ? [
          {
            label: "Most reliable",
            lift: byHours[0],
            note: `${hoursPct(byHours[0])}% of planned hours`,
          },
          {
            label: "Fewest days open",
            lift: byDays[0],
            note: `Open ${daysPct(byDays[0])}% of the season`,
          },
          {
            label: "Down the most",
            lift: downMost,
            note: `${hoursPct(downMost)}% of planned hours`,
          },
        ]
      : [];

  return (
    <>
      <section
        className={`${styles.tiles} ${styles.tiles2}`}
        aria-label="All lifts this season"
      >
        <div className={styles.tile}>
          <p className={styles.tileLabel}>Of the season</p>
          <p className={styles.tileValue}>
            {allDays === null ? "—" : `${allDays}%`}
          </p>
          <p className={styles.tileNote}>
            Days lifts opened, out of the days the resort ran
          </p>
        </div>
        <div className={styles.tile}>
          <p className={styles.tileLabel}>Of planned hours</p>
          <p className={styles.tileValue}>
            {allHours === null ? "—" : `${allHours}%`}
          </p>
          <p className={styles.tileNote}>
            Of all lifts&apos; planned hours were running
          </p>
        </div>
      </section>
      {tiles.length > 0 && (
        <section
          className={styles.tiles}
          aria-label="Standout lifts this season"
        >
          {tiles.map((t) => (
            <Link
              key={t.label}
              href={`/lifts/${t.lift.liftId}`}
              className={`${styles.tile} ${styles.tileLink}`}
            >
              <p className={styles.tileLabel}>{t.label}</p>
              <p className={`${styles.tileValue} ${styles.tileName}`}>
                {t.lift.name}
              </p>
              <p className={styles.tileNote}>{t.note}</p>
            </Link>
          ))}
        </section>
      )}
    </>
  );
}
