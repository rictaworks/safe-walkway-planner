import type {
  CrossingKind,
  DetourCondition,
  Occupancy,
  Overhead,
  PedestrianSituation,
  Segment,
  ShelfTier,
  SiteInput,
  SiteRegistration,
} from "../../core/types";
import type { SiteState } from "../../core/transitions";
import type { SiteRequest } from "../input/site";
import { listOccupanciesOfOwner } from "./sites";

/** The site of a session, with its registration and input. Occupancy ids are local (without the site prefix). */
export interface StoredSite {
  readonly id: string;
  readonly label: string;
  readonly status: SiteState;
  readonly registration: SiteRegistration;
  readonly approvedPlanId: string | null;
  readonly input: SiteInput;
}

interface SiteRow {
  id: string;
  label: string;
  status: string;
  period_start: string;
  period_end: string;
  open_at_night: number;
  approved_plan_id: string | null;
}

function bool01(value: boolean): number {
  return value ? 1 : 0;
}

/** The site of the session. A session has exactly one site (instructions.md 11.4). */
export async function loadSite(db: D1Database, ownerId: string): Promise<StoredSite | null> {
  const row = await db
    .prepare(
      "SELECT id, label, status, period_start, period_end, open_at_night, approved_plan_id FROM site WHERE owner_session_id = ?",
    )
    .bind(ownerId)
    .first<SiteRow>();
  if (row === null) {
    return null;
  }
  const segment = await db
    .prepare(
      "SELECT length_m, sidewalk_width_m, curb_step, carriageway_width_m, parking_width_m, outside_width_m, busy, accessible_expected, accessible_reason FROM segment WHERE site_id = ? AND owner_session_id = ?",
    )
    .bind(row.id, ownerId)
    .first<{
      length_m: number;
      sidewalk_width_m: number;
      curb_step: number;
      carriageway_width_m: number;
      parking_width_m: number;
      outside_width_m: number;
      busy: number;
      accessible_expected: number;
      accessible_reason: string;
    }>();
  const overhead = await db
    .prepare(
      "SELECT work_height_max_m, facade_deteriorated, scaffold_headroom_m, covered_walkway, roof_headroom_m FROM overhead WHERE site_id = ? AND owner_session_id = ?",
    )
    .bind(row.id, ownerId)
    .first<{
      work_height_max_m: number;
      facade_deteriorated: number;
      scaffold_headroom_m: number | null;
      covered_walkway: number;
      roof_headroom_m: number | null;
    }>();
  const tiers = await db
    .prepare("SELECT height_m, reach_y_m FROM shelf_tier WHERE site_id = ? AND owner_session_id = ? ORDER BY rowid")
    .bind(row.id, ownerId)
    .all<{ height_m: number; reach_y_m: number }>();
  const detour = await db
    .prepare(
      "SELECT start_crossing_m, end_crossing_m, crossing_kind, opposite_width_m, step_free FROM detour_condition WHERE site_id = ? AND owner_session_id = ?",
    )
    .bind(row.id, ownerId)
    .first<{
      start_crossing_m: number;
      end_crossing_m: number;
      crossing_kind: string;
      opposite_width_m: number;
      step_free: number;
    }>();
  const occupancies = await listOccupanciesOfOwner(db, ownerId, row.id);

  if (segment === null || overhead === null) {
    throw new Error("site row without its segment or overhead");
  }
  const segmentValue: Segment = {
    length: segment.length_m,
    sidewalkWidth: segment.sidewalk_width_m,
    curbStep: segment.curb_step === 1,
    carriagewayWidth: segment.carriageway_width_m,
    parkingWidth: segment.parking_width_m,
    outsideWidth: segment.outside_width_m,
  };
  const pedestrian: PedestrianSituation = {
    busy: segment.busy === 1,
    accessibleExpected: segment.accessible_expected === 1,
    accessibleReason: segment.accessible_reason,
  };
  const overheadValue: Overhead = {
    workHeightMax: overhead.work_height_max_m,
    facadeDeteriorated: overhead.facade_deteriorated === 1,
    scaffoldHeadroom: overhead.scaffold_headroom_m,
    coveredWalkway: overhead.covered_walkway === 1,
    roofHeadroom: overhead.roof_headroom_m,
    tiers: tiers.results.map((tier): ShelfTier => ({ height: tier.height_m, reachY: tier.reach_y_m })),
  };
  const detourValue: DetourCondition | null =
    detour === null
      ? null
      : {
          startCrossing: detour.start_crossing_m,
          endCrossing: detour.end_crossing_m,
          crossingKind: detour.crossing_kind as CrossingKind,
          oppositeWidth: detour.opposite_width_m,
          stepFree: detour.step_free === 1,
        };
  const occupancyValues: Occupancy[] = occupancies.map((occupancy) => ({
    id: occupancy.id.slice(row.id.length + 1),
    kind: occupancy.kind as Occupancy["kind"],
    s1: occupancy.s1,
    s2: occupancy.s2,
    y1: occupancy.y1,
    y2: occupancy.y2,
  }));
  return {
    id: row.id,
    label: row.label,
    status: row.status as SiteState,
    registration: {
      period: { from: row.period_start, to: row.period_end },
      nightOpen: row.open_at_night === 1,
    },
    approvedPlanId: row.approved_plan_id,
    input: {
      segment: segmentValue,
      occupancies: occupancyValues,
      overhead: overheadValue,
      pedestrian,
      detour: detourValue,
    },
  };
}

