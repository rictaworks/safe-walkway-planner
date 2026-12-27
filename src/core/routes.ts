import { requiredClearance } from "./clearance";
import { computeSidewalkGaps } from "./gaps";
import {
  isUnderProtection,
  protectionReach,
  requiredOverheadProtection,
  type ProtectiveDevice,
  type SpanRange,
} from "./protection";
import { widestSidewalkPath, type PathBand } from "./path";
import { isAbove, isBelow, LENGTH_TOLERANCE_M } from "./tolerance";
import type { CriteriaSet, Occupancy, OccupancyKind, SiteInput } from "./types";

/**
 * The three walkway routes (instructions.md 6.8 to 6.11).
 * Input is expected to have passed validateSegmentInput (6.1). When a setting that a route
 * needs is unset, that route is "not_evaluated" rather than judged on a guess.
 */

/** A: walkway on the sidewalk. B: temporary walkway on the carriageway side. D: detour. */
export type RouteName = "A" | "B" | "D";

/** pass and pending are candidates for recommendation (6.11). */
export type RouteVerdict = "pass" | "pending" | "fail" | "not_evaluated";

export type RouteFailCode =
  | "A_BLOCKED"
  | "A_TOO_NARROW"
  | "A_HEADROOM"
  | "B_TOO_NARROW"
  | "B_VEHICLE_LANE_TOO_NARROW"
  | "B_NO_ENTRY"
  | "D_CROSSING_TOO_FAR"
  | "D_NO_SAFE_CROSSING"
  | "D_OPPOSITE_TOO_NARROW"
  | "D_NOT_STEP_FREE";

/** The measures that a route can require (6.8 to 6.10). */
export type MeasureKind =
  | "panel_separation"
  | "overhead_protection"
  | "vehicle_side_fence"
  | "parking_prohibited"
  | "curb_slope"
  | "walkway_entry"
  | "detour_signage";

/** A measure the planner has entered, along the segment from 0 to its length (m). */
export interface PlannedMeasure {
  readonly kind: MeasureKind;
  readonly s1: number;
  readonly s2: number;
}

/** A measure that a route requires, and whether the plan already contains it. */
export interface RequiredMeasure extends PlannedMeasure {
  readonly planned: boolean;
}

/** The position of the route-A walkway at one station along the segment (m). */
export interface WalkwayStation {
  readonly s: number;
  readonly ya: number;
  readonly yb: number;
}

/** Where route A is too narrow: the width needed, the width found, and the position (m). */
export interface Shortfall {
  readonly requiredWidth: number;
  readonly actualWidth: number;
  readonly s: number;
}

export interface RouteContext {
  readonly input: SiteInput;
  readonly criteria: CriteriaSet;
  readonly planned: readonly PlannedMeasure[];
}

export interface RouteBContext extends RouteContext {
  /** Width of the temporary walkway on the carriageway side (m). */
  readonly temporaryWalkwayWidth: number;
}

export interface RouteEvaluation {
  readonly route: RouteName;
  readonly verdict: RouteVerdict;
  readonly failCode: RouteFailCode | null;
  readonly shortfall: Shortfall | null;
  /** Route A: the walkway. Route B: the temporary walkway, as two stations. Empty for D. */
  readonly walkway: readonly WalkwayStation[];
  /** Empty when the route fails or is not evaluated. */
  readonly requiredMeasures: readonly RequiredMeasure[];
  /** Route D only: extra walking distance (m). */
  readonly extraWalkDistance: number | null;
}

export interface RouteRanking {
  /** The first candidate in the order A, B, D. null when no route can be used (6.11). */
  readonly recommended: RouteName | null;
  readonly order: readonly RouteEvaluation[];
}

