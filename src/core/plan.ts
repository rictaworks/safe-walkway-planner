import { requiredOverheadProtection } from "./protection";
import { checkSigns } from "./signs";
import {
  evaluateRouteA,
  evaluateRouteB,
  evaluateRouteD,
  recommendRoute,
  type PlannedMeasure,
  type RouteEvaluation,
  type RouteName,
} from "./routes";
import type { CriteriaSet, Defect, Sign, SiteInput } from "./types";
import { validateSegmentInput } from "./validation";

/** What the planner enters to assemble a plan (instructions.md 6.13). */
export interface AssemblyRequest {
  readonly input: SiteInput;
  readonly criteria: CriteriaSet;
  /** Width of the temporary walkway for route B (m). */
  readonly temporaryWalkwayWidth: number;
  readonly selectedRoute: RouteName;
  /** Why the planner chose this route. Required when it is not the recommended one. */
  readonly reason: string;
  readonly planned: readonly PlannedMeasure[];
  readonly signs: readonly Sign[];
}

/** An assembled plan. Its inputs are copies, so later changes do not alter it. */
export interface Plan {
  /** All three routes, in the order of recommendRoute. */
  readonly evaluations: readonly RouteEvaluation[];
  readonly recommended: RouteName | null;
  readonly selectedRoute: RouteName;
  readonly reason: string;
  readonly measures: readonly PlannedMeasure[];
  readonly signs: readonly Sign[];
  /** The site input the plan was made from. The inspection items come from it (6.16). */
  readonly input: SiteInput;
  /** The criteria set at assembly time (6.13 step 7). */
  readonly criteria: CriteriaSet;
}

export type AssemblyResult =
  | { readonly status: "planned"; readonly plan: Plan }
  | { readonly status: "rejected"; readonly defects: readonly Defect[] };

/**
 * Assembles a plan, or returns the defects that block it (instructions.md 6.13). The checks run
 * in the order of the design. The chosen route is never replaced by another one.
 */
export function assemblePlan(request: AssemblyRequest): AssemblyResult {
  const { input, criteria, temporaryWalkwayWidth, selectedRoute, reason, planned, signs } = request;

  const inputDefects = validateSegmentInput(input, criteria);
  if (inputDefects.length > 0) {
    return rejected(inputDefects);
  }

  const context = { input, criteria, planned };
  const evaluations = [
    evaluateRouteA(context),
    evaluateRouteB({ ...context, temporaryWalkwayWidth }),
    evaluateRouteD(context),
  ];
  const ranking = recommendRoute(evaluations);

  const selected = evaluations.find((evaluation) => evaluation.route === selectedRoute);
  if (selected === undefined || (selected.verdict !== "pass" && selected.verdict !== "pending")) {
    return rejected([{ code: "SELECTED_ROUTE_FAILS", subject: null }]);
  }
  if (selected.verdict === "pending") {
    const missing = selected.requiredMeasures
      .filter((measure) => !measure.planned)
      .map((measure): Defect => ({ code: "MEASURE_MISSING", subject: measure.kind }));
    return rejected(missing);
  }

  if (ranking.recommended !== selectedRoute && reason.trim() === "") {
    return rejected([{ code: "REASON_REQUIRED", subject: null }]);
  }

  const signDefects = checkSigns(signs, selected, input.segment, criteria);
  if (signDefects.length > 0) {
    return rejected(signDefects);
  }

  const overheadDefects = requiredOverheadProtection(input.overhead, criteria).defects;
  if (overheadDefects.length > 0) {
    return rejected(overheadDefects);
  }

  return {
    status: "planned",
    plan: {
      evaluations: ranking.order,
      recommended: ranking.recommended,
      selectedRoute,
      reason,
      measures: structuredClone(planned),
      signs: structuredClone(signs),
      input: structuredClone(input),
      criteria: structuredClone(criteria),
    },
  };
}

function rejected(defects: readonly Defect[]): AssemblyResult {
  return { status: "rejected", defects };
}
