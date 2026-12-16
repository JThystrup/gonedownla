import { describe, expect, it } from "vitest";

import { prettyStatus, statusKind } from "./statusKinds";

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
