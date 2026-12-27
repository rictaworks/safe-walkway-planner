import { describe, expect, it } from "vitest";
import { planAndStart, startClient } from "./api-client";
import { withDatabase } from "./helpers";

/** The keys of the checklist of route B (6.16), excluding the measured width. */
const ROUTE_B_KEYS = [
  "vehicle_side_fence",
  "work_area_panel",
  "overhead_protection",
  "hoarding_top",
  "walkway_clear",
  "guidance_signs",
  "curb_slope",
  "parking_prohibited",
];

function allGood(keys: readonly string[]): { key: string; good: boolean }[] {
  return keys.map((key) => ({ key, good: true }));
}

/** The operational day of the test clock (instructions.md 6.18: the day starts at JST 03:00). */
const TODAY = "2026-12-27";

describe("POST /api/inspections (instructions.md 6.17 and 10.2)", () => {
  it("refuses an inspection before a plan is approved", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const response = await client.call("POST", "/api/inspections", {
        measuredWidth: 1.6,
        results: [],
      });
      expect(response).toEqual({ status: 409, body: { error: "NO_APPROVED_PLAN" } });
    }));

  it("records an inspection that passes as ok", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await planAndStart(client);
      const response = await client.call("POST", "/api/inspections", {
        measuredWidth: 1.6,
        results: allGood(ROUTE_B_KEYS),
      });
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ verdict: "ok", action: "open", badItems: [] });
    }));

  it("stops the walkway when the measured width is too narrow, and switches to the detour", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await planAndStart(client);
      const response = await client.call("POST", "/api/inspections", {
        measuredWidth: 1.2,
        results: allGood(ROUTE_B_KEYS),
      });
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ verdict: "stop", action: "close_detour" });
      expect(response.body.badItems).toEqual([{ key: "measured_width", severity: "critical" }]);
    }));
});

describe("POST /api/inspections/{id}/fixes (instructions.md 6.17)", () => {
  it("makes a bad item good after a fix, and the verdict changes", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await planAndStart(client);
      const inspection = await client.call("POST", "/api/inspections", {
        measuredWidth: 1.2,
        results: allGood(ROUTE_B_KEYS),
      });
      const inspectionId = String(inspection.body.inspectionId);

      const fixed = await client.call("POST", `/api/inspections/${inspectionId}/fixes`, { key: "measured_width" });

      expect(fixed).toEqual({ status: 200, body: { inspectionId, verdict: "ok", badItems: [] } });
    }));

  it("answers a foreign inspection exactly like a missing one", () =>
    withDatabase(async (db) => {
      const owner = await startClient(db);
      const other = await startClient(db);
      await planAndStart(owner);
      const inspection = await owner.call("POST", "/api/inspections", {
        measuredWidth: 1.6,
        results: allGood(ROUTE_B_KEYS),
      });
      const inspectionId = String(inspection.body.inspectionId);

      const foreign = await other.call("POST", `/api/inspections/${inspectionId}/fixes`, { key: "measured_width" });
      const missing = await other.call("POST", "/api/inspections/no-such-inspection/fixes", { key: "measured_width" });

      expect(foreign.status).toBe(404);
      expect(foreign).toEqual(missing);
    }));
});

describe("GET /api/inspections/summary (instructions.md 6.20)", () => {
  it("lists the working days newest first, with the last verdict of each", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await planAndStart(client);
      await client.call("POST", "/api/inspections", { measuredWidth: 1.2, results: allGood(ROUTE_B_KEYS) });

      const response = await client.call("GET", "/api/inspections/summary");

      expect(response.status).toBe(200);
      const days = response.body.days as { date: string; verdict: string }[];
      // Working days run from the start of the period to today. Days after today are not listed.
      expect(days[0]).toEqual({ date: TODAY, verdict: "stop" });
      expect(days[1]).toEqual({ date: "2026-12-26", verdict: "unchecked" });
      expect(days.some((day) => day.date > TODAY)).toBe(false);
      expect(response.body.counts).toMatchObject({ stop: 1, unchecked: 26 });
    }));
});

describe("GET /api/notice/{markerId} (instructions.md 6.18, 6.19, and 11.3)", () => {
  it("shows the notice of the day with the route B guidance and the status", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const { markers } = await planAndStart(client);
      await client.call("POST", "/api/inspections", { measuredWidth: 1.6, results: allGood(ROUTE_B_KEYS) });

      const response = await client.call("GET", `/api/notice/${String(markers.start)}`);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ notice: "ok", end: "start" });
      expect(response.body.parts).toContainEqual({ kind: "curb_cut_to_temporary_walkway", value: null });
      expect(response.body.parts).toContainEqual({ kind: "status", value: "ok" });
    }));

  it("answers a marker of another session exactly like a missing one", () =>
    withDatabase(async (db) => {
      const owner = await startClient(db);
      const other = await startClient(db);
      const { markers } = await planAndStart(owner);

      const foreign = await other.call("GET", `/api/notice/${String(markers.start)}`);
      const missing = await other.call("GET", "/api/notice/no-such-marker");

      expect(foreign.status).toBe(404);
      expect(foreign).toEqual(missing);
    }));
});
