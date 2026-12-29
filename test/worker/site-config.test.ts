import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, siteConfigOf } from "../../src/worker/site-config";

describe("deploy-specific values from environment variables (issue 52)", () => {
  it("reads nothing and loads no analytics when the variables are not set", () => {
    expect(siteConfigOf({})).toEqual({
      ok: true,
      value: { ga4MeasurementId: null, operatorName: null, contactEmail: null, consultUrl: null, demoListUrl: null },
    });
  });

  it("accepts a GA4 measurement ID of the form G- followed by capital letters and digits", () => {
    expect(siteConfigOf({ GA4_MEASUREMENT_ID: "G-AB12CD34" })).toMatchObject({
      ok: true,
      value: { ga4MeasurementId: "G-AB12CD34" },
    });
  });

  it("refuses a GA4 measurement ID of any other form, with an error code", () => {
    for (const value of ["UA-12345", "G-abc", "G-", "G-ABC<script>"]) {
      expect(siteConfigOf({ GA4_MEASUREMENT_ID: value })).toEqual({ ok: false, code: "GA4_ID_INVALID" });
    }
  });

  it("treats a blank variable as not set, and trims the operator and the contact", () => {
    expect(siteConfigOf({ GA4_MEASUREMENT_ID: "   ", OPERATOR_NAME: "  ", CONTACT_EMAIL: "" })).toEqual({
      ok: true,
      value: { ga4MeasurementId: null, operatorName: null, contactEmail: null, consultUrl: null, demoListUrl: null },
    });
    expect(siteConfigOf({ OPERATOR_NAME: " Example Operator ", CONTACT_EMAIL: " ops@example.test " })).toEqual({
      ok: true,
      value: {
        ga4MeasurementId: null,
        operatorName: "Example Operator",
        contactEmail: "ops@example.test",
        consultUrl: null,
        demoListUrl: null,
      },
    });
  });

  it("reads the consult and demo list links, which must be https addresses", () => {
    expect(
      siteConfigOf({ CONSULT_URL: " https://operator.example.test/ ", DEMO_LIST_URL: "https://operator.example.test/#demos" }),
    ).toEqual({
      ok: true,
      value: {
        ga4MeasurementId: null,
        operatorName: null,
        contactEmail: null,
        consultUrl: "https://operator.example.test/",
        demoListUrl: "https://operator.example.test/#demos",
      },
    });
    expect(siteConfigOf({ CONSULT_URL: "  ", DEMO_LIST_URL: "" })).toMatchObject({
      ok: true,
      value: { consultUrl: null, demoListUrl: null },
    });
  });

  it("refuses a link that is not an https address, with an error code", () => {
    for (const value of ["http://operator.example.test/", "javascript:alert(1)", "not a url"]) {
      expect(siteConfigOf({ CONSULT_URL: value })).toEqual({ ok: false, code: "SITE_URL_INVALID" });
    }
  });

  it("allows the Google measurement hosts in the policy only when GA4 is configured", () => {
    const plain = contentSecurityPolicy({ ga4MeasurementId: null, operatorName: null, contactEmail: null, consultUrl: null, demoListUrl: null });
    expect(plain).toBe(
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    );
    expect(plain).not.toContain("googletagmanager");

    const withGa4 = contentSecurityPolicy({ ga4MeasurementId: "G-AB12CD34", operatorName: null, contactEmail: null, consultUrl: null, demoListUrl: null });
    expect(withGa4).toContain("script-src 'self' https://www.googletagmanager.com");
    expect(withGa4).toContain("connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com");
    expect(withGa4).toContain("img-src 'self' data: https://www.google-analytics.com https://www.googletagmanager.com");
  });
});
