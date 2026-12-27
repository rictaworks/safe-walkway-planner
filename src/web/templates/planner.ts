import en from "../../i18n/en.json";
import { requiredClearance } from "../../core/clearance";
import type { PlannedMeasure, RouteEvaluation, RouteName } from "../../core/routes";
import { protectionReach } from "../../core/protection";
import type {
  CriteriaSet,
  Defect,
  DetourCondition,
  Occupancy,
  Overhead,
  PedestrianSituation,
  Segment,
  Sign,
  SiteInput,
  SiteRegistration,
} from "../../core/types";
import { escapeText } from "../html";
import { renderRouteDiagram, type DetourView, type RouteDiagramView } from "../svg/route-diagram";
import { honeypotField } from "./shell";

/** A saved site, as the planner pages show it. */
export interface SiteSnapshot {
  readonly registration: SiteRegistration;
  readonly input: SiteInput;
}

/** A saved plan, as the evaluate page shows it. */
export interface PlanSnapshot {
  readonly id: string;
  readonly version: number;
  readonly status: string;
  readonly route: RouteName | null;
  readonly temporaryWalkwayWidth: number | null;
  readonly reason: string;
  /** The reason the reviewer gave when the plan was returned; null when it was never returned. */
  readonly returnReason: string | null;
  readonly measures: readonly PlannedMeasure[];
  readonly signs: readonly Sign[];
}

/** The assembly of the plan (6.13) as the page needs it. */
export type AssemblyView =
  | { readonly kind: "planned" }
  | { readonly kind: "rejected"; readonly defects: readonly Defect[] }
  | { readonly kind: "no_route" };

export interface SiteView {
  readonly current: SiteSnapshot | null;
}

export interface OccupancyView {
  readonly current: SiteSnapshot | null;
}

export interface EvaluateView {
  readonly site: SiteSnapshot | null;
  readonly criteria: CriteriaSet | null;
  readonly plan: PlanSnapshot | null;
  readonly temporaryWalkwayWidth: number;
  readonly inputDefects: readonly Defect[];
  readonly recommended: RouteName | null;
  readonly order: readonly RouteEvaluation[];
  readonly selectedRoute: RouteName | null;
  readonly assembly: AssemblyView | null;
  readonly canSubmit: boolean;
}

export const esc = escapeText;

/** Reads a text of the text file by its key. A missing key is a bug, so it is raised, not replaced. */
export function textOf(table: Readonly<Record<string, string>>, key: string): string {
  const text = table[key];
  if (text === undefined) {
    throw new Error(`no text for ${key}`);
  }
  return text;
}

const occupancyTable: Readonly<Record<string, string>> = en.occupancy.kind;
const measureTable: Readonly<Record<string, string>> = en.evaluate.measure;
const signTable: Readonly<Record<string, string>> = en.evaluate.signs.content;
const crossingTable: Readonly<Record<string, string>> = en.site.crossing;
const defectTable: Readonly<Record<string, string>> = en.defects;
const routeFailTable: Readonly<Record<string, string>> = en.routeFail;
const errorTable: Readonly<Record<string, string>> = en.errors;

function field(label: string, control: string): string {
  return `<label class="field"><span>${esc(label)}</span>${control}</label>`;
}

function numberField(label: string, name: string, value: number | null, kind: "number" | "number-or-null" = "number"): string {
  const shown = value === null ? "" : String(value);
  return field(label, `<input type="number" step="any" inputmode="decimal" name="${esc(name)}" value="${esc(shown)}" data-kind="${kind}">`);
}

function textField(label: string, name: string, value: string, type: "text" | "date" = "text"): string {
  return field(label, `<input type="${type}" name="${esc(name)}" value="${esc(value)}" data-kind="text">`);
}

function yesNoField(label: string, name: string, value: boolean | null): string {
  const yes = value === true ? " checked" : "";
  const no = value === false ? " checked" : "";
  return (
    `<fieldset class="field yes-no"><legend>${esc(label)}</legend>` +
    `<label><input type="radio" name="${esc(name)}" value="true" data-kind="boolean"${yes}> ${esc(en.common.yes)}</label>` +
    `<label><input type="radio" name="${esc(name)}" value="false" data-kind="boolean"${no}> ${esc(en.common.no)}</label>` +
    "</fieldset>"
  );
}

