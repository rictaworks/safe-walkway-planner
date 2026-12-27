import type { Context } from "hono";
import { conflict, fail } from "../adapter/errors";
import { traceCore } from "../adapter/core-trace";
import type { AdapterEnv } from "../adapter/types";
import { dailyStatus, operationalDateOf } from "../../core/status";
import { pedestrianGuidance, type NoticeEnd } from "../../core/guidance";
import { findMarkerOfOwner } from "../storage/records";
import { loadSite } from "../storage/site-input";
import { loadSnapshot } from "../storage/plan-rows";
import { latestOn } from "../storage/inspection-rows";
import { isoOf, notFound, ownerIdOf, traceIdOf } from "./context";

/**
 * GET /api/notice/{markerId}: the notice of the day at a marker (6.18 and 6.19). A marker of
 * another session is answered with NOT_FOUND, the same as a missing one (instructions.md 11.3).
 */
export function noticeRoute(now: () => number) {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const owner = ownerIdOf(context);
    const markerId = context.req.param("markerId") ?? "";
    const marker = await findMarkerOfOwner(context.env.DB, owner, markerId);
    if (marker === null) {
      return notFound(context);
    }
    const site = await loadSite(context.env.DB, owner);
    if (site === null) {
      return fail(context, 500, "INTERNAL_ERROR");
    }
    if (site.approvedPlanId === null) {
      return conflict(context, "NO_APPROVED_PLAN");
    }
    const plan = await loadSnapshot(context.env.DB, owner, site.approvedPlanId);
    if (plan === null) {
      return conflict(context, "NO_APPROVED_PLAN");
    }
    const trace = traceIdOf(context);
    const iso = isoOf(now());
    const date = traceCore(trace, "operationalDateOf", () => operationalDateOf(iso));
    if (date === null) {
      throw new Error("the clock gave an invalid time");
    }
    const verdict = await latestOn(context.env.DB, owner, site.id, date);
    const status = traceCore(trace, "dailyStatus", () =>
      dailyStatus({
        date,
        verdict,
        now: iso,
        deadline: plan.criteria.inspectionDeadlineJst,
        siteState: site.status,
      }),
    );
    if (status.status === "error") {
      return conflict(context, status.code);
    }
    const end: NoticeEnd = marker.endSide === "start" ? "start" : "finish";
    const parts = traceCore(trace, "pedestrianGuidance", () =>
      pedestrianGuidance(plan, status.notice, end, site.registration.period),
    );
    return context.json({ notice: status.notice, end, parts });
  };
}
