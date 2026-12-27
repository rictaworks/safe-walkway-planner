import type { Context } from "hono";
import { conflict, invalidInput } from "../adapter/errors";
import { traceCore } from "../adapter/core-trace";
import type { AdapterEnv } from "../adapter/types";
import { transitionSite } from "../../core/transitions";
import { parseCriteriaBody, parseOccupanciesBody, parseSiteBody } from "../input/site";
import { loadSite, occupancyStatements, setSiteState, siteStatements } from "../storage/site-input";
import { saveCriteria } from "../storage/criteria";
import { notFound, ownerIdOf, readBody, traceIdOf } from "./context";

/** PUT /api/site: the registration and the site input. Locked once a plan is approved (planning only). */
export function putSiteRoute() {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const owner = ownerIdOf(context);
    const site = await loadSite(context.env.DB, owner);
    if (site === null) {
      return notFound(context);
    }
    if (site.status !== "planning") {
      return conflict(context, "SITE_LOCKED");
    }
    const parsed = parseSiteBody(await readBody(context));
    if (!parsed.ok) {
      return invalidInput(context, parsed.field);
    }
    await context.env.DB.batch(siteStatements(context.env.DB, owner, site.id, parsed.value));
    return context.json({ site: { status: site.status } });
  };
}

/** PUT /api/site/occupancies: the whole list of occupancies of the site. Locked like the site. */
export function putOccupanciesRoute() {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const owner = ownerIdOf(context);
    const site = await loadSite(context.env.DB, owner);
    if (site === null) {
      return notFound(context);
    }
    if (site.status !== "planning") {
      return conflict(context, "SITE_LOCKED");
    }
    const parsed = parseOccupanciesBody(await readBody(context));
    if (!parsed.ok) {
      return invalidInput(context, parsed.field);
    }
    await context.env.DB.batch(occupancyStatements(context.env.DB, owner, site.id, parsed.value));
    return context.json({ count: parsed.value.length });
  };
}

/** PUT /api/settings: the criteria set of the session (instructions.md 1.3). */
export function putSettingsRoute(now: () => number) {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const owner = ownerIdOf(context);
    const parsed = parseCriteriaBody(await readBody(context));
    if (!parsed.ok) {
      return invalidInput(context, parsed.field);
    }
    await saveCriteria(context.env.DB, owner, parsed.value, now());
    return context.json({ saved: true });
  };
}

/** POST /api/site/start: the work starts, with an approved plan (6.15). */
export function startSiteRoute() {
  return changeSiteRoute("start");
}

/** POST /api/site/complete: the work is complete. */
export function completeSiteRoute() {
  return changeSiteRoute("complete");
}

function changeSiteRoute(operation: "start" | "complete") {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const owner = ownerIdOf(context);
    const site = await loadSite(context.env.DB, owner);
    if (site === null) {
      return notFound(context);
    }
    const result = traceCore(traceIdOf(context), "transitionSite", () =>
      transitionSite(site.status, operation, site.approvedPlanId !== null),
    );
    if (result.status === "error") {
      return conflict(context, result.code);
    }
    await setSiteState(context.env.DB, owner, result.state);
    return context.json({ site: { status: result.state } });
  };
}
