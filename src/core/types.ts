/**
 * Domain types for the walkway planner (instructions.md sections 3, 12, 15).
 * Units: lengths and heights in metres, angles in degrees, clock times as "HH:MM" (JST).
 * s is the position along the segment; y is the distance from the building line (y = 0).
 */

/** Kinds of occupancy on the sidewalk. "carriageway_fence" may extend past the sidewalk width (6.1). */
export type OccupancyKind =
  | "hoarding"
  | "block"
  | "material"
  | "scaffold"
  | "fixed"
  | "carriageway_fence";

/** Kinds of crossing used for detours (6.10). */
export type CrossingKind = "signalized" | "marked" | "none";

/** One straight sidewalk segment facing the site. */
export interface Segment {
  /** Length along s, from 0 to length (m). */
  readonly length: number;
  /** Distance from the building line to the curb (m). */
  readonly sidewalkWidth: number;
  /** Whether the curb has a step. */
  readonly curbStep: boolean;
  /** Width of the carriageway (m). */
  readonly carriagewayWidth: number;
  /** Width of on-street parking along the carriageway edge (m). 0 when there is none. */
  readonly parkingWidth: number;
  /** Usable sidewalk width beyond both ends of the segment (m). */
  readonly outsideWidth: number;
}

/** A rectangle of occupancy: [s1, s2] along the segment and [y1, y2] across the sidewalk. */
export interface Occupancy {
  readonly id: string;
  readonly kind: OccupancyKind;
  readonly s1: number;
  readonly s2: number;
  readonly y1: number;
  readonly y2: number;
}

/** One tier of protective shelf above the walkway. */
export interface ShelfTier {
  /** Height of the tier above the ground (m). */
  readonly height: number;
  /** How far the tier reaches from the building line (m). */
  readonly reachY: number;
}

/** Work height and overhead conditions of the building. */
export interface Overhead {
  /** Highest point of the work (m). */
  readonly workHeightMax: number;
  readonly facadeDeteriorated: boolean;
  /** Effective headroom under the scaffold (m). null when there is no scaffold above the walkway. */
  readonly scaffoldHeadroom: number | null;
  readonly coveredWalkway: boolean;
  /** Headroom under the covered walkway roof (m). null when there is no covered walkway. */
  readonly roofHeadroom: number | null;
  readonly tiers: readonly ShelfTier[];
}

/** Pedestrian situation entered by the planner (P-05). */
export interface PedestrianSituation {
  readonly busy: boolean;
  readonly accessibleExpected: boolean;
  /** Required when accessibleExpected is false. */
  readonly accessibleReason: string;
}

/** Conditions for a detour via the opposite sidewalk (P-06). */
export interface DetourCondition {
  /** Distance from the start of the segment to the nearest crossing (m). */
  readonly startCrossing: number;
  /** Distance from the end of the segment to the nearest crossing (m). */
  readonly endCrossing: number;
  readonly crossingKind: CrossingKind;
  /** Effective width of the opposite sidewalk (m). */
  readonly oppositeWidth: number;
  /** Whether the crossing is step-free. */
  readonly stepFree: boolean;
}

/**
 * Everything the planner enters for one site, passed to the Domain Core as one value.
 * Section 6.1 needs the detour and pedestrian inputs as well, so they are part of this value.
 */
export interface SiteInput {
  readonly segment: Segment;
  readonly occupancies: readonly Occupancy[];
  readonly overhead: Overhead;
  readonly pedestrian: PedestrianSituation;
  /** null when no detour condition is entered. */
  readonly detour: DetourCondition | null;
}

/**
 * The criteria set (instructions.md 1.3). A null value means the adopter has not set it.
 * The five nullable settings are the ones the design leaves to the adopter.
 */
export interface CriteriaSet {
  readonly minWidthNotAccessible: number;
  readonly minWidthAccessible: number;
  readonly minWidthBusy: number;
  readonly minHeadroom: number;
  readonly protectionDistanceMin: number;
  readonly protectionAngleDeg: number;
  readonly shelfOneTierHeight: number;
  readonly shelfTwoTierHeight: number;
  readonly lowestShelfMaxGap: number;
  readonly minVehicleLaneWidth: number | null;
  readonly maxCrossingDistance: number | null;
  readonly signAdvanceDistance: number | null;
  readonly widthTolerance: number | null;
  readonly inspectionDeadlineJst: string | null;
}

/** Defect codes returned by the Domain Core: input (6.1), overhead protection (6.6), signs (6.12), and plan assembly (6.13). */
export type DefectCode =
  | "SEGMENT_LENGTH_INVALID"
  | "WIDTH_INVALID"
  | "OCCUPANCY_SHAPE_INVALID"
  | "OCCUPANCY_OUT_OF_SEGMENT"
  | "HEIGHT_INVALID"
  | "SHELF_ABOVE_WORK"
  | "ACCESSIBILITY_REASON_REQUIRED"
  | "SETTING_MISSING"
  | "LOWEST_SHELF_TOO_LOW"
  | "HEADROOM_INSUFFICIENT"
  | "PEDESTRIAN_SIGN_MISSING"
  | "SIGN_DIRECTS_TO_CARRIAGEWAY"
  | "SIGN_IN_WALKWAY"
  | "SELECTED_ROUTE_FAILS"
  | "MEASURE_MISSING"
  | "REASON_REQUIRED";

/** One input defect. subject names the field, occupancy, or setting concerned. */
export interface Defect {
  readonly code: DefectCode;
  readonly subject: string | null;
}

/** What a sign says (instructions.md 6.12). */
export type SignContent = "pedestrian_route_guidance" | "carriageway_avoidance" | "other";

/** A sign that the planner has placed. */
export interface Sign {
  readonly id: string;
  readonly content: SignContent;
  /** Position along the segment (m). Values below 0 or above the length are outside the segment. */
  readonly s: number;
  /** Distance from the building line (m). */
  readonly y: number;
  /** Height of the lower edge of the sign above the ground (m). */
  readonly bottomHeight: number;
  /** Whether the face of the sign is seen by pedestrians. */
  readonly visibleToPedestrians: boolean;
}

/** A range of calendar dates in JST, as "YYYY-MM-DD" (both ends included). */
export interface DatePeriod {
  readonly from: string;
  readonly to: string;
}

/** The site registration (P-01): the construction period and whether the walkway opens at night. */
export interface SiteRegistration {
  readonly period: DatePeriod;
  readonly nightOpen: boolean;
}
