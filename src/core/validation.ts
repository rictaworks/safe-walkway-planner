import { atLeast, atMost, isAbove, isBelow } from "./tolerance";
import type {
  CriteriaSet,
  Defect,
  Occupancy,
  Segment,
  SiteInput,
} from "./types";

const MIN_WIDTH_M = 0.5;
const MAX_WIDTH_M = 30;
const MAX_SEGMENT_LENGTH_M = 500;
const MIN_WORK_HEIGHT_M = 0;
const MAX_WORK_HEIGHT_M = 200;

/** Settings that every judgement uses. A missing value blocks the plan. */
const ALWAYS_USED_SETTINGS = [
  "minVehicleLaneWidth",
  "signAdvanceDistance",
  "widthTolerance",
  "inspectionDeadlineJst",
] as const;

/** Settings used only when a detour condition is entered. */
const DETOUR_SETTINGS = ["maxCrossingDistance"] as const;

/**
 * Validates the planner's input (instructions.md 6.1).
 * Returns every defect in rule order. An empty list means the input is valid.
 * Input is never shortened or corrected: a defect is reported instead.
 */
export function validateSegmentInput(input: SiteInput, criteria: CriteriaSet): Defect[] {
  return [
    ...checkSegment(input.segment),
    ...input.occupancies.flatMap((occupancy) => checkOccupancy(occupancy, input.segment)),
    ...checkHeights(input),
    ...checkPedestrian(input),
    ...checkSettings(criteria, input.detour !== null),
  ];
}

function checkSegment(segment: Segment): Defect[] {
  const defects: Defect[] = [];
  const lengthValid =
    Number.isFinite(segment.length) && segment.length > 0 && atMost(segment.length, MAX_SEGMENT_LENGTH_M);
  if (!lengthValid) {
    defects.push({ code: "SEGMENT_LENGTH_INVALID", subject: "length" });
  }

  const widths: readonly [string, number][] = [
    ["sidewalkWidth", segment.sidewalkWidth],
    ["carriagewayWidth", segment.carriagewayWidth],
    ["outsideWidth", segment.outsideWidth],
  ];
  for (const [name, value] of widths) {
    if (!isWidthInRange(value)) {
      defects.push({ code: "WIDTH_INVALID", subject: name });
    }
  }
  return defects;
}

function isWidthInRange(value: number): boolean {
  return Number.isFinite(value) && atLeast(value, MIN_WIDTH_M) && atMost(value, MAX_WIDTH_M);
}

function checkOccupancy(occupancy: Occupancy, segment: Segment): Defect[] {
  const coordinates = [occupancy.s1, occupancy.s2, occupancy.y1, occupancy.y2];
  if (!coordinates.every(Number.isFinite)) {
    return [{ code: "OCCUPANCY_SHAPE_INVALID", subject: occupancy.id }];
  }

  const defects: Defect[] = [];
  if (!isBelow(occupancy.s1, occupancy.s2) || !isBelow(occupancy.y1, occupancy.y2)) {
    defects.push({ code: "OCCUPANCY_SHAPE_INVALID", subject: occupancy.id });
  }

  const beyondAlongSegment =
    isBelow(occupancy.s1, 0) ||
    isAbove(occupancy.s1, segment.length) ||
    isBelow(occupancy.s2, 0) ||
    isAbove(occupancy.s2, segment.length);
  const beyondAcrossSidewalk =
    isBelow(occupancy.y1, 0) ||
    (occupancy.kind !== "carriageway_fence" && isAbove(occupancy.y2, segment.sidewalkWidth));
  if (beyondAlongSegment || beyondAcrossSidewalk) {
    defects.push({ code: "OCCUPANCY_OUT_OF_SEGMENT", subject: occupancy.id });
  }
  return defects;
}

function checkHeights(input: SiteInput): Defect[] {
  const workHeight = input.overhead.workHeightMax;
  const defects: Defect[] = [];
  const heightValid =
    Number.isFinite(workHeight) &&
    atLeast(workHeight, MIN_WORK_HEIGHT_M) &&
    atMost(workHeight, MAX_WORK_HEIGHT_M);
  if (!heightValid) {
    defects.push({ code: "HEIGHT_INVALID", subject: "workHeightMax" });
  }

  input.overhead.tiers.forEach((tier, index) => {
    if (isAbove(tier.height, workHeight)) {
      defects.push({ code: "SHELF_ABOVE_WORK", subject: `tier-${index + 1}` });
    }
  });
  return defects;
}

function checkPedestrian(input: SiteInput): Defect[] {
  const { accessibleExpected, accessibleReason } = input.pedestrian;
  if (!accessibleExpected && accessibleReason.trim() === "") {
    return [{ code: "ACCESSIBILITY_REASON_REQUIRED", subject: null }];
  }
  return [];
}

function checkSettings(criteria: CriteriaSet, hasDetour: boolean): Defect[] {
  const names = hasDetour ? [...ALWAYS_USED_SETTINGS, ...DETOUR_SETTINGS] : ALWAYS_USED_SETTINGS;
  return names
    .filter((name) => criteria[name] === null)
    .map((name) => ({ code: "SETTING_MISSING", subject: name }));
}
