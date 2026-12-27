import type { ChecklistItem, ChecklistKey, ChecklistSeverity } from "../../core/checklist";
import type { InspectionVerdict } from "../../core/inspection";
import { newRandomToken } from "../adapter/ids";

export interface ChecklistRow extends ChecklistItem {
  readonly id: string;
}

/** The check items of a plan, in the order of the checklist. */
export async function loadChecklistRows(db: D1Database, ownerId: string, planId: string): Promise<ChecklistRow[]> {
  const result = await db
    .prepare("SELECT id, kind, severity FROM check_item WHERE plan_id = ? AND owner_session_id = ? ORDER BY sort_order")
    .bind(planId, ownerId)
    .all<{ id: string; kind: string; severity: string }>();
  return result.results.map((row) => ({
    id: row.id,
    key: row.kind as ChecklistKey,
    severity: row.severity as ChecklistSeverity,
  }));
}

export interface InspectionRow {
  readonly id: string;
  readonly siteId: string;
  readonly planId: string;
  readonly dateJst: string;
  readonly minWidth: number | null;
  readonly verdict: InspectionVerdict;
}

/** The latest inspection of a site on one working day (JST), or null when the day has none. */
export async function findInspectionOn(
  db: D1Database,
  ownerId: string,
  siteId: string,
  dateJst: string,
): Promise<InspectionRow | null> {
  const row = await db
    .prepare(
      "SELECT id, site_id, plan_id, date_jst, min_width_m, verdict FROM inspection WHERE site_id = ? AND owner_session_id = ? AND date_jst = ? ORDER BY rowid DESC LIMIT 1",
    )
    .bind(siteId, ownerId, dateJst)
    .first<{ id: string; site_id: string; plan_id: string; date_jst: string; min_width_m: number | null; verdict: string }>();
  if (row === null) {
    return null;
  }
  return {
    id: row.id,
    siteId: row.site_id,
    planId: row.plan_id,
    dateJst: row.date_jst,
    minWidth: row.min_width_m,
    verdict: row.verdict as InspectionVerdict,
  };
}

export async function findInspection(db: D1Database, ownerId: string, inspectionId: string): Promise<InspectionRow | null> {
  const row = await db
    .prepare(
      "SELECT id, site_id, plan_id, date_jst, min_width_m, verdict FROM inspection WHERE id = ? AND owner_session_id = ?",
    )
    .bind(inspectionId, ownerId)
    .first<{ id: string; site_id: string; plan_id: string; date_jst: string; min_width_m: number | null; verdict: string }>();
  if (row === null) {
    return null;
  }
  return {
    id: row.id,
    siteId: row.site_id,
    planId: row.plan_id,
    dateJst: row.date_jst,
    minWidth: row.min_width_m,
    verdict: row.verdict as InspectionVerdict,
  };
}

export interface ResultRow {
  readonly id: string;
  readonly key: ChecklistKey;
  readonly good: boolean;
  readonly fixed: boolean;
}

/** The results of an inspection, with the key of each item and whether it has a fix. */
export async function loadResults(db: D1Database, ownerId: string, inspectionId: string): Promise<ResultRow[]> {
  const result = await db
    .prepare(
      `SELECT r.id AS id, c.kind AS kind, r.result AS result,
              (SELECT COUNT(*) FROM fix f WHERE f.inspection_result_id = r.id AND f.owner_session_id = ?) AS fixes
       FROM inspection_result r JOIN check_item c ON c.id = r.check_item_id
       WHERE r.inspection_id = ? AND r.owner_session_id = ?
       ORDER BY c.sort_order`,
    )
    .bind(ownerId, inspectionId, ownerId)
    .all<{ id: string; kind: string; result: string; fixes: number }>();
  return result.results.map((row) => ({
    id: row.id,
    key: row.kind as ChecklistKey,
    good: row.result === "good",
    fixed: row.fixes > 0,
  }));
}

/**
 * Records an inspection with its results in one batch. A result is bad when the Domain Core
 * judged the item bad, so a missing result is recorded as bad as well (instructions.md 6.17).
 */
export async function insertInspection(
  db: D1Database,
  ownerId: string,
  row: InspectionRow,
  results: readonly { readonly checkItemId: string; readonly bad: boolean }[],
  nowMs: number,
): Promise<void> {
  const statements = [
    db
      .prepare(
        "INSERT INTO inspection (id, owner_session_id, site_id, plan_id, date_jst, min_width_m, verdict, recorded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(row.id, ownerId, row.siteId, row.planId, row.dateJst, row.minWidth, row.verdict, nowMs),
    ...results.map((result) =>
      db
        .prepare(
          "INSERT INTO inspection_result (id, owner_session_id, inspection_id, check_item_id, result) VALUES (?, ?, ?, ?, ?)",
        )
        .bind(newRandomToken(16), ownerId, row.id, result.checkItemId, result.bad ? "bad" : "good"),
    ),
  ];
  await db.batch(statements);
}

export async function insertFix(db: D1Database, ownerId: string, resultId: string, nowMs: number): Promise<void> {
  await db
    .prepare("INSERT INTO fix (id, owner_session_id, inspection_result_id, fixed_at) VALUES (?, ?, ?, ?)")
    .bind(newRandomToken(16), ownerId, resultId, nowMs)
    .run();
}

export async function setVerdict(db: D1Database, ownerId: string, inspectionId: string, verdict: InspectionVerdict): Promise<void> {
  await db
    .prepare("UPDATE inspection SET verdict = ? WHERE id = ? AND owner_session_id = ?")
    .bind(verdict, inspectionId, ownerId)
    .run();
}

/** The inspections of a site in the order they were recorded, for the summary and the notice. */
export async function listEntries(db: D1Database, ownerId: string, siteId: string): Promise<{ date: string; verdict: InspectionVerdict }[]> {
  const result = await db
    .prepare("SELECT date_jst, verdict FROM inspection WHERE site_id = ? AND owner_session_id = ? ORDER BY rowid")
    .bind(siteId, ownerId)
    .all<{ date_jst: string; verdict: string }>();
  return result.results.map((row) => ({ date: row.date_jst, verdict: row.verdict as InspectionVerdict }));
}

/** The latest inspection of a site on a date, or null when it has none. */
export async function latestOn(db: D1Database, ownerId: string, siteId: string, dateJst: string): Promise<InspectionVerdict | null> {
  const row = await db
    .prepare(
      "SELECT verdict FROM inspection WHERE site_id = ? AND owner_session_id = ? AND date_jst = ? ORDER BY rowid DESC LIMIT 1",
    )
    .bind(siteId, ownerId, dateJst)
    .first<{ verdict: string }>();
  return row === null ? null : (row.verdict as InspectionVerdict);
}

/** The marker ids of a site, by the end they mark. */
export async function loadMarkers(db: D1Database, ownerId: string, siteId: string): Promise<{ start: string | null; end: string | null }> {
  const result = await db
    .prepare("SELECT id, end_side FROM marker WHERE site_id = ? AND owner_session_id = ?")
    .bind(siteId, ownerId)
    .all<{ id: string; end_side: string }>();
  const start = result.results.find((row) => row.end_side === "start");
  const end = result.results.find((row) => row.end_side === "end");
  return { start: start?.id ?? null, end: end?.id ?? null };
}
