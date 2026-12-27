import en from "../../i18n/en.json";
import type { RouteEvaluation, RouteName } from "../../core/routes";
import type { PlanSnapshot, SiteSnapshot } from "./planner";
import { detourOf, drawing, esc, fillAll, measureLine, section, verdictText } from "./planner";

/** One submitted plan on the reviewer's page, with the evaluation of every route of the site. */
export interface ReviewView {
  readonly site: SiteSnapshot;
  readonly plan: PlanSnapshot;
  readonly reach: number;
  readonly order: readonly RouteEvaluation[];
  readonly recommended: RouteName | null;
}

/** Route B and the other routes are shown as the planner saw them; the reviewer approves or returns. */
export function renderReviewPage(views: readonly ReviewView[]): string {
  if (views.length === 0) {
    return `<h1>${esc(en.review.title)}</h1><p class="empty">${esc(en.review.none)}</p>`;
  }
  const head = `<h1>${esc(en.review.title)}</h1><p class="step">${esc(en.review.intro)}</p>`;
  return head + views.map(renderOne).join("");
}

function renderOne(view: ReviewView): string {
  const plan = view.plan;
  const selected = view.order.find((evaluation) => evaluation.route === plan.route) ?? null;
  const routeName = plan.route === null ? "" : en.evaluate.route[plan.route].name;
  const summary =
    `<p class="plan-line">${esc(fillAll(en.evaluate.planVersion, { version: String(plan.version) }))}</p>` +
    `<p class="hint">${esc(en.review.waiting)}</p>` +
    (plan.route === null
      ? ""
      : `<p>${esc(fillAll(en.review.selected, { route: plan.route, name: routeName }))}</p>`);
  const diagram = `<figure class="plan">${drawing({
    site: view.site,
    occupancies: view.site.input.occupancies,
    walkway: selected?.walkway ?? [],
    measures: plan.measures,
    signs: plan.signs,
    detour: detourOf(view.site.input.detour),
    reach: view.reach,
  })}</figure>`;
  const results = `<ul class="results">${view.order
    .map((evaluation) => `<li>${esc(en.evaluate.route[evaluation.route].name)}: ${esc(verdictText(evaluation))}</li>`)
    .join("")}</ul>`;
  const measures =
    plan.measures.length === 0
      ? `<p class="empty">${esc(en.review.noMeasures)}</p>`
      : `<ul class="measures">${plan.measures.map((measure) => `<li>${esc(measureLine(measure))}</li>`).join("")}</ul>`;
  const decision =
    `<div class="actions">` +
    `<button type="button" class="primary" data-action="post" data-api="/api/plans/${esc(plan.id)}/approve" data-method="POST" data-reload="true">${esc(en.review.approve)}</button>` +
    `<p class="result" role="status" data-status></p>` +
    `</div>` +
    `<p class="hint">${esc(en.review.approveNote)}</p>` +
    `<form class="planner-form" data-api="/api/plans/${esc(plan.id)}/return" data-method="POST" data-reload="true">` +
    `<label class="field"><span>${esc(en.review.returnReason)}</span><textarea name="reason" rows="4" data-kind="text"></textarea></label>` +
    `<div class="actions"><button type="button" class="primary" data-action="submit-form">${esc(en.review.return)}</button></div>` +
    `<p class="result" role="status" data-status></p>` +
    `</form>`;
  return (
    `<article class="review-plan" data-plan="${esc(plan.id)}">` +
    summary +
    section(en.review.diagramHeading, diagram) +
    section(en.review.resultsHeading, results) +
    section(en.review.measuresHeading, measures) +
    section(en.review.noteHeading, `<p>${esc(plan.reason)}</p>`) +
    section(en.review.decisionHeading, decision) +
    `</article>`
  );
}
