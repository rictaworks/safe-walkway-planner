import { describe, expect, it } from "vitest";
import {
  guidanceSignBodies,
  planAndStart,
  routeBDraftBody,
  routeBMeasures,
  sampleOccupancyBody,
  sampleSiteBody,
  startClient,
} from "./api-client";
import { withDatabase } from "./helpers";

describe("POST /api/plan/evaluate (instructions.md 6.8 to 6.11 and 11.2)", () => {
  it("evaluates the three routes of the initial sample site, and recommends route B", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await client.call("PUT", "/api/site", sampleSiteBody());
      await client.call("PUT", "/api/site/occupancies", sampleOccupancyBody());

      const response = await client.call("POST", "/api/plan/evaluate", { temporaryWalkwayWidth: 1.5, planned: [] });

      expect(response.status).toBe(200);
      expect(response.body.inputDefects).toEqual([]);
      expect(response.body.recommended).toBe("B");
      const byRoute = Object.fromEntries(
        (response.body.evaluations as { route: string; verdict: string; failCode: string | null; extraWalkDistance: number | null; shortfall: { actualWidth: number } | null }[]).map(
          (evaluation) => [evaluation.route, evaluation],
        ),
      );
      expect(byRoute.A).toMatchObject({ verdict: "fail", failCode: "A_TOO_NARROW" });
      expect(byRoute.A?.shortfall?.actualWidth).toBeCloseTo(0.4, 6);
      expect(byRoute.B).toMatchObject({ verdict: "pending" });
      expect(byRoute.D).toMatchObject({ verdict: "pass", extraWalkDistance: 89 });
    }));

  it("returns the input defects and no evaluation when the input is invalid", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const body = sampleSiteBody();
      await client.call("PUT", "/api/site", { ...body, segment: { ...(body.segment as object), length: 0 } });
      await client.call("PUT", "/api/site/occupancies", sampleOccupancyBody());

      const response = await client.call("POST", "/api/plan/evaluate", { temporaryWalkwayWidth: 1.5, planned: [] });

      expect(response.status).toBe(200);
      expect(response.body.inputDefects).toContainEqual(expect.objectContaining({ code: "SEGMENT_LENGTH_INVALID" }));
      expect(response.body.evaluations).toEqual([]);
    }));
});

