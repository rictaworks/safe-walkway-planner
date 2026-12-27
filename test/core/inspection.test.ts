import { describe, expect, it } from "vitest";
import { buildChecklist, type ChecklistItem, type ChecklistKey } from "../../src/core/checklist";
import { judgeInspection, type InspectionRecord } from "../../src/core/inspection";
import { assemblePlan, type AssemblyRequest, type Plan } from "../../src/core/plan";
import type { PlannedMeasure } from "../../src/core/routes";
import type { Sign, SiteRegistration } from "../../src/core/types";
import { sampleCriteria, sampleSiteInput } from "../fixtures/sample-site";

const registration: SiteRegistration = {
  period: { from: "2026-12-01", to: "2027-03-31" },
  nightOpen: false,
};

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

/** A plan that passed assembly, with route B chosen (its temporary walkway is 1.5 m by default). */
function assembled(overrides: Partial<AssemblyRequest> = {}): Plan {
  const result = assemblePlan({
    input: sampleSiteInput(),
    criteria: sampleCriteria(),
    temporaryWalkwayWidth: 1.5,
    selectedRoute: "B",
    reason: "",
    planned: sampleRouteBMeasures,
    signs: guidanceSigns,
    ...overrides,
  });
  if (result.status !== "planned") {
    throw new Error("expected the plan to be assembled");
  }
  return result.plan;
}

/** Every item good, except the ones listed in skip. The measured width is given separately. */
function recordFor(
  checklist: readonly ChecklistItem[],
  measuredWidth: number | null,
  skip: readonly ChecklistKey[] = [],
): InspectionRecord {
  return {
    measuredWidth,
    results: checklist
      .filter((item) => item.key !== "measured_width" && !skip.includes(item.key))
      .map((item) => ({ key: item.key, good: true })),
  };
}

describe("judgeInspection (instructions.md 6.17)", () => {
  it("is ok when every item is good and the measured width meets the required width", () => {
    const plan = assembled();
    const checklist = buildChecklist(plan, registration);
    expect(judgeInspection(plan, checklist, recordFor(checklist, 1.6), [])).toMatchObject({
      verdict: "ok",
      action: "open",
      badItems: [],
      planDifference: "none",
    });
  });

  it("stops and switches to the detour when the measured width is below the required width and route D passes", () => {
    const plan = assembled();
    const checklist = buildChecklist(plan, registration);
    const judged = judgeInspection(plan, checklist, recordFor(checklist, 1.2), []);
    expect(judged.verdict).toBe("stop");
    expect(judged.action).toBe("close_detour");
    expect(judged.badItems).toEqual([{ key: "measured_width", severity: "critical" }]);
  });

  it("stops and leaves the walkway to staff when route D does not pass", () => {
    const plan = assembled({ input: { ...sampleSiteInput(), detour: null } });
    const checklist = buildChecklist(plan, registration);
    const judged = judgeInspection(plan, checklist, recordFor(checklist, 1.2), []);
    expect(judged).toMatchObject({ verdict: "stop", action: "close_staff" });
  });

  it("treats a missing measured width as a bad critical item", () => {
    const plan = assembled();
    const checklist = buildChecklist(plan, registration);
    expect(judgeInspection(plan, checklist, recordFor(checklist, null), []).verdict).toBe("stop");
  });

  it("treats an item with no result as bad, so that it is not passed without a check", () => {
    const plan = assembled();
    const checklist = buildChecklist(plan, registration);
    const judged = judgeInspection(plan, checklist, recordFor(checklist, 1.6, ["walkway_clear"]), []);
    expect(judged).toMatchObject({ verdict: "fix_today", action: "fix_today" });
    expect(judged.badItems).toEqual([{ key: "walkway_clear", severity: "fix_today" }]);
  });

  it("gives a critical bad item priority over a fix-today bad item", () => {
    const plan = assembled();
    const checklist = buildChecklist(plan, registration);
    const judged = judgeInspection(plan, checklist, recordFor(checklist, 1.2, ["walkway_clear"]), []);
    expect(judged.verdict).toBe("stop");
  });

  it("accepts a fix record as good, even for a critical item", () => {
    const plan = assembled();
    const checklist = buildChecklist(plan, registration);
    const judged = judgeInspection(plan, checklist, recordFor(checklist, 1.2), ["measured_width"]);
    expect(judged).toMatchObject({ verdict: "ok", action: "open", badItems: [] });
  });

  it("notes a planned width difference beyond the tolerance, without changing the verdict", () => {
    // The walkway is planned at 2.0 m, so a measured 1.85 m is 0.15 m short of the plan (tolerance 0.10 m).
    const plan = assembled({ temporaryWalkwayWidth: 2.0 });
    const checklist = buildChecklist(plan, registration);
    expect(judgeInspection(plan, checklist, recordFor(checklist, 1.85), [])).toMatchObject({
      verdict: "ok",
      planDifference: "differs",
    });
    expect(judgeInspection(plan, checklist, recordFor(checklist, 1.95), [])).toMatchObject({
      verdict: "ok",
      planDifference: "none",
    });
  });

  it("reports the planned width difference as not checked when the tolerance is not set", () => {
    const plan = assembled();
    const unset = { ...plan, criteria: { ...plan.criteria, widthTolerance: null } };
    const checklist = buildChecklist(unset, registration);
    expect(judgeInspection(unset, checklist, recordFor(checklist, 1.6), []).planDifference).toBe(
      "not_checked",
    );
  });
});
