import type { Context } from "hono";
import { conflict, fail, type ErrorCode } from "../adapter/errors";
import { traceCore } from "../adapter/core-trace";
import type { AdapterEnv } from "../adapter/types";
import { dailyStatus, operationalDateOf, type DailyStatus } from "../../core/status";
import { pedestrianGuidance, type GuidancePart, type NoticeEnd } from "../../core/guidance";
import type { SiteRegistration } from "../../core/types";
import { findMarkerOfOwner } from "../storage/records";
import { loadSite } from "../storage/site-input";
import { loadSnapshot } from "../storage/plan-rows";
import { latestOn } from "../storage/inspection-rows";
import { isoOf, notFound, ownerIdOf, traceIdOf } from "./context";

/** The notice of one marker for the day, or why there is none. */
export type NoticeResult =
  | {
      readonly kind: "found";
      readonly notice: DailyStatus;
      readonly end: NoticeEnd;
      readonly parts: readonly GuidancePart[];
      readonly date: string;
      readonly period: SiteRegistration["period"];
      /** Whether the walkway is open at night: the notice then uses the dark theme. */
      readonly nightOpen: boolean;
    }
  /** A marker that is missing or belongs to another session: both are answered the same way (11.3). */
  | { readonly kind: "missing" }
  | { readonly kind: "refused"; readonly code: ErrorCode }
  | { readonly kind: "broken" };

/**
 * The notice of the day at a marker of the owner (6.18 and 6.19). The API and the notice page both
 * use it, so they show the same wording of the same guidance.
 */
export async function noticeOf(
  db: D1Database,
  owner: string,
  markerId: string,
  now: () => number,
  traceId: string,
): Promise<NoticeResult> {
  const marker = await findMarkerOfOwner(db, owner, markerId);
  if (marker === null) {
    return { kind: "missing" };
  }
  const site = await loadSite(db, owner);
  if (site === null) {
    return { kind: "broken" };
  }
  if (site.approvedPlanId === null) {
    return { kind: "refused", code: "NO_APPROVED_PLAN" };
  }
  const plan = await loadSnapshot(db, owner, site.approvedPlanId);
  if (plan === null) {
    return { kind: "refused", code: "NO_APPROVED_PLAN" };
  }
  const iso = isoOf(now());
  const date = traceCore(traceId, "operationalDateOf", () => operationalDateOf(iso));
  if (date === null) {
    throw new Error("the clock gave an invalid time");
  }
  const verdict = await latestOn(db, owner, site.id, date);
  const status = traceCore(traceId, "dailyStatus", () =>
    dailyStatus({
      date,
      verdict,
      now: iso,
      deadline: plan.criteria.inspectionDeadlineJst,
      siteState: site.status,
    }),
  );
  if (status.status === "error") {
    return { kind: "refused", code: status.code };
  }
  const end: NoticeEnd = marker.endSide === "start" ? "start" : "finish";
  const parts = traceCore(traceId, "pedestrianGuidance", () =>
    pedestrianGuidance(plan, status.notice, end, site.registration.period),
  );
  return {
    kind: "found",
    notice: status.notice,
    end,
    parts,
    date,
    period: site.registration.period,
    nightOpen: site.registration.nightOpen,
  };
}

/** GET /api/notice/{markerId}: the notice of the day at a marker (6.18 and 6.19). */
export function noticeRoute(now: () => number) {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const result = await noticeOf(
      context.env.DB,
      ownerIdOf(context),
      context.req.param("markerId") ?? "",
      now,
      traceIdOf(context),
    );
    if (result.kind === "missing") {
      return notFound(context);
    }
    if (result.kind === "broken") {
      return fail(context, 500, "INTERNAL_ERROR");
    }
    if (result.kind === "refused") {
      return conflict(context, result.code);
    }
    return context.json({ notice: result.notice, end: result.end, parts: result.parts });
  };
}
