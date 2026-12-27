import { describe, expect, it } from "vitest";
import { createApp } from "../../src/worker/app";
import en from "../../src/i18n/en.json";
import { NOW, planAndStart, sampleCriteriaBody, startClient, type Json } from "./api-client";
import { escapeText } from "../../src/web/html";
import { withDatabase } from "./helpers";
import { renderNoticePage } from "../../src/web/templates/notice";

interface Page {
  readonly status: number;
  readonly html: string;
}

/** GET a page of the app, with the session cookie when there is one. */
async function getPage(db: D1Database, path: string, sessionId: string | null): Promise<Page> {
  const app = createApp({ now: () => NOW });
  const headers: Record<string, string> = sessionId === null ? {} : { cookie: `__Host-sid=${sessionId}` };
  const response = await app.request(path, { headers }, { DB: db });
  return { status: response.status, html: await response.text() };
}

/** Every checklist item answered; the items named as bad are answered bad. */
function answers(keys: readonly string[], bad: readonly string[]): Json[] {
  return keys.map((key) => ({ key, good: !bad.includes(key) }));
}

/** The text of a guidance part, with its value put in place of {distance}. Parts without a text are skipped. */
function guidanceText(kind: string, value: unknown): string | null {
  const table: Readonly<Record<string, string>> = en.guidance;
  const text = table[kind];
  return text === undefined ? null : text.replace("{distance}", String(value));
}

/** The marker id of the start end of the works, from the approval of the plan. */
function startMarker(markers: Json): string {
  return String(markers.start);
}

