import { requiredClearance } from "./clearance";
import type { ChecklistItem, ChecklistKey } from "./checklist";
import { computeSidewalkGaps } from "./gaps";
import type { Plan } from "./plan";
import { widestSidewalkPath } from "./path";
import { isBelow } from "./tolerance";

/** ok: walkway open. fix_today: fix before the day ends. stop: walkway closed (6.17). */
export type InspectionVerdict = "ok" | "fix_today" | "stop";

/** What staff do after the verdict (6.17 step 3 and step 4). */
export type InspectionAction = "open" | "fix_today" | "close_detour" | "close_staff";

/**
 * Whether the measured width differs from the planned width (6.17 step 1). This is a note only.
 * not_checked: no measured width, or the tolerance or planned width is not known.
 */
export type PlanDifference = "none" | "differs" | "not_checked";

/** The result that the inspector recorded for one checklist item. */
export interface ItemResult {
  readonly key: ChecklistKey;
  readonly good: boolean;
}

/** One inspection record. An item with no result counts as bad: it was not confirmed. */
export interface InspectionRecord {
  /** The measured narrowest width (m), or null when it was not measured. */
  readonly measuredWidth: number | null;
  readonly results: readonly ItemResult[];
}

export interface InspectionJudgement {
  readonly verdict: InspectionVerdict;
  readonly action: InspectionAction;
  /** The items that are still bad after the fix records are applied, in checklist order. */
  readonly badItems: readonly ChecklistItem[];
  readonly planDifference: PlanDifference;
}

/**
 * Judges one inspection against the plan (instructions.md 6.17). A fix record makes an item
 * good. A critical bad item stops the walkway. A fix-today bad item needs the same-day fix.
 * Otherwise the walkway is open.
 */
export function judgeInspection(
  plan: Plan,
  checklist: readonly ChecklistItem[],
  record: InspectionRecord,
  fixes: readonly ChecklistKey[],
): InspectionJudgement {
  const required = requiredClearance(plan.input.pedestrian, plan.criteria).width;
  const measured = record.measuredWidth;
  const measuredBad = measured === null || isBelow(measured, required);
  const fixed = new Set(fixes);
  const resultOf = new Map(record.results.map((result) => [result.key, result.good] as const));

  const badItems = checklist.filter((item) => {
    if (fixed.has(item.key)) {
      return false;
    }
    if (item.key === "measured_width") {
      return measuredBad;
    }
    return resultOf.get(item.key) !== true;
  });

  const verdict = verdictOf(badItems);
  return {
    verdict,
    action: actionOf(verdict, plan),
    badItems,
    planDifference: planDifferenceOf(plan, measured),
  };
}

function verdictOf(badItems: readonly ChecklistItem[]): InspectionVerdict {
  if (badItems.some((item) => item.severity === "critical")) {
    return "stop";
  }
  return badItems.length > 0 ? "fix_today" : "ok";
}

function actionOf(verdict: InspectionVerdict, plan: Plan): InspectionAction {
  switch (verdict) {
    case "ok":
      return "open";
    case "fix_today":
      return "fix_today";
    case "stop": {
      const detourPasses = plan.evaluations.some(
        (evaluation) => evaluation.route === "D" && evaluation.verdict === "pass",
      );
      return detourPasses ? "close_detour" : "close_staff";
    }
  }
}

function planDifferenceOf(plan: Plan, measured: number | null): PlanDifference {
  const planned = plannedWidthOf(plan);
  const tolerance = plan.criteria.widthTolerance;
  if (measured === null || planned === null || tolerance === null) {
    return "not_checked";
  }
  return isBelow(measured, planned - tolerance) ? "differs" : "none";
}

/**
 * The narrowest width that the chosen route plans (m): the bottleneck of route A, the temporary
 * walkway of route B, and the opposite sidewalk entry of route D (6.16 step 1).
 */
function plannedWidthOf(plan: Plan): number | null {
  switch (plan.selectedRoute) {
    case "A": {
      const path = widestSidewalkPath(computeSidewalkGaps(plan.input.segment, plan.input.occupancies));
      return path.status === "found" ? path.bottleneckWidth : null;
    }
    case "B": {
      const walkway = plan.evaluations.find((evaluation) => evaluation.route === "B")?.walkway[0];
      return walkway === undefined ? null : walkway.yb - walkway.ya;
    }
    case "D":
      return plan.input.detour?.oppositeWidth ?? null;
  }
}
