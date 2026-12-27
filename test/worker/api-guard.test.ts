import { describe, expect, it } from "vitest";
import { planAndStart, startClient, sampleSiteBody } from "./api-client";
import { withDatabase } from "./helpers";

/**
 * Every state-changing endpoint of instructions.md 10.2 refuses a request without the CSRF token
 * of its session, and the refused request changes nothing (instructions.md 11.3).
 */
describe("CSRF on state-changing endpoints (instructions.md 11.3)", () => {
  it("refuses each state-changing endpoint without a CSRF token, with the same error", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const { planId, markers } = await planAndStart(client);
      const inspection = await client.call("POST", "/api/inspections", {
        measuredWidth: 1.6,
        results: [],
      });
      const inspectionId = String(inspection.body.inspectionId);
      const calls: [string, string, unknown][] = [
        ["PUT", "/api/site", sampleSiteBody()],
        ["PUT", "/api/site/occupancies", []],
        ["PUT", "/api/settings", {}],
        ["POST", "/api/site/start", undefined],
        ["POST", "/api/site/complete", undefined],
        ["POST", "/api/plan/evaluate", { temporaryWalkwayWidth: 1.5, planned: [] }],
        ["POST", "/api/plans", undefined],
        ["PUT", `/api/plans/${planId}`, {}],
        ["POST", `/api/plans/${planId}/submit`, undefined],
        ["POST", `/api/plans/${planId}/approve`, undefined],
        ["POST", `/api/plans/${planId}/return`, { reason: "x" }],
        ["POST", `/api/plans/${planId}/revise`, undefined],
        ["POST", "/api/inspections", { measuredWidth: 1.6, results: [] }],
        ["POST", `/api/inspections/${inspectionId}/fixes`, { key: "measured_width" }],
        ["POST", "/api/session/end", undefined],
      ];
      expect(markers.start).toBeTruthy();

      for (const [method, path, body] of calls) {
        const refused = await client.call(method, path, body, { csrf: null });
        expect(refused, `${method} ${path}`).toEqual({ status: 403, body: { error: "CSRF_INVALID" } });
      }
      // The refused requests changed nothing: the session still exists.
      const summary = await client.call("GET", "/api/inspections/summary");
      expect(summary.status).toBe(200);
    }));
});
