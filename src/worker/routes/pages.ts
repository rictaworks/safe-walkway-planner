import type { Context } from "hono";
import en from "../../i18n/en.json";
import { pageShell, type ScriptMessages } from "../../web/templates/shell";
import {
  renderEvaluatePage,
  renderOccupancyPage,
  renderSitePage,
  type EvaluateView,
  type PlanSnapshot,
  type SiteSnapshot,
} from "../../web/templates/planner";
import { escapeText } from "../../web/html";
import { traceIdOf } from "./context";
import type { AdapterEnv } from "../adapter/types";
import { loadSite } from "../storage/site-input";
import { loadCriteria } from "../storage/criteria";
import { findPlan, loadMeasures, loadSigns } from "../storage/plan-rows";
import { assembleStored, evaluateSite } from "../planning";

/**
 * The temporary walkway width that a plan starts from. It is a starting value of the form, and the
 * planner changes it there; the Domain Core takes the width of the saved draft.
 */
const STARTING_TEMPORARY_WALKWAY_WIDTH = 1.5;

/** Headers of every planner page: nothing is cached, and only this site's scripts and styles run. */
const PAGE_HEADERS: Record<string, string> = {
  "cache-control": "no-store",
  "content-security-policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
};

type PageSession =
  | { readonly kind: "active"; readonly owner: string; readonly csrfToken: string }
  | { readonly kind: "refused"; readonly code: "SESSION_REQUIRED" | "SESSION_EXPIRED" };

/** The session of a page request. A page without a session says so, and does not change state. */
function sessionOf(context: Context<AdapterEnv>): PageSession {
  const session = context.get("session");
  if (session.kind === "active") {
    return { kind: "active", owner: session.id, csrfToken: session.csrfToken };
  }
  return { kind: "refused", code: session.kind === "expired" ? "SESSION_EXPIRED" : "SESSION_REQUIRED" };
}

function scriptMessages(): ScriptMessages {
  return { saved: en.common.saved, errors: en.errors };
}

function htmlPage(context: Context<AdapterEnv>, status: 200 | 401 | 404, title: string, csrfToken: string, current: "site" | "occupancy" | "evaluate" | null, body: string): Response {
  const html = pageShell({ title, csrfToken, current, messages: scriptMessages(), body });
  return context.html(html, status, PAGE_HEADERS);
}

/** A page that says the session is missing or expired, with the text of the error and a link back. */
function refusedPage(context: Context<AdapterEnv>, code: "SESSION_REQUIRED" | "SESSION_EXPIRED"): Response {
  const body = [
    `<p class="empty">${escapeText(en.errors[code])}</p>`,
    `<p class="next"><a href="/">${escapeText(en.common.backHome)}</a></p>`,
  ].join("");
  return htmlPage(context, 401, "", "", null, body);
}

async function siteOf(context: Context<AdapterEnv>, owner: string): Promise<SiteSnapshot | null> {
  const stored = await loadSite(context.env.DB, owner);
  return stored === null ? null : { registration: stored.registration, input: stored.input };
}

/** GET /plan/site: the site form, with the saved values. */
export function planSitePageRoute() {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const session = sessionOf(context);
    if (session.kind === "refused") {
      return refusedPage(context, session.code);
    }
    const current = await siteOf(context, session.owner);
    return htmlPage(context, 200, en.site.title, session.csrfToken, "site", renderSitePage({ current }));
  };
}

/** GET /plan/occupancy: the occupancies as numbers, with the drawing of the sidewalk. */
export function planOccupancyPageRoute() {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const session = sessionOf(context);
    if (session.kind === "refused") {
      return refusedPage(context, session.code);
    }
    const current = await siteOf(context, session.owner);
    return htmlPage(context, 200, en.occupancy.title, session.csrfToken, "occupancy", renderOccupancyPage({ current }));
  };
}

/**
 * GET /plan/evaluate: the three routes of the site, and the plan that is open (named by ?plan=).
 * The submit button is enabled only when the assembly of the plan passes (6.13).
 */
export function planEvaluatePageRoute() {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const session = sessionOf(context);
    if (session.kind === "refused") {
      return refusedPage(context, session.code);
    }
    const owner = session.owner;
    const db = context.env.DB;
    const traceId = traceIdOf(context);
    const planId = context.req.query("plan");
    const stored = planId === undefined ? null : await findPlan(db, owner, planId);
    if (planId !== undefined && stored === null) {
      return htmlPage(context, 404, en.evaluate.title, session.csrfToken, "evaluate", `<p class="empty">${escapeText(en.errors.NOT_FOUND)}</p>`);
    }
    const storedSite = await loadSite(db, owner);
    const criteria = await loadCriteria(db, owner);
    const plan: PlanSnapshot | null =
      stored === null
        ? null
        : {
            id: stored.id,
            version: stored.version,
            status: stored.status,
            route: stored.route,
            temporaryWalkwayWidth: stored.temporaryWalkwayWidth,
            reason: stored.reason,
            measures: await loadMeasures(db, owner, stored.id),
            signs: await loadSigns(db, owner, stored.id),
          };
    const temporaryWalkwayWidth = stored?.temporaryWalkwayWidth ?? STARTING_TEMPORARY_WALKWAY_WIDTH;
    const evaluation =
      storedSite === null || criteria === null
        ? { inputDefects: [], recommended: null, order: [] }
        : evaluateSite(storedSite.input, criteria, plan?.measures ?? [], temporaryWalkwayWidth, traceId);
    const assembly =
      stored === null || storedSite === null || criteria === null || evaluation.inputDefects.length > 0
        ? null
        : await assembleStored(db, owner, stored, storedSite.input, criteria, traceId);
    const canSubmit = assembly?.kind === "planned" && (stored?.status === "draft" || stored?.status === "returned");
    const view: EvaluateView = {
      site: storedSite === null ? null : { registration: storedSite.registration, input: storedSite.input },
      criteria,
      plan,
      temporaryWalkwayWidth,
      inputDefects: evaluation.inputDefects,
      recommended: evaluation.recommended,
      order: evaluation.order,
      selectedRoute: stored?.route ?? evaluation.recommended,
      assembly,
      canSubmit: canSubmit === true,
    };
    return htmlPage(context, 200, en.evaluate.title, session.csrfToken, "evaluate", renderEvaluatePage(view));
  };
}
