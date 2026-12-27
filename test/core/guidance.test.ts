import { describe, expect, it } from "vitest";
import { pedestrianGuidance, type GuidancePart } from "../../src/core/guidance";
import { assemblePlan, type Plan } from "../../src/core/plan";
import type { PlannedMeasure, RouteName } from "../../src/core/routes";
import type { Sign } from "../../src/core/types";
import { sampleCriteria, sampleSiteInput } from "../fixtures/sample-site";

const period = { from: "2026-12-01", to: "2027-03-31" };

const sampleRouteBMeasures: PlannedMeasure[] = [
  { kind: "vehicle_side_fence", s1: 0, s2: 40 },
  { kind: "parking_prohibited", s1: 0, s2: 40 },
  { kind: "curb_slope", s1: 0, s2: 40 },
  { kind: "overhead_protection", s1: 0, s2: 40 },
  { kind: "walkway_entry", s1: 0, s2: 40 },
];

const guidanceSigns: Sign[] = [
  { id: "start", content: "pedestrian_route_guidance", s: -12, y: 2.2, bottomHeight: 2.5, visibleToPedestrians: true },
  { id: "finish", content: "pedestrian_route_guidance", s: 52, y: 2.2, bottomHeight: 2.5, visibleToPedestrians: true },
];

/** A plan that passed assembly. Route D passes on the sample site, so the detour is available. */
function assembledWith(selectedRoute: RouteName): Plan {
  const result = assemblePlan({
    input: sampleSiteInput(),
    criteria: sampleCriteria(),
    temporaryWalkwayWidth: 1.5,
    selectedRoute,
    reason: selectedRoute === "B" ? "" : "The signalised crossing is closer",
    planned: sampleRouteBMeasures,
    signs: guidanceSigns,
  });
  if (result.status !== "planned") {
    throw new Error("expected the plan to be assembled");
  }
  return result.plan;
}

/** The status and period parts that every notice carries (6.19 step 4). */
function noticeParts(status: string): GuidancePart[] {
  return [
    { kind: "status", value: status },
    { kind: "period_from", value: "2026-12-01" },
    { kind: "period_to", value: "2027-03-31" },
  ];
}

describe("pedestrianGuidance (instructions.md 6.19)", () => {
  it("gives route A's walking parts when no stop is shown", () => {
    const plan = assembledWith("B");
    const parts = pedestrianGuidance({ ...plan, selectedRoute: "A" }, "ok", "start", period);
    expect(parts).toEqual([
      { kind: "walk_straight", value: null },
      { kind: "walkway_away_from_building", value: null },
      ...noticeParts("ok"),
    ]);
  });

  it("gives route B's walking parts when no stop is shown", () => {
    const parts = pedestrianGuidance(assembledWith("B"), "fix_today", "start", period);
    expect(parts).toEqual([
      { kind: "curb_cut_to_temporary_walkway", value: null },
      { kind: "return_to_sidewalk", value: null },
      ...noticeParts("fix_today"),
    ]);
  });

  it("gives route D's crossing parts with the distances from the start notice", () => {
    const parts = pedestrianGuidance(assembledWith("D"), "ok", "start", period);
    expect(parts).toEqual([
      { kind: "cross_ahead", value: 30 },
      { kind: "return_across", value: 45 },
      ...noticeParts("ok"),
    ]);
  });

  it("reads route D from the finish side, so the first crossing is the one nearest that side", () => {
    const parts = pedestrianGuidance(assembledWith("D"), "ok", "finish", period);
    expect(parts).toEqual([
      { kind: "cross_ahead", value: 45 },
      { kind: "return_across", value: 30 },
      ...noticeParts("ok"),
    ]);
  });

  it("gives the detour parts when the site is stopped and route D passes", () => {
    // The plan chose route B, but route D passes, so a stop shows the detour.
    const parts = pedestrianGuidance(assembledWith("B"), "stop", "start", period);
    expect(parts).toEqual([
      { kind: "cross_ahead", value: 30 },
      { kind: "return_across", value: 45 },
      ...noticeParts("stop"),
    ]);
  });

  it("gives only the staff instruction when the site is stopped and route D does not pass", () => {
    const plan = assembledWith("B");
    const withoutDetour = {
      ...plan,
      input: { ...plan.input, detour: null },
      evaluations: plan.evaluations.map((evaluation) =>
        evaluation.route === "D" ? { ...evaluation, verdict: "not_evaluated" as const } : evaluation,
      ),
    };
    expect(pedestrianGuidance(withoutDetour, "stop", "start", period)).toEqual([
      { kind: "follow_staff", value: null },
      ...noticeParts("stop"),
    ]);
  });

  it("leaves out the period parts when no construction period is given", () => {
    const parts = pedestrianGuidance(assembledWith("B"), "not_started", "start", null);
    expect(parts).toEqual([
      { kind: "curb_cut_to_temporary_walkway", value: null },
      { kind: "return_to_sidewalk", value: null },
      { kind: "status", value: "not_started" },
    ]);
  });
});
