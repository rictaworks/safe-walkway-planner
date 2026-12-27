import { describe, expect, it } from "vitest";
import { applyMigrations, openEmptyDatabase } from "./helpers";

/** The tables and columns of the ER diagram (instructions.md 12). */
const ER_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  session: ["id", "csrf_token", "created_at", "last_seen_at"],
  settings: ["owner_session_id", "values_json", "updated_at"],
  site: [
    "id",
    "owner_session_id",
    "label",
    "status",
    "period_start",
    "period_end",
    "open_at_night",
    "approved_plan_id",
  ],
  segment: [
    "site_id",
    "owner_session_id",
    "length_m",
    "sidewalk_width_m",
    "curb_step",
    "carriageway_width_m",
    "parking_width_m",
    "outside_width_m",
    "busy",
    "accessible_expected",
    "accessible_reason",
  ],
  occupancy: ["id", "owner_session_id", "site_id", "kind", "s1", "s2", "y1", "y2"],
  overhead: [
    "site_id",
    "owner_session_id",
    "work_height_max_m",
    "facade_deteriorated",
    "scaffold_headroom_m",
    "covered_walkway",
    "roof_headroom_m",
  ],
  shelf_tier: ["id", "owner_session_id", "site_id", "height_m", "reach_y_m"],
  detour_condition: [
    "site_id",
    "owner_session_id",
    "start_crossing_m",
    "end_crossing_m",
    "crossing_kind",
    "opposite_width_m",
    "step_free",
  ],
  plan: [
    "id",
    "owner_session_id",
    "site_id",
    "version",
    "status",
    "route",
    "walkway_width_m",
    "reason",
    "return_reason",
    "evaluation_json",
    "criteria_snapshot_json",
    "submitted_at",
    "decided_at",
  ],
  plan_measure: ["id", "owner_session_id", "plan_id", "kind", "s1", "s2"],
  // The last two columns are added by migrations/0002_sign_placement.sql (see its header).
  sign: [
    "id",
    "owner_session_id",
    "plan_id",
    "s",
    "y",
    "audience",
    "content",
    "bottom_height_m",
    "visible_to_pedestrians",
  ],
  check_item: ["id", "owner_session_id", "plan_id", "kind", "severity", "sort_order"],
  marker: ["id", "owner_session_id", "site_id", "end_side"],
  inspection: [
    "id",
    "owner_session_id",
    "site_id",
    "plan_id",
    "date_jst",
    "min_width_m",
    "verdict",
    "recorded_at",
  ],
  inspection_result: ["id", "owner_session_id", "inspection_id", "check_item_id", "result"],
  fix: ["id", "owner_session_id", "inspection_result_id", "fixed_at"],
};

async function tableNamesOf(db: D1Database): Promise<string[]> {
  const result = await db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all<{ name: string }>();
  return result.results.map((row) => row.name);
}

async function columnNamesOf(db: D1Database, table: string): Promise<string[]> {
  const result = await db
    .prepare("SELECT name FROM pragma_table_info(?)")
    .bind(table)
    .all<{ name: string }>();
  return result.results.map((row) => row.name);
}

describe("migrations/0001_init.sql (instructions.md 12)", () => {
  it("applies cleanly to an empty database", async () => {
    const database = await openEmptyDatabase();
    try {
      await expect(applyMigrations(database.db)).resolves.toBeUndefined();
    } finally {
      await database.dispose();
    }
  });

  it("creates exactly the tables of the ER diagram", async () => {
    const database = await openEmptyDatabase();
    try {
      await applyMigrations(database.db);
      expect(await tableNamesOf(database.db)).toEqual(Object.keys(ER_COLUMNS).sort());
    } finally {
      await database.dispose();
    }
  });

  it.each(Object.entries(ER_COLUMNS))("gives table %s the columns of the ER diagram", async (table, columns) => {
    const database = await openEmptyDatabase();
    try {
      await applyMigrations(database.db);
      expect((await columnNamesOf(database.db, table)).sort()).toEqual([...columns].sort());
    } finally {
      await database.dispose();
    }
  });

  it("gives every table except session an owner_session_id column", async () => {
    const database = await openEmptyDatabase();
    try {
      await applyMigrations(database.db);
      const ownedTables = Object.keys(ER_COLUMNS).filter((table) => table !== "session");
      for (const table of ownedTables) {
        expect(await columnNamesOf(database.db, table)).toContain("owner_session_id");
      }
    } finally {
      await database.dispose();
    }
  });
});
