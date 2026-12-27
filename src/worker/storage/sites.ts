import type { SiteState } from "../../core/transitions";

export interface SiteRecord {
  readonly id: string;
  readonly label: string;
  readonly status: SiteState;
  readonly periodFrom: string;
  readonly periodTo: string;
  readonly nightOpen: boolean;
}

export interface OccupancyRecord {
  /** The stored id: the site id and the local id joined by a colon. */
  readonly id: string;
  readonly kind: string;
  readonly s1: number;
  readonly s2: number;
  readonly y1: number;
  readonly y2: number;
}

export interface OccupancyExtent {
  readonly s1: number;
  readonly s2: number;
  readonly y1: number;
  readonly y2: number;
}

interface SiteRow {
  readonly id: string;
  readonly label: string;
  readonly status: SiteState;
  readonly period_start: string;
  readonly period_end: string;
  readonly open_at_night: number;
}

/** A site of the given owner, or null when the owner has no site with that id. */
export async function findSiteOfOwner(
  db: D1Database,
  ownerId: string,
  siteId: string,
): Promise<SiteRecord | null> {
  const row = await db
    .prepare(
      "SELECT id, label, status, period_start, period_end, open_at_night FROM site WHERE id = ? AND owner_session_id = ?",
    )
    .bind(siteId, ownerId)
    .first<SiteRow>();
  if (row === null) {
    return null;
  }
  return {
    id: row.id,
    label: row.label,
    status: row.status,
    periodFrom: row.period_start,
    periodTo: row.period_end,
    nightOpen: row.open_at_night === 1,
  };
}

/** The occupancies of a site of the given owner, in the order they were stored. */
export async function listOccupanciesOfOwner(
  db: D1Database,
  ownerId: string,
  siteId: string,
): Promise<OccupancyRecord[]> {
  const result = await db
    .prepare(
      "SELECT id, kind, s1, s2, y1, y2 FROM occupancy WHERE site_id = ? AND owner_session_id = ? ORDER BY rowid",
    )
    .bind(siteId, ownerId)
    .all<OccupancyRecord>();
  return result.results;
}

/**
 * Changes the extent of an occupancy of the given owner. An occupancy of another owner is
 * reported as not_found, the same as a missing one.
 */
export async function setOccupancyExtentOfOwner(
  db: D1Database,
  ownerId: string,
  occupancyId: string,
  extent: OccupancyExtent,
): Promise<"updated" | "not_found"> {
  const result = await db
    .prepare("UPDATE occupancy SET s1 = ?, s2 = ?, y1 = ?, y2 = ? WHERE id = ? AND owner_session_id = ?")
    .bind(extent.s1, extent.s2, extent.y1, extent.y2, occupancyId, ownerId)
    .run();
  return result.meta.changes > 0 ? "updated" : "not_found";
}
