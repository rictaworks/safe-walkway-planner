import { traceCore } from "./adapter/core-trace";
import { assemblePlan, type Plan } from "../core/plan";
import { evaluateRouteA, evaluateRouteB, evaluateRouteD, recommendRoute } from "../core/routes";
import type { PlannedMeasure, RouteEvaluation, RouteName } from "../core/routes";
import type { CriteriaSet, Defect, SiteInput } from "../core/types";
import { validateSegmentInput } from "../core/validation";
import { loadMeasures, loadSigns, type StoredPlan } from "./storage/plan-rows";

/** The result of assembling a stored plan (6.13). A plan without a route cannot be assembled. */
export type Assembled =
  | { readonly kind: "planned"; readonly plan: Plan }
  | { readonly kind: "rejected"; readonly defects: readonly Defect[] }
  | { readonly kind: "no_route" };

/** The result of evaluating the three routes of a site (6.8 to 6.11). */
export interface SiteEvaluation {
  readonly inputDefects: readonly Defect[];
  readonly recommended: RouteName | null;
  readonly order: readonly RouteEvaluation[];
}

/**
 * Assembles a stored plan with the site input and the criteria given. The route and the temporary
 * walkway width are both set by a saved draft, so a plan with either missing has no route.
 */
export async function assembleStored(
  db: D1Database,
  ownerId: string,
  plan: StoredPlan,
  input: SiteInput,
  criteria: CriteriaSet,
  traceId: string,
): Promise<Assembled> {
  const route = plan.route;
  const walkwayWidth = plan.temporaryWalkwayWidth;
  if (route === null || walkwayWidth === null) {
    return { kind: "no_route" };
  }
  const planned = await loadMeasures(db, ownerId, plan.id);
  const signs = await loadSigns(db, ownerId, plan.id);
  const result = traceCore(traceId, "assemblePlan", () =>
    assemblePlan({
      input,
      criteria,
      temporaryWalkwayWidth: walkwayWidth,
      selectedRoute: route,
      reason: plan.reason,
      planned,
      signs,
    }),
  );
  if (result.status === "planned") {
    return { kind: "planned", plan: result.plan };
  }
  return { kind: "rejected", defects: result.defects };
}

/** Evaluates the three routes for a site and the planned measures. No state changes. */
export function evaluateSite(
  input: SiteInput,
  criteria: CriteriaSet,
  planned: readonly PlannedMeasure[],
  temporaryWalkwayWidth: number,
  traceId: string,
): SiteEvaluation {
  const inputDefects = traceCore(traceId, "validateSegmentInput", () => validateSegmentInput(input, criteria));
  if (inputDefects.length > 0) {
    return { inputDefects, recommended: null, order: [] };
  }
  const routeContext = { input, criteria, planned };
  const evaluations = [
    traceCore(traceId, "evaluateRouteA", () => evaluateRouteA(routeContext)),
    traceCore(traceId, "evaluateRouteB", () => evaluateRouteB({ ...routeContext, temporaryWalkwayWidth })),
    traceCore(traceId, "evaluateRouteD", () => evaluateRouteD(routeContext)),
  ];
  const ranking = traceCore(traceId, "recommendRoute", () => recommendRoute(evaluations));
  return { inputDefects: [], recommended: ranking.recommended, order: ranking.order };
}
