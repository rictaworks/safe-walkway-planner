import type { Context } from "hono";
import type { AdapterEnv } from "../adapter/types";
import { fail } from "../adapter/errors";
import { loadCriteria } from "../storage/criteria";
import type { CriteriaSet } from "../../core/types";

/**
 * The owner of a request: the id of its active session. The guard that runs before every
 * route (requireActive) rejects a request without an active session, so the id is always set here.
 */
export function ownerIdOf(context: Context<AdapterEnv>): string {
  const session = context.get("session");
  if (session.kind !== "active") {
    throw new Error("a route ran without an active session");
  }
  return session.id;
}

export function traceIdOf(context: Context<AdapterEnv>): string {
  return context.get("traceId");
}

/** The time of a clock reading as an ISO 8601 string in UTC, which the Domain Core reads. */
export function isoOf(nowMs: number): string {
  return new Date(nowMs).toISOString();
}

/** The JSON body of a request, or null when it cannot be read. The Domain Core never sees the raw body. */
export async function readBody(context: Context<AdapterEnv>): Promise<unknown> {
  return context.req.json<unknown>().catch(() => null);
}

/** The criteria set of the session. Missing settings are an error (SETTING_MISSING, instructions.md 1.3). */
export async function criteriaOf(context: Context<AdapterEnv>, ownerId: string): Promise<CriteriaSet | null> {
  return loadCriteria(context.env.DB, ownerId);
}

export function notFound(context: Context<AdapterEnv>): Response {
  return fail(context, 404, "NOT_FOUND");
}
