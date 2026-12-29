/** The deploy-specific values of a copy of the demo, read from the environment variables (issue 52). */
export interface SiteConfig {
  readonly ga4MeasurementId: string | null;
  readonly operatorName: string | null;
  readonly contactEmail: string | null;
  /** The consult button's link, or null: the button is not shown without it. */
  readonly consultUrl: string | null;
  /** The header link back to the list of demos, or null: the link is not shown without it. */
  readonly demoListUrl: string | null;
}

/** The raw variables. Each may be missing; a blank value counts as missing. */
export interface SiteVariables {
  readonly GA4_MEASUREMENT_ID?: string;
  readonly OPERATOR_NAME?: string;
  readonly CONTACT_EMAIL?: string;
  readonly CONSULT_URL?: string;
  readonly DEMO_LIST_URL?: string;
}

export type SiteConfigResult =
  | { readonly ok: true; readonly value: SiteConfig }
  | { readonly ok: false; readonly code: "GA4_ID_INVALID" | "SITE_URL_INVALID" };

/** A GA4 measurement ID: G- followed by capital letters and digits. Nothing else reaches a page. */
const GA4_PATTERN = /^G-[A-Z0-9]+$/;

/** The policy of every page without analytics: nothing from another origin runs or loads. */
const STRICT_POLICY =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";

/** A value trimmed, or null when it is missing or blank. */
function valueOrNull(value: string | undefined): string | null {
  if (value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/** A link that must be an https address, or null when it is missing. Any other address is refused. */
function httpsUrlOrNull(value: string | undefined): { readonly ok: true; readonly url: string | null } | { readonly ok: false } {
  const text = valueOrNull(value);
  if (text === null) {
    return { ok: true, url: null };
  }
  try {
    const parsed = new URL(text);
    return parsed.protocol === "https:" ? { ok: true, url: parsed.href } : { ok: false };
  } catch {
    return { ok: false };
  }
}

/**
 * Reads the deploy-specific values. Pure: the caller passes the variables.
 * A value of the wrong form is an error with a code; it is never replaced by a default.
 */
export function siteConfigOf(variables: SiteVariables): SiteConfigResult {
  const ga4MeasurementId = valueOrNull(variables.GA4_MEASUREMENT_ID);
  if (ga4MeasurementId !== null && !GA4_PATTERN.test(ga4MeasurementId)) {
    return { ok: false, code: "GA4_ID_INVALID" };
  }
  const consult = httpsUrlOrNull(variables.CONSULT_URL);
  const demoList = httpsUrlOrNull(variables.DEMO_LIST_URL);
  if (!consult.ok || !demoList.ok) {
    return { ok: false, code: "SITE_URL_INVALID" };
  }
  return {
    ok: true,
    value: {
      ga4MeasurementId,
      operatorName: valueOrNull(variables.OPERATOR_NAME),
      contactEmail: valueOrNull(variables.CONTACT_EMAIL),
      consultUrl: consult.url,
      demoListUrl: demoList.url,
    },
  };
}

/**
 * The content security policy of a page. Only a page with GA4 allows the Google measurement hosts,
 * and the analytics script itself is same-origin (static/analytics.js), so no inline script is needed.
 */
export function contentSecurityPolicy(config: SiteConfig): string {
  if (config.ga4MeasurementId === null) {
    return STRICT_POLICY;
  }
  return [
    "default-src 'self'",
    "script-src 'self' https://www.googletagmanager.com",
    "style-src 'self'",
    "img-src 'self' data: https://www.google-analytics.com https://www.googletagmanager.com",
    "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}
