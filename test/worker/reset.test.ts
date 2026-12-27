import { describe, expect, it } from "vitest";
import { findCurrentSession, startSession } from "../../src/worker/storage/sessions";
import { runDailyReset } from "../../src/worker/storage/reset";
import { SAMPLE_SITE } from "../../src/worker/sample-site";
import { sampleCriteria } from "../fixtures/sample-site";
import { countRows, withDatabase } from "./helpers";

/** Request time: 2026-12-27 19:00 JST. The most recent 03:00 JST is 2026-12-27 03:00 JST. */
const NOW = Date.parse("2026-12-27T10:00:00Z");
/** 2026-12-27 02:00 JST: before the most recent 03:00 JST. */
const BEFORE_RESET = Date.parse("2026-12-26T17:00:00Z");
/** 2026-12-27 04:00 JST: after the most recent 03:00 JST. */
const AFTER_RESET = Date.parse("2026-12-26T19:00:00Z");

const SESSION_OWNED_TABLES = [
  "settings",
  "site",
  "segment",
  "occupancy",
  "overhead",
  "shelf_tier",
  "detour_condition",
  "plan",
  "plan_measure",
  "sign",
  "check_item",
  "marker",
  "inspection",
  "inspection_result",
  "fix",
];

async function startSampleSession(db: D1Database, sessionId: string, nowMs: number): Promise<void> {
  await startSession(db, {
    sessionId,
    csrfToken: `csrf-${sessionId}`,
    siteId: `site-${sessionId}`,
    nowMs,
    criteria: sampleCriteria(),
    sample: SAMPLE_SITE,
  });
}

describe("daily reset (instructions.md 11.3 and 14.3)", () => {
  it("removes the rows of every session-owned table and all sessions", () =>
    withDatabase(async (db) => {
      await startSampleSession(db, "session-a", AFTER_RESET);
      await startSampleSession(db, "session-b", AFTER_RESET);
      await db
        .prepare("INSERT INTO marker (id, owner_session_id, site_id, end_side) VALUES (?, ?, ?, 'start')")
        .bind("marker-b", "session-b", "site-session-b")
        .run();
      expect(await countRows(db, "site")).toBe(2);

      await runDailyReset(db);

      expect(await countRows(db, "session")).toBe(0);
      for (const table of SESSION_OWNED_TABLES) {
        expect(await countRows(db, table), table).toBe(0);
      }
    }));

  it("keeps the sample site as a static template, so a new session can copy it after the reset", () =>
    withDatabase(async (db) => {
      await startSampleSession(db, "session-a", AFTER_RESET);
      await runDailyReset(db);
      await startSampleSession(db, "session-a", NOW);
      expect(await countRows(db, "occupancy")).toBe(SAMPLE_SITE.occupancies.length);
    }));

  it("treats a session created before the most recent 03:00 JST as invalid, even before the reset runs", () =>
    withDatabase(async (db) => {
      await startSampleSession(db, "old-session", BEFORE_RESET);
      await startSampleSession(db, "new-session", AFTER_RESET);

      expect(await findCurrentSession(db, "old-session", NOW)).toBeNull();
      expect(await findCurrentSession(db, "new-session", NOW)).toEqual({
        id: "new-session",
        createdAtMs: AFTER_RESET,
      });
    }));

  it("rejects a session from before the reset once the reset has run", () =>
    withDatabase(async (db) => {
      await startSampleSession(db, "session-a", AFTER_RESET);
      expect(await findCurrentSession(db, "session-a", NOW)).not.toBeNull();

      await runDailyReset(db);

      expect(await findCurrentSession(db, "session-a", NOW)).toBeNull();
    }));
});
