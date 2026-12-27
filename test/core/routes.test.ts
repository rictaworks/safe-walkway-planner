import { describe, expect, it } from "vitest";
import {
  evaluateRouteA,
  evaluateRouteB,
  evaluateRouteD,
  recommendRoute,
  type PlannedMeasure,
  type RouteBContext,
  type RouteContext,
  type RouteEvaluation,
  type RouteName,
  type RouteVerdict,
} from "../../src/core/routes";
import type { SiteInput } from "../../src/core/types";
import { sampleCriteria, sampleSiteInput } from "../fixtures/sample-site";

/** A straight 10 m sidewalk of 2.4 m with nothing on it, for a pedestrian who is not busy. */
function plainInput(): SiteInput {
  return {
    segment: {
      length: 10,
      sidewalkWidth: 2.4,
      curbStep: false,
      carriagewayWidth: 7,
      parkingWidth: 0,
      outsideWidth: 2.4,
    },
    occupancies: [],
    overhead: {
      workHeightMax: 5,
      facadeDeteriorated: false,
      scaffoldHeadroom: null,
      coveredWalkway: false,
      roofHeadroom: null,
      tiers: [],
    },
    pedestrian: {
      busy: false,
      accessibleExpected: false,
      accessibleReason: "No accessible users are expected at this site",
    },
    detour: null,
  };
}

/** The plain site under a covered walkway whose roof clears the minimum headroom (6.7). */
function coveredPlainInput(): SiteInput {
  const input = plainInput();
  return {
    ...input,
    overhead: { ...input.overhead, coveredWalkway: true, roofHeadroom: 3 },
  };
}

function contextOf(input: SiteInput, planned: PlannedMeasure[] = []): RouteContext {
  return { input, criteria: sampleCriteria(), planned };
}

function routeBOf(context: RouteContext, temporaryWalkwayWidth: number): RouteBContext {
  return { ...context, temporaryWalkwayWidth };
}

/** Every measure the sample route B needs, planned in full. */
const sampleRouteBMeasures: PlannedMeasure[] = [
  { kind: "vehicle_side_fence", s1: 0, s2: 40 },
  { kind: "parking_prohibited", s1: 0, s2: 40 },
  { kind: "curb_slope", s1: 0, s2: 40 },
  { kind: "overhead_protection", s1: 0, s2: 40 },
  { kind: "walkway_entry", s1: 0, s2: 40 },
];

function evaluation(route: RouteName, verdict: RouteVerdict): RouteEvaluation {
  return {
    route,
    verdict,
    failCode: verdict === "fail" ? "A_BLOCKED" : null,
    shortfall: null,
    walkway: [],
    requiredMeasures: [],
    extraWalkDistance: null,
  };
}

