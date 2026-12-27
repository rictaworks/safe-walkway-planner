import type { Context } from "hono";
import { conflict, invalidInput } from "../adapter/errors";
import { newRandomToken } from "../adapter/ids";
import { traceCore } from "../adapter/core-trace";
import type { AdapterEnv } from "../adapter/types";
import { judgeInspection, type InspectionJudgement, type ItemResult } from "../../core/inspection";
import { operationalDateOf } from "../../core/status";
import { summarizeInspections } from "../../core/summary";
import { parseFixBody, parseInspectionBody } from "../input/inspection";
import { loadSite } from "../storage/site-input";
import { loadSnapshot } from "../storage/plan-rows";
import {
  findInspection,
  insertFix,
  insertInspection,
  listEntries,
  loadChecklistRows,
  loadResults,
  setVerdict,
} from "../storage/inspection-rows";
import { isoOf, notFound, ownerIdOf, readBody, traceIdOf } from "./context";
import { fail } from "../adapter/errors";

/** POST /api/inspections: records today's inspection of the approved plan (6.17). */
export function recordInspectionRoute(now: () => number) {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const owner = ownerIdOf(context);
    const site = await loadSite(context.env.DB, owner);
    if (site === null) {
      return notFound(context);
    }
    if (site.status === "planning" || site.approvedPlanId === null) {
      return conflict(context, "NO_APPROVED_PLAN");
    }
    if (site.status === "completed") {
      return conflict(context, "SITE_COMPLETED");
    }
    const plan = await loadSnapshot(context.env.DB, owner, site.approvedPlanId);
    if (plan === null) {
      return conflict(context, "NO_APPROVED_PLAN");
    }
    const parsed = parseInspectionBody(await readBody(context));
    if (!parsed.ok) {
      return invalidInput(context, parsed.field);
    }
    const checklist = await loadChecklistRows(context.env.DB, owner, site.approvedPlanId);
    const unknown = parsed.value.results.findIndex(
      (result) => !checklist.some((item) => item.key === result.key),
    );
    if (unknown >= 0) {
      return invalidInput(context, `results[${unknown}].key`);
    }
    const trace = traceIdOf(context);
    const judgement = traceCore(trace, "judgeInspection", () =>
      judgeInspection(plan, checklist, { measuredWidth: parsed.value.measuredWidth, results: parsed.value.results }, []),
    );
    const iso = isoOf(now());
    const dateJst = traceCore(trace, "operationalDateOf", () => operationalDateOf(iso));
    if (dateJst === null) {
      throw new Error("the clock gave an invalid time");
    }
    const inspectionId = newRandomToken(16);
    await insertInspection(
      context.env.DB,
      owner,
      {
        id: inspectionId,
        siteId: site.id,
        planId: site.approvedPlanId,
        dateJst,
        minWidth: parsed.value.measuredWidth,
        verdict: judgement.verdict,
      },
      checklist.map((item) => ({
        checkItemId: item.id,
        bad: judgement.badItems.some((bad) => bad.key === item.key),
      })),
      now(),
    );
    return context.json(
      {
        inspectionId,
        verdict: judgement.verdict,
        action: judgement.action,
        badItems: publicItems(judgement),
        planDifference: judgement.planDifference,
      },
      201,
    );
  };
}

/**
 * POST /api/inspections/{inspectionId}/fixes: records that a bad item was fixed the same day. The
 * verdict is judged again with the fixes (6.17 step 2).
 */
export function recordFixRoute(now: () => number) {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const owner = ownerIdOf(context);
    const inspectionId = context.req.param("inspectionId") ?? "";
    const inspection = await findInspection(context.env.DB, owner, inspectionId);
    if (inspection === null) {
      return notFound(context);
    }
    const parsed = parseFixBody(await readBody(context));
    if (!parsed.ok) {
      return invalidInput(context, parsed.field);
    }
    const plan = await loadSnapshot(context.env.DB, owner, inspection.planId);
    if (plan === null) {
      return fail(context, 500, "INTERNAL_ERROR");
    }
    const checklist = await loadChecklistRows(context.env.DB, owner, inspection.planId);
    const results = await loadResults(context.env.DB, owner, inspection.id);
    const target = results.find((result) => result.key === parsed.value.key);
    if (target === undefined) {
      return invalidInput(context, "key");
    }
    if (target.good || target.fixed) {
      return conflict(context, "ITEM_NOT_BAD");
    }
    await insertFix(context.env.DB, owner, target.id, now());

    const judged = await loadResults(context.env.DB, owner, inspection.id);
    const record = {
      measuredWidth: inspection.minWidth,
      results: judged.map((result): ItemResult => ({ key: result.key, good: result.good })),
    };
    const fixes = judged.filter((result) => result.fixed).map((result) => result.key);
    const judgement = traceCore(traceIdOf(context), "judgeInspection", () =>
      judgeInspection(plan, checklist, record, fixes),
    );
    await setVerdict(context.env.DB, owner, inspection.id, judgement.verdict);
    return context.json({ inspectionId: inspection.id, verdict: judgement.verdict, badItems: publicItems(judgement) });
  };
}

/** GET /api/inspections/summary: the working days of the period, newest first, with the last verdict of each (6.20). */
export function summaryRoute(now: () => number) {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const owner = ownerIdOf(context);
    const site = await loadSite(context.env.DB, owner);
    if (site === null) {
      return notFound(context);
    }
    const iso = isoOf(now());
    const today = traceCore(traceIdOf(context), "operationalDateOf", () => operationalDateOf(iso));
    if (today === null) {
      throw new Error("the clock gave an invalid time");
    }
    const period = site.registration.period;
    const entries = await listEntries(context.env.DB, owner, site.id);
    const summary = traceCore(traceIdOf(context), "summarizeInspections", () =>
      summarizeInspections(datesBetween(period.from, today), entries, period),
    );
    return context.json(summary);
  };
}

/**
 * The calendar dates from one date to another, both included. The dates are text in YYYY-MM-DD.
 * The result is empty when the first date is after the second.
 */
export function datesBetween(from: string, to: string): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${from}T00:00:00Z`);
  const last = new Date(`${to}T00:00:00Z`).getTime();
  while (cursor.getTime() <= last) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

/** The bad items of a judgement as the API shows them: the key and the severity only. */
function publicItems(judgement: InspectionJudgement): { key: string; severity: string }[] {
  return judgement.badItems.map((item) => ({ key: item.key, severity: item.severity }));
}