function checkboxField(label: string, name: string, checked: boolean): string {
  const mark = checked ? " checked" : "";
  return `<label class="field check"><input type="checkbox" name="${esc(name)}" value="true" data-kind="checkbox"${mark}> <span>${esc(label)}</span></label>`;
}

function selectField(label: string, name: string, options: readonly [string, string][], selected: string | null): string {
  const items = options
    .map(([value, text]) => `<option value="${esc(value)}"${value === selected ? " selected" : ""}>${esc(text)}</option>`)
    .join("");
  return field(label, `<select name="${esc(name)}" data-kind="text">${items}</select>`);
}

function hiddenText(name: string, value: string): string {
  return `<input type="hidden" name="${esc(name)}" value="${esc(value)}" data-kind="text">`;
}

function removeButton(): string {
  return `<button type="button" class="remove" data-action="remove-row">${esc(en.common.remove)}</button>`;
}

function addButton(target: string, label: string): string {
  return `<button type="button" class="add" data-action="add-row" data-target="${esc(target)}">${esc(label)}</button>`;
}

function template(name: string, row: string): string {
  return `<template data-template="${esc(name)}">${row}</template>`;
}

/** Replaces every {name} placeholder of a text from the given values. Each name may occur more than once. */
export function fillAll(text: string, values: Readonly<Record<string, string>>): string {
  return Object.entries(values).reduce((result, [name, value]) => result.split(`{${name}}`).join(value), text);
}

export function section(heading: string, body: string): string {
  return `<section><h2>${esc(heading)}</h2>${body}</section>`;
}

/** The drawing of a site with the given parts. The detour and the protection are drawn only when they apply. */
export function drawing(view: {
  readonly site: SiteSnapshot;
  readonly occupancies: readonly Occupancy[];
  readonly walkway: RouteDiagramView["walkway"];
  readonly measures: readonly PlannedMeasure[];
  readonly signs: readonly Sign[];
  readonly detour: DetourView | null;
  readonly reach: number | null;
}): string {
  return renderRouteDiagram({
    title: en.common.appName,
    segment: view.site.input.segment,
    occupancies: view.occupancies,
    walkway: view.walkway,
    measures: view.measures,
    protectionReach: view.reach,
    signs: view.signs,
    detour: view.detour,
    labels: en.diagram,
  });
}

export function detourOf(detour: DetourCondition | null): DetourView | null {
  if (detour === null) {
    return null;
  }
  return { startCrossing: detour.startCrossing, endCrossing: detour.endCrossing, oppositeWidth: detour.oppositeWidth };
}

/** The site step (P-01 to P-06): registration, segment, overhead, pedestrians, and the detour condition. */
/** One measure of a plan as a sentence for the reviewer: the kind and its range along the segment. */
export function measureLine(measure: PlannedMeasure): string {
  return fillAll(en.review.measureRange, {
    kind: textOf(measureTable, measure.kind),
    from: String(measure.s1),
    to: String(measure.s2),
  });
}

