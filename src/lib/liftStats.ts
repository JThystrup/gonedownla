import type { LiftDay } from "@/db/query";
import { RUNNING_STATUSES } from "@/lib/statusKinds";
import { POLL_MINUTES } from "@/lib/polling";
import { clockToMinutes, tahoeMinutes } from "@/lib/tahoeTime";

// Polls are POLL_MINUTES (5) apart, so a lift that opened right on time is
// first seen open up to 5 minutes late, plus however long the feed lags.
export const ON_TIME_MINUTES = 10;

// A day only counts as one the resort ran when at least this many lifts
// opened, so a summer day with just the Tram running doesn't count against
// every ski lift
export const MIN_LIFTS_FOR_RESORT_DAY = 3;

// A lift's opening time is only trusted when we had a poll this soon before
// it. A longer gap (the poller was down) would make it look late.
export const MAX_POLL_GAP_MINUTES = 3 * POLL_MINUTES;

// The resort's usual opening, for days the feed posted no hours at all
const DEFAULT_RESORT_OPEN = 9 * 60;

// Later than this is "very late" (red), and later than an hour stands apart
export const LATE_MINUTES = 30;
export const VERY_LATE_MINUTES = 60;

export interface LiftOpeningDay {
  /** Tahoe calendar date, YYYY-MM-DD */
  day: string;
  /** Minutes after midnight; null when there were no posted hours */
  planned: number | null;
  /** First seen open, minutes after midnight; null if it never opened */
  opened: number | null;
  resortOpen: number | null;
}

export interface LiftOpeningStats {
  liftId: number;
  name: string;
  area: string;
  /** Days the resort ran and we watched this lift's whole morning */
  daysTracked: number;
  daysOpened: number;
  /** Median minutes between the lift's planned and actual opening (+ = late) */
  vsPlanned: number | null;
  /** Days that went into vsPlanned, and how many of them were on time */
  plannedDays: number;
  onTimeDays: number;
  /** Median minutes between resort opening and this lift opening (+ = after) */
  vsResort: number | null;
  /** Median clock time the lift first opened, minutes after midnight */
  typicalOpen: number | null;
  /** Median planned opening, minutes after midnight; null without posted hours */
  typicalPlanned: number | null;
  /** false when the feed never posted hours for this lift */
  hasHours: boolean;
  /** Every day that counted, oldest first */
  days: LiftOpeningDay[];
}

export interface LiftStatsSummary {
  lifts: LiftOpeningStats[];
  /** Days the resort ran and we tracked its morning, not counting today */
  resortDays: number;
  /** Most common resort opening time, minutes after midnight */
  usualResortOpen: number | null;
  firstDay: string | null;
}

const MS_PER_MINUTE = 60_000;

function minutesBetween(from: string, to: string) {
  return (new Date(to).getTime() - new Date(from).getTime()) / MS_PER_MINUTE;
}

