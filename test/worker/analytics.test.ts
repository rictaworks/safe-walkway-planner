import { describe, expect, it } from "vitest";
import { createApp } from "../../src/worker/app";
import { NOW } from "./api-client";
import { withDatabase } from "./helpers";

/** GET the home page of the app with the given deploy-specific variables. */
async function homeWith(db: D1Database, variables: Record<string, string>): Promise<Response> {
  const app = createApp({ now: () => NOW });
  return app.request("/", {}, { DB: db, ...variables });
}

describe("GA4 tag only when the measurement ID is configured (issue 52)", () => {
  it("loads no analytics and keeps the strict policy when the ID is not set", () =>
    withDatabase(async (db) => {
      const response = await homeWith(db, {});
      const html = await response.text();
      expect(response.status).toBe(200);
      expect(html).not.toContain("analytics.js");
      expect(html).not.toContain("ga4-measurement-id");
      expect(response.headers.get("content-security-policy")).not.toContain("googletagmanager");
    }));

  it("names the ID in a meta element and loads the same-origin analytics script when it is set", () =>
    withDatabase(async (db) => {
      const response = await homeWith(db, { GA4_MEASUREMENT_ID: "G-AB12CD34" });
      const html = await response.text();
      expect(response.status).toBe(200);
      expect(html).toContain('<meta name="ga4-measurement-id" content="G-AB12CD34">');
      expect(html).toContain('<script src="/analytics.js" defer></script>');
      expect(response.headers.get("content-security-policy")).toContain("https://www.googletagmanager.com");
    }));

  it("fails with an error code, and loads nothing, when the ID is not valid", () =>
    withDatabase(async (db) => {
      const response = await homeWith(db, { GA4_MEASUREMENT_ID: "UA-12345" });
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ error: "GA4_ID_INVALID" });
    }));
});
