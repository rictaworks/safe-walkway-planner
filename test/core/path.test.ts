import { describe, expect, it } from "vitest";
import { computeSidewalkGaps, type SubIntervalGaps } from "../../src/core/gaps";
import { widestSidewalkPath } from "../../src/core/path";
import { sampleSiteInput } from "../fixtures/sample-site";

function layer(index: number, s1: number, s2: number, bands: [number, number][]): SubIntervalGaps {
  return {
    index,
    s1,
    s2,
    gaps: bands.map(([ya, yb]) => ({ ya, yb, width: yb - ya })),
  };
}

describe("widestSidewalkPath (instructions.md 6.4)", () => {
  it("finds the sample site's bottleneck of 0.4 m at 34 m", () => {
    const { segment, occupancies } = sampleSiteInput();
    const result = widestSidewalkPath(computeSidewalkGaps(segment, occupancies));
    expect(result.status).toBe("found");
    if (result.status !== "found") {
      return;
    }
    expect(result.bottleneckWidth).toBeCloseTo(0.4, 6);
    expect(result.bottleneckS).toBe(34);
    expect(result.bands).toHaveLength(5);
  });

  it("is blocked when a sub-interval has no gap at all", () => {
    const result = widestSidewalkPath([
      layer(0, 0, 10, [[0, 2]]),
      layer(1, 10, 20, []),
    ]);
    expect(result).toEqual({ status: "blocked" });
  });

  it("is blocked when adjacent sub-intervals have no overlapping gap", () => {
    const result = widestSidewalkPath([
      layer(0, 0, 10, [[0, 1]]),
      layer(1, 10, 20, [[1.5, 2.5]]),
    ]);
    expect(result).toEqual({ status: "blocked" });
  });

  it("is blocked when there are no sub-intervals", () => {
    expect(widestSidewalkPath([])).toEqual({ status: "blocked" });
  });

  it("chooses the path whose narrowest point is wider", () => {
    const result = widestSidewalkPath([
      layer(0, 0, 10, [[0, 1.0], [1.2, 2.2]]),
      layer(1, 10, 20, [[0.2, 2.2]]),
    ]);
    expect(result.status).toBe("found");
    if (result.status !== "found") {
      return;
    }
    expect(result.bands[0]?.ya).toBe(1.2);
    expect(result.bottleneckWidth).toBeCloseTo(1.0, 6);
  });

  it("breaks a width tie by the smaller total change in y", () => {
    const result = widestSidewalkPath([
      layer(0, 0, 10, [[0, 2]]),
      layer(1, 10, 20, [[0.4, 1.4], [0.7, 1.7]]),
    ]);
    expect(result.status).toBe("found");
    if (result.status !== "found") {
      return;
    }
    // Centre of the first band is 1.0. The 0.4-1.4 band has centre 0.9 (change 0.1),
    // the 0.7-1.7 band has centre 1.2 (change 0.2), so the first one is chosen.
    expect(result.bands[1]?.ya).toBe(0.4);
  });

  it("breaks a tie in width and in y change by choosing the band farther from the building", () => {
    const result = widestSidewalkPath([
      layer(0, 0, 10, [[0, 2]]),
      layer(1, 10, 20, [[0, 1], [1, 2]]),
    ]);
    expect(result.status).toBe("found");
    if (result.status !== "found") {
      return;
    }
    expect(result.bands[1]?.ya).toBe(1);
  });

  it("reports the position of the bottleneck at the boundary where it occurs", () => {
    const result = widestSidewalkPath([
      layer(0, 0, 10, [[0, 2.0]]),
      layer(1, 10, 20, [[0, 0.5]]),
    ]);
    expect(result.status).toBe("found");
    if (result.status !== "found") {
      return;
    }
    expect(result.bottleneckWidth).toBeCloseTo(0.5, 6);
    expect(result.bottleneckS).toBe(10);
  });
});
