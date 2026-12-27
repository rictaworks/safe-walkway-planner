import type { CriteriaSet, PedestrianSituation } from "./types";

/** The walkway width and headroom that pedestrians need (instructions.md 6.2). */
export interface RequiredClearance {
  readonly width: number;
  readonly headroom: number;
}

/**
 * Takes the largest of the applicable minimum widths. The minimum for pedestrians
 * who are not expected to be accessible users is always a candidate.
 */
export function requiredClearance(
  pedestrian: PedestrianSituation,
  criteria: CriteriaSet,
): RequiredClearance {
  const candidates: number[] = [criteria.minWidthNotAccessible];
  if (pedestrian.accessibleExpected) {
    candidates.push(criteria.minWidthAccessible);
  }
  if (pedestrian.busy) {
    candidates.push(criteria.minWidthBusy);
  }
  return { width: Math.max(...candidates), headroom: criteria.minHeadroom };
}
