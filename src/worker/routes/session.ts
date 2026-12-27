import type { Context } from "hono";
import type { CriteriaSet } from "../../core/types";
import criteriaJson from "../../samples/criteria.json";
import { newRandomToken } from "../adapter/ids";
import { sessionSetCookie } from "../adapter/cookie";
import type { AdapterEnv } from "../adapter/types";
import { SAMPLE_SITE } from "../sample-site";
import { startSession } from "../storage/sessions";

/** The criteria set that a new session starts with (instructions.md 1.3 and 11.2). */
const SAMPLE_CRITERIA: CriteriaSet = criteriaJson;

/**
 * GET /api/session. A request with an active session gets the CSRF token of that session. Any
 * other request starts a session: it gets a new session id in the cookie, and its own copy of the
 * sample site (instructions.md 11.2). The session id is never in the body.
 */
export function sessionRoute(now: () => number) {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const session = context.get("session");
    if (session.kind === "active") {
      return context.json({ csrfToken: session.csrfToken });
    }
    const sessionId = newRandomToken(32);
    const csrfToken = newRandomToken(32);
    await startSession(context.env.DB, {
      sessionId,
      csrfToken,
      siteId: newRandomToken(16),
      nowMs: now(),
      criteria: SAMPLE_CRITERIA,
      sample: SAMPLE_SITE,
    });
    context.header("Set-Cookie", sessionSetCookie(sessionId));
    return context.json({ csrfToken });
  };
}
