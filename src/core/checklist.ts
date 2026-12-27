import type { Plan } from "./plan";
import type { MeasureKind } from "./routes";
import type { SiteRegistration } from "./types";

/**
 * The daily checklist items (instructions.md 6.16). The item keys name the text that the screen
 * shows, which is kept in the string table (src/i18n/en.json), not here.
 */
export type ChecklistKey =
  | "measured_width"
  | "vehicle_side_fence"
  | "work_area_panel"
  | "detour_fences"
  | "overhead_protection"
  | "hoarding_top"
  | "walkway_clear"
  | "guidance_signs"
  | "curb_slope"
  | "parking_prohibited"
  | "night_lighting";

/** critical: a bad result stops the walkway. fix_today: a bad result is fixed the same day. */
export type ChecklistSeverity = "critical" | "fix_today";

export interface ChecklistItem {
  readonly key: ChecklistKey;
  readonly severity: ChecklistSeverity;
}

interface Row {
  readonly key: ChecklistKey;
  readonly severity: ChecklistSeverity;
  readonly applies: boolean;
}

/**
 * Builds the daily checklist from an approved plan, in the order of the table in 6.16.
 * The conditions are read from the plan's route, its planned measures, its site input, and the
 * site registration.
 */
export function buildChecklist(plan: Plan, registration: SiteRegistration): ChecklistItem[] {
  const planned = (kind: MeasureKind): boolean => plan.measures.some((measure) => measure.kind === kind);
  const rows: readonly Row[] = [
    { key: "measured_width", severity: "critical", applies: true },
    { key: "vehicle_side_fence", severity: "critical", applies: plan.selectedRoute === "B" },
    {
      key: "work_area_panel",
      severity: "critical",
      applies: plan.selectedRoute === "A" || plan.selectedRoute === "B",
    },
    { key: "detour_fences", severity: "critical", applies: plan.selectedRoute === "D" },
    { key: "overhead_protection", severity: "critical", applies: planned("overhead_protection") },
    {
      key: "hoarding_top",
      severity: "critical",
      applies: plan.input.occupancies.some((occupancy) => occupancy.kind === "hoarding"),
    },
    { key: "walkway_clear", severity: "fix_today", applies: true },
    { key: "guidance_signs", severity: "fix_today", applies: true },
    { key: "curb_slope", severity: "fix_today", applies: planned("curb_slope") },
    { key: "parking_prohibited", severity: "critical", applies: planned("parking_prohibited") },
    { key: "night_lighting", severity: "fix_today", applies: registration.nightOpen },
  ];
  return rows
    .filter((row) => row.applies)
    .map((row) => ({ key: row.key, severity: row.severity }));
}