// The poller was down right before the lift was first seen open, so we don't
// know when it really opened
function openingUnknown(d: LiftDay) {
  return (
    d.firstOpenAt !== null &&
    d.pollBeforeOpenAt !== null &&
    minutesBetween(d.pollBeforeOpenAt, d.firstOpenAt) > MAX_POLL_GAP_MINUTES
  );
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function mode(values: number[]): number | null {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: number | null = null;
  let bestCount = 0;
  for (const [v, c] of Array.from(counts)) {
    if (c > bestCount || (c === bestCount && best !== null && v < best)) {
      best = v;
      bestCount = c;
    }
  }
  return best;
}

// `todayKey` is today's Tahoe date: today only counts for lifts that have
// already opened, since the rest may still open later.
export function computeLiftStats(
  rows: LiftDay[],
  todayKey: string,
): LiftStatsSummary {
  // Resort opening each day = the planned opening most lifts share that day
  // (9:00 AM; the gondola's earlier 8:45 start doesn't count as the resort's)
  const plannedByDay = new Map<string, number[]>();
  const liftsOpened = new Map<string, number>();
  const firstPollByDay = new Map<string, number>();
  for (const r of rows) {
    if (r.firstOpenAt)
      liftsOpened.set(r.day, (liftsOpened.get(r.day) ?? 0) + 1);
    const firstPoll = tahoeMinutes(r.firstPollAt);
    firstPollByDay.set(
      r.day,
      Math.min(firstPollByDay.get(r.day) ?? Infinity, firstPoll),
    );
    const planned = r.plannedOpen ? clockToMinutes(r.plannedOpen) : null;
    if (planned === null) continue;
    plannedByDay.set(r.day, [...(plannedByDay.get(r.day) ?? []), planned]);
  }
  const resortOpen = new Map<string, number>();
  for (const [day, times] of Array.from(plannedByDay)) {
    const usual = mode(times);
    if (usual !== null) resortOpen.set(day, usual);
  }
  const resortRan = new Set(
    Array.from(liftsOpened)
      .filter(([, n]) => n >= MIN_LIFTS_FOR_RESORT_DAY)
      .map(([day]) => day),
  );
  const resortOpenOn = (day: string) =>
    resortOpen.get(day) ?? DEFAULT_RESORT_OPEN;
  // Tracking started after the resort opened (e.g. the first day), so we didn't see the morning
  const morningMissed = (day: string, firstPollAt: string) =>
    tahoeMinutes(firstPollAt) > resortOpenOn(day);

  const byLift = new Map<number, LiftDay[]>();
  for (const r of rows) {
    const list = byLift.get(r.liftId) ?? [];
    list.push(r);
    byLift.set(r.liftId, list);
  }

  const lifts: LiftOpeningStats[] = [];
  for (const [liftId, days] of Array.from(byLift)) {
    const latest = days[days.length - 1];
    const vsPlanned: number[] = [];
    const vsResort: number[] = [];
    const openTimes: number[] = [];
    let daysTracked = 0;
    let daysOpened = 0;
    let onTimeDays = 0;
    const tracked: LiftOpeningDay[] = [];

    for (const d of days) {
      if (!resortRan.has(d.day)) continue; // resort closed (or a gap in polling)
      if (RUNNING_STATUSES.includes(d.firstStatus)) continue; // already open when tracking began
      if (morningMissed(d.day, d.firstPollAt)) continue;
      if (openingUnknown(d)) continue;
      if (d.day === todayKey && !d.firstOpenAt) continue;
      daysTracked++;
      const planned = d.plannedOpen ? clockToMinutes(d.plannedOpen) : null;
      const resort = resortOpen.get(d.day);
      const opened = d.firstOpenAt ? tahoeMinutes(d.firstOpenAt) : null;
      tracked.push({ day: d.day, planned, opened, resortOpen: resort ?? null });
      if (opened === null) continue;
      daysOpened++;

      openTimes.push(opened);
      if (planned !== null) {
        vsPlanned.push(opened - planned);
        if (opened - planned <= ON_TIME_MINUTES) onTimeDays++;
      }
      if (resort !== undefined) vsResort.push(opened - resort);
    }

    lifts.push({
      liftId,
      name: latest.liftName,
      area: latest.areaName ?? "Other",
      daysTracked,
      daysOpened,
      vsPlanned: median(vsPlanned),
      plannedDays: vsPlanned.length,
      onTimeDays,
      vsResort: median(vsResort),
      typicalOpen: median(openTimes),
      typicalPlanned: median(
        tracked.flatMap((t) => (t.planned !== null ? [t.planned] : [])),
      ),
      hasHours: days.some((d) => d.plannedOpen),
      days: tracked,
    });
  }

  // Earliest-opening lifts first; lifts that never opened go last
  lifts.sort((a, b) => {
    const av = a.typicalOpen ?? Infinity;
    const bv = b.typicalOpen ?? Infinity;
    return av - bv || a.name.localeCompare(b.name);
  });

  const allDays = Array.from(new Set(rows.map((r) => r.day))).sort();
  return {
    lifts,
    resortDays: Array.from(resortRan).filter(
      (day) =>
        day !== todayKey &&
        (firstPollByDay.get(day) ?? Infinity) <= resortOpenOn(day),
    ).length,
    usualResortOpen: mode(Array.from(resortOpen.values())),
    firstDay: allDays[0] ?? null,
  };
}