describe("evaluateRouteA (instructions.md 6.8)", () => {
  it("fails as blocked when an occupancy closes the whole sidewalk", () => {
    const input = plainInput();
    const closed = {
      ...input,
      occupancies: [{ id: "wall", kind: "hoarding" as const, s1: 0, s2: 10, y1: 0, y2: 2.4 }],
    };
    expect(evaluateRouteA(contextOf(closed))).toMatchObject({
      route: "A",
      verdict: "fail",
      failCode: "A_BLOCKED",
    });
  });

  it("fails the sample site as too narrow, with the shortfall and where it occurs", () => {
    const result = evaluateRouteA(contextOf(sampleSiteInput()));
    expect(result.verdict).toBe("fail");
    expect(result.failCode).toBe("A_TOO_NARROW");
    expect(result.shortfall?.requiredWidth).toBe(1.5);
    expect(result.shortfall?.actualWidth).toBeCloseTo(0.4, 6);
    expect(result.shortfall?.s).toBe(34);
  });

  it("is pending when the work area has no separation panel yet", () => {
    const withHoarding = {
      ...coveredPlainInput(),
      occupancies: [{ id: "hoarding", kind: "hoarding" as const, s1: 0, s2: 10, y1: 0, y2: 1.4 }],
    };
    const result = evaluateRouteA(contextOf(withHoarding));
    expect(result.verdict).toBe("pending");
    expect(result.requiredMeasures).toEqual([
      { kind: "panel_separation", s1: 0, s2: 10, planned: false },
    ]);
  });

  it("passes when the separation panel is planned along the work area", () => {
    const withHoarding = {
      ...coveredPlainInput(),
      occupancies: [{ id: "hoarding", kind: "hoarding" as const, s1: 0, s2: 10, y1: 0, y2: 1.4 }],
    };
    const result = evaluateRouteA(
      contextOf(withHoarding, [{ kind: "panel_separation", s1: 0, s2: 10 }]),
    );
    expect(result.verdict).toBe("pass");
    expect(result.failCode).toBeNull();
  });

  it("places the walkway against the curb, as far from the building as the width allows", () => {
    // Required width for a pedestrian who is not busy and not accessible: 0.75 m.
    const result = evaluateRouteA(contextOf(plainInput()));
    expect(result.walkway).toHaveLength(2);
    expect(result.walkway[0]?.s).toBe(0);
    expect(result.walkway[0]?.ya).toBeCloseTo(1.65, 6);
    expect(result.walkway[0]?.yb).toBeCloseTo(2.4, 6);
    expect(result.walkway[1]?.s).toBe(10);
  });

  it("shifts the walkway only inside the overlap with the next free band", () => {
    // The curb-side fixed obstacle narrows the free band from s = 10 m to 1.9 m.
    const base = plainInput();
    const input: SiteInput = {
      ...base,
      segment: { ...base.segment, length: 20 },
      occupancies: [
        { id: "hoarding", kind: "hoarding", s1: 0, s2: 20, y1: 0, y2: 0.5 },
        { id: "tree", kind: "fixed", s1: 10, s2: 20, y1: 1.9, y2: 2.4 },
      ],
    };
    const result = evaluateRouteA(contextOf(input));
    expect(result.walkway.map((station) => station.s)).toEqual([0, 10, 20]);
    expect(result.walkway[0]?.ya).toBeCloseTo(1.65, 6);
    expect(result.walkway[0]?.yb).toBeCloseTo(2.4, 6);
    expect(result.walkway[1]?.ya).toBeCloseTo(1.15, 6);
    expect(result.walkway[1]?.yb).toBeCloseTo(1.9, 6);
    expect(result.walkway[2]?.ya).toBeCloseTo(1.15, 6);
    expect(result.walkway[2]?.yb).toBeCloseTo(1.9, 6);
  });

  it("requires protection within the reach even when no shelf tier is required (6.5, 6.7)", () => {
    // A 5 m work height needs no shelf (6.6), but the walkway lies inside the 5 m reach.
    const result = evaluateRouteA(contextOf(plainInput()));
    expect(result.verdict).toBe("pending");
    expect(result.requiredMeasures).toEqual([
      { kind: "overhead_protection", s1: 0, s2: 10, planned: false },
    ]);
    const protectedRoute = evaluateRouteA(
      contextOf(plainInput(), [{ kind: "overhead_protection", s1: 0, s2: 10 }]),
    );
    expect(protectedRoute.verdict).toBe("pass");
  });

  it("fails with A_HEADROOM when a scaffold is too low above the walkway", () => {
    const input = plainInput();
    const lowScaffold = {
      ...input,
      overhead: { ...input.overhead, scaffoldHeadroom: 1.9 },
    };
    expect(evaluateRouteA(contextOf(lowScaffold)).failCode).toBe("A_HEADROOM");
  });
});

describe("evaluateRouteB (instructions.md 6.9)", () => {
  it("is pending on the sample site, with the measures that 11.2 lists", () => {
    const result = evaluateRouteB(routeBOf(contextOf(sampleSiteInput()), 1.5));
    expect(result.verdict).toBe("pending");
    const missing = result.requiredMeasures.filter((measure) => !measure.planned).map((m) => m.kind);
    expect(missing).toEqual([
      "vehicle_side_fence",
      "parking_prohibited",
      "curb_slope",
      "overhead_protection",
      "walkway_entry",
    ]);
  });

  it("passes on the sample site once every measure is planned", () => {
    const result = evaluateRouteB(routeBOf(contextOf(sampleSiteInput(), sampleRouteBMeasures), 1.5));
    expect(result.verdict).toBe("pass");
  });

  it("fails as too narrow when the temporary walkway is below the required width", () => {
    const result = evaluateRouteB(routeBOf(contextOf(sampleSiteInput()), 1.0));
    expect(result).toMatchObject({ verdict: "fail", failCode: "B_TOO_NARROW" });
  });

  it("fails when the vehicle lane left would be narrower than the minimum", () => {
    // 7.0 - 2.5 - 2.0 (parking, not prohibited) = 2.5 m, below the 3.0 m minimum.
    const result = evaluateRouteB(routeBOf(contextOf(sampleSiteInput()), 2.5));
    expect(result).toMatchObject({ verdict: "fail", failCode: "B_VEHICLE_LANE_TOO_NARROW" });
  });

  it("does not deduct the parking width once the parking prohibition is planned", () => {
    // 7.0 - 2.5 = 4.5 m, which is enough without the parking deduction.
    const result = evaluateRouteB(
      routeBOf(contextOf(sampleSiteInput(), sampleRouteBMeasures), 2.5),
    );
    expect(result.verdict).toBe("pass");
  });

  it("fails with B_NO_ENTRY when the sidewalk beyond the segment is too narrow to return to", () => {
    const input = sampleSiteInput();
    const narrowOutside = { ...input, segment: { ...input.segment, outsideWidth: 1.0 } };
    const result = evaluateRouteB(routeBOf(contextOf(narrowOutside), 1.5));
    expect(result).toMatchObject({ verdict: "fail", failCode: "B_NO_ENTRY" });
  });

  it("requires the fence, protection within the reach, and the walkway entry on a plain site", () => {
    const result = evaluateRouteB(routeBOf(contextOf(plainInput()), 1.5));
    expect(result.requiredMeasures.map((measure) => measure.kind)).toEqual([
      "vehicle_side_fence",
      "overhead_protection",
      "walkway_entry",
    ]);
  });

  it("requires a curb slope only when the curb has a step and accessible use is expected", () => {
    const input = plainInput();
    const stepped = { ...input, segment: { ...input.segment, curbStep: true } };
    const notExpected = evaluateRouteB(routeBOf(contextOf(stepped), 1.5));
    expect(notExpected.requiredMeasures.map((m) => m.kind)).not.toContain("curb_slope");

    const expected = {
      ...stepped,
      pedestrian: { ...stepped.pedestrian, accessibleExpected: true },
    };
    const required = evaluateRouteB(routeBOf(contextOf(expected), 1.5));
    expect(required.requiredMeasures.map((m) => m.kind)).toContain("curb_slope");
  });

  it("gives the temporary walkway as its walkway, from the outer edge of the sidewalk", () => {
    const result = evaluateRouteB(routeBOf(contextOf(sampleSiteInput()), 1.5));
    expect(result.walkway).toHaveLength(2);
    expect(result.walkway[0]?.s).toBe(0);
    expect(result.walkway[0]?.ya).toBeCloseTo(2.4, 6);
    expect(result.walkway[0]?.yb).toBeCloseTo(3.9, 6);
    expect(result.walkway[1]?.s).toBe(40);
  });

  it("is not evaluated when the minimum vehicle lane width is not set", () => {
    const context = contextOf(sampleSiteInput());
    const unset = { ...context, criteria: { ...context.criteria, minVehicleLaneWidth: null } };
    expect(evaluateRouteB(routeBOf(unset, 1.5)).verdict).toBe("not_evaluated");
  });
});

