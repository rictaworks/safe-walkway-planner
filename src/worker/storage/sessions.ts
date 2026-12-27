import type { CriteriaSet } from "../../core/types";
import type { SampleSite } from "../sample-site";
import { isSessionCurrent } from "../session-window";

export interface StartSessionInput {
  readonly sessionId: string;
  readonly csrfToken: string;
  readonly siteId: string;
  readonly nowMs: number;
  readonly criteria: CriteriaSet;
  readonly sample: SampleSite;
}

export interface SessionRecord {
  readonly id: string;
  readonly createdAtMs: number;
}

/** A stored session with the values the request guard needs. Not for output. */
export interface StoredSession {
  readonly id: string;
  readonly csrfToken: string;
  readonly createdAtMs: number;
  readonly lastSeenAtMs: number;
}

interface SessionDbRow {
  readonly id: string;
  readonly created_at: number;
}

interface StoredSessionDbRow {
  readonly id: string;
  readonly csrf_token: string;
  readonly created_at: number;
  readonly last_seen_at: number;
}

/** The stored session with the given id, or null. The caller decides whether it is still valid. */
export async function findSessionRow(db: D1Database, sessionId: string): Promise<StoredSession | null> {
  const row = await db
    .prepare("SELECT id, csrf_token, created_at, last_seen_at FROM session WHERE id = ?")
    .bind(sessionId)
    .first<StoredSessionDbRow>();
  if (row === null) {
    return null;
  }
  return {
    id: row.id,
    csrfToken: row.csrf_token,
    createdAtMs: row.created_at,
    lastSeenAtMs: row.last_seen_at,
  };
}

/** Records a request of the session at the given time, for the idle limit. */
export async function touchSession(db: D1Database, sessionId: string, nowMs: number): Promise<void> {
  await db.prepare("UPDATE session SET last_seen_at = ? WHERE id = ?").bind(nowMs, sessionId).run();
}

/**
 * Starts a session: stores its session row, its criteria set, and its own copy of the sample
 * site (instructions.md 11.2). All rows are written in one batch, so a failure leaves none.
 */
export async function startSession(db: D1Database, input: StartSessionInput): Promise<void> {
  const owner = input.sessionId;
  const siteId = input.siteId;
  const sample = input.sample;
  const flag = (value: boolean): number => (value ? 1 : 0);

  const statements: D1PreparedStatement[] = [
    db
      .prepare("INSERT INTO session (id, csrf_token, created_at, last_seen_at) VALUES (?, ?, ?, ?)")
      .bind(owner, input.csrfToken, input.nowMs, input.nowMs),
    db
      .prepare("INSERT INTO settings (owner_session_id, values_json, updated_at) VALUES (?, ?, ?)")
      .bind(owner, JSON.stringify(input.criteria), input.nowMs),
    db
      .prepare(
        "INSERT INTO site (id, owner_session_id, label, status, period_start, period_end, open_at_night, approved_plan_id) VALUES (?, ?, ?, 'planning', ?, ?, ?, NULL)",
      )
      .bind(siteId, owner, sample.label, sample.period.from, sample.period.to, flag(sample.nightOpen)),
    db
      .prepare(
        "INSERT INTO segment (site_id, owner_session_id, length_m, sidewalk_width_m, curb_step, carriageway_width_m, parking_width_m, outside_width_m, busy, accessible_expected, accessible_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        siteId,
        owner,
        sample.segment.length,
        sample.segment.sidewalkWidth,
        flag(sample.segment.curbStep),
        sample.segment.carriagewayWidth,
        sample.segment.parkingWidth,
        sample.segment.outsideWidth,
        flag(sample.pedestrian.busy),
        flag(sample.pedestrian.accessibleExpected),
        sample.pedestrian.accessibleReason,
      ),
    db
      .prepare(
        "INSERT INTO overhead (site_id, owner_session_id, work_height_max_m, facade_deteriorated, scaffold_headroom_m, covered_walkway, roof_headroom_m) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        siteId,
        owner,
        sample.overhead.workHeightMax,
        flag(sample.overhead.facadeDeteriorated),
        sample.overhead.scaffoldHeadroom,
        flag(sample.overhead.coveredWalkway),
        sample.overhead.roofHeadroom,
      ),
    db
      .prepare(
        "INSERT INTO detour_condition (site_id, owner_session_id, start_crossing_m, end_crossing_m, crossing_kind, opposite_width_m, step_free) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        siteId,
        owner,
        sample.detour.startCrossing,
        sample.detour.endCrossing,
        sample.detour.crossingKind,
        sample.detour.oppositeWidth,
        flag(sample.detour.stepFree),
      ),
  ];

  // Row ids are unique across all sessions, so each one is prefixed with the site id.
  sample.overhead.tiers.forEach((tier, index) => {
    statements.push(
      db
        .prepare("INSERT INTO shelf_tier (id, owner_session_id, site_id, height_m, reach_y_m) VALUES (?, ?, ?, ?, ?)")
        .bind(`${siteId}:tier-${index}`, owner, siteId, tier.height, tier.reachY),
    );
  });
  for (const occupancy of sample.occupancies) {
    statements.push(
      db
        .prepare("INSERT INTO occupancy (id, owner_session_id, site_id, kind, s1, s2, y1, y2) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(
          `${siteId}:${occupancy.id}`,
          owner,
          siteId,
          occupancy.kind,
          occupancy.s1,
          occupancy.s2,
          occupancy.y1,
          occupancy.y2,
        ),
    );
  }

  await db.batch(statements);
}

/**
 * Finds a session that is still current (instructions.md 11.3). A session created before the
 * most recent JST 03:00 is treated as missing, even when its rows still exist.
 */
export async function findCurrentSession(
  db: D1Database,
  sessionId: string,
  nowMs: number,
): Promise<SessionRecord | null> {
  const row = await db
    .prepare("SELECT id, created_at FROM session WHERE id = ?")
    .bind(sessionId)
    .first<SessionDbRow>();
  if (row === null || !isSessionCurrent(row.created_at, nowMs)) {
    return null;
  }
  return { id: row.id, createdAtMs: row.created_at };
}