/** Judges route A (instructions.md 6.8). */
export function evaluateRouteA(context: RouteContext): RouteEvaluation {
  const { input, criteria, planned } = context;
  const path = widestSidewalkPath(computeSidewalkGaps(input.segment, input.occupancies));
  if (path.status === "blocked") {
    return failed("A", "A_BLOCKED");
  }
  const required = requiredClearance(input.pedestrian, criteria).width;
  if (isBelow(path.bottleneckWidth, required)) {
    return failed("A", "A_TOO_NARROW", {
      requiredWidth: required,
      actualWidth: path.bottleneckWidth,
      s: path.bottleneckS,
    });
  }
  const overhead = requiredOverheadProtection(input.overhead, criteria);
  if (overhead.defects.some((defect) => defect.code === "HEADROOM_INSUFFICIENT")) {
    return failed("A", "A_HEADROOM");
  }

  const walkway = placeWalkway(path.bands, required, input.segment.length);
  const walkwayY1 = Math.min(...walkway.map((station) => station.ya));
  const walkwayY2 = Math.max(...walkway.map((station) => station.yb));
  const measures: RequiredMeasure[] = [
    ...unprotectedRanges(input, criteria, walkwayY1, walkwayY2).map((range) =>
      toRequired({ kind: "overhead_protection", s1: range.s1, s2: range.s2 }, planned),
    ),
    ...workAreaRanges(input.occupancies, input.segment.length).map((range) =>
      toRequired({ kind: "panel_separation", s1: range.s1, s2: range.s2 }, planned),
    ),
  ];
  return outcome("A", measures, walkway);
}

/** Judges route B (instructions.md 6.9). */
export function evaluateRouteB(context: RouteBContext): RouteEvaluation {
  const { input, criteria, planned, temporaryWalkwayWidth: width } = context;
  const { segment, pedestrian } = input;
  const required = requiredClearance(pedestrian, criteria).width;
  if (isBelow(width, required)) {
    return failed("B", "B_TOO_NARROW");
  }
  const minLane = criteria.minVehicleLaneWidth;
  if (minLane === null) {
    return notEvaluated("B");
  }
  const length = segment.length;
  const parkingPlanned = isCovered({ kind: "parking_prohibited", s1: 0, s2: length }, planned);
  const parkingDeduction = segment.parkingWidth > 0 && !parkingPlanned ? segment.parkingWidth : 0;
  if (isBelow(segment.carriagewayWidth - width - parkingDeduction, minLane)) {
    return failed("B", "B_VEHICLE_LANE_TOO_NARROW");
  }

  const measures: RequiredMeasure[] = [toRequired({ kind: "vehicle_side_fence", s1: 0, s2: length }, planned)];
  if (segment.parkingWidth > 0) {
    measures.push(toRequired({ kind: "parking_prohibited", s1: 0, s2: length }, planned));
  }
  if (segment.curbStep && pedestrian.accessibleExpected) {
    measures.push(toRequired({ kind: "curb_slope", s1: 0, s2: length }, planned));
  }
  // The temporary walkway lies beyond the sidewalk, from its outer edge outwards (6.9 step 6).
  const walkwayEnd = segment.sidewalkWidth + width;
  for (const range of unprotectedRanges(input, criteria, segment.sidewalkWidth, walkwayEnd)) {
    measures.push(toRequired({ kind: "overhead_protection", s1: range.s1, s2: range.s2 }, planned));
  }
  measures.push(toRequired({ kind: "walkway_entry", s1: 0, s2: length }, planned));

  if (isBelow(segment.outsideWidth, required)) {
    return failed("B", "B_NO_ENTRY");
  }
  // The temporary walkway lies from the outer edge of the sidewalk, along the whole segment.
  const walkway: WalkwayStation[] = [
    { s: 0, ya: segment.sidewalkWidth, yb: walkwayEnd },
    { s: length, ya: segment.sidewalkWidth, yb: walkwayEnd },
  ];
  return outcome("B", measures, walkway);
}

/**
 * Judges route D (instructions.md 6.10). Route D has no "pending" state: the signage measure
 * is reported but does not decide the verdict, which the sign checks (6.12) cover.
 */
