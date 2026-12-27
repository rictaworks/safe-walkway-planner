import type { RouteEvaluation } from "./routes";
import { atLeast, atMost, isBelow } from "./tolerance";
import type { CriteriaSet, Defect, Segment, Sign } from "./types";

/**
 * Checks the signs of the chosen route (instructions.md 6.12). Returns the defects found, which
 * is empty when the signs are acceptable.
 *
 * The pedestrian guidance sign must stand at least the advance distance before the point where
 * the walkway branches, on the side the pedestrian approaches from: before the start of the
 * segment and past its finish. The same check applies to route D, whose detour is also shown
 * with a guidance sign. A route without a walkway (D) has no walkway band to check.
 */
export function checkSigns(
  signs: readonly Sign[],
  selected: RouteEvaluation,
  segment: Segment,
  criteria: CriteriaSet,
): Defect[] {
  const defects: Defect[] = [];

  const advance = criteria.signAdvanceDistance;
  if (advance === null) {
    defects.push({ code: "SETTING_MISSING", subject: "signAdvanceDistance" });
  } else {
    if (!hasGuidance(signs, (s) => atMost(s, -advance))) {
      defects.push({ code: "PEDESTRIAN_SIGN_MISSING", subject: "start" });
    }
    if (!hasGuidance(signs, (s) => atLeast(s, segment.length + advance))) {
      defects.push({ code: "PEDESTRIAN_SIGN_MISSING", subject: "finish" });
    }
  }

  for (const sign of signs) {
    if (sign.content === "carriageway_avoidance" && sign.visibleToPedestrians) {
      defects.push({ code: "SIGN_DIRECTS_TO_CARRIAGEWAY", subject: sign.id });
    }
  }

  const walkway = selected.walkway;
  if (walkway.length > 0) {
    const y1 = Math.min(...walkway.map((station) => station.ya));
    const y2 = Math.max(...walkway.map((station) => station.yb));
    for (const sign of signs) {
      const withinSegment = atLeast(sign.s, 0) && atMost(sign.s, segment.length);
      const withinBand = atLeast(sign.y, y1) && atMost(sign.y, y2);
      if (withinSegment && withinBand && isBelow(sign.bottomHeight, criteria.minHeadroom)) {
        defects.push({ code: "SIGN_IN_WALKWAY", subject: sign.id });
      }
    }
  }

  return defects;
}

function hasGuidance(signs: readonly Sign[], reaches: (s: number) => boolean): boolean {
  return signs.some((sign) => sign.content === "pedestrian_route_guidance" && reaches(sign.s));
}
