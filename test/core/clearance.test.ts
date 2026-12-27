import { describe, expect, it } from "vitest";
import { requiredClearance } from "../../src/core/clearance";
import { sampleCriteria } from "../fixtures/sample-site";

describe("requiredClearance (instructions.md 6.2)", () => {
  it("uses the minimum for pedestrians who are not expected to be accessible users", () => {
    const result = requiredClearance(
      { busy: false, accessibleExpected: false, accessibleReason: "reason" },
      sampleCriteria(),
    );
    expect(result.width).toBe(0.75);
  });

  it("uses the principle minimum when accessible users are expected (default)", () => {
    const result = requiredClearance(
      { busy: false, accessibleExpected: true, accessibleReason: "" },
      sampleCriteria(),
    );
    expect(result.width).toBe(0.9);
  });

  it("uses the busy-place minimum when the place is busy and accessible use is not expected", () => {
    const result = requiredClearance(
      { busy: true, accessibleExpected: false, accessibleReason: "reason" },
      sampleCriteria(),
    );
    expect(result.width).toBe(1.5);
  });

  it("takes the largest candidate: 1.50 m when busy and accessible use is expected", () => {
    const result = requiredClearance(
      { busy: true, accessibleExpected: true, accessibleReason: "" },
      sampleCriteria(),
    );
    expect(result.width).toBe(1.5);
  });

  it("returns the minimum effective headroom from the criteria set", () => {
    const result = requiredClearance(
      { busy: false, accessibleExpected: true, accessibleReason: "" },
      sampleCriteria(),
    );
    expect(result.headroom).toBe(2.1);
  });

  it("reads every value from the criteria set and does not hard-code them", () => {
    const result = requiredClearance(
      { busy: true, accessibleExpected: true, accessibleReason: "" },
      { ...sampleCriteria(), minWidthBusy: 1.8, minHeadroom: 2.2 },
    );
    expect(result).toEqual({ width: 1.8, headroom: 2.2 });
  });
});
