import type { PlannedMeasure, RouteName } from "../../core/routes";
import type { Plan } from "../../core/plan";
import type { ChecklistItem } from "../../core/checklist";
import type { PlanState } from "../../core/transitions";
import type { Sign } from "../../core/types";
import { newRandomToken } from "../adapter/ids";
import type { DraftRequest } from "../input/plan";

/** A plan row as the owner sees it. The measures and signs are read with their own functions. */
export interface StoredPlan {
  readonly id: string;
  readonly siteId: string;
  readonly status: PlanState;
  readonly version: number;
  readonly route: RouteName | null;
  readonly temporaryWalkwayWidth: number | null;
  readonly reason: string;
  readonly returnReason: string | null;
}

interface PlanRow {
  id: string;
  site_id: string;
  status: string;
  version: number;
  route: string | null;
  walkway_width_m: number | null;
  reason: string | null;
  return_reason: string | null;
}

export async function findPlan(db: D1Database, ownerId: string, planId: string): Promise<StoredPlan | null> {
  const row = await db
    .prepare(
      "SELECT id, site_id, status, version, route, walkway_width_m, reason, return_reason FROM plan WHERE id = ? AND owner_session_id = ?",
    )
    .bind(planId, ownerId)
    .first<PlanRow>();
  return row === null ? null : storedPlanOf(row);
}

function storedPlanOf(row: PlanRow): StoredPlan {
  return {
    id: row.id,
    siteId: row.site_id,
    status: row.status as PlanState,
    version: row.version,
    route: row.route as RouteName | null,
    temporaryWalkwayWidth: row.walkway_width_m,
    reason: row.reason ?? "",
    returnReason: row.return_reason,
  };
}

/** The plans of a site in one state, newest version first (the reviewer's list, 5.2 R-01). */
export async function listPlansWithStatus(
  db: D1Database,
  ownerId: string,
  siteId: string,
  status: PlanState,
): Promise<StoredPlan[]> {
  const result = await db
    .prepare(
      "SELECT id, site_id, status, version, route, walkway_width_m, reason, return_reason FROM plan WHERE site_id = ? AND owner_session_id = ? AND status = ? ORDER BY version DESC",
    )
    .bind(siteId, ownerId, status)
    .all<PlanRow>();
  return result.results.map(storedPlanOf);
}

export async function nextPlanVersion(db: D1Database, ownerId: string, siteId: string): Promise<number> {
  const row = await db
    .prepare("SELECT COALESCE(MAX(version), 0) + 1 AS next FROM plan WHERE site_id = ? AND owner_session_id = ?")
    .bind(siteId, ownerId)
    .first<{ next: number }>();
  return row?.next ?? 1;
}

export async function insertDraftPlan(db: D1Database, ownerId: string, siteId: string, planId: string, version: number): Promise<void> {
  await db
    .prepare("INSERT INTO plan (id, owner_session_id, site_id, version, status) VALUES (?, ?, ?, ?, 'draft')")
    .bind(planId, ownerId, siteId, version)
    .run();
}

