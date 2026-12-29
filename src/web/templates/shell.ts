import en from "../../i18n/en.json";
import { escapeText } from "../html";

/** The labels that the page script shows after an action. They are copied from the text file. */
export interface ScriptMessages {
  readonly saved: string;
  readonly errors: Readonly<Record<string, string>>;
}

export interface ShellOptions {
  /** The page title, from the text file. The application name comes first. Empty for the name alone. */
  readonly title: string;
  /** The CSRF token of the session. Empty when the page has no session. */
  readonly csrfToken: string;
  readonly current: "site" | "occupancy" | "evaluate" | "review" | "inspect" | "history" | "settings" | "about" | null;
  /** The role shown in the header, or null for a page that has no role. */
  readonly role: "planner" | "reviewer" | "inspector" | "pedestrian" | null;
  /** Whether the planner and inspector steps are listed in the header. The notice for passers-by lists none. */
  readonly steps: boolean;
  readonly messages: ScriptMessages;
  /** The GA4 measurement ID, or null: the analytics script is included only with an ID. */
  readonly ga4MeasurementId: string | null;
  /** The theme of the page, as the mock names it: light, or dark for Demo Home and the notice at night. */
  readonly theme: "light" | "dark";
  /** The consult button's link, or null: the button is shown only with a link. */
  readonly consultUrl: string | null;
  /** The header link back to the list of demos, or null: the link is shown only with a link. */
  readonly demoListUrl: string | null;
  readonly body: string;
}

/** The honeypot field (instructions.md 10.2): hidden from people, and a value in it rejects the request. */
export function honeypotField(): string {
  return '<input class="trap" type="text" name="homepage" value="" tabindex="-1" autocomplete="off" aria-hidden="true">';
}

/** The full HTML document of a page: head, header with the planner steps, the body, and the notice of the demo. */
export function pageShell(options: ShellOptions): string {
  const navigation = [
    { key: "site" as const, href: "/plan/site", label: en.common.nav.site },
    { key: "occupancy" as const, href: "/plan/occupancy", label: en.common.nav.occupancy },
    { key: "evaluate" as const, href: "/plan/evaluate", label: en.common.nav.evaluate },
    { key: "review" as const, href: "/review", label: en.common.nav.review },
    { key: "inspect" as const, href: "/inspect", label: en.common.nav.inspect },
    { key: "history" as const, href: "/inspect/history", label: en.common.nav.history },
  ]
    .map((item) => {
      const current = item.key === options.current ? ' aria-current="page"' : "";
      return `<a href="${item.href}"${current}>${escapeText(item.label)}</a>`;
    })
    .join("");
  const roleLine =
    options.role === null ? "" : `<p class="role">${escapeText(en.common.roleLabel.replace("{role}", en.common.roles[options.role]))}</p>`;
  const demoList =
    options.demoListUrl === null
      ? ""
      : `<a class="demo-list" href="${escapeText(options.demoListUrl)}">${escapeText(en.common.backDemoList)}</a>`;
  const consult =
    options.consultUrl === null
      ? ""
      : `<a class="consult" href="${escapeText(options.consultUrl)}">${escapeText(en.common.consult)}</a>`;
  const stepLinks = options.steps ? `<nav aria-label="${escapeText(en.common.appName)}">${navigation}</nav>` : "";
  const footerLinks = [
    { key: null, href: "/", label: en.common.backHome },
    { key: "settings" as const, href: "/settings", label: en.common.nav.settings },
    { key: "about" as const, href: "/about", label: en.common.nav.about },
    { key: null, href: "/legal", label: en.common.footerTerms },
    { key: null, href: "/lp", label: en.common.footerOverview },
    { key: null, href: "/manual", label: en.common.footerManual },
  ]
    .map((item) => {
      const current = item.key !== null && item.key === options.current ? ' aria-current="page"' : "";
      return `<a href="${item.href}"${current}>${escapeText(item.label)}</a>`;
    })
    .join("");
  return [
    "<!DOCTYPE html>",
    `<html lang="en" data-theme="${options.theme}">`,
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeText(en.common.appName)}${options.title === "" ? "" : ": " + escapeText(options.title)}</title>`,
    `<meta name="csrf-token" content="${escapeText(options.csrfToken)}">`,
    '<link rel="stylesheet" href="/app.css">',
    ...(options.ga4MeasurementId === null
      ? []
      : [`<meta name="ga4-measurement-id" content="${escapeText(options.ga4MeasurementId)}">`]),
    "</head>",
    options.consultUrl === null ? "<body>" : '<body class="has-consult">',
    `<div class="demo-banner" role="note">${escapeText(en.common.demoBanner)}</div>`,
    '<header class="top">',
    `<p class="brand">${escapeText(en.common.appName)}</p>`,
    `<p class="badge">${escapeText(en.common.demoBadge)}</p>`,
    roleLine,
    demoList,
    stepLinks,
    "</header>",
    '<main class="page">',
    options.body,
    "</main>",
    '<footer class="notice">',
    `<p>${escapeText(en.common.notReplace)}</p>`,
    `<p>${escapeText(en.common.fictional)} ${escapeText(en.common.erasedDaily)}</p>`,
    `<nav class="footer-nav" aria-label="${escapeText(en.common.appName)}">${footerLinks}</nav>`,
    "</footer>",
    consult,
    `<script id="page-messages" type="application/json">${scriptJson(options.messages)}</script>`,
    ...(options.ga4MeasurementId === null ? [] : ['<script src="/analytics.js" defer></script>']),
    '<script src="/planner.js" defer></script>',
    "</body>",
    "</html>",
  ].join("\n");
}

/** JSON that can sit inside a script element: no markup characters can end the element early. */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}