/** The statements that save the site registration and the site input, in one batch with the given owner. */
export function siteStatements(db: D1Database, ownerId: string, siteId: string, request: SiteRequest) {
  const { registration, fields } = request;
  const statements = [
    db
      .prepare("UPDATE site SET period_start = ?, period_end = ?, open_at_night = ? WHERE id = ? AND owner_session_id = ?")
      .bind(registration.period.from, registration.period.to, bool01(registration.nightOpen), siteId, ownerId),
    db.prepare("DELETE FROM segment WHERE site_id = ? AND owner_session_id = ?").bind(siteId, ownerId),
    db
      .prepare(
        "INSERT INTO segment (site_id, owner_session_id, length_m, sidewalk_width_m, curb_step, carriageway_width_m, parking_width_m, outside_width_m, busy, accessible_expected, accessible_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        siteId,
        ownerId,
        fields.segment.length,
        fields.segment.sidewalkWidth,
        bool01(fields.segment.curbStep),
        fields.segment.carriagewayWidth,
        fields.segment.parkingWidth,
        fields.segment.outsideWidth,
        bool01(fields.pedestrian.busy),
        bool01(fields.pedestrian.accessibleExpected),
        fields.pedestrian.accessibleReason,
      ),
    db.prepare("DELETE FROM overhead WHERE site_id = ? AND owner_session_id = ?").bind(siteId, ownerId),
    db
      .prepare(
        "INSERT INTO overhead (site_id, owner_session_id, work_height_max_m, facade_deteriorated, scaffold_headroom_m, covered_walkway, roof_headroom_m) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        siteId,
        ownerId,
        fields.overhead.workHeightMax,
        bool01(fields.overhead.facadeDeteriorated),
        fields.overhead.scaffoldHeadroom,
        bool01(fields.overhead.coveredWalkway),
        fields.overhead.roofHeadroom,
      ),
    db.prepare("DELETE FROM shelf_tier WHERE site_id = ? AND owner_session_id = ?").bind(siteId, ownerId),
    ...fields.overhead.tiers.map((tier, index) =>
      db
        .prepare("INSERT INTO shelf_tier (id, owner_session_id, site_id, height_m, reach_y_m) VALUES (?, ?, ?, ?, ?)")
        .bind(`${siteId}:tier-${index}`, ownerId, siteId, tier.height, tier.reachY),
    ),
    db.prepare("DELETE FROM detour_condition WHERE site_id = ? AND owner_session_id = ?").bind(siteId, ownerId),
  ];
  if (fields.detour !== null) {
    statements.push(
      db
        .prepare(
          "INSERT INTO detour_condition (site_id, owner_session_id, start_crossing_m, end_crossing_m, crossing_kind, opposite_width_m, step_free) VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          siteId,
          ownerId,
          fields.detour.startCrossing,
          fields.detour.endCrossing,
          fields.detour.crossingKind,
          fields.detour.oppositeWidth,
          bool01(fields.detour.stepFree),
        ),
    );
  }
  return statements;
}

/** The statements that replace the occupancies of the site. The ids are stored with the site prefix. */
export function occupancyStatements(db: D1Database, ownerId: string, siteId: string, occupancies: readonly Occupancy[]) {
  return [
    db.prepare("DELETE FROM occupancy WHERE site_id = ? AND owner_session_id = ?").bind(siteId, ownerId),
    ...occupancies.map((occupancy) =>
      db
        .prepare(
          "INSERT INTO occupancy (id, owner_session_id, site_id, kind, s1, s2, y1, y2) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(`${siteId}:${occupancy.id}`, ownerId, siteId, occupancy.kind, occupancy.s1, occupancy.s2, occupancy.y1, occupancy.y2),
    ),
  ];
}

/** Sets the state of the site of the owner. */
export async function setSiteState(db: D1Database, ownerId: string, status: SiteState): Promise<void> {
  await db.prepare("UPDATE site SET status = ? WHERE owner_session_id = ?").bind(status, ownerId).run();
}