/** Saves the draft of a plan: its route, its temporary walkway, its reason, its measures, and its signs, in one batch. */
export async function saveDraft(db: D1Database, ownerId: string, planId: string, draft: DraftRequest): Promise<void> {
  const statements = [
    db
      .prepare("UPDATE plan SET route = ?, walkway_width_m = ?, reason = ? WHERE id = ? AND owner_session_id = ?")
      .bind(draft.route, draft.temporaryWalkwayWidth, draft.reason, planId, ownerId),
    db.prepare("DELETE FROM plan_measure WHERE plan_id = ? AND owner_session_id = ?").bind(planId, ownerId),
    ...draft.measures.map((measure) =>
      db
        .prepare("INSERT INTO plan_measure (id, owner_session_id, plan_id, kind, s1, s2) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(newRandomToken(16), ownerId, planId, measure.kind, measure.s1, measure.s2),
    ),
    db.prepare("DELETE FROM sign WHERE plan_id = ? AND owner_session_id = ?").bind(planId, ownerId),
    ...draft.signs.map((sign) =>
      db
        .prepare(
          "INSERT INTO sign (id, owner_session_id, plan_id, s, y, audience, content, bottom_height_m, visible_to_pedestrians) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          `${planId}:${sign.id}`,
          ownerId,
          planId,
          sign.s,
          sign.y,
          // The audience of the ER diagram is kept; a sign is for pedestrians when it is visible to them.
          sign.visibleToPedestrians ? "pedestrian" : "other",
          sign.content,
          sign.bottomHeight,
          sign.visibleToPedestrians ? 1 : 0,
        ),
    ),
  ];
  await db.batch(statements);
}

export async function loadMeasures(db: D1Database, ownerId: string, planId: string): Promise<PlannedMeasure[]> {
  const result = await db
    .prepare("SELECT kind, s1, s2 FROM plan_measure WHERE plan_id = ? AND owner_session_id = ? ORDER BY rowid")
    .bind(planId, ownerId)
    .all<{ kind: string; s1: number; s2: number }>();
  return result.results.map((row) => ({ kind: row.kind as PlannedMeasure["kind"], s1: row.s1, s2: row.s2 }));
}

export async function loadSigns(db: D1Database, ownerId: string, planId: string): Promise<Sign[]> {
  const result = await db
    .prepare(
      "SELECT id, s, y, content, bottom_height_m, visible_to_pedestrians FROM sign WHERE plan_id = ? AND owner_session_id = ? ORDER BY rowid",
    )
    .bind(planId, ownerId)
    .all<{ id: string; s: number; y: number; content: string; bottom_height_m: number; visible_to_pedestrians: number }>();
  return result.results.map((row) => ({
    id: row.id.slice(planId.length + 1),
    content: row.content as Sign["content"],
    s: row.s,
    y: row.y,
    bottomHeight: row.bottom_height_m,
    visibleToPedestrians: row.visible_to_pedestrians === 1,
  }));
}

export async function markSubmitted(db: D1Database, ownerId: string, planId: string, nowMs: number): Promise<void> {
  await db
    .prepare("UPDATE plan SET status = 'submitted', submitted_at = ? WHERE id = ? AND owner_session_id = ?")
    .bind(nowMs, planId, ownerId)
    .run();
}

export async function markReturned(db: D1Database, ownerId: string, planId: string, reason: string): Promise<void> {
  await db
    .prepare("UPDATE plan SET status = 'returned', return_reason = ? WHERE id = ? AND owner_session_id = ?")
    .bind(reason, planId, ownerId)
    .run();
}

export async function markDraft(db: D1Database, ownerId: string, planId: string): Promise<void> {
  await db.prepare("UPDATE plan SET status = 'draft' WHERE id = ? AND owner_session_id = ?").bind(planId, ownerId).run();
}

/**
 * Records the approval of a plan in one batch: the plan becomes approved and keeps its snapshot,
 * the earlier approved plan of the site is superseded, the site becomes ready, and the check items
 * are saved. The two markers of the site are created with the first approval only.
 */
export async function recordApproval(
  db: D1Database,
  ownerId: string,
  siteId: string,
  planId: string,
  plan: Plan,
  checklist: readonly ChecklistItem[],
  createMarkers: boolean,
  nowMs: number,
): Promise<void> {
  const statements = [
    db
      .prepare("UPDATE plan SET status = 'superseded' WHERE site_id = ? AND owner_session_id = ? AND status = 'approved' AND id <> ?")
      .bind(siteId, ownerId, planId),
    db
      .prepare(
        "UPDATE plan SET status = 'approved', decided_at = ?, evaluation_json = ?, criteria_snapshot_json = ? WHERE id = ? AND owner_session_id = ?",
      )
      .bind(nowMs, JSON.stringify(plan), JSON.stringify(plan.criteria), planId, ownerId),
    db
      .prepare("UPDATE site SET status = 'ready', approved_plan_id = ? WHERE id = ? AND owner_session_id = ?")
      .bind(planId, siteId, ownerId),
    db.prepare("DELETE FROM check_item WHERE plan_id = ? AND owner_session_id = ?").bind(planId, ownerId),
    ...checklist.map((item, index) =>
      db
        .prepare("INSERT INTO check_item (id, owner_session_id, plan_id, kind, severity, sort_order) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(newRandomToken(16), ownerId, planId, item.key, item.severity, index),
    ),
  ];
  if (createMarkers) {
    statements.push(
      db
        .prepare("INSERT INTO marker (id, owner_session_id, site_id, end_side) VALUES (?, ?, ?, 'start')")
        .bind(newRandomToken(16), ownerId, siteId),
      db
        .prepare("INSERT INTO marker (id, owner_session_id, site_id, end_side) VALUES (?, ?, ?, 'end')")
        .bind(newRandomToken(16), ownerId, siteId),
    );
  }
  await db.batch(statements);
}

/** The approved plan snapshot of a plan, as it was saved at approval. Null when the plan is not approved. */
export async function loadSnapshot(db: D1Database, ownerId: string, planId: string): Promise<Plan | null> {
  const row = await db
    .prepare("SELECT evaluation_json FROM plan WHERE id = ? AND owner_session_id = ?")
    .bind(planId, ownerId)
    .first<{ evaluation_json: string | null }>();
  if (row === null || row.evaluation_json === null) {
    return null;
  }
  // The snapshot was written by recordApproval from a checked Plan, so its shape is known.
  return JSON.parse(row.evaluation_json) as Plan;
}
