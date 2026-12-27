import type { Context } from "hono";
import { conflict, failWith, invalidInput } from "../adapter/errors";
import { newRandomToken } from "../adapter/ids";
import { traceCore } from "../adapter/core-trace";
import type { AdapterEnv } from "../adapter/types";
import { evaluateRouteA, evaluateRouteB, evaluateRouteD, recommendRoute } from "../../core/routes";
import type { PlannedMeasure } from "../../core/routes";
import { assemblePlan, type Plan } from "../../core/plan";
import { buildChecklist } from "../../core/checklist";
import type { Defect, CriteriaSet } from "../../core/types";
import { validateSegmentInput } from "../../core/validation";
import { transitionPlan, transitionSite } from "../../core/transitions";
import { parseDraftBody, parseEvaluateBody, parseReturnBody } from "../input/plan";
import { loadSite } from "../storage/site-input";
import { criteriaOf, notFound, ownerIdOf, readBody, traceIdOf } from "./context";
import {
  findPlan,
  insertDraftPlan,
  loadMeasures,
  loadSigns,
  markDraft,
  markReturned,
  markSubmitted,
  nextPlanVersion,
  recordApproval,
  saveDraft,
  type StoredPlan,
} from "../storage/plan-rows";
import { loadMarkers } from "../storage/inspection-rows";

/** The result of assembling a stored plan (6.13). A plan without a route cannot be assembled. */
type Assembled =
  | { readonly kind: "planned"; readonly plan: Plan }
  | { readonly kind: "rejected"; readonly defects: readonly Defect[] }
  | { readonly kind: "no_route" };

type Refused = Exclude<Assembled, { readonly kind: "planned" }>;

/** POST /api/plan/evaluate: evaluates the three routes for the site and the planned measures. No state changes. */
export function evaluatePlanRoute() {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const owner = ownerIdOf(context);
    const site = await loadSite(context.env.DB, owner);
    const criteria = await criteriaOf(context, owner);
    if (site === null) {
      return notFound(context);
    }
    if (criteria === null) {
      return conflict(context, "SETTING_MISSING");
    }
    const parsed = parseEvaluateBody(await readBody(context));
    if (!parsed.ok) {
      return invalidInput(context, parsed.field);
    }
    const trace = traceIdOf(context);
    const inputDefects = traceCore(trace, "validateSegmentInput", () => validateSegmentInput(site.input, criteria));
    if (inputDefects.length > 0) {
      return context.json({ inputDefects, recommended: null, evaluations: [] });
    }
    const routeContext = { input: site.input, criteria, planned: parsed.value.planned };
    const evaluations = [
      traceCore(trace, "evaluateRouteA", () => evaluateRouteA(routeContext)),
      traceCore(trace, "evaluateRouteB", () =>
        evaluateRouteB({ ...routeContext, temporaryWalkwayWidth: parsed.value.temporaryWalkwayWidth }),
      ),
      traceCore(trace, "evaluateRouteD", () => evaluateRouteD(routeContext)),
    ];
    const ranking = traceCore(trace, "recommendRoute", () => recommendRoute(evaluations));
    return context.json({ inputDefects: [], recommended: ranking.recommended, evaluations: ranking.order });
  };
}

/** POST /api/plans: starts a new draft for the site. */
export function createPlanRoute() {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const owner = ownerIdOf(context);
    const site = await loadSite(context.env.DB, owner);
    if (site === null) {
      return notFound(context);
    }
    const version = await nextPlanVersion(context.env.DB, owner, site.id);
    const planId = newRandomToken(16);
    await insertDraftPlan(context.env.DB, owner, site.id, planId, version);
    return context.json({ planId, status: "draft", version }, 201);
  };
}

/** PUT /api/plans/{planId}: saves the draft. Only a draft can be saved (6.13). */
export function saveDraftRoute() {
  return withPlan(async (context, owner, plan) => {
    const edit = transitionPlan(plan.status, "edit", { assemblyPassed: false, reason: "" });
    if (edit.status === "error") {
      return conflict(context, edit.code);
    }
    const parsed = parseDraftBody(await readBody(context));
    if (!parsed.ok) {
      return invalidInput(context, parsed.field);
    }
    await saveDraft(context.env.DB, owner, plan.id, parsed.value);
    return context.json({ planId: plan.id, status: "draft" });
  });
}

/** POST /api/plans/{planId}/submit: assembles the plan and submits it when it passes (6.13). */
export function submitPlanRoute(now: () => number) {
  return withPlan(async (context, owner, plan) => {
    const assembled = await assemble(context, owner, plan);
    // A draft that does not pass is answered with its defects, not with a state error.
    if (assembled.kind !== "planned" && plan.status === "draft") {
      return refusedResponse(context, assembled);
    }
    const result = transitionPlan(plan.status, "submit", {
      assemblyPassed: assembled.kind === "planned",
      reason: plan.reason,
    });
    if (result.status === "error") {
      return conflict(context, result.code);
    }
    await markSubmitted(context.env.DB, owner, plan.id, now());
    return context.json({ planId: plan.id, status: "submitted" });
  });
}

