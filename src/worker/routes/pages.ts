import type { Context } from "hono";
import en from "../../i18n/en.json";
import { pageShell, type ScriptMessages, type ShellOptions } from "../../web/templates/shell";
import {
  renderEvaluatePage,
  renderOccupancyPage,
  renderSitePage,
  type EvaluateView,
  type PlanSnapshot,
  type SiteSnapshot,
} from "../../web/templates/planner";
import { escapeText } from "../../web/html";
import { renderHomePage, renderAboutPage } from "../../web/templates/home";
import { renderLegalPage, renderManualPage, renderOverviewPage } from "../../web/templates/info";
import { renderNoticePage } from "../../web/templates/notice";
import { renderSettingsPage } from "../../web/templates/settings";
import type { CriteriaSet } from "../../core/types";
import criteriaJson from "../../samples/criteria.json";
import { isoOf, traceIdOf } from "./context";
import { contentSecurityPolicy } from "../site-config";
import { noticeOf } from "./notice";
import type { AdapterEnv } from "../adapter/types";
import { loadSite } from "../storage/site-input";
import { loadCriteria } from "../storage/criteria";
import { findPlan, listPlansWithStatus, loadMeasures, loadSigns, type StoredPlan } from "../storage/plan-rows";
import { findInspectionOn, listEntries, loadChecklistRows, loadMarkers, loadResults } from "../storage/inspection-rows";
import { renderReviewPage, type ReviewView } from "../../web/templates/review";
import { renderHistoryPage, renderInspectPage, type HistoryView, type InspectView } from "../../web/templates/inspect";
import { protectionReach } from "../../core/protection";
import { operationalDateOf } from "../../core/status";
import { summarizeInspections } from "../../core/summary";
import { traceCore } from "../adapter/core-trace";
import { datesBetween } from "./inspections";
import { assembleStored, evaluateSite } from "../planning";

/**
 * The temporary walkway width that a plan starts from. It is a starting value of the form, and the
 * planner changes it there; the Domain Core takes the width of the saved draft.
 */
const STARTING_TEMPORARY_WALKWAY_WIDTH = 1.5;

