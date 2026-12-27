import { describe, expect, it } from "vitest";
import { sampleCriteriaBody, sampleOccupancyBody, sampleSiteBody, startClient } from "./api-client";
import { countRows, withDatabase } from "./helpers";

describe("PUT /api/site (instructions.md 10.2)", () => {
  it("saves the site registration and the site input", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const response = await client.call("PUT", "/api/site", sampleSiteBody());
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ site: { status: "planning" } });
    }));

  it("rejects a body with a field of the wrong type, and names the field", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const body = sampleSiteBody();
      const segment = { ...(body.segment as Record<string, unknown>), length: "forty" };
      const response = await client.call("PUT", "/api/site", { ...body, segment });
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: "INVALID_INPUT", field: "segment.length" });
    }));

  it("rejects a date that does not exist in the calendar, and names the field", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const body = sampleSiteBody();
      const response = await client.call("PUT", "/api/site", { ...body, period: { from: "2026-02-30", to: "2027-03-31" } });
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: "INVALID_INPUT", field: "period.from" });
    }));

  it("rejects a state-changing request without a valid CSRF token", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const response = await client.call("PUT", "/api/site", sampleSiteBody(), { csrf: null });
      expect(response.status).toBe(403);
      expect(response.body).toEqual({ error: "CSRF_INVALID" });
    }));
});

describe("PUT /api/site/occupancies (instructions.md 10.2)", () => {
  it("replaces the occupancies of the site", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const response = await client.call("PUT", "/api/site/occupancies", sampleOccupancyBody());
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ count: 3 });
      expect(await countRows(db, "occupancy")).toBe(3);
    }));

  it("rejects an unknown occupancy kind, and names the field", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const occupancies = sampleOccupancyBody();
      occupancies[0] = { ...occupancies[0], kind: "balloon" };
      const response = await client.call("PUT", "/api/site/occupancies", occupancies);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: "INVALID_INPUT", field: "occupancies[0].kind" });
    }));
});

describe("PUT /api/settings (instructions.md 1.3 and 10.2)", () => {
  it("stores the criteria set in the settings of the session only", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const criteria = { ...sampleCriteriaBody(), minWidthBusy: 1.2 };
      const response = await client.call("PUT", "/api/settings", criteria);
      expect(response.status).toBe(200);
      const row = await db
        .prepare("SELECT values_json FROM settings WHERE owner_session_id = ?")
        .bind(client.sessionId)
        .first<{ values_json: string }>();
      expect(JSON.parse(row?.values_json ?? "{}")).toMatchObject({ minWidthBusy: 1.2 });
    }));

  it("rejects a criteria set with a missing value, and names the field", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const incomplete = Object.fromEntries(Object.entries(sampleCriteriaBody()).filter(([key]) => key !== "minHeadroom"));
      const response = await client.call("PUT", "/api/settings", incomplete);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: "INVALID_INPUT", field: "minHeadroom" });
    }));
});

describe("POST /api/session/end (instructions.md 10.2 and 11.3)", () => {
  it("deletes the session and all of its data, and the cookie no longer works", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const ended = await client.call("POST", "/api/session/end");
      expect(ended.status).toBe(200);
      expect(await countRows(db, "session")).toBe(0);
      expect(await countRows(db, "site")).toBe(0);

      const after = await client.call("GET", "/api/inspections/summary");
      expect(after.status).toBe(401);
      expect(after.body).toEqual({ error: "SESSION_REQUIRED" });
    }));
});