export function renderSitePage(view: SiteView): string {
  const site = view.current;
  const segment: Partial<Segment> = site?.input.segment ?? {};
  const pedestrian: Partial<PedestrianSituation> = site?.input.pedestrian ?? {};
  const overhead: Partial<Overhead> = site?.input.overhead ?? {};
  const detour = site?.input.detour ?? null;
  const tiers = overhead.tiers ?? [];
  const nullable = (value: number | null | undefined): number | null => value ?? null;
  const tierRow = (index: string, height: number | null, reach: number | null): string =>
    `<div class="row" data-row>${numberField(en.site.tierHeight, `overhead.tiers[${index}].height`, height)}` +
    `${numberField(en.site.tierReach, `overhead.tiers[${index}].reachY`, reach)}${removeButton()}</div>`;
  const tierRows = tiers.map((tier, index) => tierRow(String(index), tier.height, tier.reachY)).join("");
  const body = [
    `<h1>${esc(en.site.title)}</h1>`,
    `<p class="step">${esc(en.site.step)}</p>`,
    site === null ? `<p class="empty">${esc(en.site.empty)}</p>` : "",
    `<form class="planner-form" data-api="/api/site" data-method="PUT">`,
    `<p class="hint">${esc(en.site.hintFictional)}</p>`,
    section(
      en.site.sectionSegment,
      textField(en.site.worksStart, "period.from", site?.registration.period.from ?? "", "date") +
        textField(en.site.worksEnd, "period.to", site?.registration.period.to ?? "", "date") +
        yesNoField(en.site.nightOpen, "nightOpen", site === null ? false : site.registration.nightOpen) +
        numberField(en.site.segmentLength, "segment.length", nullable(segment.length)) +
        numberField(en.site.sidewalkWidth, "segment.sidewalkWidth", nullable(segment.sidewalkWidth)) +
        yesNoField(en.site.curbStep, "segment.curbStep", segment.curbStep ?? null) +
        numberField(en.site.carriagewayWidth, "segment.carriagewayWidth", nullable(segment.carriagewayWidth)) +
        numberField(en.site.parkingWidth, "segment.parkingWidth", nullable(segment.parkingWidth)) +
        numberField(en.site.beyondEnds, "segment.outsideWidth", nullable(segment.outsideWidth)),
    ),
    section(
      en.site.sectionBuilding,
      numberField(en.site.workHeight, "overhead.workHeightMax", nullable(overhead.workHeightMax)) +
        yesNoField(en.site.facadeDeteriorated, "overhead.facadeDeteriorated", overhead.facadeDeteriorated ?? null) +
        numberField(en.site.headroom, "overhead.scaffoldHeadroom", nullable(overhead.scaffoldHeadroom), "number-or-null") +
        `<p class="hint">${esc(en.site.headroomHint)}</p>` +
        yesNoField(en.site.coveredWalkway, "overhead.coveredWalkway", overhead.coveredWalkway ?? null) +
        numberField(en.site.roofHeadroom, "overhead.roofHeadroom", nullable(overhead.roofHeadroom), "number-or-null") +
        `<h3>${esc(en.site.shelvesHeading)}</h3>` +
        (tiers.length === 0 ? `<p class="hint">${esc(en.site.shelvesEmpty)}</p>` : "") +
        `<div class="rows" data-rows="tiers" data-array="overhead.tiers">${tierRows}</div>` +
        addButton("tiers", en.site.addTier) +
        template("tiers", tierRow("__INDEX__", null, null)),
    ),
    section(
      en.site.sectionPedestrians,
      yesNoField(en.site.busySpot, "pedestrian.busy", pedestrian.busy ?? null) +
        yesNoField(en.site.wheelchairs, "pedestrian.accessibleExpected", pedestrian.accessibleExpected ?? null) +
        `<p class="hint">${esc(en.site.wheelchairsHint)}</p>` +
        textField(en.site.wheelchairsReason, "pedestrian.accessibleReason", pedestrian.accessibleReason ?? ""),
    ),
    section(
      en.site.sectionDetour,
      checkboxField(en.site.detourOn, "detour.enabled", detour !== null) +
        numberField(en.site.oppositeWidth, "detour.oppositeWidth", detour?.oppositeWidth ?? null) +
        yesNoField(en.site.oppositeStepFree, "detour.stepFree", detour?.stepFree ?? null) +
        numberField(en.site.crossingBefore, "detour.startCrossing", detour?.startCrossing ?? null) +
        numberField(en.site.crossingAfter, "detour.endCrossing", detour?.endCrossing ?? null) +
        selectField(
          en.site.crossingKind,
          "detour.crossingKind",
          Object.entries(crossingTable),
          detour?.crossingKind ?? null,
        ),
    ),
    `<div class="actions"><button type="button" class="primary" data-action="save-form">${esc(en.common.save)}</button></div>`,
    '<p class="result" role="status" data-status></p>',
    honeypotField(),
    "</form>",
    `<p class="next"><a href="/plan/occupancy">${esc(en.site.nav.next)}</a></p>`,
  ];
  return body.join("");
}