/** Headers of every planner page: nothing is cached. The content security policy follows the configuration. */
const PAGE_HEADERS: Record<string, string> = {
  "cache-control": "no-store",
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

/** The role and the step links of a page; the planner pages show the planner's steps. */
interface PageFrame {
  readonly role: ShellOptions["role"];
  readonly steps: boolean;
  readonly theme: ShellOptions["theme"];
}

const PLANNER_FRAME: PageFrame = { role: "planner", steps: true, theme: "light" };

function htmlPage(
  context: Context<AdapterEnv>,
  status: 200 | 401 | 404 | 409,
  title: string,
  csrfToken: string,
  current: ShellOptions["current"],
  body: string,
  frame: PageFrame = PLANNER_FRAME,
): Response {
  const site = context.get("siteConfig");
  const html = pageShell({
    title,
    csrfToken,
    current,
    role: frame.role,
    steps: frame.steps,
    theme: frame.theme,
    messages: scriptMessages(),
    ga4MeasurementId: site.ga4MeasurementId,
    consultUrl: site.consultUrl,
    demoListUrl: site.demoListUrl,
    body,
  });
  return context.html(html, status, { ...PAGE_HEADERS, "content-security-policy": contentSecurityPolicy(site) });
}

/** A page that says the session is missing or expired, with the text of the error and a link back. */
function refusedPage(context: Context<AdapterEnv>, code: "SESSION_REQUIRED" | "SESSION_EXPIRED"): Response {
  const body = [
    `<p class="empty">${escapeText(en.errors[code])}</p>`,
    `<p class="next"><a href="/">${escapeText(en.common.backHome)}</a></p>`,
  ].join("");
  return htmlPage(context, 401, "", "", null, body);
}

/** The plan as the pages show it: its stored fields, its measures and its signs. */
async function planSnapshotOf(db: D1Database, owner: string, stored: StoredPlan): Promise<PlanSnapshot> {
  return {
    id: stored.id,
    version: stored.version,
    status: stored.status,
    route: stored.route,
    temporaryWalkwayWidth: stored.temporaryWalkwayWidth,
    reason: stored.reason,
    returnReason: stored.returnReason,
    measures: await loadMeasures(db, owner, stored.id),
    signs: await loadSigns(db, owner, stored.id),
  };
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
    const plan: PlanSnapshot | null = stored === null ? null : await planSnapshotOf(db, owner, stored);
    const temporaryWalkwayWidth = stored?.temporaryWalkwayWidth ?? STARTING_TEMPORARY_WALKWAY_WIDTH;
    const evaluation =
      storedSite === null || criteria === null
        ? { inputDefects: [], recommended: null, order: [] }
        : evaluateSite(storedSite.input, criteria, plan?.measures ?? [], temporaryWalkwayWidth, traceId);
    const assembly =
      stored === null || storedSite === null || criteria === null || evaluation.inputDefects.length > 0
        ? null
        : await assembleStored(db, owner, stored, storedSite.input, criteria, traceId);
    const canSubmit = assembly?.kind === "planned" && stored?.status === "draft";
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

/** GET /review: every submitted plan of the site, with its evaluation and the actions of the reviewer (5.2). */
export function reviewPageRoute() {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const session = sessionOf(context);
    if (session.kind === "refused") {
      return refusedPage(context, session.code);
    }
    const owner = session.owner;
    const db = context.env.DB;
    const traceId = traceIdOf(context);
    const site = await loadSite(db, owner);
    const criteria = await loadCriteria(db, owner);
    const views: ReviewView[] = [];
    if (site !== null && criteria !== null) {
      const submitted = await listPlansWithStatus(db, owner, site.id, "submitted");
      for (const stored of submitted) {
        const plan = await planSnapshotOf(db, owner, stored);
        const evaluation = evaluateSite(
          site.input,
          criteria,
          plan.measures,
          stored.temporaryWalkwayWidth ?? STARTING_TEMPORARY_WALKWAY_WIDTH,
          traceId,
        );
        views.push({
          site: { registration: site.registration, input: site.input },
          plan,
          reach: protectionReach(site.input.overhead.workHeightMax, criteria),
          order: evaluation.order,
          recommended: evaluation.recommended,
        });
      }
    }
    return htmlPage(context, 200, en.review.title, session.csrfToken, "review", renderReviewPage(views));
  };
}

/** The working day as the API counts it (JST): the clock is read once and passed in. */
function todayOf(now: () => number, traceId: string): string {
  const iso = isoOf(now());
  const today = traceCore(traceId, "operationalDateOf", () => operationalDateOf(iso));
  if (today === null) {
    throw new Error("the clock gave an invalid time");
  }
  return today;
}

/** GET /inspect: the start, the day's check, the fixes and the completion (5.3 F-01 to F-06). */
export function inspectPageRoute(now: () => number) {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const session = sessionOf(context);
    if (session.kind === "refused") {
      return refusedPage(context, session.code);
    }
    const owner = session.owner;
    const db = context.env.DB;
    const site = await loadSite(db, owner);
    let view: InspectView = { approved: false, status: null, items: [], today: null };
    if (site !== null && site.approvedPlanId !== null) {
      const checklist = await loadChecklistRows(db, owner, site.approvedPlanId);
      const inspection = await findInspectionOn(db, owner, site.id, todayOf(now, traceIdOf(context)));
      let today: InspectView["today"] = null;
      if (inspection !== null) {
        const results = await loadResults(db, owner, inspection.id);
        today = {
          inspectionId: inspection.id,
          verdict: inspection.verdict,
          bad: results.flatMap((result) => {
            const item = checklist.find((row) => row.key === result.key);
            return result.good || item === undefined ? [] : [{ key: result.key, severity: item.severity, fixed: result.fixed }];
          }),
        };
      }
      view = {
        approved: true,
        status: site.status,
        items: checklist.map((item) => ({ key: item.key, severity: item.severity })),
        today,
      };
    }
    return htmlPage(context, 200, en.inspect.title, session.csrfToken, "inspect", renderInspectPage(view));
  };
}

/** GET /inspect/history: one row per working day of the period (5.3 F-05). */
export function historyPageRoute(now: () => number) {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const session = sessionOf(context);
    if (session.kind === "refused") {
      return refusedPage(context, session.code);
    }
    const owner = session.owner;
    const db = context.env.DB;
    const site = await loadSite(db, owner);
    let view: HistoryView = { from: "", to: "", today: "", summary: null };
    if (site !== null) {
      const today = todayOf(now, traceIdOf(context));
      const period = site.registration.period;
      const entries = await listEntries(db, owner, site.id);
      const summary = traceCore(traceIdOf(context), "summarizeInspections", () =>
        summarizeInspections(datesBetween(period.from, today), entries, period),
      );
      view = { from: period.from, to: period.to, today, summary };
    }
    return htmlPage(context, 200, en.history.title, session.csrfToken, "history", renderHistoryPage(view));
  };
}

/** The defaults that the settings page resets to: the reference values of the sample (instructions.md 1.3). */
const SAMPLE_CRITERIA: CriteriaSet = criteriaJson;

/** The frame of the pages that are not the planner's: no role and no planner steps. */
const PUBLIC_FRAME: PageFrame = { role: null, steps: false, theme: "light" };

