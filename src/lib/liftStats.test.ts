import { describe, expect, it } from "vitest";

import type { LiftDay } from "@/db/query";
import { computeLiftStats, median } from "./liftStats";
import { afterResort, lateness } from "./liftFormat";

// 9:05 AM Pacific (PST) on a December day, as the ISO string the query returns
const at = (day: string, time: string) =>
  new Date(`${day}T${time}:00-08:00`).toISOString();

function liftDay(
  liftId: number,
  day: string,
  firstOpen: string | null,
  plannedOpen: string | null = "9:00 AM",
): LiftDay {
  return {
    liftId,
    liftName: `Lift ${liftId}`,
    areaName: "Peak",
    day,
    plannedOpen,
    firstStatus: "scheduled",
    firstOpenAt: firstOpen ? at(day, firstOpen) : null,
    firstPollAt: at(day, "00:03"),
    // Polled every 5 minutes, so the last check before opening was 5 minutes earlier
    pollBeforeOpenAt: firstOpen
      ? new Date(
          new Date(at(day, firstOpen)).getTime() - 5 * 60_000,
        ).toISOString()
      : null,
  };
}

describe("median", () => {
  it("handles odd, even and empty lists", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(3); // 2.5 rounds up
    expect(median([])).toBeNull();
  });
});

describe("computeLiftStats", () => {
  const rows = [
    liftDay(1, "2026-12-10", "09:05"),
    liftDay(1, "2026-12-11", "09:45"),
    liftDay(1, "2026-12-12", null),
    liftDay(2, "2026-12-10", "09:00"),
    liftDay(2, "2026-12-11", "09:00"),
    liftDay(2, "2026-12-12", "09:00"),
    liftDay(3, "2026-12-10", "09:00"),
    liftDay(3, "2026-12-11", "09:00"),
    liftDay(3, "2026-12-12", "09:00"),
    liftDay(4, "2026-12-10", "09:00"),
    liftDay(4, "2026-12-11", "09:00"),
    liftDay(4, "2026-12-12", "09:00"),
  ];
  const summary = computeLiftStats(rows, "2026-12-20");
  const lift1 = summary.lifts.find((l) => l.liftId === 1)!;

  it("counts days the resort ran and days each lift opened", () => {
    expect(summary.resortDays).toBe(3);
    expect(lift1.daysTracked).toBe(3);
    expect(lift1.daysOpened).toBe(2);
  });

  it("compares the first open with the planned opening", () => {
    expect(lift1.plannedDays).toBe(2);
    expect(lift1.onTimeDays).toBe(1); // 9:05 is within 10 minutes, 9:45 isn't
    expect(lift1.vsPlanned).toBe(25); // median of 5 and 45
  });

  it("uses the planned opening most lifts share as the resort's", () => {
    expect(summary.usualResortOpen).toBe(9 * 60);
  });

  it("skips today for a lift that hasn't opened yet", () => {
    const today = computeLiftStats(
      [
        ...rows,
        liftDay(1, "2026-12-20", null),
        liftDay(2, "2026-12-20", "09:00"),
        liftDay(3, "2026-12-20", "09:00"),
        liftDay(4, "2026-12-20", "09:00"),
      ],
      "2026-12-20",
    );
    expect(today.lifts.find((l) => l.liftId === 1)!.daysTracked).toBe(3);
  });
});

describe("lift wording", () => {
  it("describes lateness", () => {
    expect(lateness(5).text).toBe("On time");
    expect(lateness(25)).toEqual({ text: "25 min late", tone: "warning" });
    expect(lateness(75)).toEqual({
      text: "1 hr 15 min late",
      tone: "critical",
    });
    expect(lateness(-20).text).toBe("20 min early");
  });

  it("compares with the resort, long and short", () => {
    expect(afterResort(42)).toBe("42 min after the resort");
    expect(afterResort(42, { short: true })).toBe("42 min after");
    expect(afterResort(-3, { short: true })).toBe("Same time");
  });
});

describe("days where tracking started mid-day", () => {
  it("are skipped for every lift", () => {
    const rows = [
      liftDay(1, "2026-12-13", null),
      liftDay(2, "2026-12-13", "09:00"),
      liftDay(1, "2026-12-14", null),
      liftDay(2, "2026-12-14", "09:00"),
      liftDay(3, "2026-12-13", "09:00"),
      liftDay(3, "2026-12-14", "09:00"),
      liftDay(4, "2026-12-13", "09:00"),
      liftDay(4, "2026-12-14", "09:00"),
    ].map((r) =>
      r.day === "2026-12-13" ? { ...r, firstPollAt: at(r.day, "13:47") } : r,
    );
    const lift1 = computeLiftStats(rows, "2026-12-20").lifts.find(
      (l) => l.liftId === 1,
    )!;
    expect(lift1.daysTracked).toBe(1);
  });
});

describe("resort days and polling gaps", () => {
  const openDay = (day: string) => [
    liftDay(1, day, "09:05"),
    liftDay(2, day, "09:00"),
    liftDay(3, day, "09:00"),
  ];

  it("don't count a day only one or two lifts ran (like a summer Tram day)", () => {
    const summary = computeLiftStats(
      [
        ...openDay("2026-12-10"),
        liftDay(1, "2027-07-04", null),
        liftDay(2, "2027-07-04", "10:00"),
        liftDay(3, "2027-07-04", null),
      ],
      "2027-07-10",
    );
    expect(summary.resortDays).toBe(1);
    expect(summary.lifts.find((l) => l.liftId === 1)!.daysTracked).toBe(1);
  });

  it("skip a lift's day when polling was down right before it opened", () => {
    const gap = {
      ...liftDay(1, "2026-12-11", "11:00"),
      pollBeforeOpenAt: at("2026-12-11", "08:30"),
    };
    const summary = computeLiftStats(
      [...openDay("2026-12-10"), gap, ...openDay("2026-12-11").slice(1)],
      "2026-12-20",
    );
    const lift1 = summary.lifts.find((l) => l.liftId === 1)!;
    expect(lift1.daysTracked).toBe(1);
    expect(lift1.onTimeDays).toBe(1);
  });

  it("don't count the footnote's days where tracking started mid-day", () => {
    const summary = computeLiftStats(
      [
        ...openDay("2026-12-13").map((r) => ({
          ...r,
          firstPollAt: at(r.day, "13:47"),
        })),
        ...openDay("2026-12-14"),
      ],
      "2026-12-20",
    );
    expect(summary.resortDays).toBe(1);
  });
});
