/**
 * State transitions for a plan (instructions.md 6.14, state diagram 16.1) and for a site
 * (6.15, state diagram 16.2). Each function returns the new state, or the error code of the
 * invalid operation. Neither function changes anything else.
 */

/** The states of a plan. An approved version is never changed; a change starts a new draft. */
export type PlanState = "draft" | "submitted" | "returned" | "approved" | "superseded";

export type PlanOperation = "submit" | "approve" | "return" | "revise" | "supersede" | "edit";

export interface PlanOperationContext {
  /** Whether plan assembly (6.13) passed with no defects. */
  readonly assemblyPassed: boolean;
  /** The reason given for a return. */
  readonly reason: string;
}

export type PlanTransitionCode = "INVALID_TRANSITION" | "PLAN_LOCKED" | "REASON_REQUIRED";

export type PlanTransitionResult =
  | { readonly status: "ok"; readonly state: PlanState }
  | { readonly status: "error"; readonly code: PlanTransitionCode };

/** The states of a site (instructions.md 16.2). */
export type SiteState = "planning" | "ready" | "working" | "completed";

export type SiteOperation = "plan_approved" | "start" | "complete";

export type SiteTransitionCode = "INVALID_TRANSITION" | "NO_APPROVED_PLAN" | "SITE_COMPLETED";

export type SiteTransitionResult =
  | { readonly status: "ok"; readonly state: SiteState }
  | { readonly status: "error"; readonly code: SiteTransitionCode };

/** Moves a plan from one state to another by an operation (6.14). */
export function transitionPlan(
  state: PlanState,
  operation: PlanOperation,
  context: PlanOperationContext,
): PlanTransitionResult {
  switch (state) {
    case "draft":
      if (operation === "submit") {
        return context.assemblyPassed ? planOk("submitted") : planError("INVALID_TRANSITION");
      }
      if (operation === "edit") {
        return planOk("draft");
      }
      return planError("INVALID_TRANSITION");
    case "submitted":
      if (operation === "approve") {
        return planOk("approved");
      }
      if (operation === "return") {
        return context.reason.trim() === "" ? planError("REASON_REQUIRED") : planOk("returned");
      }
      return planError("INVALID_TRANSITION");
    case "returned":
      if (operation === "revise") {
        return planOk("draft");
      }
      return planError("INVALID_TRANSITION");
    case "approved":
      if (operation === "supersede") {
        return planOk("superseded");
      }
      if (operation === "edit") {
        return planError("PLAN_LOCKED");
      }
      return planError("INVALID_TRANSITION");
    case "superseded":
      // A superseded version was approved too, so it stays locked as well.
      if (operation === "edit") {
        return planError("PLAN_LOCKED");
      }
      return planError("INVALID_TRANSITION");
  }
}

/** Moves a site from one state to another by an operation (6.15). */
export function transitionSite(
  state: SiteState,
  operation: SiteOperation,
  hasApprovedPlan: boolean,
): SiteTransitionResult {
  switch (state) {
    case "planning":
      if (operation === "plan_approved") {
        return hasApprovedPlan ? siteOk("ready") : siteError("INVALID_TRANSITION");
      }
      if (operation === "start") {
        return siteError("NO_APPROVED_PLAN");
      }
      return siteError("INVALID_TRANSITION");
    case "ready":
      if (operation === "start") {
        return hasApprovedPlan ? siteOk("working") : siteError("NO_APPROVED_PLAN");
      }
      return siteError("INVALID_TRANSITION");
    case "working":
      if (operation === "complete") {
        return siteOk("completed");
      }
      return siteError("INVALID_TRANSITION");
    case "completed":
      return siteError("SITE_COMPLETED");
  }
}

function planOk(state: PlanState): PlanTransitionResult {
  return { status: "ok", state };
}

function planError(code: PlanTransitionCode): PlanTransitionResult {
  return { status: "error", code };
}

function siteOk(state: SiteState): SiteTransitionResult {
  return { status: "ok", state };
}

function siteError(code: SiteTransitionCode): SiteTransitionResult {
  return { status: "error", code };
}
