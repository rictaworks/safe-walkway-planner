import { describe, expect, it } from "vitest";
import {
  isUnderProtection,
  protectionReach,
  requiredOverheadProtection,
  type ProtectiveDevice,
} from "../../src/core/protection";
import type { Overhead } from "../../src/core/types";
import { sampleCriteria, sampleSiteInput } from "../fixtures/sample-site";

function overheadWith(patch: Partial<Overhead>): Overhead {
  return { ...sampleSiteInput().overhead, ...patch };
}

describe("protectionReach (instructions.md 6.5)", () => {
  it("computes the angular reach from the work height and the fall angle", () => {
    // 20 m at 75 degrees: 20 / tan(75 degrees) is about 5.36 m, the example in 6.5.
    expect(protectionReach(20, sampleCriteria())).toBeCloseTo(5.359, 3);
  });

  it("uses the horizontal minimum when the angular reach is smaller", () => {
    expect(protectionReach(10, sampleCriteria())).toBe(5);
  });

  it("grows with the work height above the minimum", () => {
    expect(protectionReach(40, sampleCriteria())).toBeCloseTo(10.718, 2);
  });

  it("refuses a fall angle outside 0 and 90 degrees instead of guessing", () => {
    expect(() => protectionReach(20, { ...sampleCriteria(), protectionAngleDeg: 90 })).toThrow(
      RangeError,
    );
    expect(() => protectionReach(20, { ...sampleCriteria(), protectionAngleDeg: 0 })).toThrow(
      RangeError,
    );
  });
});

describe("requiredOverheadProtection (instructions.md 6.6)", () => {
  it("requires no shelf just below the one-tier height", () => {
    const result = requiredOverheadProtection(overheadWith({ workHeightMax: 9.9 }), sampleCriteria());
    expect(result.shelfTiers).toBe(0);
  });

  it("requires one shelf tier at exactly 10 m", () => {
    const result = requiredOverheadProtection(overheadWith({ workHeightMax: 10 }), sampleCriteria());
    expect(result.shelfTiers).toBe(1);
  });

  it("requires two shelf tiers at 20 m", () => {
    const result = requiredOverheadProtection(overheadWith({ workHeightMax: 20 }), sampleCriteria());
    expect(result.shelfTiers).toBe(2);
  });

  it("requires a net cover when no shelf is needed but the facade has deteriorated", () => {
    const result = requiredOverheadProtection(
      overheadWith({ workHeightMax: 9.9, facadeDeteriorated: true }),
      sampleCriteria(),
    );
    expect(result).toMatchObject({ shelfTiers: 0, netCoverRequired: true });
  });

  it("requires a net cover when a scaffold stands above the walkway and no shelf is needed", () => {
    const result = requiredOverheadProtection(
      overheadWith({ workHeightMax: 9.9, facadeDeteriorated: false, scaffoldHeadroom: 2.5 }),
      sampleCriteria(),
    );
    expect(result).toMatchObject({ shelfTiers: 0, netCoverRequired: true });
  });

  it("does not require a net cover once shelves are required", () => {
    const result = requiredOverheadProtection(
      overheadWith({ workHeightMax: 15, facadeDeteriorated: true }),
      sampleCriteria(),
    );
    expect(result).toMatchObject({ shelfTiers: 1, netCoverRequired: false });
  });

  it("reports LOWEST_SHELF_TOO_LOW when the lowest entered tier is more than 10 m below the top", () => {
    const result = requiredOverheadProtection(
      overheadWith({ workHeightMax: 20, tiers: [{ height: 9.9, reachY: 3 }] }),
      sampleCriteria(),
    );
    expect(result.defects).toContainEqual({ code: "LOWEST_SHELF_TOO_LOW", subject: null });
  });

  it("accepts a lowest tier exactly 10 m below the top", () => {
    const result = requiredOverheadProtection(
      overheadWith({ workHeightMax: 20, tiers: [{ height: 10, reachY: 3 }] }),
      sampleCriteria(),
    );
    expect(result.defects.map((defect) => defect.code)).not.toContain("LOWEST_SHELF_TOO_LOW");
  });

  it("does not check the lowest shelf when no shelf is required", () => {
    const result = requiredOverheadProtection(
      overheadWith({ workHeightMax: 9.9, tiers: [{ height: 4, reachY: 1 }] }),
      sampleCriteria(),
    );
    expect(result.defects.map((defect) => defect.code)).not.toContain("LOWEST_SHELF_TOO_LOW");
  });

  it("reports HEADROOM_INSUFFICIENT for an entered shelf below the minimum headroom", () => {
    const result = requiredOverheadProtection(
      overheadWith({ workHeightMax: 9.9, tiers: [{ height: 1.9, reachY: 1 }] }),
      sampleCriteria(),
    );
    expect(result.defects).toContainEqual({ code: "HEADROOM_INSUFFICIENT", subject: "shelf" });
  });

  it("reports HEADROOM_INSUFFICIENT for a roof or a scaffold below the minimum headroom", () => {
    const roof = requiredOverheadProtection(
      overheadWith({ workHeightMax: 9.9, coveredWalkway: true, roofHeadroom: 2.0 }),
      sampleCriteria(),
    );
    const scaffold = requiredOverheadProtection(
      overheadWith({ workHeightMax: 9.9, scaffoldHeadroom: 2.0 }),
      sampleCriteria(),
    );
    expect(roof.defects).toContainEqual({ code: "HEADROOM_INSUFFICIENT", subject: "roof" });
    expect(scaffold.defects).toContainEqual({ code: "HEADROOM_INSUFFICIENT", subject: "scaffold" });
  });

  it("accepts a headroom of exactly the minimum", () => {
    const result = requiredOverheadProtection(
      overheadWith({ workHeightMax: 9.9, scaffoldHeadroom: 2.1 }),
      sampleCriteria(),
    );
    expect(result.defects).toEqual([]);
  });
});

