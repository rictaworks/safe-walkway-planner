/**
 * The bindings of the Worker (wrangler.jsonc, and the variables set on the maintainer's machine).
 * The optional values are deploy-specific: they are never written in the repository.
 */
export interface Env {
  readonly DB: D1Database;
  /** The GA4 measurement ID, such as G-EXAMPLE1. The tag loads only when it is set. */
  readonly GA4_MEASUREMENT_ID?: string;
  /** The operator's name, shown on the Terms page. */
  readonly OPERATOR_NAME?: string;
  /** The contact email, shown on the Terms page. */
  readonly CONTACT_EMAIL?: string;
  /** The link of the consult button, an https address. The button is shown only when it is set. */
  readonly CONSULT_URL?: string;
  /** The link back to the list of demos, an https address. The link is shown only when it is set. */
  readonly DEMO_LIST_URL?: string;
}