/** The occupancy step (P-03): the occupancies as numbers, with the drawing of the sidewalk. */
export function renderOccupancyPage(view: OccupancyView): string {
  const site = view.current;
  if (site === null) {
    return [
      `<h1>${esc(en.occupancy.title)}</h1>`,
      `<p class="empty">${esc(en.occupancy.needSite)}</p>`,
      `<p class="next"><a href="/plan/site">${esc(en.common.nav.site)}</a></p>`,
    ].join("");
  }
  const occupancies = site.input.occupancies;
  const row = (index: string, occupancy: Occupancy | null): string =>
    `<div class="row" data-row>${hiddenText(`occupancies[${index}].id`, occupancy?.id ?? "__ID__")}` +
    selectField(
      en.occupancy.columns.kind,
      `occupancies[${index}].kind`,
      Object.entries(occupancyTable),
      occupancy?.kind ?? "hoarding",
    ) +
    numberField(en.occupancy.columns.s1, `occupancies[${index}].s1`, occupancy?.s1 ?? null) +
    numberField(en.occupancy.columns.s2, `occupancies[${index}].s2`, occupancy?.s2 ?? null) +
    numberField(en.occupancy.columns.y1, `occupancies[${index}].y1`, occupancy?.y1 ?? null) +
    numberField(en.occupancy.columns.y2, `occupancies[${index}].y2`, occupancy?.y2 ?? null) +
    `${removeButton()}</div>`;
  const rows = occupancies.map((occupancy, index) => row(String(index), occupancy)).join("");
  return [
    `<h1>${esc(en.occupancy.title)}</h1>`,
    `<p class="step">${esc(en.occupancy.step)}</p>`,
    `<p class="hint">${esc(en.occupancy.instruction)}</p>`,
    `<figure class="plan">${drawing({
      site,
      occupancies,
      walkway: [],
      measures: [],
      signs: [],
      detour: null,
      reach: null,
    })}</figure>`,
    '<form class="planner-form" data-api="/api/site/occupancies" data-method="PUT" data-root="occupancies">',
    `<div class="rows" data-rows="occupancies" data-array="occupancies">${rows}</div>`,
    addButton("occupancies", en.occupancy.actions.add),
    template("occupancies", row("__INDEX__", null)),
    `<div class="actions"><button type="button" class="primary" data-action="save-form">${esc(en.common.save)}</button></div>`,
    '<p class="result" role="status" data-status></p>',
    honeypotField(),
    "</form>",
    `<p class="next"><a href="/plan/site">${esc(en.occupancy.nav.back)}</a> · <a href="/plan/evaluate">${esc(en.occupancy.nav.next)}</a></p>`,
  ].join("");
}

export function verdictText(evaluation: RouteEvaluation): string {
  switch (evaluation.verdict) {
    case "pass":
      return en.evaluate.verdict.pass;
    case "pending":
      return en.evaluate.verdict.pending.replace("{count}", String(evaluation.requiredMeasures.length));
    case "fail":
      return en.evaluate.verdict.fail;
    case "not_evaluated":
      return en.evaluate.verdict.notEvaluated;
  }
}

function routeCard(evaluation: RouteEvaluation, selected: RouteName | null, recommended: RouteName | null): string {
  const name = en.evaluate.route[evaluation.route].name;
  const pick = selected === evaluation.route ? " checked" : "";
  const badge = recommended === evaluation.route ? `<p class="badge">${esc(en.evaluate.route.recommended)}</p>` : "";
  const failure = evaluation.failCode === null ? "" : `<p class="reason">${esc(textOf(routeFailTable, evaluation.failCode))}</p>`;
  return (
    `<article class="route" data-route="${esc(evaluation.route)}">` +
    `<h3>${esc(evaluation.route)}: ${esc(name)}</h3>${badge}` +
    `<p class="verdict">${esc(verdictText(evaluation))}</p>${failure}` +
    `<label class="pick"><input type="radio" name="route" value="${esc(evaluation.route)}" data-kind="text"${pick}> ${esc(en.evaluate.routePick)}</label>` +
    "</article>"
  );
}