describe("isUnderProtection (instructions.md 6.7)", () => {
  const segmentLength = 40;
  const requiredHeadroom = 2.1;
  const inReach = { walkwayY1: 1.4, walkwayY2: 2.4 };

  function check(
    devices: ProtectiveDevice[],
    options: {
      walkway?: { walkwayY1: number; walkwayY2: number };
      reach?: number;
      shelfTiers?: 0 | 1 | 2;
      netCoverRequired?: boolean;
    } = {},
  ) {
    return isUnderProtection({
      ...(options.walkway ?? inReach),
      segmentLength,
      devices,
      protectionReach: options.reach ?? 5.36,
      requiredHeadroom,
      requirement: {
        shelfTiers: options.shelfTiers ?? 1,
        netCoverRequired: options.netCoverRequired ?? false,
      },
    });
  }

  it("returns no range when the walkway lies entirely beyond the protection reach", () => {
    expect(check([], { walkway: { walkwayY1: 6, walkwayY2: 7 } })).toEqual([]);
  });

  it("reports the whole segment when nothing protects a walkway within the reach", () => {
    expect(check([])).toEqual([{ s1: 0, s2: 40 }]);
  });

  it("accepts a shelf tier that reaches the outer edge of the protected part", () => {
    expect(check([{ kind: "shelf", s1: 0, s2: 40, tierCount: 1, reachY: 3.0 }])).toEqual([]);
  });

  it("rejects a shelf that stops short of the outer edge of the protected part", () => {
    expect(check([{ kind: "shelf", s1: 0, s2: 40, tierCount: 1, reachY: 2.0 }])).toEqual([
      { s1: 0, s2: 40 },
    ]);
  });

  it("rejects a shelf with fewer tiers than the requirement", () => {
    expect(
      check([{ kind: "shelf", s1: 0, s2: 40, tierCount: 1, reachY: 3.0 }], { shelfTiers: 2 }),
    ).toEqual([{ s1: 0, s2: 40 }]);
  });

  it("reports only the part of the segment that no device covers", () => {
    expect(check([{ kind: "shelf", s1: 0, s2: 25, tierCount: 1, reachY: 3.0 }])).toEqual([
      { s1: 25, s2: 40 },
    ]);
  });

  it("accepts a covered walkway roof only when its headroom meets the minimum", () => {
    expect(check([{ kind: "roof", s1: 0, s2: 40, headroom: 2.5 }], { shelfTiers: 0 })).toEqual([]);
    expect(check([{ kind: "roof", s1: 0, s2: 40, headroom: 2.0 }], { shelfTiers: 0 })).toEqual([
      { s1: 0, s2: 40 },
    ]);
  });

  it("accepts a net cover only when the requirement is a net cover", () => {
    const net: ProtectiveDevice[] = [{ kind: "net", s1: 0, s2: 40 }];
    expect(check(net, { shelfTiers: 0, netCoverRequired: true })).toEqual([]);
    expect(check(net, { shelfTiers: 0, netCoverRequired: false })).toEqual([{ s1: 0, s2: 40 }]);
  });
});
