import en from "../../i18n/en.json";
import type { SiteSnapshot } from "./planner";
import { drawing, esc, fillAll, section } from "./planner";

/** The demo home: the sample site and the role switch. The site is absent before the demo starts. */
export interface HomeView {
  readonly active: boolean;
  readonly site: SiteSnapshot | null;
  readonly startMarker: string | null;
}

export function renderHomePage(view: HomeView): string {
  const head = `<h1>${esc(en.home.title)}</h1>`;
  const start = view.active
    ? ""
    : `<div class="actions"><button type="button" class="primary big" data-action="post" data-api="/api/session" data-method="GET" data-reload="true">${esc(en.home.start)}</button>` +
      `<p class="result" role="status" data-status></p></div>`;
  const end = view.active
    ? `<div class="actions"><button type="button" data-action="post" data-api="/api/session/end" data-method="POST" data-reload="true">${esc(en.common.endDemo)}</button>` +
      `<p class="result" role="status" data-status></p></div>`
    : "";
  const site =
    view.site === null
      ? ""
      : `<p class="lead">${esc(fillAll(en.home.lead, { sidewalkWidth: String(view.site.input.segment.sidewalkWidth) }))}</p>` +
        `<figure class="plan">${drawing({
          site: view.site,
          occupancies: view.site.input.occupancies,
          walkway: [],
          measures: [],
          signs: [],
          detour: null,
          reach: null,
        })}</figure>` +
        `<p class="hint">${esc(en.home.sampleCaption)}</p>`;
  const pedestrian =
    view.startMarker === null
      ? `<p class="empty">${esc(en.home.noNotice)}</p>`
      : `<a class="big-link" href="/n/${esc(view.startMarker)}">${esc(en.home.roles.pedestrian.open)}</a>`;
  const roles = [
    { name: en.common.roles.planner, text: en.home.roles.planner.text, link: `<a class="big-link" href="/plan/site">${esc(en.home.roles.planner.open)}</a>` },
    { name: en.common.roles.reviewer, text: en.home.roles.reviewer.text, link: `<a class="big-link" href="/review">${esc(en.home.roles.reviewer.open)}</a>` },
    { name: en.common.roles.inspector, text: en.home.roles.inspector.text, link: `<a class="big-link" href="/inspect">${esc(en.home.roles.inspector.open)}</a>` },
    { name: en.common.roles.pedestrian, text: en.home.roles.pedestrian.text, link: pedestrian },
  ]
    .map((role) => `<article class="role-card"><h2>${esc(role.name)}</h2><p>${esc(role.text)}</p>${role.link}</article>`)
    .join("");
  return head + start + site + `<div class="roles">${roles}</div>` + end;
}

/** The About page: what the demo is, what it does not replace, the demo data, and the open source notice. */
export function renderAboutPage(): string {
  const block = (heading: string, text: string): string => section(heading, `<p>${esc(text)}</p>`);
  return (
    `<h1>${esc(en.about.title)}</h1>` +
    `<p class="lead">${esc(en.about.lead)}</p>` +
    block(en.about.what.title, en.about.what.text) +
    block(en.about.not.title, en.about.not.text) +
    block(en.about.data.title, en.about.data.text) +
    block(en.about.open.title, en.about.open.text)
  );
}
