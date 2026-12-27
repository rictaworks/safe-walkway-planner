import { spanBoundaries } from "./spans";
import { atLeast, isBelow, LENGTH_TOLERANCE_M } from "./tolerance";
import type { CriteriaSet, Defect, Overhead } from "./types";

/** Number of shelf tiers the requirement asks for (6.6). 0 means no shelf is required. */
export type ShelfTierRequirement = 0 | 1 | 2;

/** What the work requires above the walkway (6.6). */
export interface OverheadRequirement {
  readonly shelfTiers: ShelfTierRequirement;
  readonly netCoverRequired: boolean;
  readonly defects: readonly Defect[];
}

/** A device that protects the walkway from falling objects (6.7). */
export type ProtectiveDevice =
  | {
      readonly kind: "shelf";
      readonly s1: number;
      readonly s2: number;
      /** Number of tiers in this shelf. */
      readonly tierCount: number;
      /** Outer edge of the shelf, measured from the building line (m). */
      readonly reachY: number;
    }
  | { readonly kind: "roof"; readonly s1: number; readonly s2: number; readonly headroom: number }
  | { readonly kind: "net"; readonly s1: number; readonly s2: number };

export interface ProtectionQuery {
  readonly walkwayY1: number;
  readonly walkwayY2: number;
  readonly segmentLength: number;
  readonly devices: readonly ProtectiveDevice[];
  readonly protectionReach: number;
  readonly requiredHeadroom: number;
  readonly requirement: Pick<OverheadRequirement, "shelfTiers" | "netCoverRequired">;
}

/** A range along the segment, in metres from 0. */
export interface SpanRange {
  readonly s1: number;
  readonly s2: number;
}

/**
 * Horizontal reach of the falling-object protection zone (6.5): the larger of the
 * configured minimum and the work height divided by the tangent of the fall angle.
 * Throws for a fall angle outside (0, 90) degrees, because no reach can be computed then.
 */
export function protectionReach(workHeightMax: number, criteria: CriteriaSet): number {
  const angle = criteria.protectionAngleDeg;
  if (!(angle > 0 && angle < 90)) {
    throw new RangeError("protectionAngleDeg must be greater than 0 and less than 90");
  }
  const angularReach = workHeightMax / Math.tan((angle * Math.PI) / 180);
  return Math.max(criteria.protectionDistanceMin, angularReach);
}

/**
 * The shelf tiers and net cover that the work requires (6.6), and the defects of the
 * shelves, roofs, and scaffolds that the planner has entered. A required shelf that has not
 * been entered is not a defect here: the plan adds it as a measure, which 6.7 then checks.
 */
export function requiredOverheadProtection(
  overhead: Overhead,
  criteria: CriteriaSet,
): OverheadRequirement {
  const height = overhead.workHeightMax;
  let shelfTiers: ShelfTierRequirement = 0;
  if (atLeast(height, criteria.shelfTwoTierHeight)) {
    shelfTiers = 2;
  } else if (atLeast(height, criteria.shelfOneTierHeight)) {
    shelfTiers = 1;
  }

  const hasScaffold = overhead.scaffoldHeadroom !== null;
  const netCoverRequired = shelfTiers === 0 && (overhead.facadeDeteriorated || hasScaffold);

  const defects: Defect[] = [];
  if (overhead.tiers.length > 0) {
    const lowestTier = Math.min(...overhead.tiers.map((tier) => tier.height));
    if (shelfTiers > 0 && isBelow(lowestTier, height - criteria.lowestShelfMaxGap)) {
      defects.push({ code: "LOWEST_SHELF_TOO_LOW", subject: null });
    }
    if (isBelow(lowestTier, criteria.minHeadroom)) {
      defects.push({ code: "HEADROOM_INSUFFICIENT", subject: "shelf" });
    }
  }
  if (overhead.coveredWalkway && overhead.roofHeadroom !== null && isBelow(overhead.roofHeadroom, criteria.minHeadroom)) {
    defects.push({ code: "HEADROOM_INSUFFICIENT", subject: "roof" });
  }
  if (hasScaffold && isBelow(overhead.scaffoldHeadroom ?? 0, criteria.minHeadroom)) {
    defects.push({ code: "HEADROOM_INSUFFICIENT", subject: "scaffold" });
  }

  return { shelfTiers, netCoverRequired, defects };
}

/**
 * Returns the parts of the segment where the protected part of the walkway is not under a
 * qualifying device (6.7). Only the part of the walkway closer to the building than the
 * protection reach needs protection. A shelf qualifies when it has enough tiers and reaches the
 * outer edge of that part. A roof qualifies when its headroom is enough. A net qualifies only
 * when the requirement is a net cover. Devices are never assumed to cover more than their span.
 */
export function isUnderProtection(query: ProtectionQuery): SpanRange[] {
  const outerEdge = Math.min(query.walkwayY2, query.protectionReach);
  if (!isBelow(query.walkwayY1, outerEdge)) {
    return [];
  }

  const qualifying = query.devices.filter((device) => qualifies(device, query, outerEdge));
  const bounds = spanBoundaries(
    query.segmentLength,
    query.devices.flatMap((device) => [device.s1, device.s2]),
  );

  const unprotected: { s1: number; s2: number }[] = [];
  for (let index = 0; index + 1 < bounds.length; index += 1) {
    const s1 = bounds[index] ?? 0;
    const s2 = bounds[index + 1] ?? query.segmentLength;
    const covered = qualifying.some(
      (device) => device.s1 <= s1 + LENGTH_TOLERANCE_M && device.s2 >= s2 - LENGTH_TOLERANCE_M,
    );
    if (covered) {
      continue;
    }
    const last = unprotected[unprotected.length - 1];
    if (last !== undefined && s1 <= last.s2 + LENGTH_TOLERANCE_M) {
      last.s2 = s2;
    } else {
      unprotected.push({ s1, s2 });
    }
  }
  return unprotected;
}

function qualifies(device: ProtectiveDevice, query: ProtectionQuery, outerEdge: number): boolean {
  switch (device.kind) {
    case "shelf":
      return (
        device.tierCount >= query.requirement.shelfTiers && atLeast(device.reachY, outerEdge)
      );
    case "roof":
      return atLeast(device.headroom, query.requiredHeadroom);
    case "net":
      return query.requirement.netCoverRequired;
  }
}
