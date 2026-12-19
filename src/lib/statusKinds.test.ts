import { describe, expect, it } from "vitest";

import { liftStatusLabel, prettyStatus, statusKind } from "./statusKinds";

describe("statusKind", () => {
  it("sorts feed statuses into kinds", () => {
    expect(statusKind("open")).toBe("open");
    expect(statusKind("Open")).toBe("open");
    expect(statusKind("no_offload_at_kt22")).toBe("open");
    expect(statusKind("scheduled")).toBe("scheduled");
    expect(statusKind("wind_hold")).toBe("hold");
    expect(statusKind("windy_conditions")).toBe("closed");
    expect(statusKind(null)).toBe("closed");
  });
});

describe("prettyStatus", () => {
  it("turns slugs into words", () => {
    expect(prettyStatus("wind_hold")).toBe("Wind hold");
    expect(prettyStatus("Open")).toBe("Open");
    expect(prettyStatus("no_offload_at_kt22")).toBe("No offload at KT-22");
  });
});

describe("liftStatusLabel", () => {
  const poll = (status: string, within_hours: boolean, time: string) => ({
    status,
    within_hours,
    planned_open: "9:00 AM",
    created_at: `2026-12-18T${time}:00-08:00`,
  });

  it("says when a scheduled lift opens", () => {
    expect(liftStatusLabel(poll("scheduled", false, "07:30"))).toBe(
      "Opens 9:00 AM",
    );
    expect(liftStatusLabel(poll("scheduled", false, "22:49"))).toBe(
      "Scheduled to open",
    );
    expect(liftStatusLabel(poll("scheduled", true, "09:05"))).toBe(
      "Not open yet",
    );
  });

  it("leaves other statuses as they are", () => {
    expect(liftStatusLabel(poll("wind_hold", true, "10:00"))).toBe("Wind hold");
  });
});
