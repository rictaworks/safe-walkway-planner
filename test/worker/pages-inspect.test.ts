import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/worker/app";
import en from "../../src/i18n/en.json";
import {
  NOW,
  planAndStart,
  routeBDraftBody,
  sampleOccupancyBody,
  sampleSiteBody,
  startClient,
  type ApiClient,
  type Json,
} from "./api-client";
import { withDatabase } from "./helpers";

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

/** A site with a route B plan that is submitted, but not approved. */
async function submittedPlan(client: ApiClient): Promise<string> {
  await client.call("PUT", "/api/site", sampleSiteBody());
  await client.call("PUT", "/api/site/occupancies", sampleOccupancyBody());
  const created = await client.call("POST", "/api/plans");
  const planId = String(created.body.planId);
  await client.call("PUT", `/api/plans/${planId}`, routeBDraftBody());
  await client.call("POST", `/api/plans/${planId}/submit`);
  return planId;
}

/** Every checklist item of the approved plan, answered good, except the items named as bad. */
function answers(keys: readonly string[], bad: readonly string[]): Json[] {
  return keys.map((key) => ({ key, good: !bad.includes(key) }));
}

/** The relative luminance of a colour given as #rrggbb (WCAG 2.1). */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const [r, g, b] = channels.map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

/** The contrast ratio of two colours (WCAG 2.1). */
function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** A custom property of the stylesheet, such as --ink, read from the file itself. */
function cssColour(css: string, name: string): string {
  const match = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(css);
  if (match === null || match[1] === undefined) {
    throw new Error(`no colour for ${name}`);
  }
  return match[1];
}

describe("reviewer and inspector pages (instructions.md 5.2, 5.3, 10.1, issue 17)", () => {
  it("asks for a session on the review page, with the text from the text file", () =>
    withDatabase(async (db) => {
      const page = await getPage(db, "/review", null);
      expect(page.status).toBe(401);
      expect(page.html).toContain(en.errors.SESSION_REQUIRED);
    }));

  it("says that no plan waits for review when no plan is submitted", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const page = await getPage(db, "/review", client.sessionId);
      expect(page.status).toBe(200);
      expect(page.html).toContain(en.review.none);
      expect(page.html).not.toContain('data-action="approve-plan"');
    }));

  it("shows a submitted plan with its route diagram, its measures, and the approve and return actions", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const planId = await submittedPlan(client);
      const page = await getPage(db, "/review", client.sessionId);
      expect(page.status).toBe(200);
      expect(page.html).toContain(en.review.title);
      expect(page.html).toContain("<svg");
      expect(page.html).toContain(en.review.measuresHeading);
      expect(page.html).toContain(`data-api="/api/plans/${planId}/approve"`);
      expect(page.html).toContain(`data-api="/api/plans/${planId}/return"`);
      expect(page.html).toContain('name="reason"');
    }));

  it("rejects the return of a plan without a reason, with the REASON_REQUIRED error code", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const planId = await submittedPlan(client);
      const returned = await client.call("POST", `/api/plans/${planId}/return`, { reason: "" });
      expect(returned.status).toBe(409);
      expect(returned.body.error).toBe("REASON_REQUIRED");
    }));

  it("asks the inspector to wait when no plan is approved, and offers no record", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      await client.call("PUT", "/api/site", sampleSiteBody());
      const page = await getPage(db, "/inspect", client.sessionId);
      expect(page.status).toBe(200);
      expect(page.html).toContain(en.inspect.noPlan);
      expect(page.html).not.toContain('data-api="/api/inspections"');
      expect(page.html).not.toContain('data-api="/api/site/start"');
    }));

  it("offers the start of the works when the approved plan is ready", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const planId = await submittedPlan(client);
      await client.call("POST", `/api/plans/${planId}/approve`);
      const page = await getPage(db, "/inspect", client.sessionId);
      expect(page.html).toContain(en.inspect.recordStart);
      expect(page.html).toContain('data-api="/api/site/start"');
      expect(page.html).not.toContain('data-api="/api/inspections"');
    }));

  it("shows one large good and bad button per checklist item, and a decimal width field, when working", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const started = await planAndStart(client);
      const page = await getPage(db, "/inspect", client.sessionId);
      expect(page.status).toBe(200);
      expect(page.html.match(/data-value="true"/g)?.length ?? 0).toBe(started.checkItems.length);
      expect(page.html.match(/data-value="false"/g)?.length ?? 0).toBe(started.checkItems.length);
      expect(page.html).toContain('inputmode="decimal"');
      expect(page.html).toContain('data-api="/api/inspections"');
      expect(page.html).toContain('data-api="/api/site/complete"');
    }));

  it("lists a bad item of today's check with a button to record its fix", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const started = await planAndStart(client);
      const keys = started.checkItems.map((item) => String(item.key));
      const recorded = await client.call("POST", "/api/inspections", {
        measuredWidth: 1.8,
        results: answers(keys, ["walkway_clear"]),
      });
      expect(recorded.status).toBe(201);
      const inspectionId = String(recorded.body.inspectionId);
      const page = await getPage(db, "/inspect", client.sessionId);
      expect(page.html).toContain(`data-api="/api/inspections/${inspectionId}/fixes"`);
      expect(page.html).toContain(en.inspect.recordFix.replace("{item}", en.inspect.items.walkway_clear));
    }));

  it("lists the working days newest first, with the result of each day and the text for a day not inspected", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const started = await planAndStart(client);
      const keys = started.checkItems.map((item) => String(item.key));
      await client.call("POST", "/api/inspections", { measuredWidth: 2.4, results: answers(keys, []) });
      const page = await getPage(db, "/inspect/history", client.sessionId);
      expect(page.status).toBe(200);
      expect(page.html).toContain(en.history.title);
      expect(page.html.indexOf("2026-12-27")).toBeLessThan(page.html.indexOf("2026-12-26"));
      expect(page.html).toContain(en.status.ok);
      expect(page.html).toContain(en.status.missed);
    }));

  it("keeps the text and the buttons at least 4.5:1 against their background (WCAG AA)", () => {
    const css = readFileSync(fileURLToPath(new URL("../../src/web/static/app.css", import.meta.url)), "utf8");
    const paper = cssColour(css, "--paper");
    expect(contrast(cssColour(css, "--ink"), paper)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(cssColour(css, "--muted"), paper)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(cssColour(css, "--on-strong"), cssColour(css, "--good"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(cssColour(css, "--on-strong"), cssColour(css, "--bad"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(cssColour(css, "--on-strong"), cssColour(css, "--primary"))).toBeGreaterThanOrEqual(4.5);
  });
});
