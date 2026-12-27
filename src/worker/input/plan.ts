import type { MeasureKind, PlannedMeasure, RouteName } from "../../core/routes";
import type { Sign, SignContent } from "../../core/types";
import { oneOf, ok, type Parsed, readFields, readItems, wrong } from "./parse";

const ROUTES: readonly RouteName[] = ["A", "B", "D"];
const MEASURE_KINDS: readonly MeasureKind[] = [
  "panel_separation",
  "overhead_protection",
  "vehicle_side_fence",
  "parking_prohibited",
  "curb_slope",
  "walkway_entry",
  "detour_signage",
];
const SIGN_CONTENTS: readonly SignContent[] = ["pedestrian_route_guidance", "carriageway_avoidance", "other"];

/** The body of PUT /api/plans/{planId}: the draft of a plan that the planner saves. */
export interface DraftRequest {
  readonly route: RouteName;
  readonly temporaryWalkwayWidth: number;
  readonly reason: string;
  readonly measures: readonly PlannedMeasure[];
  readonly signs: readonly Sign[];
}

export function parseDraftBody(body: unknown): Parsed<DraftRequest> {
  const fields = readFields(body, "", {
    route: "string",
    temporaryWalkwayWidth: "number",
    reason: "string",
    measures: "array",
    signs: "array",
  });
  if (!fields.ok) {
    return fields;
  }
  if (!oneOf(fields.value.route, ROUTES)) {
    return wrong("route");
  }
  const measures = parseMeasures(fields.value.measures, "measures");
  if (!measures.ok) {
    return measures;
  }
  const signs = parseSigns(fields.value.signs);
  if (!signs.ok) {
    return signs;
  }
  return ok({
    route: fields.value.route,
    temporaryWalkwayWidth: fields.value.temporaryWalkwayWidth as number,
    reason: fields.value.reason as string,
    measures: measures.value,
    signs: signs.value,
  });
}

/** The body of POST /api/plan/evaluate: the temporary walkway width and the planned measures. */
export function parseEvaluateBody(body: unknown): Parsed<{ temporaryWalkwayWidth: number; planned: PlannedMeasure[] }> {
  const fields = readFields(body, "", { temporaryWalkwayWidth: "number", planned: "array" });
  if (!fields.ok) {
    return fields;
  }
  const planned = parseMeasures(fields.value.planned, "planned");
  if (!planned.ok) {
    return planned;
  }
  return ok({ temporaryWalkwayWidth: fields.value.temporaryWalkwayWidth as number, planned: planned.value });
}

/** The body of POST /api/plans/{planId}/return: the reason of the return, which may not be blank (6.13). */
export function parseReturnBody(body: unknown): Parsed<{ reason: string }> {
  const fields = readFields(body, "", { reason: "string" });
  if (!fields.ok) {
    return fields;
  }
  return ok({ reason: fields.value.reason as string });
}

function parseMeasures(source: unknown, path: string): Parsed<PlannedMeasure[]> {
  const items = readItems(source, path, { kind: "string", s1: "number", s2: "number" });
  if (!items.ok) {
    return items;
  }
  const out: PlannedMeasure[] = [];
  for (let index = 0; index < items.value.length; index += 1) {
    const item = items.value[index];
    if (item === undefined) {
      return wrong(`${path}[${index}]`);
    }
    if (!oneOf(item.kind, MEASURE_KINDS)) {
      return wrong(`${path}[${index}].kind`);
    }
    out.push({ kind: item.kind, s1: item.s1 as number, s2: item.s2 as number });
  }
  return ok(out);
}

function parseSigns(source: unknown): Parsed<Sign[]> {
  const items = readItems(source, "signs", {
    id: "string",
    content: "string",
    s: "number",
    y: "number",
    bottomHeight: "number",
    visibleToPedestrians: "boolean",
  });
  if (!items.ok) {
    return items;
  }
  const seen = new Set<string>();
  const out: Sign[] = [];
  for (let index = 0; index < items.value.length; index += 1) {
    const item = items.value[index];
    if (item === undefined) {
      return wrong(`signs[${index}]`);
    }
    if (!oneOf(item.content, SIGN_CONTENTS)) {
      return wrong(`signs[${index}].content`);
    }
    const id = item.id as string;
    if (seen.has(id)) {
      return wrong(`signs[${index}].id`);
    }
    seen.add(id);
    out.push({
      id,
      content: item.content,
      s: item.s as number,
      y: item.y as number,
      bottomHeight: item.bottomHeight as number,
      visibleToPedestrians: item.visibleToPedestrians as boolean,
    });
  }
  return ok(out);
}
