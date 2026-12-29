import { readFileSync } from "node:fs";
import { join } from "node:path";
import { URL, fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/worker/app";
import { NOW, planAndStart, startClient } from "./api-client";
import { withDatabase } from "./helpers";

/** GET a page of the app, with the session cookie when there is one. */
async function getPage(db: D1Database, path: string, sessionId: string | null): Promise<string> {
  const app = createApp({ now: () => NOW });
  const headers: Record<string, string> = sessionId === null ? {} : { cookie: `__Host-sid=${sessionId}` };
  const response = await app.request(path, { headers }, { DB: db });
  return response.text();
}

/** The opening tag of the document, which names the theme of the page. */
function themeOf(html: string): string | null {
  const match = /<html lang="en" data-theme="(light|dark)">/.exec(html);
  return match === null ? null : (match[1] ?? null);
}

describe("each page has the theme of the mock (app-ui/README.md, issue 58)", () => {
  it("shows Demo Home in the dark theme", () =>
    withDatabase(async (db) => {
      expect(themeOf(await getPage(db, "/", null))).toBe("dark");
    }));

  it("shows the About, Terms, Overview and Manual pages in the light theme", () =>
    withDatabase(async (db) => {
      for (const path of ["/about", "/legal", "/lp", "/manual"]) {
        expect(themeOf(await getPage(db, path, null))).toBe("light");
      }
    }));

  it("shows the notice in the dark theme when the walkway is open at night", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const started = await planAndStart(client, { nightOpen: true });
      const id = String(started.markers.start);
      expect(themeOf(await getPage(db, `/n/${id}`, client.sessionId))).toBe("dark");
    }));

  it("shows the notice in the light theme when the walkway is not open at night", () =>
    withDatabase(async (db) => {
      const client = await startClient(db);
      const started = await planAndStart(client);
      const id = String(started.markers.start);
      expect(themeOf(await getPage(db, `/n/${id}`, client.sessionId))).toBe("light");
    }));
});

describe("the stylesheet chooses no theme from the device (issue 58)", () => {
  const ROOT = fileURLToPath(new URL("../../", import.meta.url));
  const css = readFileSync(join(ROOT, "src/web/static/app.css"), "utf8");

  it("keeps the light colours on the root, with the dark colours only under the dark theme", () => {
    expect(css).toContain("color-scheme: light;");
    expect(css).toContain('[data-theme="dark"] {');
    expect(css).toContain("color-scheme: dark;");
    expect(css).not.toContain("prefers-color-scheme");
  });
});
