import { describe, expect, it } from "vitest";

import { openingTime } from "./liftFormat";

describe("openingTime", () => {
  it("shows the planned time when the lift opened on time", () => {
    expect(openingTime(542, 540)).toBe("9:00 AM"); // first seen 9:02
    expect(openingTime(549, 540)).toBe("9:00 AM");
  });

  it("rounds late openings to 5 minutes and marks them approximate", () => {
    expect(openingTime(554, 540)).toBe("~9:15 AM"); // 9:14
    expect(openingTime(632, 540)).toBe("~10:30 AM"); // 10:32
  });

  it("rounds when there are no posted hours", () => {
    expect(openingTime(543, null)).toBe("~9:05 AM");
  });
});