export function evaluateRouteD(context: RouteContext): RouteEvaluation {
  const { input, criteria, planned } = context;
  const detour = input.detour;
  const maxDistance = criteria.maxCrossingDistance;
  if (detour === null || maxDistance === null) {
    return notEvaluated("D");
  }
  if (isAbove(detour.startCrossing, maxDistance) || isAbove(detour.endCrossing, maxDistance)) {
    return failed("D", "D_CROSSING_TOO_FAR");
  }
  if (detour.crossingKind === "none") {
    return failed("D", "D_NO_SAFE_CROSSING");
  }
  if (isBelow(detour.oppositeWidth, requiredClearance(input.pedestrian, criteria).width)) {
    return failed("D", "D_OPPOSITE_TOO_NARROW");
  }
  if (input.pedestrian.accessibleExpected && !detour.stepFree) {
    return failed("D", "D_NOT_STEP_FREE");
  }
  return {
    route: "D",
    verdict: "pass",
    failCode: null,
    shortfall: null,
    walkway: [],
    requiredMeasures: [
      toRequired({ kind: "detour_signage", s1: 0, s2: input.segment.length }, planned),
    ],
    extraWalkDistance:
      detour.startCrossing + detour.endCrossing + 2 * input.segment.carriagewayWidth,
  };
}

/** Orders the evaluations and picks the recommended route (instructions.md 6.11). */
export function recommendRoute(evaluations: readonly RouteEvaluation[]): RouteRanking {
  const sorted = [...evaluations].sort((a, b) => routeRank(a.route) - routeRank(b.route));
  const candidates = sorted.filter(isCandidate);
  const others = sorted.filter((evaluation) => !isCandidate(evaluation));
  return {
    recommended: candidates[0]?.route ?? null,
    order: [...candidates, ...others],
  };
}

function isCandidate(evaluation: RouteEvaluation): boolean {
  return evaluation.verdict === "pass" || evaluation.verdict === "pending";
}

function routeRank(route: RouteName): number {
  switch (route) {
    case "A":
      return 0;
    case "B":
      return 1;
    case "D":
      return 2;
  }
}

function failed(
  route: RouteName,
  failCode: RouteFailCode,
  shortfall: Shortfall | null = null,
): RouteEvaluation {
  return {
    route,
    verdict: "fail",
    failCode,
    shortfall,
    walkway: [],
    requiredMeasures: [],
    extraWalkDistance: null,
  };
}

function notEvaluated(route: RouteName): RouteEvaluation {
  return {
    route,
    verdict: "not_evaluated",
    failCode: null,
    shortfall: null,
    walkway: [],
    requiredMeasures: [],
    extraWalkDistance: null,
  };
}

/** Passes when every required measure is planned, and is pending otherwise. */
function outcome(
  route: "A" | "B",
  measures: readonly RequiredMeasure[],
  walkway: readonly WalkwayStation[],
): RouteEvaluation {
  const verdict = measures.every((measure) => measure.planned) ? "pass" : "pending";
  return {
    route,
    verdict,
    failCode: null,
    shortfall: null,
    walkway,
    requiredMeasures: measures,
    extraWalkDistance: null,
  };
}

function toRequired(measure: PlannedMeasure, planned: readonly PlannedMeasure[]): RequiredMeasure {
  return { ...measure, planned: isCovered(measure, planned) };
}

/** True when planned entries of the same kind together cover the whole range of the measure. */
function isCovered(measure: PlannedMeasure, planned: readonly PlannedMeasure[]): boolean {
  const entries = planned
    .filter((entry) => entry.kind === measure.kind)
    .sort((a, b) => a.s1 - b.s1);
  let reached = measure.s1;
  for (const entry of entries) {
    if (entry.s1 > reached + LENGTH_TOLERANCE_M) {
      break;
    }
    reached = Math.max(reached, entry.s2);
  }
  return reached >= measure.s2 - LENGTH_TOLERANCE_M;
}

