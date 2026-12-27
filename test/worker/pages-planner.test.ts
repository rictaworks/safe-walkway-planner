import { describe, expect, it } from "vitest";
import { createApp } from "../../src/worker/app";
import en from "../../src/i18n/en.json";
import { NOW, routeBDraftBody, sampleOccupancyBody, sampleSiteBody, startClient, type Json } from "./api-client";
import { withDatabase } from "./helpers";
import { renderOccupancyPage } from "../../src/web/templates/planner";

interface Page {
  readonly status: number;
  readonly html: string;
}

/** GET a page of the app, with the session cookie when there is one. */
async function getPage(db: D1Database, path: string, sessionId: string | null): Promise<Page> {
  const app = createApp({ now: () => NOW });
  const headers: Record<string, string> = sessionId === null ? {} : { cookie: `__Host-sid=${sessionId}` };
  const response = await app.request(path, { headers }, { DB: db });
  return { status: response.status, html: await response.text() };
}

/** A draft of route B with every measure of the route except the one named. */
function draftMissing(kind: string): Json {
  const draft = routeBDraftBody() as Record<string, unknown>;
  const measures = (draft.measures as Json[]).filter((measure) => measure.kind !== kind);
  return { ...draft, measures };
}

/** The opening tag of the submit button of the evaluate page. */
function submitButton(html: string): string {
  const match = /<button[^>]*data-action="submit-plan"[^>]*>/.exec(html);
  return match?.[0] ?? "";
}

