import { describe, expect, it, vi } from "vitest";

import type { LiftStatus } from "./getStatus";
import { getPlannedHours, isWithinOperatingHours } from "./operatingHours";

function lift(
  saturday: { Open: string; Close: string },
  status = "open",
): Pick<LiftStatus, "Hours" | "StatusEnglish"> {
  const day = { Open: "9:00 AM", Close: "4:00 PM" };
  return {
    StatusEnglish: status,
    Hours: {
      Sunday: day,
      Monday: day,
      Tuesday: day,
      Wednesday: day,
      Thursday: day,
      Friday: day,
      Saturday: saturday,
    },
  };
}

// Saturday Jan 10 2026, Tahoe time (PST, UTC-8)
const at = (time: string) => new Date(`2026-01-10T${time}-08:00`);

describe("getPlannedHours", () => {
  it("uses the feed's hours for the Tahoe weekday", () => {
    const planned = getPlannedHours(
      at("12:00:00"),
      lift({ Open: "8:30 AM", Close: "3:30 PM" }),
    );
    expect(planned).toMatchObject({
      open: "8:30 AM",
      close: "3:30 PM",
      fromFeed: true,
    });
  });

  it("falls back to defaults when the hours are unusable", () => {
    for (const hours of [
      { Open: "", Close: "" },
      { Open: "Closed", Close: "Closed" },
      { Open: "4:00 PM", Close: "9:00 AM" },
    ]) {
      expect(getPlannedHours(at("12:00:00"), lift(hours))).toMatchObject({
        open: "8:45 AM",
        close: "4:00 PM",
        fromFeed: false,
      });
    }
  });
});

describe("isWithinOperatingHours", () => {
  const saturday = lift({ Open: "8:30 AM", Close: "3:30 PM" });

  it("counts from opening up to closing", () => {
    expect(isWithinOperatingHours(at("08:29:00"), saturday)).toBe(false);
    expect(isWithinOperatingHours(at("08:30:00"), saturday)).toBe(true);
    expect(isWithinOperatingHours(at("15:29:00"), saturday)).toBe(true);
    expect(isWithinOperatingHours(at("15:30:00"), saturday)).toBe(false);
  });

  it("is never within hours once closed for the season", () => {
    const closed = lift(
      { Open: "8:30 AM", Close: "3:30 PM" },
      "closed_for_season",
    );
    expect(isWithinOperatingHours(at("12:00:00"), closed)).toBe(false);
  });

  it("uses default hours, with a warning, when the feed has none", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const noHours = lift({ Open: "", Close: "" });
    expect(isWithinOperatingHours(at("08:44:00"), noHours)).toBe(false);
    expect(isWithinOperatingHours(at("08:45:00"), noHours)).toBe(true);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
