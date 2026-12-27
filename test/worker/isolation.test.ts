import { describe, expect, it } from "vitest";
import { findInspectionOfOwner, findMarkerOfOwner, findPlanOfOwner } from "../../src/worker/storage/records";
import {
  findSiteOfOwner,
  listOccupanciesOfOwner,
  setOccupancyExtentOfOwner,
} from "../../src/worker/storage/sites";
import { startSession } from "../../src/worker/storage/sessions";
import { SAMPLE_SITE } from "../../src/worker/sample-site";
import { sampleCriteria } from "../fixtures/sample-site";
import { withDatabase } from "./helpers";

const NOW = Date.parse("2026-12-27T10:00:00Z");

/** Starts session A and session B, each with its own copy of the sample site. */
async function startTwoSessions(db: D1Database): Promise<void> {
  await startSession(db, {
    sessionId: "session-a",
    csrfToken: "csrf-a",
    siteId: "site-a",
    nowMs: NOW,
    criteria: sampleCriteria(),
    sample: SAMPLE_SITE,
  });
  await startSession(db, {
    sessionId: "session-b",
    csrfToken: "csrf-b",
    siteId: "site-b",
    nowMs: NOW,
    criteria: sampleCriteria(),
    sample: SAMPLE_SITE,
  });
}

/** Inserts a marker, a plan, and an inspection that belong to the given session and site. */
async function insertRecordsFor(
  db: D1Database,
  owner: string,
  site: string,
  ids: { marker: string; plan: string; inspection: string },
): Promise<void> {
  await db
    .prepare("INSERT INTO marker (id, owner_session_id, site_id, end_side) VALUES (?, ?, ?, 'start')")
    .bind(ids.marker, owner, site)
    .run();
  await db
    .prepare(
      "INSERT INTO plan (id, owner_session_id, site_id, version, status, route) VALUES (?, ?, ?, 1, 'draft', 'B')",
    )
    .bind(ids.plan, owner, site)
    .run();
  await db
    .prepare(
      "INSERT INTO inspection (id, owner_session_id, site_id, plan_id, date_jst, verdict, recorded_at) VALUES (?, ?, ?, ?, '2026-12-27', 'ok', ?)",
    )
    .bind(ids.inspection, owner, site, ids.plan, NOW)
    .run();
}

describe("owner isolation (instructions.md 11.3)", () => {
  it("lets a session read and change its own site and occupancies", () =>
    withDatabase(async (db) => {
      await startTwoSessions(db);
      const site = await findSiteOfOwner(db, "session-a", "site-a");
      expect(site).not.toBeNull();
      expect(site?.label).toBe(SAMPLE_SITE.label);

      const occupancies = await listOccupanciesOfOwner(db, "session-a", "site-a");
      expect(occupancies).toHaveLength(3);
      const [hoarding] = occupancies;
      expect(hoarding).toBeDefined();
      if (hoarding === undefined) {
        return;
      }
      const result = await setOccupancyExtentOfOwner(db, "session-a", hoarding.id, {
        s1: 0,
        s2: 30,
        y1: 0,
        y2: 1.4,
      });
      expect(result).toBe("updated");
      const changed = await listOccupanciesOfOwner(db, "session-a", "site-a");
      expect(changed.find((row) => row.id === hoarding.id)?.s2).toBe(30);
    }));

  it("does not show another session's site, the same as a missing site", () =>
    withDatabase(async (db) => {
      await startTwoSessions(db);
      const otherSite = await findSiteOfOwner(db, "session-a", "site-b");
      const missingSite = await findSiteOfOwner(db, "session-a", "no-such-site");
      expect(otherSite).toBeNull();
      expect(otherSite).toEqual(missingSite);
    }));

  it("does not list another session's occupancies", () =>
    withDatabase(async (db) => {
      await startTwoSessions(db);
      expect(await listOccupanciesOfOwner(db, "session-a", "site-b")).toEqual([]);
    }));

  it("does not change another session's occupancy, and reports it as missing", () =>
    withDatabase(async (db) => {
      await startTwoSessions(db);
      const before = await listOccupanciesOfOwner(db, "session-b", "site-b");
      const [target] = before;
      expect(target).toBeDefined();
      if (target === undefined) {
        return;
      }
      const result = await setOccupancyExtentOfOwner(db, "session-a", target.id, {
        s1: 0,
        s2: 1,
        y1: 0,
        y2: 1,
      });
      expect(result).toBe("not_found");
      expect(await listOccupanciesOfOwner(db, "session-b", "site-b")).toEqual(before);
    }));

  it("does not show a marker, plan, or inspection of another session, the same as a missing one", () =>
    withDatabase(async (db) => {
      await startTwoSessions(db);
      await insertRecordsFor(db, "session-b", "site-b", {
        marker: "marker-b",
        plan: "plan-b",
        inspection: "inspection-b",
      });

      expect(await findMarkerOfOwner(db, "session-b", "marker-b")).not.toBeNull();
      expect(await findPlanOfOwner(db, "session-b", "plan-b")).not.toBeNull();
      expect(await findInspectionOfOwner(db, "session-b", "inspection-b")).not.toBeNull();

      expect(await findMarkerOfOwner(db, "session-a", "marker-b")).toEqual(
        await findMarkerOfOwner(db, "session-a", "no-such-marker"),
      );
      expect(await findPlanOfOwner(db, "session-a", "plan-b")).toEqual(
        await findPlanOfOwner(db, "session-a", "no-such-plan"),
      );
      expect(await findInspectionOfOwner(db, "session-a", "inspection-b")).toEqual(
        await findInspectionOfOwner(db, "session-a", "no-such-inspection"),
      );
    }));

  it("stores the criteria set of a new session in its settings", () =>
    withDatabase(async (db) => {
      await startTwoSessions(db);
      const row = await db
        .prepare("SELECT values_json FROM settings WHERE owner_session_id = ?")
        .bind("session-a")
        .first<{ values_json: string }>();
      expect(row).not.toBeNull();
      expect(JSON.parse(row?.values_json ?? "null")).toEqual(sampleCriteria());
    }));
});
