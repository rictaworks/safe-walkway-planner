import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import { isWellFormedSessionId, sessionIdFromCookieHeader } from "./cookie";
import { fail } from "./errors";
import { sameText } from "./ids";
import { findSessionRow, touchSession } from "../storage/sessions";
import { isSessionCurrent, isWithinLimits } from "../session-window";
import type { AdapterEnv } from "./types";

/** The honeypot field: a hidden input that people do not fill in. A value in it rejects the request. */
export const HONEYPOT_FIELD = "homepage";

const STATE_CHANGING_METHODS: ReadonlySet<string> = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Reads the session cookie and sets the session state of the request. It never rejects a request
 * by itself: a missing or malformed cookie is "missing" and is not looked up. A cookie that names
 * a session of the database is checked against the limits, and an accepted request refreshes the
 * idle timer.
 */
export function attachSession(now: () => number) {
  return createMiddleware<AdapterEnv>(async (context, next) => {
    const sent = sessionIdFromCookieHeader(context.req.header("cookie"));
    if (sent === null || !isWellFormedSessionId(sent)) {
      context.set("session", { kind: "missing" });
      return next();
    }
    const stored = await findSessionRow(context.env.DB, sent);
    if (stored === null) {
      context.set("session", { kind: "missing" });
      return next();
    }
    const nowMs = now();
    if (!isSessionCurrent(stored.createdAtMs, nowMs) || !isWithinLimits(stored.createdAtMs, stored.lastSeenAtMs, nowMs)) {
      context.set("session", { kind: "expired" });
      return next();
    }
    await touchSession(context.env.DB, stored.id, nowMs);
    context.set("session", { kind: "active", id: stored.id, csrfToken: stored.csrfToken });
    return next();
  });
}

/**
 * Guards the state-changing requests (instructions.md 10.2): the session must be active, the CSRF
 * token must match the one of the session, and the honeypot field must be empty.
 */
/**
 * Lets a request through only with an active session. The routes after this middleware use the
 * session of the request, so a missing or expired session stops here with the same error codes
 * as the state-changing guard.
 */
export const requireActive = createMiddleware<AdapterEnv>(async (context, next) => {
  const session = context.get("session");
  if (session.kind === "missing") {
    return fail(context, 401, "SESSION_REQUIRED");
  }
  if (session.kind === "expired") {
    return fail(context, 401, "SESSION_EXPIRED");
  }
  return next();
});

export const guardStateChanging = createMiddleware<AdapterEnv>(async (context, next) => {
  if (!STATE_CHANGING_METHODS.has(context.req.method)) {
    return next();
  }
  const session = context.get("session");
  if (session.kind === "missing") {
    return fail(context, 401, "SESSION_REQUIRED");
  }
  if (session.kind === "expired") {
    return fail(context, 401, "SESSION_EXPIRED");
  }
  const sentToken = context.req.header("x-csrf-token") ?? "";
  if (!sameText(sentToken, session.csrfToken)) {
    return fail(context, 403, "CSRF_INVALID");
  }
  if (await honeypotIsFilled(context)) {
    return fail(context, 403, "HONEYPOT_FILLED");
  }
  return next();
});

/**
 * Whether the honeypot field has a value. A JSON body and a form body are both read. A body that
 * cannot be read has no honeypot value, and the route reports its own error for it.
 */
async function honeypotIsFilled(context: Context<AdapterEnv>): Promise<boolean> {
  const contentType = context.req.header("content-type") ?? "";
  let value: unknown = undefined;
  if (contentType.includes("application/json")) {
    const body: unknown = await context.req.json<unknown>().catch(() => null);
    if (typeof body === "object" && body !== null && HONEYPOT_FIELD in body) {
      value = Reflect.get(body, HONEYPOT_FIELD);
    }
  } else if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
    const form: Record<string, unknown> = await context.req.parseBody().catch(() => ({}));
    value = form[HONEYPOT_FIELD];
  }
  return value !== undefined && value !== null && value !== "";
}
