import { describe, expect, it } from "vitest";

import {
  clockToMinutes,
  minutesToClock,
  percent,
  seasonStart,
  seasonStartYear,
  tahoeDayKey,
  tahoeMinutes,
} from "./tahoeTime";

describe("clockToMinutes", () => {
  it("parses feed times", () => {
    expect(clockToMinutes("8:45 AM")).toBe(8 * 60 + 45);
    expect(clockToMinutes("12:00 PM")).toBe(12 * 60);
    expect(clockToMinutes("12:30 AM")).toBe(30);
    expect(clockToMinutes(" 4:00 pm ")).toBe(16 * 60);
  });

  it("returns null for anything else", () => {
    expect(clockToMinutes("")).toBeNull();
    expect(clockToMinutes("Closed")).toBeNull();
    expect(clockToMinutes("16:00")).toBeNull();
  });
});

describe("Tahoe time", () => {
  it("uses Pacific time, across daylight saving", () => {
    // 9:05 AM PST
    expect(tahoeMinutes("2026-01-10T17:05:00Z")).toBe(9 * 60 + 5);
    // 9:05 AM PDT
    expect(tahoeMinutes("2026-04-10T16:05:00Z")).toBe(9 * 60 + 5);
  });

  it("puts late evening on the Tahoe day, not the UTC day", () => {
    // 11 PM Jan 10 in Tahoe is already Jan 11 in UTC
    expect(tahoeDayKey("2026-01-11T07:00:00Z")).toBe("2026-01-10");
  });
});

describe("seasons", () => {
  it("starts on Nov 1 Tahoe time", () => {
    expect(seasonStartYear(new Date("2026-11-01T08:00:00Z"))).toBe(2026);
    expect(seasonStartYear(new Date("2026-10-31T20:00:00Z"))).toBe(2025);
    expect(seasonStartYear(new Date("2027-03-01T20:00:00Z"))).toBe(2026);
    expect(seasonStart(new Date("2027-03-01T20:00:00Z")).toISOString()).toBe(
      "2026-11-01T07:00:00.000Z",
    );
  });
});

describe("minutesToClock", () => {
  it("formats minutes after midnight", () => {
    expect(minutesToClock(9 * 60 + 5)).toBe("9:05 AM");
    expect(minutesToClock(12 * 60)).toBe("12:00 PM");
    expect(minutesToClock(0)).toBe("12:00 AM");
    expect(minutesToClock(16 * 60 + 30)).toBe("4:30 PM");
  });
});

describe("percent", () => {
  it("only shows 100% and 0% when they're exact", () => {
    expect(percent(199, 200)).toBe(99);
    expect(percent(200, 200)).toBe(100);
    expect(percent(1, 300)).toBe(1);
    expect(percent(0, 300)).toBe(0);
    expect(percent(2, 3)).toBe(67);
    expect(percent(1, 0)).toBeNull();
  });
});
