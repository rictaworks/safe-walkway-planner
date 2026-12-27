import { describe, expect, it } from "vitest";
import { computeSidewalkGaps } from "../../src/core/gaps";
import type { Occupancy, Segment } from "../../src/core/types";
import { sampleSiteInput } from "../fixtures/sample-site";

const plainSegment: Segment = {
  length: 10,
  sidewalkWidth: 2.4,
  curbStep: false,
  carriagewayWidth: 7,
  parkingWidth: 0,
  outsideWidth: 2.4,
};

function occupancy(
  id: string,
  kind: Occupancy["kind"],
  s1: number,
  s2: number,
  y1: number,
  y2: number,
): Occupancy {
  return { id, kind, s1, s2, y1, y2 };
}

describe("computeSidewalkGaps (instructions.md 6.3)", () => {
  it("returns one sub-interval with the whole sidewalk free when nothing is placed", () => {
    expect(computeSidewalkGaps(plainSegment, [])).toEqual([
      { index: 0, s1: 0, s2: 10, gaps: [{ ya: 0, yb: 2.4, width: 2.4 }] },
    ]);
  });

  it("splits the segment at every occupancy boundary, in ascending order", () => {
    const { segment, occupancies } = sampleSiteInput();
    const bounds = computeSidewalkGaps(segment, occupancies).map((sub) => [sub.s1, sub.s2]);
    expect(bounds).toEqual([
      [0, 10],
      [10, 30],
      [30, 34],
      [34, 35],
      [35, 40],
    ]);
  });

  it("finds the sample site's narrowest gap, 0.4 m between 34 m and 35 m", () => {
    const { segment, occupancies } = sampleSiteInput();
    const sub = computeSidewalkGaps(segment, occupancies).find((item) => item.s1 === 34);
    expect(sub?.gaps).toHaveLength(1);
    expect(sub?.gaps[0]?.ya).toBe(1.4);
    expect(sub?.gaps[0]?.yb).toBe(1.8);
    expect(sub?.gaps[0]?.width).toBeCloseTo(0.4, 6);
  });

  it("removes the block row from the free space between 10 m and 30 m", () => {
    const { segment, occupancies } = sampleSiteInput();
    const sub = computeSidewalkGaps(segment, occupancies).find((item) => item.s1 === 10);
    expect(sub?.gaps).toEqual([{ ya: 1.7, yb: 2.4, width: 0.7 }]);
  });

  it("keeps a sub-interval that has no gap, as an empty list", () => {
    const segment = { ...plainSegment, length: 6 };
    const result = computeSidewalkGaps(segment, [occupancy("full", "hoarding", 2, 4, 0, 2.4)]);
    expect(result.map((sub) => [sub.s1, sub.s2, sub.gaps])).toEqual([
      [0, 2, [{ ya: 0, yb: 2.4, width: 2.4 }]],
      [2, 4, []],
      [4, 6, [{ ya: 0, yb: 2.4, width: 2.4 }]],
    ]);
  });

  it("does not report a gap no wider than the 0.001 m tolerance", () => {
    const result = computeSidewalkGaps(plainSegment, [
      occupancy("left", "hoarding", 0, 10, 0, 1.0),
      occupancy("right", "block", 0, 10, 1.0005, 2.4),
    ]);
    expect(result[0]?.gaps).toEqual([]);
  });

  it("clips a carriageway fence to the sidewalk width when it computes gaps", () => {
    const result = computeSidewalkGaps(plainSegment, [
      occupancy("fence", "carriageway_fence", 0, 10, 1.0, 3.0),
    ]);
    expect(result[0]?.gaps).toEqual([{ ya: 0, yb: 1.0, width: 1.0 }]);
  });

  it("gives the same gaps whatever the order of the occupancies", () => {
    const { segment, occupancies } = sampleSiteInput();
    const forward = computeSidewalkGaps(segment, occupancies);
    const reversed = computeSidewalkGaps(segment, [...occupancies].reverse());
    expect(reversed).toEqual(forward);
  });
});
