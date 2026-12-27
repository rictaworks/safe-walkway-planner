import { describe, expect, it } from "vitest";
import { assemblePlan, type AssemblyRequest, type AssemblyResult, type Plan } from "../../src/core/plan";
import type { PlannedMeasure } from "../../src/core/routes";
import type { Sign } from "../../src/core/types";
import { sampleCriteria, sampleSiteInput } from "../fixtures/sample-site";

/** Every measure the sample route B needs, planned in full. */
const sampleRouteBMeasures: PlannedMeasure[] = [
  { kind: "vehicle_side_fence", s1: 0, s2: 40 },
  { kind: "parking_prohibited", s1: 0, s2: 40 },
  { kind: "curb_slope", s1: 0, s2: 40 },
  { kind: "overhead_protection", s1: 0, s2: 40 },
  { kind: "walkway_entry", s1: 0, s2: 40 },
];

/** Guidance signs set back 12 m before the start and 12 m past the finish, with no avoid sign. */
const guidanceSigns: Sign[] = [
  { id: "start", content: "pedestrian_route_guidance", s: -12, y: 2.2, bottomHeight: 2.5, visibleToPedestrians: true },
  { id: "finish", content: "pedestrian_route_guidance", s: 52, y: 2.2, bottomHeight: 2.5, visibleToPedestrians: true },
];

function requestOf(overrides: Partial<AssemblyRequest> = {}): AssemblyRequest {
  return {
    input: sampleSiteInput(),
    criteria: sampleCriteria(),
    temporaryWalkwayWidth: 1.5,
    selectedRoute: "B",
    reason: "",
    planned: sampleRouteBMeasures,
    signs: guidanceSigns,
    ...overrides,
  };
}

function plannedOf(result: AssemblyResult): Plan {
  if (result.status !== "planned") {
    throw new Error(`expected a plan, got ${JSON.stringify(result.defects)}`);
  }
  return result.plan;
}

function defectsOf(result: AssemblyResult): { code: string; subject: string | null }[] {
  if (result.status !== "rejected") {
    throw new Error("expected the plan to be rejected");
  }
  return result.defects.map((defect) => ({ code: defect.code, subject: defect.subject }));
}

describe("assemblePlan (instructions.md 6.13)", () => {
  it("returns a plan with the evaluations, the selected route, and the measures when every check passes", () => {
    const plan = plannedOf(assemblePlan(requestOf()));
    expect(plan.selectedRoute).toBe("B");
    expect(plan.recommended).toBe("B");
    expect(plan.evaluations.map((evaluation) => evaluation.route)).toEqual(["B", "D", "A"]);
    expect(plan.measures).toEqual(sampleRouteBMeasures);
    expect(plan.signs).toEqual(guidanceSigns);
  });

  it("rejects an input that fails validation (6.1) before anything else", () => {
    const input = sampleSiteInput();
    const broken = { ...input, segment: { ...input.segment, length: 0 } };
    expect(defectsOf(assemblePlan(requestOf({ input: broken })))).toContainEqual({
      code: "SEGMENT_LENGTH_INVALID",
      subject: "length",
    });
  });

  it("rejects a selected route that fails, and never switches to another route", () => {
    expect(defectsOf(assemblePlan(requestOf({ selectedRoute: "A" })))).toEqual([
      { code: "SELECTED_ROUTE_FAILS", subject: null },
    ]);
  });

  it("lists each missing measure when the selected route is pending", () => {
    expect(defectsOf(assemblePlan(requestOf({ planned: [] })))).toEqual([
      { code: "MEASURE_MISSING", subject: "vehicle_side_fence" },
      { code: "MEASURE_MISSING", subject: "parking_prohibited" },
      { code: "MEASURE_MISSING", subject: "curb_slope" },
      { code: "MEASURE_MISSING", subject: "overhead_protection" },
      { code: "MEASURE_MISSING", subject: "walkway_entry" },
    ]);
  });

  it("requires a reason when the selected route is not the recommended one", () => {
    expect(defectsOf(assemblePlan(requestOf({ selectedRoute: "D", reason: "" })))).toEqual([
      { code: "REASON_REQUIRED", subject: null },
    ]);
    const plan = plannedOf(
      assemblePlan(requestOf({ selectedRoute: "D", reason: "The signalised crossing is closer" })),
    );
    expect(plan.selectedRoute).toBe("D");
    expect(plan.reason).toBe("The signalised crossing is closer");
  });

  it("rejects the plan when a carriageway avoidance sign faces pedestrians (6.12)", () => {
    const avoid: Sign = {
      id: "avoid",
      content: "carriageway_avoidance",
      s: 2,
      y: 2.2,
      bottomHeight: 2.5,
      visibleToPedestrians: true,
    };
    expect(defectsOf(assemblePlan(requestOf({ signs: [...guidanceSigns, avoid] })))).toEqual([
      { code: "SIGN_DIRECTS_TO_CARRIAGEWAY", subject: "avoid" },
    ]);
  });

  it("rejects the plan when the lowest shelf is too low (6.6)", () => {
    const input = sampleSiteInput();
    // Work height 15 m: the lowest tier must be at least 5 m, so a 3 m tier is too low.
    const lowShelf = {
      ...input,
      overhead: { ...input.overhead, tiers: [{ height: 3, reachY: 3 }] },
    };
    expect(defectsOf(assemblePlan(requestOf({ input: lowShelf })))).toEqual([
      { code: "LOWEST_SHELF_TOO_LOW", subject: null },
    ]);
  });

  it("keeps a copy of the criteria, so a later change to the criteria does not change the plan", () => {
    const criteria = sampleCriteria();
    const plan = plannedOf(assemblePlan(requestOf({ criteria })));
    (criteria as unknown as Record<string, unknown>)["minVehicleLaneWidth"] = 9;
    expect(plan.criteria.minVehicleLaneWidth).toBe(3);
    expect(plan.criteria).not.toBe(criteria);
  });
});