/** The frame of Demo Home, which is in the dark theme (app-ui mock). */
const HOME_FRAME: PageFrame = { role: null, steps: false, theme: "dark" };

/** The frame of the notice for passers-by (5.4). */
const PEDESTRIAN_FRAME: PageFrame = { role: "pedestrian", steps: false, theme: "light" };

/** The frame of the notice: dark for a walkway open at night, light otherwise (app-ui mock). */
function noticeFrame(nightOpen: boolean): PageFrame {
  return { ...PEDESTRIAN_FRAME, theme: nightOpen ? "dark" : "light" };
}

/**
 * The not-found page. A marker of another session and a missing marker get this same page, with the
 * same text and status, and it names neither (instructions.md 11.3).
 */
function notFoundPage(context: Context<AdapterEnv>): Response {
  return htmlPage(context, 404, "", "", null, `<p class="empty">${escapeText(en.errors.NOT_FOUND)}</p>`, PEDESTRIAN_FRAME);
}

/** GET /: the demo home, with the sample site and the role switch. Starting the demo is a separate step. */
export function homePageRoute() {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const session = sessionOf(context);
    if (session.kind === "refused") {
      return htmlPage(context, 200, "", "", null, renderHomePage({ active: false, site: null, startMarker: null }), HOME_FRAME);
    }
    const stored = await loadSite(context.env.DB, session.owner);
    if (stored === null) {
      return htmlPage(context, 200, "", session.csrfToken, null, renderHomePage({ active: true, site: null, startMarker: null }), HOME_FRAME);
    }
    const markers = await loadMarkers(context.env.DB, session.owner, stored.id);
    const site = { registration: stored.registration, input: stored.input };
    return htmlPage(
      context,
      200,
      "",
      session.csrfToken,
      null,
      renderHomePage({ active: true, site, startMarker: markers.start }),
      HOME_FRAME,
    );
  };
}

/** GET /n/{markerId}: the notice of the day for passers-by (W-01 to W-04). It needs no form and no session field. */
export function noticePageRoute(now: () => number) {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const session = sessionOf(context);
    if (session.kind === "refused") {
      return notFoundPage(context);
    }
    const result = await noticeOf(context.env.DB, session.owner, context.req.param("markerId") ?? "", now, traceIdOf(context));
    if (result.kind === "missing") {
      return notFoundPage(context);
    }
    if (result.kind === "broken") {
      throw new Error("an active session has no site");
    }
    if (result.kind === "refused") {
      return htmlPage(context, 409, "", "", null, `<p class="empty">${escapeText(en.errors[result.code])}</p>`, PEDESTRIAN_FRAME);
    }
    return htmlPage(context, 200, "", "", null, renderNoticePage(result), noticeFrame(result.nightOpen));
  };
}

/** GET /settings: the criteria set of the session, with the defaults to reset to (instructions.md 10.1). */
export function settingsPageRoute() {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const session = sessionOf(context);
    if (session.kind === "refused") {
      return refusedPage(context, session.code);
    }
    const criteria = await loadCriteria(context.env.DB, session.owner);
    if (criteria === null) {
      const body = `<p class="empty">${escapeText(en.errors.SETTING_MISSING)}</p>`;
      return htmlPage(context, 409, "", session.csrfToken, "settings", body, PUBLIC_FRAME);
    }
    const body = renderSettingsPage({ criteria, defaults: SAMPLE_CRITERIA });
    return htmlPage(context, 200, en.settings.title, session.csrfToken, "settings", body, PUBLIC_FRAME);
  };
}

/** GET /about: what the demo is and is not, and where its data goes. It needs no session. */
export function aboutPageRoute() {
  return (context: Context<AdapterEnv>): Response =>
    htmlPage(context, 200, en.about.title, "", "about", renderAboutPage(), PUBLIC_FRAME);
}

/** The terms page at /legal: the legal text, with the operator and the contact of this copy. */
export function legalPageRoute() {
  return (context: Context<AdapterEnv>): Response => {
    const site = context.get("siteConfig");
    const contact = { operatorName: site.operatorName, contactEmail: site.contactEmail };
    return htmlPage(context, 200, en.legal.title, "", null, renderLegalPage(contact), PUBLIC_FRAME);
  };
}

/** The overview page at /lp. */
export function overviewPageRoute() {
  return (context: Context<AdapterEnv>): Response =>
    htmlPage(context, 200, en.overview.title, "", null, renderOverviewPage(), PUBLIC_FRAME);
}

/** The manual page at /manual. */
export function manualPageRoute() {
  return (context: Context<AdapterEnv>): Response =>
    htmlPage(context, 200, en.manual.title, "", null, renderManualPage(), PUBLIC_FRAME);
}