describe("evaluateRouteD (instructions.md 6.10)", () => {
  it("passes on the sample site with an extra walking distance of 89 m", () => {
    const result = evaluateRouteD(contextOf(sampleSiteInput()));
    expect(result).toMatchObject({ route: "D", verdict: "pass", extraWalkDistance: 89 });
  });

  it("is not evaluated when no detour condition is entered", () => {
    const result = evaluateRouteD(contextOf({ ...sampleSiteInput(), detour: null }));
    expect(result.verdict).toBe("not_evaluated");
  });

  it("is not evaluated when the maximum crossing distance is not set", () => {
    const context = contextOf(sampleSiteInput());
    const unset = { ...context, criteria: { ...context.criteria, maxCrossingDistance: null } };
    expect(evaluateRouteD(unset).verdict).toBe("not_evaluated");
  });

  it("fails when a crossing is farther than the configured maximum", () => {
    const input = sampleSiteInput();
    const far = { ...input, detour: input.detour && { ...input.detour, startCrossing: 51 } };
    expect(evaluateRouteD(contextOf(far)).failCode).toBe("D_CROSSING_TOO_FAR");
  });

  it("fails when the crossing is not a signalised or marked crossing", () => {
    const input = sampleSiteInput();
    const unmarked = {
      ...input,
      detour: input.detour && { ...input.detour, crossingKind: "none" as const },
    };
    expect(evaluateRouteD(contextOf(unmarked)).failCode).toBe("D_NO_SAFE_CROSSING");
  });

  it("fails when the opposite sidewalk is narrower than the required width", () => {
    const input = sampleSiteInput();
    const narrow = { ...input, detour: input.detour && { ...input.detour, oppositeWidth: 1.0 } };
    expect(evaluateRouteD(contextOf(narrow)).failCode).toBe("D_OPPOSITE_TOO_NARROW");
  });

  it("fails when accessible use is expected and the crossing is not step-free", () => {
    const input = sampleSiteInput();
    const stepped = { ...input, detour: input.detour && { ...input.detour, stepFree: false } };
    expect(evaluateRouteD(contextOf(stepped)).failCode).toBe("D_NOT_STEP_FREE");
  });
});

describe("recommendRoute (instructions.md 6.11)", () => {
  it("recommends route B on the sample site, as in 11.2", () => {
    const context = contextOf(sampleSiteInput());
    const result = recommendRoute([
      evaluateRouteA(context),
      evaluateRouteB(routeBOf(context, 1.5)),
      evaluateRouteD(context),
    ]);
    expect(result.recommended).toBe("B");
    expect(result.order.map((item) => item.route)).toEqual(["B", "D", "A"]);
  });

  it("lists passing or pending routes first, in the order A, B, D, then the failed ones", () => {
    const result = recommendRoute([
      evaluation("D", "pass"),
      evaluation("B", "pending"),
      evaluation("A", "fail"),
    ]);
    expect(result.order.map((item) => item.route)).toEqual(["B", "D", "A"]);
    expect(result.recommended).toBe("B");
  });

  it("does not recommend a route that is not evaluated", () => {
    const result = recommendRoute([evaluation("D", "not_evaluated"), evaluation("A", "fail")]);
    expect(result.recommended).toBeNull();
    expect(result.order.map((item) => item.route)).toEqual(["A", "D"]);
  });

  it("gives no recommendation when no route can be used", () => {
    const result = recommendRoute([evaluation("A", "fail"), evaluation("B", "fail")]);
    expect(result.recommended).toBeNull();
  });
});
