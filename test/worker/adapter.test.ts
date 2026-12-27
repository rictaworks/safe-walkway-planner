import { describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/worker/app";
import { startSession } from "../../src/worker/storage/sessions";
import { SAMPLE_SITE } from "../../src/worker/sample-site";
import { sampleCriteria } from "../fixtures/sample-site";
import { withDatabase } from "./helpers";

/** Request time: 2026-12-27 19:00 JST. */
const NOW = Date.parse("2026-12-27T10:00:00Z");
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const CSRF = "csrf-token-for-tests";
const SESSION_ID = "A".repeat(43);
/** The honeypot field name, as the adapter reads it (src/worker/adapter/session.ts). */
const HONEYPOT_FIELD_FOR_TEST = "homepage";

interface Logged {
  readonly event: string;
  readonly traceId: string;
  readonly route: string;
  readonly result: string;
  readonly status: number;
}

/** Captures the lines written with console.log while a test runs. */
function captureLogs(): { readonly lines: string[]; readonly restore: () => void } {
  const lines: string[] = [];
  const spy = vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    lines.push(args.map((arg) => String(arg)).join(" "));
  });
  return { lines, restore: () => spy.mockRestore() };
}

function requestLogs(lines: readonly string[]): Logged[] {
  return lines
    .map((line) => JSON.parse(line) as Logged)
    .filter((entry) => entry.event === "request");
}

/** The session id from the Set-Cookie header of a response, or an empty string. */
function sessionIdFrom(response: Response): string {
  const match = /__Host-sid=([^;]+)/.exec(response.headers.get("set-cookie") ?? "");
  return match?.[1] ?? "";
}

async function probe(
  app: ReturnType<typeof createApp>,
  env: { readonly DB: D1Database },
  options: { readonly cookie?: string; readonly csrf?: string; readonly body?: unknown } = {},
): Promise<Response> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (options.cookie !== undefined) {
    headers.cookie = `__Host-sid=${options.cookie}`;
  }
  if (options.csrf !== undefined) {
    headers["x-csrf-token"] = options.csrf;
  }
  return app.request(
    "/api/probe",
    { method: "POST", headers, body: JSON.stringify(options.body ?? {}) },
    env,
  );
}

/** Starts a session with the given id and time, and the test CSRF token. */
async function seedSession(db: D1Database, id: string, createdAtMs: number): Promise<void> {
  await startSession(db, {
    sessionId: id,
    csrfToken: CSRF,
    siteId: `site-${id.slice(0, 4)}`,
    nowMs: createdAtMs,
    criteria: sampleCriteria(),
    sample: SAMPLE_SITE,
  });
}

/** An app at NOW with a test route for state-changing requests. */
function testApp(): ReturnType<typeof createApp> {
  const app = createApp({ now: () => NOW });
  app.post("/api/probe", (context) => context.json({ ok: true }));
  return app;
}