describe("plan lifecycle (instructions.md 6.13 to 6.15, 10.2, and 16.1)", () => {
  it("creates a draft, saves it, submits it, approves it, and starts the work", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await client.call("PUT", "/api/site", sampleSiteBody());
      await client.call("PUT", "/api/site/occupancies", sampleOccupancyBody());

      const created = await client.call("POST", "/api/plans");
      expect(created.status).toBe(201);
      const planId = String(created.body.planId);
      expect(created.body).toMatchObject({ status: "draft", version: 1 });

      const saved = await client.call("PUT", `/api/plans/${planId}`, routeBDraftBody());
      expect(saved).toEqual({ status: 200, body: { planId, status: "draft" } });

      const submitted = await client.call("POST", `/api/plans/${planId}/submit`);
      expect(submitted).toEqual({ status: 200, body: { planId, status: "submitted" } });

      const approved = await client.call("POST", `/api/plans/${planId}/approve`);
      expect(approved.status).toBe(200);
      expect(approved.body).toMatchObject({ planId, status: "approved", siteStatus: "ready" });
      expect(approved.body.checkItems).toContainEqual({ key: "measured_width", severity: "critical" });
      expect(approved.body.markers).toEqual({ start: expect.any(String), end: expect.any(String) });

      const started = await client.call("POST", "/api/site/start");
      expect(started).toEqual({ status: 200, body: { site: { status: "working" } } });
      const completed = await client.call("POST", "/api/site/complete");
      expect(completed).toEqual({ status: 200, body: { site: { status: "completed" } } });
    }));

  it("refuses to submit a plan that fails assembly, and lists the defects", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await client.call("PUT", "/api/site", sampleSiteBody());
      await client.call("PUT", "/api/site/occupancies", sampleOccupancyBody());
      const planId = String((await client.call("POST", "/api/plans")).body.planId);
      await client.call("PUT", `/api/plans/${planId}`, { ...routeBDraftBody(), measures: [] });

      const response = await client.call("POST", `/api/plans/${planId}/submit`);

      expect(response.status).toBe(422);
      expect(response.body.error).toBe("ASSEMBLY_REJECTED");
      expect(response.body.defects).toContainEqual(expect.objectContaining({ code: "MEASURE_MISSING" }));
    }));

  it("returns a submitted plan with a reason, and refuses a return without one", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await client.call("PUT", "/api/site", sampleSiteBody());
      await client.call("PUT", "/api/site/occupancies", sampleOccupancyBody());
      const planId = String((await client.call("POST", "/api/plans")).body.planId);
      await client.call("PUT", `/api/plans/${planId}`, routeBDraftBody());
      await client.call("POST", `/api/plans/${planId}/submit`);

      const blank = await client.call("POST", `/api/plans/${planId}/return`, { reason: " " });
      expect(blank).toEqual({ status: 409, body: { error: "REASON_REQUIRED" } });

      const returned = await client.call("POST", `/api/plans/${planId}/return`, { reason: "Widen the walkway" });
      expect(returned).toEqual({ status: 200, body: { planId, status: "returned" } });
    }));

  it("locks an approved plan against edits", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const { planId } = await planAndStart(client);

      const locked = await client.call("PUT", `/api/plans/${planId}`, routeBDraftBody());
      expect(locked).toEqual({ status: 409, body: { error: "PLAN_LOCKED" } });
    }));

  it("revises a returned plan into a draft with the same id, and it can be submitted again", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await client.call("PUT", "/api/site", sampleSiteBody());
      await client.call("PUT", "/api/site/occupancies", sampleOccupancyBody());
      const planId = String((await client.call("POST", "/api/plans")).body.planId);
      await client.call("PUT", `/api/plans/${planId}`, routeBDraftBody());
      await client.call("POST", `/api/plans/${planId}/submit`);
      await client.call("POST", `/api/plans/${planId}/return`, { reason: "Widen the walkway" });

      const revised = await client.call("POST", `/api/plans/${planId}/revise`);
      expect(revised).toEqual({ status: 200, body: { planId, status: "draft" } });

      const resubmitted = await client.call("POST", `/api/plans/${planId}/submit`);
      expect(resubmitted).toEqual({ status: 200, body: { planId, status: "submitted" } });
    }));

  it("creates a new draft version when the planner starts another plan", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const { planId } = await planAndStart(client);
      const next = await client.call("POST", "/api/plans");
      expect(next.status).toBe(201);
      expect(next.body).toMatchObject({ status: "draft", version: 2 });
      expect(next.body.planId).not.toBe(planId);
    }));

  it("refuses to start the work before a plan is approved", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await client.call("PUT", "/api/site", sampleSiteBody());
      const response = await client.call("POST", "/api/site/start");
      expect(response).toEqual({ status: 409, body: { error: "NO_APPROVED_PLAN" } });
    }));

  it("refuses to complete the site twice", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await planAndStart(client);
      await client.call("POST", "/api/site/complete");
      const again = await client.call("POST", "/api/site/complete");
      expect(again).toEqual({ status: 409, body: { error: "SITE_COMPLETED" } });
    }));

  it("keeps the measures and signs of a draft in the saved plan", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await client.call("PUT", "/api/site", sampleSiteBody());
      const planId = String((await client.call("POST", "/api/plans")).body.planId);
      await client.call("PUT", `/api/plans/${planId}`, routeBDraftBody());
      const measures = await db
        .prepare("SELECT kind FROM plan_measure WHERE plan_id = ? AND owner_session_id = ? ORDER BY rowid")
        .bind(planId, client.sessionId)
        .all<{ kind: string }>();
      expect(measures.results.map((row) => row.kind)).toEqual(routeBMeasures().map((measure) => measure.kind));
      const signs = await db
        .prepare("SELECT COUNT(*) AS n FROM sign WHERE plan_id = ? AND owner_session_id = ?")
        .bind(planId, client.sessionId)
        .first<{ n: number }>();
      expect(signs?.n).toBe(guidanceSignBodies().length);
    }));
});

describe("foreign and missing plans (instructions.md 11.3)", () => {
  it("answers a plan of another session exactly like a missing one", () =>
    withDatabase(async (db) => {
      const owner = await startClient(db);
      const other = await startClient(db);
      const { planId } = await planAndStart(owner);

      const foreign = await other.call("POST", `/api/plans/${planId}/submit`);
      const missing = await other.call("POST", "/api/plans/no-such-plan/submit");

      expect(foreign.status).toBe(404);
      expect(foreign).toEqual(missing);
    }));
});
