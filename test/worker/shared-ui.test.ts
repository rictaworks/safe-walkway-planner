import { readFileSync } from "node:fs";
import { join } from "node:path";
import { URL, fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/worker/app";
import en from "../../src/i18n/en.json";
import { NOW } from "./api-client";
import { withDatabase } from "./helpers";
import { escapeText } from "../../src/web/html";

/** GET a public page with the given deploy-specific variables. */
async function publicPage(db: D1Database, path: string, variables: Record<string, string> = {}): Promise<string> {
  const app = createApp({ now: () => NOW });
  const response = await app.request(path, {}, { DB: db, ...variables });
  return response.text();
}

/** The part of the document between two markers, to check where an element sits. */
function between(html: string, start: string, end: string): string {
  const from = html.indexOf(start);
  const to = html.indexOf(end, from);
  return from < 0 || to < 0 ? "" : html.slice(from, to);
}

const LIST_URL = "https://operator.example.test/#demos";
const CONSULT_URL = "https://operator.example.test/";

describe("shared demo UI on every page (issue 51)", () => {
  it("shows the amber banner above the header, on every page", () =>
    withDatabase(async (db) => {
      for (const path of ["/", "/about", "/legal"]) {
        const html = await publicPage(db, path);
        expect(html).toContain(`<div class="demo-banner" role="note">${escapeText(en.common.demoBanner)}</div>`);
        expect(html.indexOf("demo-banner")).toBeLessThan(html.indexOf("<header"));
      }
    }));

  it("links back to the demo list from the header when the link is configured", () =>
    withDatabase(async (db) => {
      const html = await publicPage(db, "/", { DEMO_LIST_URL: LIST_URL });
      const header = between(html, "<header", "</header>");
      expect(header).toContain(`href="${LIST_URL}"`);
      expect(header).toContain(escapeText(en.common.backDemoList));
    }));

  it("shows no back link when the demo list link is not configured", () =>
    withDatabase(async (db) => {
      const html = await publicPage(db, "/");
      expect(html).not.toContain('class="demo-list"');
      expect(html).not.toContain(escapeText(en.common.backDemoList));
    }));

  it("shows the fixed consult button at the bottom right when its link is configured", () =>
    withDatabase(async (db) => {
      const html = await publicPage(db, "/", { CONSULT_URL: CONSULT_URL });
      expect(html).toContain(`<a class="consult" href="${CONSULT_URL}">${escapeText(en.common.consult)}</a>`);
      expect(html).toContain('<body class="has-consult">');
    }));

  it("shows no consult button when its link is not configured", () =>
    withDatabase(async (db) => {
      const html = await publicPage(db, "/");
      expect(html).not.toContain('class="consult"');
      expect(html).toContain("<body>");
    }));

  it("links the terms, overview and manual pages from the footer on every page", () =>
    withDatabase(async (db) => {
      for (const path of ["/", "/about", "/manual"]) {
        const footer = between(await publicPage(db, path), "<footer", "</footer>");
        expect(footer).toContain(`<a href="/legal">${escapeText(en.common.footerTerms)}</a>`);
        expect(footer).toContain(`<a href="/lp">${escapeText(en.common.footerOverview)}</a>`);
        expect(footer).toContain(`<a href="/manual">${escapeText(en.common.footerManual)}</a>`);
      }
    }));
});

describe("light theme only (issue 51)", () => {
  const ROOT = fileURLToPath(new URL("../../", import.meta.url));
  const css = readFileSync(join(ROOT, "src/web/static/app.css"), "utf8");

  it("fixes the colour scheme to light and never branches on the system colour scheme", () => {
    expect(css).toContain("color-scheme: light;");
    expect(css).not.toContain("prefers-color-scheme");
    expect(css).not.toContain("color-scheme: dark");
  });
});