/**
 * Places the route-A walkway of the required width (6.8 step 3). In each free band it is kept
 * as far from the building as possible. At each boundary it sits inside the overlap of the two
 * neighbouring bands, so the shift between bands happens inside an overlap of at least the
 * path's bottleneck width. Each station is given as its top edge (the curb side).
 */
function placeWalkway(bands: readonly PathBand[], width: number, length: number): WalkwayStation[] {
  const stations: WalkwayStation[] = [];
  const first = bands[0];
  if (first !== undefined) {
    stations.push(stationWithTop(0, first.yb, width));
  }
  bands.forEach((band, index) => {
    const next = bands[index + 1];
    const top = next === undefined ? band.yb : Math.min(band.yb, next.yb);
    stations.push(stationWithTop(next === undefined ? length : band.s2, top, width));
  });
  return stations;
}

function stationWithTop(s: number, top: number, width: number): WalkwayStation {
  return { s, ya: top - width, yb: top };
}

/**
 * The parts of the walkway that lie within the protection reach without a qualifying device
 * (6.7), for the walkway between two y values. The devices are the ones the planner has entered.
 */
function unprotectedRanges(
  input: SiteInput,
  criteria: CriteriaSet,
  walkwayY1: number,
  walkwayY2: number,
): SpanRange[] {
  return isUnderProtection({
    walkwayY1,
    walkwayY2,
    segmentLength: input.segment.length,
    devices: devicesOf(input),
    protectionReach: protectionReach(input.overhead.workHeightMax, criteria),
    requiredHeadroom: criteria.minHeadroom,
    requirement: requiredOverheadProtection(input.overhead, criteria),
  });
}

/**
 * The devices the planner has entered, all spanning the segment. A shelf reaches only as far
 * as its shortest tier, which is the conservative reading.
 */
function devicesOf(input: SiteInput): ProtectiveDevice[] {
  const { segment, overhead } = input;
  const devices: ProtectiveDevice[] = [];
  if (overhead.tiers.length > 0) {
    devices.push({
      kind: "shelf",
      s1: 0,
      s2: segment.length,
      tierCount: overhead.tiers.length,
      reachY: Math.min(...overhead.tiers.map((tier) => tier.reachY)),
    });
  }
  if (overhead.coveredWalkway && overhead.roofHeadroom !== null) {
    devices.push({ kind: "roof", s1: 0, s2: segment.length, headroom: overhead.roofHeadroom });
  }
  return devices;
}

/** The lengthwise ranges where a work area lies along the walkway (6.8 step 5). */
function workAreaRanges(occupancies: readonly Occupancy[], length: number): SpanRange[] {
  return mergeRanges(
    occupancies
      .filter((item) => isWorkArea(item.kind))
      .map((item) => ({ s1: Math.max(0, item.s1), s2: Math.min(length, item.s2) }))
      .filter((range) => range.s2 - range.s1 > LENGTH_TOLERANCE_M),
  );
}

/** Work areas are the hoarding, the blocks, and the materials (instructions.md 6.8). */
function isWorkArea(kind: OccupancyKind): boolean {
  switch (kind) {
    case "hoarding":
    case "block":
    case "material":
      return true;
    case "scaffold":
    case "fixed":
    case "carriageway_fence":
      return false;
  }
}

function mergeRanges(ranges: readonly SpanRange[]): SpanRange[] {
  const sorted = [...ranges].sort((a, b) => a.s1 - b.s1);
  const merged: { s1: number; s2: number }[] = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last !== undefined && range.s1 <= last.s2 + LENGTH_TOLERANCE_M) {
      last.s2 = Math.max(last.s2, range.s2);
    } else {
      merged.push({ s1: range.s1, s2: range.s2 });
    }
  }
  return merged;
}
