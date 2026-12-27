import type {
  CrossingKind,
  CriteriaSet,
  DatePeriod,
  DetourCondition,
  Occupancy,
  OccupancyKind,
  Overhead,
  PedestrianSituation,
  Segment,
  ShelfTier,
  SiteRegistration,
} from "../../core/types";
import { isDateText, joinPath, oneOf, ok, type Parsed, readFields, readItems, wrong } from "./parse";

const CROSSING_KINDS: readonly CrossingKind[] = ["signalized", "marked", "none"];
const OCCUPANCY_KINDS: readonly OccupancyKind[] = [
  "hoarding",
  "block",
  "material",
  "scaffold",
  "fixed",
  "carriageway_fence",
];

/** The site registration and the site input, except the occupancies, which have their own request. */
export interface SiteFields {
  readonly segment: Segment;
  readonly pedestrian: PedestrianSituation;
  readonly overhead: Overhead;
  readonly detour: DetourCondition | null;
}

export interface SiteRequest {
  readonly registration: SiteRegistration;
  readonly fields: SiteFields;
}

/**
 * Reads PUT /api/site. Each value is checked for its kind here; the ranges and the rules of the
 * input are checked by the Domain Core (validateSegmentInput) when a plan is evaluated.
 */
export function parseSiteBody(body: unknown): Parsed<SiteRequest> {
  const top = readFields(body, "", {
    nightOpen: "boolean",
    period: "record",
    segment: "record",
    pedestrian: "record",
    overhead: "record",
    detour: "nullable_record",
  });
  if (!top.ok) {
    return top;
  }
  const period = parsePeriod(top.value.period);
  if (!period.ok) {
    return period;
  }
  const segment = readFields(top.value.segment, "segment", {
    length: "number",
    sidewalkWidth: "number",
    curbStep: "boolean",
    carriagewayWidth: "number",
    parkingWidth: "number",
    outsideWidth: "number",
  });
  if (!segment.ok) {
    return segment;
  }
  const pedestrian = readFields(top.value.pedestrian, "pedestrian", {
    busy: "boolean",
    accessibleExpected: "boolean",
    accessibleReason: "string",
  });
  if (!pedestrian.ok) {
    return pedestrian;
  }
  const overhead = parseOverhead(top.value.overhead);
  if (!overhead.ok) {
    return overhead;
  }
  const detour = parseDetour(top.value.detour);
  if (!detour.ok) {
    return detour;
  }
  return ok({
    registration: { period: period.value, nightOpen: top.value.nightOpen as boolean },
    fields: {
      segment: segment.value as unknown as Segment,
      pedestrian: pedestrian.value as unknown as PedestrianSituation,
      overhead: overhead.value,
      detour: detour.value,
    },
  });
}

function parsePeriod(source: unknown): Parsed<DatePeriod> {
  const fields = readFields(source, "period", { from: "string", to: "string" });
  if (!fields.ok) {
    return fields;
  }
  const from = fields.value.from as string;
  const to = fields.value.to as string;
  if (!isDateText(from)) {
    return wrong("period.from");
  }
  if (!isDateText(to)) {
    return wrong("period.to");
  }
  return ok({ from, to });
}

function parseOverhead(source: unknown): Parsed<Overhead> {
  const fields = readFields(source, "overhead", {
    workHeightMax: "number",
    facadeDeteriorated: "boolean",
    scaffoldHeadroom: "nullable_number",
    coveredWalkway: "boolean",
    roofHeadroom: "nullable_number",
    tiers: "array",
  });
  if (!fields.ok) {
    return fields;
  }
  const tiers = readItems(fields.value.tiers, "overhead.tiers", { height: "number", reachY: "number" });
  if (!tiers.ok) {
    return tiers;
  }
  return ok({
    workHeightMax: fields.value.workHeightMax as number,
    facadeDeteriorated: fields.value.facadeDeteriorated as boolean,
    scaffoldHeadroom: fields.value.scaffoldHeadroom as number | null,
    coveredWalkway: fields.value.coveredWalkway as boolean,
    roofHeadroom: fields.value.roofHeadroom as number | null,
    tiers: tiers.value.map((tier): ShelfTier => ({ height: tier.height as number, reachY: tier.reachY as number })),
  });
}

function parseDetour(source: unknown): Parsed<DetourCondition | null> {
  if (source === null) {
    return ok(null);
  }
  const fields = readFields(source, "detour", {
    startCrossing: "number",
    endCrossing: "number",
    crossingKind: "string",
    oppositeWidth: "number",
    stepFree: "boolean",
  });
  if (!fields.ok) {
    return fields;
  }
  if (!oneOf(fields.value.crossingKind, CROSSING_KINDS)) {
    return wrong("detour.crossingKind");
  }
  return ok({
    startCrossing: fields.value.startCrossing as number,
    endCrossing: fields.value.endCrossing as number,
    crossingKind: fields.value.crossingKind,
    oppositeWidth: fields.value.oppositeWidth as number,
    stepFree: fields.value.stepFree as boolean,
  });
}

/** Reads PUT /api/site/occupancies: the whole list of occupancies of the site. Ids must be unique. */
export function parseOccupanciesBody(body: unknown): Parsed<Occupancy[]> {
  const items = readItems(body, "", { id: "string", kind: "string", s1: "number", s2: "number", y1: "number", y2: "number" });
  if (!items.ok) {
    return items;
  }
  const seen = new Set<string>();
  const out: Occupancy[] = [];
  for (let index = 0; index < items.value.length; index += 1) {
    const item = items.value[index];
    const path = `occupancies[${index}]`;
    if (item === undefined) {
      return wrong(path);
    }
    if (!oneOf(item.kind, OCCUPANCY_KINDS)) {
      return wrong(joinPath(path, "kind"));
    }
    const id = item.id as string;
    if (seen.has(id)) {
      return wrong(joinPath(path, "id"));
    }
    seen.add(id);
    out.push({
      id,
      kind: item.kind,
      s1: item.s1 as number,
      s2: item.s2 as number,
      y1: item.y1 as number,
      y2: item.y2 as number,
    });
  }
  return ok(out);
}

const CRITERIA_NUMBERS = [
  "minWidthNotAccessible",
  "minWidthAccessible",
  "minWidthBusy",
  "minHeadroom",
  "protectionDistanceMin",
  "protectionAngleDeg",
  "shelfOneTierHeight",
  "shelfTwoTierHeight",
  "lowestShelfMaxGap",
] as const;

const CRITERIA_OPTIONAL_NUMBERS = [
  "minVehicleLaneWidth",
  "maxCrossingDistance",
  "signAdvanceDistance",
  "widthTolerance",
] as const;

/**
 * Reads PUT /api/settings: the criteria set (instructions.md 1.3). Every value is required; the
 * optional values may be null, which means the rule is not set.
 */
export function parseCriteriaBody(body: unknown): Parsed<CriteriaSet> {
  const spec: Record<string, "number" | "nullable_number" | "nullable_string"> = {};
  for (const key of CRITERIA_NUMBERS) {
    spec[key] = "number";
  }
  for (const key of CRITERIA_OPTIONAL_NUMBERS) {
    spec[key] = "nullable_number";
  }
  spec.inspectionDeadlineJst = "nullable_string";
  const fields = readFields(body, "", spec);
  if (!fields.ok) {
    return fields;
  }
  const deadline = fields.value.inspectionDeadlineJst as string | null;
  if (deadline !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(deadline)) {
    return wrong("inspectionDeadlineJst");
  }
  return ok(fields.value as unknown as CriteriaSet);
}

