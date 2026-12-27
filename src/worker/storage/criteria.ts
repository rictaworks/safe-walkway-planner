import type { CriteriaSet } from "../../core/types";

/** The criteria set of the session (instructions.md 1.3). It is stored as JSON in the settings row. */
export async function loadCriteria(db: D1Database, ownerId: string): Promise<CriteriaSet | null> {
  const row = await db
    .prepare("SELECT values_json FROM settings WHERE owner_session_id = ?")
    .bind(ownerId)
    .first<{ values_json: string }>();
  if (row === null) {
    return null;
  }
  // The JSON was written from a checked CriteriaSet by saveCriteria, so its shape is known.
  return JSON.parse(row.values_json) as CriteriaSet;
}

export async function saveCriteria(db: D1Database, ownerId: string, criteria: CriteriaSet, nowMs: number): Promise<void> {
  await db
    .prepare("UPDATE settings SET values_json = ?, updated_at = ? WHERE owner_session_id = ?")
    .bind(JSON.stringify(criteria), nowMs, ownerId)
    .run();
}
