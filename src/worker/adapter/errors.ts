import type { Context } from "hono";
import type { AdapterEnv } from "./types";

/** The stable error codes of the adapter (instructions.md 7). Human-readable text is not returned here. */
export type ErrorCode =
  | "SESSION_REQUIRED"
  | "SESSION_EXPIRED"
  | "CSRF_INVALID"
  | "HONEYPOT_FILLED"
  | "NOT_FOUND"
  | "INTERNAL_ERROR";

export type ErrorStatus = 401 | 403 | 404 | 500;

/** An error response with the body { "error": CODE }. It also records the code for the trace log. */
export function fail(context: Context<AdapterEnv>, status: ErrorStatus, code: ErrorCode): Response {
  context.set("failure", code);
  return context.json({ error: code }, status);
}
