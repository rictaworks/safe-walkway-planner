/**
 * Reads of markers, plans, and inspections. Each read filters by the owner, so a row of another
 * session is reported as null, the same as a missing one.
 */

export interface MarkerRecord {
  readonly id: string;
  readonly siteId: string;
  readonly endSide: "start" | "end";
}

export interface PlanRecord {
  readonly id: string;
  readonly siteId: string;
  readonly status: string;
}

export interface InspectionRecord {
  readonly id: string;
  readonly siteId: string;
  readonly verdict: string;
}

export async function findMarkerOfOwner(
  db: D1Database,
  ownerId: string,
  markerId: string,
): Promise<MarkerRecord | null> {
  const row = await db
    .prepare("SELECT id, site_id, end_side FROM marker WHERE id = ? AND owner_session_id = ?")
    .bind(markerId, ownerId)
    .first<{ id: string; site_id: string; end_side: "start" | "end" }>();
  return row === null ? null : { id: row.id, siteId: row.site_id, endSide: row.end_side };
}

export async function findPlanOfOwner(
  db: D1Database,
  ownerId: string,
  planId: string,
): Promise<PlanRecord | null> {
  const row = await db
    .prepare("SELECT id, site_id, status FROM plan WHERE id = ? AND owner_session_id = ?")
    .bind(planId, ownerId)
    .first<{ id: string; site_id: string; status: string }>();
  return row === null ? null : { id: row.id, siteId: row.site_id, status: row.status };
}

export async function findInspectionOfOwner(
  db: D1Database,
  ownerId: string,
  inspectionId: string,
): Promise<InspectionRecord | null> {
  const row = await db
    .prepare("SELECT id, site_id, verdict FROM inspection WHERE id = ? AND owner_session_id = ?")
    .bind(inspectionId, ownerId)
    .first<{ id: string; site_id: string; verdict: string }>();
  return row === null ? null : { id: row.id, siteId: row.site_id, verdict: row.verdict };
}
