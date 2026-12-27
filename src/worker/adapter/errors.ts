import type { Context } from "hono";
import type { AdapterEnv } from "./types";

/** The stable error codes of the adapter (instructions.md 7). Human-readable text is not returned here. */
export type ErrorCode =
  | "SESSION_REQUIRED"
  | "SESSION_EXPIRED"
  | "CSRF_INVALID"
  | "HONEYPOT_FILLED"
  | "NOT_FOUND"
  | "INTERNAL_ERROR"
  | "INVALID_INPUT"
  | "INVALID_TRANSITION"
  | "PLAN_LOCKED"
  | "REASON_REQUIRED"
  | "ROUTE_NOT_SELECTED"
  | "NO_APPROVED_PLAN"
  | "SITE_LOCKED"
  | "SITE_COMPLETED"
  | "ITEM_NOT_BAD"
  | "SETTING_MISSING"
  | "INVALID_TIME"
  | "ASSEMBLY_REJECTED";

export type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 422 | 500;

/** An error response with the body { "error": CODE }. It also records the code for the trace log. */
export function fail(context: Context<AdapterEnv>, status: ErrorStatus, code: ErrorCode): Response {
  return failWith(context, status, code, {});
}

/** An error response with the code and extra fields, such as the wrong field of a request or the defects of a plan. */
export function failWith(
  context: Context<AdapterEnv>,
  status: ErrorStatus,
  code: ErrorCode,
  extra: Readonly<Record<string, unknown>>,
): Response {
  context.set("failure", code);
  return context.json({ error: code, ...extra }, status);
}

/** A request whose body has a wrong field. The field is the dotted path of the field, such as "segment.length". */
export function invalidInput(context: Context<AdapterEnv>, field: string): Response {
  return failWith(context, 400, "INVALID_INPUT", { field });
}

/** A request that the current state of the plan or the site does not allow. */
export function conflict(context: Context<AdapterEnv>, code: ErrorCode): Response {
  return failWith(context, 409, code, {});
}
