import en from "../../i18n/en.json";
import type { CriteriaSet } from "../../core/types";
import { esc, fillAll, section } from "./planner";

/** The settings page: the criteria set of the session, with the defaults to reset to. */
export interface SettingsView {
  readonly criteria: CriteriaSet;
  readonly defaults: CriteriaSet;
}

/** Where a value comes from (instructions.md 1.3): the reference standard section, or the site. */
type Source = { readonly reference: string } | { readonly site: true };

interface Row {
  readonly item: string;
  readonly key: keyof CriteriaSet;
  readonly kind: "number" | "number-or-null" | "text-or-null";
  readonly source: Source;
}

/** The fourteen criteria, in the order of the table of 1.3. */
const ROWS: readonly Row[] = [
  { item: "minWidthNoAccessibility", key: "minWidthNotAccessible", kind: "number", source: { reference: "33" } },
  { item: "minWidthDefault", key: "minWidthAccessible", kind: "number", source: { reference: "33" } },
  { item: "minWidthBusy", key: "minWidthBusy", kind: "number", source: { reference: "33" } },
  { item: "minHeadroom", key: "minHeadroom", kind: "number", source: { reference: "33" } },
  { item: "protectionHorizontal", key: "protectionDistanceMin", kind: "number", source: { reference: "23" } },
  { item: "protectionAngle", key: "protectionAngleDeg", kind: "number", source: { reference: "23" } },
  { item: "worksHeightOneTier", key: "shelfOneTierHeight", kind: "number", source: { reference: "23" } },
  { item: "worksHeightTwoTiers", key: "shelfTwoTierHeight", kind: "number", source: { reference: "23" } },
  { item: "largestGapBelowLowest", key: "lowestShelfMaxGap", kind: "number", source: { reference: "23" } },
  { item: "vehicleWidth", key: "minVehicleLaneWidth", kind: "number-or-null", source: { site: true } },
  { item: "crossingDistance", key: "maxCrossingDistance", kind: "number-or-null", source: { site: true } },
  { item: "signDistance", key: "signAdvanceDistance", kind: "number-or-null", source: { site: true } },
  { item: "widthTolerance", key: "widthTolerance", kind: "number-or-null", source: { site: true } },
  { item: "deadline", key: "inspectionDeadlineJst", kind: "text-or-null", source: { site: true } },
];

const itemTable: Readonly<Record<string, string>> = en.settings.items;

/** The text of a source: "Reference standard, section 33", or "Set by the site". */
function sourceText(source: Source): string {
  return "site" in source ? en.settings.source.site : fillAll(en.settings.source.reference, { section: source.reference });
}

/** A value as the form shows it: a number as text, an empty field for no value. */
function shown(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function row(view: SettingsView, row: Row): string {
  const id = `c-${row.key}`;
  const type = row.kind === "text-or-null" ? "text" : "number";
  const extra = row.kind === "text-or-null" ? "" : ' step="any" inputmode="decimal"';
  const input = `<input id="${id}" type="${type}"${extra} name="${esc(row.key)}" value="${esc(shown(view.criteria[row.key]))}" data-kind="${row.kind}">`;
  return (
    `<tr><th scope="row"><label for="${id}">${esc(itemTable[row.item] ?? "")}</label></th>` +
    `<td>${input}</td><td>${esc(sourceText(row.source))}</td></tr>`
  );
}

export function renderSettingsPage(view: SettingsView): string {
  const head = `<h1>${esc(en.settings.title)}</h1><p class="lead">${esc(en.settings.lead)}</p><p class="hint">${esc(en.settings.criteriaNote)}</p>`;
  const columns = en.settings.columns;
  const table =
    `<table class="criteria"><thead><tr><th scope="col">${esc(columns.criterion)}</th><th scope="col">${esc(columns.value)}</th>` +
    `<th scope="col">${esc(columns.source)}</th></tr></thead><tbody>${ROWS.map((item) => row(view, item)).join("")}</tbody></table>`;
  const defaults = JSON.stringify(view.defaults);
  const actions =
    `<div class="actions">` +
    `<button type="button" class="primary" data-action="save-form">${esc(en.settings.save)}</button>` +
    `<button type="button" data-action="post" data-api="/api/settings" data-method="PUT" data-body="${esc(defaults)}" data-reload="true">${esc(en.settings.reset)}</button>` +
    `</div>`;
  const form =
    `<form class="planner-form settings-form" data-api="/api/settings" data-method="PUT">` +
    section(en.settings.criteriaHeading, table) +
    actions +
    `<p class="result" role="status" data-status></p>` +
    `</form>`;
  return head + form;
}