function measureRow(index: string, measure: PlannedMeasure | null): string {
  const kinds: [string, string][] = Object.entries(measureTable);
  return (
    `<div class="row" data-row>` +
    selectField(en.evaluate.columns.kind, `measures[${index}].kind`, kinds, measure?.kind ?? kinds[0]?.[0] ?? null) +
    numberField(en.evaluate.columns.from, `measures[${index}].s1`, measure?.s1 ?? null) +
    numberField(en.evaluate.columns.to, `measures[${index}].s2`, measure?.s2 ?? null) +
    `${removeButton()}</div>`
  );
}

function signRow(index: string, sign: Sign | null): string {
  const contents: [string, string][] = Object.entries(signTable);
  return (
    `<div class="row" data-row>${hiddenText(`signs[${index}].id`, sign?.id ?? "__ID__")}` +
    selectField(en.evaluate.columns.content, `signs[${index}].content`, contents, sign?.content ?? contents[0]?.[0] ?? null) +
    numberField(en.evaluate.columns.position, `signs[${index}].s`, sign?.s ?? null) +
    numberField(en.evaluate.columns.distance, `signs[${index}].y`, sign?.y ?? null) +
    numberField(en.evaluate.columns.bottomHeight, `signs[${index}].bottomHeight`, sign?.bottomHeight ?? null) +
    checkboxField(en.evaluate.signs.visible, `signs[${index}].visibleToPedestrians`, sign?.visibleToPedestrians ?? false) +
    `${removeButton()}</div>`
  );
}

function assemblyReasons(assembly: AssemblyView | null): string {
  if (assembly === null) {
    return "";
  }
  if (assembly.kind === "no_route") {
    return `<ul class="reasons"><li>${esc(textOf(errorTable, "ROUTE_NOT_SELECTED"))}</li></ul>`;
  }
  if (assembly.kind === "rejected") {
    const items = assembly.defects.map((defect) => `<li>${esc(textOf(defectTable, defect.code))}</li>`).join("");
    return `<ul class="reasons">${items}</ul>`;
  }
  return "";
}

/**
 * The evaluate step (P-07 to P-11): the three routes, the drawing of the selected route, the measures
 * and signs of the plan, and the submit button. Submit is offered only when the assembly passes.
 */