/**
 * POST /api/plans/{planId}/approve: approves a submitted plan. The plan is assembled again, the
 * check items are saved, and the site becomes ready. The markers are made with the first approval.
 */
export function approvePlanRoute(now: () => number) {
  return withPlan(async (context, owner, plan) => {
    const site = await loadSite(context.env.DB, owner);
    if (site === null) {
      return notFound(context);
    }
    const assembled = await assemble(context, owner, plan);
    const result = transitionPlan(plan.status, "approve", {
      assemblyPassed: assembled.kind === "planned",
      reason: plan.reason,
    });
    if (result.status === "error") {
      return conflict(context, result.code);
    }
    if (assembled.kind !== "planned") {
      return refusedResponse(context, assembled);
    }
    if (site.status === "working" || site.status === "completed") {
      return conflict(context, "SITE_LOCKED");
    }
    const trace = traceIdOf(context);
    if (site.status === "planning") {
      const siteResult = traceCore(trace, "transitionSite", () => transitionSite("planning", "plan_approved", true));
      if (siteResult.status === "error") {
        return conflict(context, siteResult.code);
      }
    }
    const checklist = traceCore(trace, "buildChecklist", () => buildChecklist(assembled.plan, site.registration));
    await recordApproval(
      context.env.DB,
      owner,
      site.id,
      plan.id,
      assembled.plan,
      checklist,
      site.status === "planning",
      now(),
    );
    const markers = await loadMarkers(context.env.DB, owner, site.id);
    return context.json({ planId: plan.id, status: "approved", siteStatus: "ready", checkItems: checklist, markers });
  });
}

/** POST /api/plans/{planId}/return: returns a submitted plan with the reason (6.13). */
export function returnPlanRoute() {
  return withPlan(async (context, owner, plan) => {
    const parsed = parseReturnBody(await readBody(context));
    if (!parsed.ok) {
      return invalidInput(context, parsed.field);
    }
    const result = transitionPlan(plan.status, "return", { assemblyPassed: false, reason: parsed.value.reason });
    if (result.status === "error") {
      return conflict(context, result.code);
    }
    await markReturned(context.env.DB, owner, plan.id, parsed.value.reason);
    return context.json({ planId: plan.id, status: "returned" });
  });
}

/** POST /api/plans/{planId}/revise: a returned plan becomes a draft again, with the same id. */
export function revisePlanRoute() {
  return withPlan(async (context, owner, plan) => {
    const result = transitionPlan(plan.status, "revise", { assemblyPassed: false, reason: "" });
    if (result.status === "error") {
      return conflict(context, result.code);
    }
    await markDraft(context.env.DB, owner, plan.id);
    return context.json({ planId: plan.id, status: "draft" });
  });
}

type PlanHandler = (context: Context<AdapterEnv>, owner: string, plan: StoredPlan) => Promise<Response>;

/**
 * Finds the plan of the owner and passes it to the handler. A plan of another session and a
 * missing plan are both answered with NOT_FOUND (instructions.md 11.3).
 */
function withPlan(handler: PlanHandler) {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const owner = ownerIdOf(context);
    const planId = context.req.param("planId") ?? "";
    const plan = await findPlan(context.env.DB, owner, planId);
    if (plan === null) {
      return notFound(context);
    }
    return handler(context, owner, plan);
  };
}

/**
 * Assembles a stored plan with the current site input and criteria. The temporary walkway width
 * and the route are both set by a saved draft, so a plan with either missing has no route.
 */
async function assemble(context: Context<AdapterEnv>, owner: string, plan: StoredPlan): Promise<Assembled> {
  const site = await loadSite(context.env.DB, owner);
  const criteria: CriteriaSet | null = await criteriaOf(context, owner);
  if (site === null || criteria === null) {
    throw new Error("a session without its site or its settings");
  }
  const route = plan.route;
  const walkwayWidth = plan.temporaryWalkwayWidth;
  if (route === null || walkwayWidth === null) {
    return { kind: "no_route" };
  }
  const planned: PlannedMeasure[] = await loadMeasures(context.env.DB, owner, plan.id);
  const signs = await loadSigns(context.env.DB, owner, plan.id);
  const result = traceCore(traceIdOf(context), "assemblePlan", () =>
    assemblePlan({
      input: site.input,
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

/** A plan that cannot be approved or submitted: no route chosen, or the defects of the assembly. */
function refusedResponse(context: Context<AdapterEnv>, refused: Refused): Response {
  if (refused.kind === "no_route") {
    return conflict(context, "ROUTE_NOT_SELECTED");
  }
  return failWith(context, 422, "ASSEMBLY_REJECTED", { defects: refused.defects });
}