describe("planner pages (instructions.md 10.1, issue 16)", () => {
  it("asks for a session on a planner page and shows the session message from the text file", () =>
    withDatabase(async (db) => {
      const page = await getPage(db, "/plan/site", null);
      expect(page.status).toBe(401);
      expect(page.html).toContain(en.errors.SESSION_REQUIRED);
    }));

  it("shows the site form with the saved values, field names that match the API, and a honeypot field", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await client.call("PUT", "/api/site", sampleSiteBody());
      const page = await getPage(db, "/plan/site", client.sessionId);
      expect(page.status).toBe(200);
      expect(page.html).toContain(`<title>${en.common.appName}`);
      expect(page.html).toContain(en.site.title);
      expect(page.html).toContain('<meta name="csrf-token" content="');
      expect(page.html).toContain('name="segment.length"');
      expect(page.html).toContain('value="40"');
      expect(page.html).toContain('name="homepage"');
      expect(page.html).toContain('data-kind="number"');
    }));

  it("escapes text that the planner typed before it is shown again", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const body = sampleSiteBody();
      const pedestrian = { busy: false, accessibleExpected: false, accessibleReason: '<img src=x onerror="runPayload()">' };
      const saved = await client.call("PUT", "/api/site", { ...body, pedestrian });
      expect(saved.status).toBe(200);
      const page = await getPage(db, "/plan/site", client.sessionId);
      expect(page.html).toContain('&lt;img src=x onerror=&quot;runPayload()&quot;&gt;');
      expect(page.html).not.toContain("<img src=x");
    }));

  it("shows the occupancies and the plan drawing on the occupancy page", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await client.call("PUT", "/api/site", sampleSiteBody());
      await client.call("PUT", "/api/site/occupancies", sampleOccupancyBody());
      const page = await getPage(db, "/plan/occupancy", client.sessionId);
      expect(page.status).toBe(200);
      expect(page.html).toContain(en.occupancy.title);
      expect(page.html).toContain("<svg");
      expect(page.html).toContain('data-element="sidewalk"');
      expect(page.html).toContain('name="occupancies[0].kind"');
      expect(page.html).toContain('name="occupancies[0].id"');
    }));

  it("draws the sample site on the occupancy page of a new session (instructions.md 11.2)", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const page = await getPage(db, "/plan/occupancy", client.sessionId);
      expect(page.status).toBe(200);
      expect(page.html).toContain("<svg");
      expect(page.html).toContain('name="occupancies[0].kind"');
    }));

  it("asks for the site first when the drawing has no site, with the text from the text file", () => {
    const html = renderOccupancyPage({ current: null });
    expect(html).toContain(en.occupancy.needSite);
    expect(html).not.toContain("<svg");
  });

  it("offers the create-plan button and the three routes when no plan is open", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await client.call("PUT", "/api/site", sampleSiteBody());
      await client.call("PUT", "/api/site/occupancies", sampleOccupancyBody());
      const page = await getPage(db, "/plan/evaluate", client.sessionId);
      expect(page.status).toBe(200);
      expect(page.html).toContain(en.evaluate.createPlan);
      expect(page.html).toContain(en.evaluate.route.A.name);
      expect(page.html).toContain(en.evaluate.route.B.name);
      expect(page.html).toContain(en.evaluate.route.D.name);
      expect(page.html).not.toContain('data-action="submit-plan"');
    }));

  it("does not offer submit when a measure of the route is missing, and names the reason", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await client.call("PUT", "/api/site", sampleSiteBody());
      await client.call("PUT", "/api/site/occupancies", sampleOccupancyBody());
      const created = await client.call("POST", "/api/plans");
      const planId = String(created.body.planId);
      await client.call("PUT", `/api/plans/${planId}`, draftMissing("vehicle_side_fence"));
      const page = await getPage(db, `/plan/evaluate?plan=${planId}`, client.sessionId);
      expect(page.status).toBe(200);
      expect(submitButton(page.html)).toContain("disabled");
      expect(page.html).toContain(en.defects.MEASURE_MISSING);
    }));

  it("offers submit when the selected route passes and every measure is in the plan", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await client.call("PUT", "/api/site", sampleSiteBody());
      await client.call("PUT", "/api/site/occupancies", sampleOccupancyBody());
      const created = await client.call("POST", "/api/plans");
      const planId = String(created.body.planId);
      await client.call("PUT", `/api/plans/${planId}`, routeBDraftBody());
      const page = await getPage(db, `/plan/evaluate?plan=${planId}`, client.sessionId);
      expect(page.status).toBe(200);
      expect(submitButton(page.html)).not.toBe("");
      expect(submitButton(page.html)).not.toContain("disabled");
      expect(page.html).toContain(en.evaluate.signs.heading);
      // The blocked heading is shown only when submit is not offered.
      expect(page.html).not.toContain(en.evaluate.submit.blockedHeading);
      // Every placeholder of the needs text is replaced, including the second {workHeight}.
      expect(page.html).not.toMatch(/\{(workHeight|reach|angle)\}/);
    }));

  it("shows the reason of a returned plan with a revise action, and does not offer submit until it is revised", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await client.call("PUT", "/api/site", sampleSiteBody());
      await client.call("PUT", "/api/site/occupancies", sampleOccupancyBody());
      const created = await client.call("POST", "/api/plans");
      const planId = String(created.body.planId);
      await client.call("PUT", `/api/plans/${planId}`, routeBDraftBody());
      await client.call("POST", `/api/plans/${planId}/submit`);
      await client.call("POST", `/api/plans/${planId}/return`, { reason: "Add a fence along the carriageway." });
      const page = await getPage(db, `/plan/evaluate?plan=${planId}`, client.sessionId);
      expect(page.status).toBe(200);
      expect(page.html).toContain("Add a fence along the carriageway.");
      expect(page.html).toContain(`data-api="/api/plans/${planId}/revise"`);
      expect(submitButton(page.html)).toContain("disabled");
    }));

  it("returns the not-found text for a plan that does not exist", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await client.call("PUT", "/api/site", sampleSiteBody());
      const page = await getPage(db, "/plan/evaluate?plan=missing", client.sessionId);
      expect(page.status).toBe(404);
      expect(page.html).toContain(en.errors.NOT_FOUND);
    }));

  it("uses no native alert, confirm or prompt in the pages", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await client.call("PUT", "/api/site", sampleSiteBody());
      const page = await getPage(db, "/plan/site", client.sessionId);
      expect(/\b(alert|confirm|prompt)\(/.test(page.html)).toBe(false);
    }));
});