describe("session cookie (instructions.md 11.3)", () => {
  it("issues the cookie with the __Host- prefix and the required attributes", () =>
    withDatabase(async (db) => {
      const response = await testApp().request("/api/session", undefined, { DB: db });
      const setCookie = response.headers.get("set-cookie") ?? "";
      expect(setCookie).toMatch(/^__Host-sid=/);
      expect(setCookie).toContain("HttpOnly");
      expect(setCookie).toContain("Secure");
      expect(setCookie).toContain("SameSite=Lax");
      expect(setCookie).toContain("Path=/");
      expect(setCookie).not.toContain("Domain=");
    }));

  it("issues a session id of at least 256 bits, which is 43 base64url characters", () =>
    withDatabase(async (db) => {
      const response = await testApp().request("/api/session", undefined, { DB: db });
      expect(sessionIdFrom(response)).toMatch(/^[A-Za-z0-9_-]{43,}$/);
    }));

  it("returns a CSRF token with the session start, and does not return the session id", () =>
    withDatabase(async (db) => {
      const response = await testApp().request("/api/session", undefined, { DB: db });
      const body = (await response.json()) as { csrfToken: string };
      expect(body.csrfToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(JSON.stringify(body)).not.toContain(sessionIdFrom(response));
    }));
});

describe("state-changing requests (instructions.md 10.2 and 11.3)", () => {
  it("rejects a request with no session cookie", () =>
    withDatabase(async (db) => {
      const response = await probe(testApp(), { DB: db }, { csrf: CSRF });
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "SESSION_REQUIRED" });
    }));

  it("rejects a malformed session cookie before it is looked up", () =>
    withDatabase(async (db) => {
      const response = await probe(testApp(), { DB: db }, { cookie: "short", csrf: CSRF });
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "SESSION_REQUIRED" });
    }));

  it("rejects a session that has been idle for more than 30 minutes", () =>
    withDatabase(async (db) => {
      await seedSession(db, SESSION_ID, NOW - 31 * MINUTE);
      const response = await probe(testApp(), { DB: db }, { cookie: SESSION_ID, csrf: CSRF });
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "SESSION_EXPIRED" });
    }));

  it("rejects a session more than 12 hours old, even when it was used a minute ago", () =>
    withDatabase(async (db) => {
      await seedSession(db, SESSION_ID, NOW - 12 * HOUR - MINUTE);
      await db
        .prepare("UPDATE session SET last_seen_at = ? WHERE id = ?")
        .bind(NOW - MINUTE, SESSION_ID)
        .run();
      const response = await probe(testApp(), { DB: db }, { cookie: SESSION_ID, csrf: CSRF });
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "SESSION_EXPIRED" });
    }));

  it("rejects a session created before the most recent JST 03:00, even before the reset has run", () =>
    withDatabase(async (db) => {
      // 2026-12-27 02:00 JST is before the most recent 03:00 JST (2026-12-27 03:00 JST).
      await seedSession(db, SESSION_ID, Date.parse("2026-12-26T17:00:00Z"));
      await db
        .prepare("UPDATE session SET last_seen_at = ? WHERE id = ?")
        .bind(NOW - MINUTE, SESSION_ID)
        .run();
      const response = await probe(testApp(), { DB: db }, { cookie: SESSION_ID, csrf: CSRF });
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "SESSION_EXPIRED" });
    }));

  it("rejects a wrong CSRF token", () =>
    withDatabase(async (db) => {
      await seedSession(db, SESSION_ID, NOW - MINUTE);
      const response = await probe(testApp(), { DB: db }, { cookie: SESSION_ID, csrf: "wrong" });
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: "CSRF_INVALID" });
    }));

  it("rejects a missing CSRF token", () =>
    withDatabase(async (db) => {
      await seedSession(db, SESSION_ID, NOW - MINUTE);
      const response = await probe(testApp(), { DB: db }, { cookie: SESSION_ID });
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: "CSRF_INVALID" });
    }));

  it("rejects a request whose honeypot field is filled", () =>
    withDatabase(async (db) => {
      await seedSession(db, SESSION_ID, NOW - MINUTE);
      const response = await probe(testApp(), { DB: db }, {
        cookie: SESSION_ID,
        csrf: CSRF,
        body: { homepage: "https://example.invalid" },
      });
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: "HONEYPOT_FILLED" });
    }));

  it("rejects a form request whose honeypot field is filled", () =>
    withDatabase(async (db) => {
      await seedSession(db, SESSION_ID, NOW - MINUTE);
      const response = await testApp().request(
        "/api/probe",
        {
          method: "POST",
          headers: {
            cookie: `__Host-sid=${SESSION_ID}`,
            "x-csrf-token": CSRF,
            "content-type": "application/x-www-form-urlencoded",
          },
          body: `${HONEYPOT_FIELD_FOR_TEST}=filled`,
        },
        { DB: db },
      );
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: "HONEYPOT_FILLED" });
    }));

  it("accepts a request with the cookie, the CSRF token, and an empty honeypot field", () =>
    withDatabase(async (db) => {
      await seedSession(db, SESSION_ID, NOW - MINUTE);
      const response = await probe(testApp(), { DB: db }, {
        cookie: SESSION_ID,
        csrf: CSRF,
        body: { homepage: "" },
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ ok: true });
    }));

  it("refreshes the idle timer on each valid request", () =>
    withDatabase(async (db) => {
      await seedSession(db, SESSION_ID, NOW - 25 * MINUTE);
      await probe(testApp(), { DB: db }, { cookie: SESSION_ID, csrf: CSRF });
      const row = await db
        .prepare("SELECT last_seen_at FROM session WHERE id = ?")
        .bind(SESSION_ID)
        .first<{ last_seen_at: number }>();
      expect(row?.last_seen_at).toBe(NOW);
    }));
});

describe("the session id is never output (instructions.md 11.3)", () => {
  it("keeps the session id out of response bodies, URLs, and log lines", () =>
    withDatabase(async (db) => {
      const app = testApp();
      const logs = captureLogs();
      try {
        const started = await app.request("/api/session", undefined, { DB: db });
        const id = sessionIdFrom(started);
        const csrfBody = (await started.json()) as { csrfToken: string };
        const accepted = await probe(app, { DB: db }, { cookie: id, csrf: csrfBody.csrfToken });
        const rejected = await probe(app, { DB: db }, { cookie: id, csrf: "wrong" });

        expect(id.length).toBeGreaterThan(0);
        expect(JSON.stringify(csrfBody)).not.toContain(id);
        expect(await accepted.text()).not.toContain(id);
        expect(await rejected.text()).not.toContain(id);
        expect(logs.lines.length).toBeGreaterThan(0);
        for (const line of logs.lines) {
          expect(line).not.toContain(id);
        }
      } finally {
        logs.restore();
      }
    }));
});

describe("trace IDs (instructions.md 7)", () => {
  it("gives every response an X-Trace-Id, and logs the same ID with the route and the result", () =>
    withDatabase(async (db) => {
      const logs = captureLogs();
      try {
        const response = await probe(testApp(), { DB: db }, { csrf: CSRF });
        const traceId = response.headers.get("x-trace-id") ?? "";
        expect(traceId).toMatch(/^[0-9a-f]{32}$/);
        const entries = requestLogs(logs.lines);
        expect(entries).toContainEqual({
          event: "request",
          traceId,
          route: "POST /api/probe",
          result: "SESSION_REQUIRED",
          status: 401,
        });
      } finally {
        logs.restore();
      }
    }));

  it("does not take a trace ID from the client", () =>
    withDatabase(async (db) => {
      const response = await testApp().request(
        "/api/session",
        { headers: { "x-trace-id": "client-chosen" } },
        { DB: db },
      );
      expect(response.headers.get("x-trace-id")).not.toBe("client-chosen");
    }));
});
