import type { ChecklistKey } from "../../core/checklist";
import type { ItemResult } from "../../core/inspection";
import { oneOf, ok, type Parsed, readFields, readItems, wrong } from "./parse";

export const CHECKLIST_KEYS: readonly ChecklistKey[] = [
  "measured_width",
  "vehicle_side_fence",
  "work_area_panel",
  "detour_fences",
  "overhead_protection",
  "hoarding_top",
  "walkway_clear",
  "guidance_signs",
  "curb_slope",
  "parking_prohibited",
  "night_lighting",
];

/** The body of POST /api/inspections: the measured width and the result of each checklist item. */
export interface InspectionRequest {
  readonly measuredWidth: number | null;
  readonly results: readonly ItemResult[];
}

export function parseInspectionBody(body: unknown): Parsed<InspectionRequest> {
  const fields = readFields(body, "", { measuredWidth: "nullable_number", results: "array" });
  if (!fields.ok) {
    return fields;
  }
  const items = readItems(fields.value.results, "results", { key: "string", good: "boolean" });
  if (!items.ok) {
    return items;
  }
  const results: ItemResult[] = [];
  for (let index = 0; index < items.value.length; index += 1) {
    const item = items.value[index];
    if (item === undefined) {
      return wrong(`results[${index}]`);
    }
    if (!oneOf(item.key, CHECKLIST_KEYS)) {
      return wrong(`results[${index}].key`);
    }
    results.push({ key: item.key, good: item.good as boolean });
  }
  return ok({ measuredWidth: fields.value.measuredWidth as number | null, results });
}

/** The body of POST /api/inspections/{inspectionId}/fixes: the checklist item that was fixed today. */
export function parseFixBody(body: unknown): Parsed<{ key: ChecklistKey }> {
  const fields = readFields(body, "", { key: "string" });
  if (!fields.ok) {
    return fields;
  }
  if (!oneOf(fields.value.key, CHECKLIST_KEYS)) {
    return wrong("key");
  }
  return ok({ key: fields.value.key });
}
