import type { Env } from "../env";
import type { SiteConfig } from "../site-config";

/** What the request guard knows about the session of a request. The id is kept for the server only. */
export type SessionState =
  | { readonly kind: "active"; readonly id: string; readonly csrfToken: string }
  | { readonly kind: "expired" }
  | { readonly kind: "missing" };

/** The variables that the adapter's middleware sets on a request. */
export interface AdapterVariables {
  traceId: string;
  session: SessionState;
  /** The error code of a rejected request, or null when the request was not rejected. */
  failure: string | null;
  /** The deploy-specific values of the copy of the demo, set for every request after the health check. */
  siteConfig: SiteConfig;
}

export interface AdapterEnv {
  Bindings: Env;
  Variables: AdapterVariables;
}

export interface AppOptions {
  /** The current time in milliseconds. Tests pass a fixed time. */
  readonly now?: () => number;
}
