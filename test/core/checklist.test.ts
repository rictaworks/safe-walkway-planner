import { describe, expect, it } from "vitest";
import { buildChecklist, type ChecklistItem, type ChecklistKey } from "../../src/core/checklist";
import type { Plan } from "../../src/core/plan";
import type { PlannedMeasure, RouteName } from "../../src/core/routes";
import type { SiteInput, SiteRegistration } from "../../src/core/types";
import { sampleCriteria, sampleSiteInput } from "../fixtures/sample-site";

const plainRegistration: SiteRegistration = {
  period: { from: "2026-12-01", to: "2027-03-31" },
  nightOpen: false,
};

/** A plan with the given route and planned measures. buildChecklist reads only these fields. */
function planOf(
  selectedRoute: RouteName,
  measures: PlannedMeasure[] = [],
  inputOverride: SiteInput | null = null,
): Plan {
  return {
    evaluations: [],
    recommended: selectedRoute,
    selectedRoute,
    reason: "",
    measures,
    signs: [],
    input: inputOverride ?? sampleSiteInput(),
    criteria: sampleCriteria(),
  };
}

function keysOf(items: readonly ChecklistItem[]): ChecklistKey[] {
  return items.map((item) => item.key);
}

describe("buildChecklist (instructions.md 6.16)", () => {
  it("always asks for the measured width as a critical item", () => {
    const items = buildChecklist(planOf("A"), plainRegistration);
    expect(items).toContainEqual({ key: "measured_width", severity: "critical" });
  });

  it("requires the vehicle-side fence to have no gaps as a critical item for route B only", () => {
    expect(keysOf(buildChecklist(planOf("B"), plainRegistration))).toContain("vehicle_side_fence");
    expect(keysOf(buildChecklist(planOf("A"), plainRegistration))).not.toContain("vehicle_side_fence");
    expect(keysOf(buildChecklist(planOf("D"), plainRegistration))).not.toContain("vehicle_side_fence");
  });

  it("requires the work-area panel as a critical item for routes A and B, not for D", () => {
    const a = buildChecklist(planOf("A"), plainRegistration);
    const b = buildChecklist(planOf("B"), plainRegistration);
    const d = buildChecklist(planOf("D"), plainRegistration);
    expect(a).toContainEqual({ key: "work_area_panel", severity: "critical" });
    expect(b).toContainEqual({ key: "work_area_panel", severity: "critical" });
    expect(keysOf(d)).not.toContain("work_area_panel");
  });

  it("requires the detour fences to be closed as a critical item for route D only", () => {
    expect(buildChecklist(planOf("D"), plainRegistration)).toContainEqual({
      key: "detour_fences",
      severity: "critical",
    });
    expect(keysOf(buildChecklist(planOf("B"), plainRegistration))).not.toContain("detour_fences");
  });

  it("requires the overhead protection as a critical item only when the plan has an overhead measure", () => {
    const without = buildChecklist(planOf("B"), plainRegistration);
    const withMeasure = buildChecklist(
      planOf("B", [{ kind: "overhead_protection", s1: 0, s2: 40 }]),
      plainRegistration,
    );
    expect(keysOf(without)).not.toContain("overhead_protection");
    expect(withMeasure).toContainEqual({ key: "overhead_protection", severity: "critical" });
  });

  it("requires the hoarding top check as a critical item only when a hoarding stands", () => {
    const withHoarding = buildChecklist(planOf("B"), plainRegistration);
    const input = sampleSiteInput();
    const noHoarding = buildChecklist(
      planOf("B", [], { ...input, occupancies: [] }),
      plainRegistration,
    );
    expect(withHoarding).toContainEqual({ key: "hoarding_top", severity: "critical" });
    expect(keysOf(noHoarding)).not.toContain("hoarding_top");
  });

  it("always asks for the walkway to be clear and the guidance signs to be in place, as fix-today items", () => {
    const items = buildChecklist(planOf("D"), plainRegistration);
    expect(items).toContainEqual({ key: "walkway_clear", severity: "fix_today" });
    expect(items).toContainEqual({ key: "guidance_signs", severity: "fix_today" });
  });

  it("requires the curb slope as a fix-today item only when the plan has one", () => {
    expect(keysOf(buildChecklist(planOf("B"), plainRegistration))).not.toContain("curb_slope");
    expect(
      buildChecklist(planOf("B", [{ kind: "curb_slope", s1: 0, s2: 40 }]), plainRegistration),
    ).toContainEqual({ key: "curb_slope", severity: "fix_today" });
  });

  it("requires no parking as a critical item only when the plan prohibits parking", () => {
    expect(keysOf(buildChecklist(planOf("B"), plainRegistration))).not.toContain("parking_prohibited");
    expect(
      buildChecklist(planOf("B", [{ kind: "parking_prohibited", s1: 0, s2: 40 }]), plainRegistration),
    ).toContainEqual({ key: "parking_prohibited", severity: "critical" });
  });

  it("requires night lighting as a fix-today item only when the site opens at night", () => {
    expect(keysOf(buildChecklist(planOf("B"), plainRegistration))).not.toContain("night_lighting");
    expect(
      buildChecklist(planOf("B"), { ...plainRegistration, nightOpen: true }),
    ).toContainEqual({ key: "night_lighting", severity: "fix_today" });
  });

  it("keeps the order of the table in 6.16", () => {
    const items = buildChecklist(
      planOf("B", [
        { kind: "overhead_protection", s1: 0, s2: 40 },
        { kind: "curb_slope", s1: 0, s2: 40 },
        { kind: "parking_prohibited", s1: 0, s2: 40 },
      ]),
      { ...plainRegistration, nightOpen: true },
    );
    expect(keysOf(items)).toEqual([
      "measured_width",
      "vehicle_side_fence",
      "work_area_panel",
      "overhead_protection",
      "hoarding_top",
      "walkway_clear",
      "guidance_signs",
      "curb_slope",
      "parking_prohibited",
      "night_lighting",
    ]);
  });
});
