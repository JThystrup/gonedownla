import { describe, expect, it } from "vitest";

import {
  findGondola,
  getAllLifts,
  type LiftStatus,
  type ResponseData,
} from "./getStatus";

const lift = (Id: number) => ({ Id, StatusEnglish: "open" }) as LiftStatus;

const feed: ResponseData = {
  MountainAreas: [
    { Id: 209, Name: "Base", Lifts: [lift(849), lift(991)] },
    { Id: 300, Name: "KT Peak", Lifts: [lift(1)] },
    { Id: 301, Name: "No lifts listed" },
  ],
};

describe("getAllLifts", () => {
  it("lists every lift with its area, skipping areas without lifts", () => {
    expect(
      getAllLifts(feed).map(({ area, lift }) => [area.Name, lift.Id]),
    ).toEqual([
      ["Base", 849],
      ["Base", 991],
      ["KT Peak", 1],
    ]);
  });
});

describe("findGondola", () => {
  it("finds Base to Base in its area", () => {
    expect(findGondola(feed)?.Id).toBe(849);
  });

  it("returns undefined when the gondola is missing", () => {
    const without = {
      MountainAreas: [{ Id: 209, Lifts: [lift(991)] }],
    };
    expect(findGondola(without)).toBeUndefined();
  });

  it("throws when its mountain area is missing", () => {
    expect(() => findGondola({ MountainAreas: [] })).toThrow();
  });
});
