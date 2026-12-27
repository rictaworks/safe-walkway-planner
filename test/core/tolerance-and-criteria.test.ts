import { describe, expect, it } from "vitest";
import { atLeast, atMost, isAbove, isBelow } from "../../src/core/tolerance";
import { sampleCriteria } from "../fixtures/sample-site";

describe("length comparison with 0.001 m tolerance (instructions.md 6)", () => {
  it("accepts a value within 0.001 m under the bound", () => {
    expect(atLeast(0.9995, 1)).toBe(true);
    expect(atLeast(0.998, 1)).toBe(false);
  });

  it("accepts a value within 0.001 m over the bound", () => {
    expect(atMost(1.0005, 1)).toBe(true);
    expect(atMost(1.002, 1)).toBe(false);
  });

  it("treats a difference inside the tolerance as equal, not as less or greater", () => {
    expect(isBelow(1, 1.0005)).toBe(false);
    expect(isBelow(1, 1.002)).toBe(true);
    expect(isAbove(1.0005, 1)).toBe(false);
    expect(isAbove(1.002, 1)).toBe(true);
  });

  it("never accepts NaN, so a non-number cannot pass a range check", () => {
    expect(atLeast(Number.NaN, 0)).toBe(false);
    expect(atMost(Number.NaN, 0)).toBe(false);
  });
});

describe("sample criteria set (instructions.md 1.3 and 11.2)", () => {
  it("uses the initial values from the 1.3 table", () => {
    expect(sampleCriteria()).toMatchObject({
      minWidthNotAccessible: 0.75,
      minWidthAccessible: 0.9,
      minWidthBusy: 1.5,
      minHeadroom: 2.1,
      protectionDistanceMin: 5,
      protectionAngleDeg: 75,
      shelfOneTierHeight: 10,
      shelfTwoTierHeight: 20,
      lowestShelfMaxGap: 10,
    });
  });

  it("fills the settings left to the adopter with the fictional sample values of 11.2", () => {
    expect(sampleCriteria()).toMatchObject({
      minVehicleLaneWidth: 3,
      maxCrossingDistance: 50,
      signAdvanceDistance: 10,
      widthTolerance: 0.1,
      inspectionDeadlineJst: "08:00",
    });
  });
});
