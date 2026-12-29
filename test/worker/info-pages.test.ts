import { describe, expect, it } from "vitest";
import { createApp } from "../../src/worker/app";
import en from "../../src/i18n/en.json";
import { NOW } from "./api-client";
import { withDatabase } from "./helpers";
import { escapeText } from "../../src/web/html";

interface Page {
  readonly status: number;
  readonly html: string;
}

/** GET a public page with the given deploy-specific variables; no session is needed for these pages. */
async function publicPage(db: D1Database, path: string, variables: Record<string, string> = {}): Promise<Page> {
  const app = createApp({ now: () => NOW });
  const response = await app.request(path, {}, { DB: db, ...variables });
  return { status: response.status, html: await response.text() };
}

describe("terms, overview and manual pages (issue 53)", () => {
  it("serves the terms page at /legal with its title, its sections and the not-set contact text", () =>
    withDatabase(async (db) => {
      const page = await publicPage(db, "/legal");
      expect(page.status).toBe(200);
      expect(page.html).toContain(`<h1>${escapeText(en.legal.title)}</h1>`);
      for (const section of en.legal.sections) {
        expect(page.html).toContain(escapeText(section.heading));
      }
      expect(page.html).toContain(escapeText(en.legal.contact.notSet));
      expect(page.html).not.toContain("ops@example.test");
    }));

  it("shows the operator and the contact email from the environment, and not the not-set text", () =>
    withDatabase(async (db) => {
      const page = await publicPage(db, "/legal", {
        OPERATOR_NAME: "Example Operator",
        CONTACT_EMAIL: "ops@example.test",
      });
      expect(page.status).toBe(200);
      expect(page.html).toContain(escapeText("The operator of this copy of the demo is Example Operator."));
      expect(page.html).toContain(escapeText("Contact: ops@example.test."));
      expect(page.html).not.toContain(escapeText(en.legal.contact.notSet));
    }));

  it("escapes the operator name, so that no markup from the environment reaches the page", () =>
    withDatabase(async (db) => {
      const page = await publicPage(db, "/legal", { OPERATOR_NAME: "<b>Op</b> $& $1" });
      expect(page.html).not.toContain("<b>Op</b>");
      expect(page.html).toContain("&lt;b&gt;Op&lt;/b&gt; $&amp; $1");
    }));

  it("serves the overview page at /lp with its title and sections", () =>
    withDatabase(async (db) => {
      const page = await publicPage(db, "/lp");
      expect(page.status).toBe(200);
      expect(page.html).toContain(`<h1>${escapeText(en.overview.title)}</h1>`);
      for (const section of en.overview.sections) {
        expect(page.html).toContain(escapeText(section.heading));
      }
    }));

  it("serves the manual page at /manual with each step as a list item, in order", () =>
    withDatabase(async (db) => {
      const page = await publicPage(db, "/manual");
      expect(page.status).toBe(200);
      expect(page.html).toContain(`<h1>${escapeText(en.manual.title)}</h1>`);
      const items = [...page.html.matchAll(/<li>(.*?)<\/li>/g)].map((match) => match[1]);
      expect(items).toEqual(en.manual.steps.map((step) => escapeText(step)));
    }));
});