describe("notice, demo home, settings and About pages (instructions.md 5.4, 10.1, issue 18)", () => {
  it("asks for nothing and shows the not-found text for a notice without a session", () =>
    withDatabase(async (db) => {
      const page = await getPage(db, "/n/anything", null);
      expect(page.status).toBe(404);
      expect(page.html).toContain(en.errors.NOT_FOUND);
    }));

  it("shows the route text of the notice at the start end, in the wording of the notice API, with the staff notice", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const started = await planAndStart(client);
      const id = startMarker(started.markers);
      const page = await getPage(db, `/n/${id}`, client.sessionId);
      expect(page.status).toBe(200);
      expect(page.html).toContain(en.notice.whereToWalk);
      expect(page.html).toContain(en.notice.youAre.start);
      expect(page.html).toContain(en.common.staffNotice);
      const api = await client.call("GET", `/api/notice/${id}`);
      const parts = api.body.parts as { kind: string; value: unknown }[];
      const texts = parts.map((part) => guidanceText(part.kind, part.value)).filter((text): text is string => text !== null);
      expect(texts.length).toBeGreaterThan(0);
      for (const text of texts) {
        expect(page.html).toContain(escapeText(text));
      }
    }));

  it("shows the day's status in words for a passed, a fix-today and a closed day", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const started = await planAndStart(client);
      const id = startMarker(started.markers);
      const keys = started.checkItems.map((item) => String(item.key));
      const keysOf = (severity: string): string[] =>
        started.checkItems.filter((item) => item.severity === severity).map((item) => String(item.key));
      await client.call("POST", "/api/inspections", { measuredWidth: 1.6, results: answers(keys, []) });
      expect((await getPage(db, `/n/${id}`, client.sessionId)).html).toContain(en.status.ok);
      await client.call("POST", "/api/inspections", { measuredWidth: 1.6, results: answers(keys, keysOf("fix_today").slice(0, 1)) });
      expect((await getPage(db, `/n/${id}`, client.sessionId)).html).toContain(en.status.fix_today);
      // The measured width is judged from the number itself, so a closed day needs another critical item.
      const closing = keysOf("critical").filter((key) => key !== "measured_width").slice(0, 1);
      await client.call("POST", "/api/inspections", { measuredWidth: 1.6, results: answers(keys, closing) });
      expect((await getPage(db, `/n/${id}`, client.sessionId)).html).toContain(en.status.stop);
    }));

  it("shows each day status word from the notice (the detail text of the day and the works finished)", () => {
    const base = { parts: [], end: "start" as const, date: "2026-12-27", period: { from: "2026-12-01", to: "2027-03-31" } };
    expect(renderNoticePage({ ...base, notice: "not_yet_inspected" })).toContain(en.status.not_yet_inspected);
    expect(renderNoticePage({ ...base, notice: "missed" })).toContain(en.status.missed);
    expect(renderNoticePage({ ...base, notice: "completed" })).toContain(en.status.completed);
    expect(renderNoticePage({ ...base, notice: "not_started" })).toContain(en.status.not_started);
  });

  it("shows the same response for a notice of another session as for a missing one", () =>
    withDatabase(async (db) => {
      const owner = await startClient(db);
      const started = await planAndStart(owner);
      const other = await startClient(db);
      const foreign = await getPage(db, `/n/${startMarker(started.markers)}`, other.sessionId);
      const missing = await getPage(db, "/n/missing-marker", other.sessionId);
      expect(foreign.status).toBe(404);
      expect(foreign.status).toBe(missing.status);
      expect(foreign.html).toBe(missing.html);
    }));

  it("shows no field for personal information on the notice", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const started = await planAndStart(client);
      const page = await getPage(db, `/n/${startMarker(started.markers)}`, client.sessionId);
      expect(page.html).not.toMatch(/<input|<form|<textarea|mailto:|tel:/);
    }));

  it("offers to start the demo on the home page when no session is open, and shows no site", () =>
    withDatabase(async (db) => {
      const page = await getPage(db, "/", null);
      expect(page.status).toBe(200);
      expect(page.html).toContain(en.home.title);
      expect(page.html).toContain(en.home.start);
      expect(page.html).toContain('data-api="/api/session"');
      expect(page.html).not.toContain("<svg");
    }));

  it("links the four roles on the home page, and offers End demo, when a session is open", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const started = await planAndStart(client);
      const page = await getPage(db, "/", client.sessionId);
      expect(page.html).toContain("<svg");
      expect(page.html).toContain('href="/plan/site"');
      expect(page.html).toContain('href="/review"');
      expect(page.html).toContain('href="/inspect"');
      expect(page.html).toContain(`href="/n/${startMarker(started.markers)}"`);
      expect(page.html).toContain(en.common.endDemo);
      expect(page.html).toContain('data-api="/api/session/end"');
    }));

  it("shows the About text, with the disclaimers and the daily reset, without a session", () =>
    withDatabase(async (db) => {
      const page = await getPage(db, "/about", null);
      expect(page.status).toBe(200);
      expect(page.html).toContain(en.about.title);
      expect(page.html).toContain(en.about.data.text);
      expect(page.html).toContain(en.about.not.text);
    }));

  it("asks for a session on the settings page, and shows the criteria of the session", () =>
    withDatabase(async (db) => {
      const anonymous = await getPage(db, "/settings", null);
      expect(anonymous.status).toBe(401);
      const client = await startClient(db);
      const page = await getPage(db, "/settings", client.sessionId);
      expect(page.status).toBe(200);
      expect(page.html).toContain(en.settings.title);
      expect(page.html).toMatch(/name="minHeadroom"[^>]*value="[0-9.]+"/);
    }));

  it("changes the criteria for the session only", () =>
    withDatabase(async (db) => {
      const changed = await startClient(db);
      const unchanged = await startClient(db);
      const body = { ...(sampleCriteriaBody() as Json), minHeadroom: 2.6 };
      const saved = await changed.call("PUT", "/api/settings", body);
      expect(saved.status).toBe(200);
      const mine = await getPage(db, "/settings", changed.sessionId);
      const theirs = await getPage(db, "/settings", unchanged.sessionId);
      expect(mine.html).toMatch(/name="minHeadroom"[^>]*value="2\.6"/);
      expect(theirs.html).not.toMatch(/name="minHeadroom"[^>]*value="2\.6"/);
    }));
});
