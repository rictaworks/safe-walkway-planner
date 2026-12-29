import { createApp } from "../../src/worker/app";
import { sampleCriteria, sampleSiteInput } from "../fixtures/sample-site";

export type Json = Record<string, unknown>;

export interface ApiResponse {
  readonly status: number;
  readonly body: Json;
}

export interface ApiClient {
  readonly call: (method: string, path: string, body?: unknown, options?: { readonly csrf?: string | null }) => Promise<ApiResponse>;
  readonly sessionId: string;
}

/** The fixed time of the tests: 2026-12-27 19:00 JST, which is inside the operational day 2026-12-27. */
export const NOW = Date.parse("2026-12-27T10:00:00Z");

/** Starts a session through GET /api/session and returns a client that sends its cookie and CSRF token. */
export async function startClient(db: D1Database): Promise<ApiClient> {
  const app = createApp({ now: () => NOW });
  const started = await app.request("/api/session", undefined, { DB: db });
  const match = /__Host-sid=([^;]+)/.exec(started.headers.get("set-cookie") ?? "");
  const sessionId = match?.[1] ?? "";
  const { csrfToken } = (await started.json()) as { csrfToken: string };

  return {
    sessionId,
    call: async (method, path, body, options) => {
      const headers: Record<string, string> = {
        cookie: `__Host-sid=${sessionId}`,
        "content-type": "application/json",
      };
      const csrf = options?.csrf === undefined ? csrfToken : options.csrf;
      if (csrf !== null) {
        headers["x-csrf-token"] = csrf;
      }
      const init: RequestInit = body === undefined ? { method, headers } : { method, headers, body: JSON.stringify(body) };
      const response = await app.request(path, init, { DB: db });
      return { status: response.status, body: (await response.json()) as Json };
    },
  };
}

/** The site body of the sample site (instructions.md 11.2). The sample has no shelf tier. */
export function sampleSiteBody(): Json {
  const input = sampleSiteInput();
  return {
    period: { from: "2026-12-01", to: "2027-03-31" },
    nightOpen: false,
    segment: input.segment,
    pedestrian: input.pedestrian,
    overhead: input.overhead,
    detour: input.detour,
  };
}

/** The occupancies of the sample site, as the planner saves them. */
export function sampleOccupancyBody(): Json[] {
  return sampleSiteInput().occupancies.map((occupancy) => ({ ...occupancy }));
}

/** The criteria set of the sample site, as the settings endpoint takes it. */
export function sampleCriteriaBody(): Json {
  return { ...sampleCriteria() };
}

/** Planned measures of route B for the whole segment, as in 6.9 step 3. */
export function routeBMeasures(): Json[] {
  return [
    { kind: "vehicle_side_fence", s1: 0, s2: 40 },
    { kind: "parking_prohibited", s1: 0, s2: 40 },
    { kind: "curb_slope", s1: 0, s2: 40 },
    { kind: "overhead_protection", s1: 0, s2: 40 },
    { kind: "walkway_entry", s1: 0, s2: 40 },
  ];
}

/** A route B draft that passes assembly for the sample site (with the shelf tier of sampleSiteBody). */
export function routeBDraftBody(): Json {
  return {
    route: "B",
    temporaryWalkwayWidth: 1.5,
    reason: "",
    measures: routeBMeasures(),
    signs: guidanceSignBodies(),
  };
}

/**
 * Saves the sample site, makes a route B plan, submits and approves it, and starts the work.
 * Returns the ids and the check items that the approval gives.
 */
export async function planAndStart(
  client: ApiClient,
  options: { readonly nightOpen?: boolean } = {},
): Promise<{ planId: string; markers: Json; checkItems: Json[] }> {
  await client.call("PUT", "/api/site", { ...sampleSiteBody(), nightOpen: options.nightOpen === true });
  await client.call("PUT", "/api/site/occupancies", sampleOccupancyBody());
  const created = await client.call("POST", "/api/plans");
  const planId = String(created.body.planId);
  await client.call("PUT", `/api/plans/${planId}`, routeBDraftBody());
  await client.call("POST", `/api/plans/${planId}/submit`);
  const approved = await client.call("POST", `/api/plans/${planId}/approve`);
  await client.call("POST", "/api/site/start");
  return {
    planId,
    markers: approved.body.markers as Json,
    checkItems: approved.body.checkItems as Json[],
  };
}

/** Guidance signs at both ends of the segment, outside the walkway (6.12). */
export function guidanceSignBodies(): Json[] {
  return [
    // The guidance signs stand the advance distance (10 m) beyond each end of the segment (6.12).
    { id: "start", content: "pedestrian_route_guidance", s: -12, y: 2.2, bottomHeight: 2.5, visibleToPedestrians: true },
    { id: "finish", content: "pedestrian_route_guidance", s: 52, y: 2.2, bottomHeight: 2.5, visibleToPedestrians: true },
  ];
}