export function renderEvaluatePage(view: EvaluateView): string {
  const head = [`<h1>${esc(en.evaluate.title)}</h1>`, `<p class="step">${esc(en.evaluate.step)}</p>`];
  const site = view.site;
  if (site === null || view.criteria === null) {
    return [...head, `<p class="empty">${esc(en.occupancy.needSite)}</p>`, `<p class="next"><a href="/plan/site">${esc(en.common.nav.site)}</a></p>`].join("");
  }
  const criteria = view.criteria;
  const clearance = requiredClearance(site.input.pedestrian, criteria);
  const reach = protectionReach(site.input.overhead.workHeightMax, criteria);
  const needs = section(
    en.evaluate.needs.heading,
    `<dl class="needs">` +
      `<dt>${esc(en.evaluate.needs.walkway)}</dt><dd>${esc(clearance.width.toFixed(2))} ${esc(en.inspect.width.unit)}<br><small>${esc(en.evaluate.needs.walkwayNote)}</small></dd>` +
      `<dt>${esc(en.evaluate.needs.headroom)}</dt><dd>${esc(clearance.headroom.toFixed(2))} ${esc(en.inspect.width.unit)}</dd>` +
      `<dt>${esc(en.evaluate.needs.protectionReach)}</dt><dd>${esc(reach.toFixed(2))} ${esc(en.inspect.width.unit)}<br><small>${esc(
        fillAll(en.evaluate.needs.protectionNote, {
          workHeight: String(site.input.overhead.workHeightMax),
          reach: reach.toFixed(2),
          angle: String(criteria.protectionAngleDeg),
        }),
      )}</small></dd>` +
      `</dl><p class="hint">${esc(en.evaluate.needs.criteriaNote)}</p>`,
  );
  const selectedEvaluation = view.order.find((item) => item.route === view.selectedRoute);
  const selectedDetour = view.selectedRoute === "D" ? detourOf(site.input.detour) : null;
  const plan = view.plan;
  if (plan === null) {
    return [
      ...head,
      needs,
      view.inputDefects.length > 0 ? `<ul class="reasons">${view.inputDefects.map((defect) => `<li>${esc(textOf(defectTable, defect.code))}</li>`).join("")}</ul>` : "",
      section(
        en.evaluate.routePick,
        `<p class="empty">${esc(en.evaluate.noPlan)}</p>` +
          `<div class="actions"><button type="button" class="primary" data-action="create-plan" data-api="/api/plans" data-method="POST">${esc(en.evaluate.createPlan)}</button></div>` +
          `<p class="result" role="status" data-status></p>`,
      ),
      `<figure class="plan">${drawing({ site, occupancies: site.input.occupancies, walkway: selectedEvaluation?.walkway ?? [], measures: [], signs: [], detour: selectedDetour, reach })}</figure>`,
      view.order.map((evaluation) => routeCard(evaluation, view.selectedRoute, view.recommended)).join(""),
    ].join("");
  }
  const submitDisabled = view.canSubmit ? "" : " disabled";
  const measures = plan.measures.map((measure, index) => measureRow(String(index), measure)).join("");
  const signs = plan.signs.map((sign, index) => signRow(String(index), sign)).join("");
  const planFields =
    textField(en.evaluate.reason.label, "reason", plan.reason) +
    numberField(en.evaluate.tempWidth, "temporaryWalkwayWidth", plan.temporaryWalkwayWidth ?? view.temporaryWalkwayWidth) +
    assemblyReasons(view.assembly);
  const reasonBlock = view.canSubmit
    ? `<section>${planFields}</section>`
    : section(en.evaluate.submit.blockedHeading, planFields);
  // A returned plan shows the reviewer's reason; it is revised (back to draft) before it can be submitted again (6.15).
  const returnedBlock =
    plan.status === "returned"
      ? section(
          en.review.returnReason,
          `<p>${esc(plan.returnReason ?? "")}</p>` +
            `<div class="actions"><button type="button" class="primary" data-action="post" data-api="/api/plans/${esc(plan.id)}/revise" data-method="POST" data-reload="true">${esc(en.evaluate.revise)}</button>` +
            `<p class="result" role="status" data-status></p></div>`,
        )
      : "";

  return [
    ...head,
    needs,
    returnedBlock,
    `<p class="plan-line">${esc(en.evaluate.planVersion.replace("{version}", String(plan.version)))}</p>`,
    `<figure class="plan">${drawing({
      site,
      occupancies: site.input.occupancies,
      walkway: selectedEvaluation?.walkway ?? [],
      measures: plan.measures,
      signs: plan.signs,
      detour: selectedDetour,
      reach,
    })}</figure>`,
    `<form class="planner-form" data-api="/api/plans/${esc(plan.id)}" data-method="PUT" data-root="" data-reload="true">`,
    section(en.evaluate.routePick, view.order.map((evaluation) => routeCard(evaluation, view.selectedRoute, view.recommended)).join("")),
    section(
      en.evaluate.measures.heading.replace("{route}", view.selectedRoute ?? "-"),
      `<div class="rows" data-rows="measures" data-array="measures">${measures}</div>` +
        addButton("measures", en.evaluate.measures.add) +
        template("measures", measureRow("__INDEX__", null)),
    ),
    section(
      en.evaluate.signs.heading,
      `<div class="rows" data-rows="signs" data-array="signs">${signs}</div>` +
        addButton("signs", en.evaluate.signs.add) +
        template("signs", signRow("__INDEX__", null)),
    ),
    reasonBlock,
    `<div class="actions">` +
      `<button type="button" class="primary" data-action="save-plan">${esc(en.evaluate.save)}</button>` +
      `<button type="button" class="primary" data-action="submit-plan" data-api="/api/plans/${esc(plan.id)}/submit" data-method="POST" data-reload="true"${submitDisabled}>${esc(en.evaluate.submit.label)}</button>` +
      "</div>",
    '<p class="result" role="status" data-status></p>',
    honeypotField(),
    "</form>",
  ].join("");
}
