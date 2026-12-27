import en from "../../i18n/en.json";
import type { InspectionSummary } from "../../core/summary";
import type { InspectionVerdict } from "../../core/inspection";
import type { SiteState } from "../../core/transitions";
import { esc, fillAll, section, textOf } from "./planner";

/** One check item of the approved plan, in the order of the checklist. */
export interface CheckItemView {
  readonly key: string;
  readonly severity: string;
}

/** The check of the working day, with the items that are bad and not yet fixed. */
export interface TodayCheck {
  readonly inspectionId: string;
  readonly verdict: InspectionVerdict;
  readonly bad: readonly { readonly key: string; readonly severity: string; readonly fixed: boolean }[];
}

export interface InspectView {
  readonly approved: boolean;
  readonly status: SiteState | null;
  readonly items: readonly CheckItemView[];
  readonly today: TodayCheck | null;
}

const itemTable: Readonly<Record<string, string>> = en.inspect.items;
const severityTable: Readonly<Record<string, string>> = en.inspect.severity;
const statusTable: Readonly<Record<string, string>> = en.status;

/** The verdict as its status word (6.17), for the day of the check. */
function verdictWord(verdict: InspectionVerdict): string {
  return textOf(statusTable, verdict);
}

/** The check screen (F-01 to F-04, F-06): start, the day's check top to bottom, fixes, completion. */
export function renderInspectPage(view: InspectView): string {
  const head = `<h1>${esc(en.inspect.title)}</h1>`;
  if (!view.approved || view.status === null) {
    return head + `<p class="empty">${esc(en.inspect.noPlan)}</p>`;
  }
  if (view.status === "completed") {
    return head + `<p class="verdict">${esc(en.status.completed)}</p>`;
  }
  if (view.status === "ready") {
    return (
      head +
      `<p class="verdict">${esc(en.status.not_started)}</p>` +
      `<div class="actions"><button type="button" class="primary big" data-action="post" data-api="/api/site/start" data-method="POST" data-reload="true">${esc(en.inspect.recordStart)}</button>` +
      `<p class="result" role="status" data-status></p></div>`
    );
  }
  const today = view.today;
  const statusLine = today === null ? en.status.not_yet_inspected : verdictWord(today.verdict);
  const fixes = (today?.bad ?? [])
    .filter((item) => !item.fixed)
    .map((item) => {
      const note = item.severity === "fix_today" ? `<p>${esc(fillAll(en.inspect.fixNote, { item: textOf(itemTable, item.key) }))}</p>` : "";
      return (
        note +
        `<div class="actions"><button type="button" class="big" data-action="post" data-api="/api/inspections/${esc(today?.inspectionId ?? "")}/fixes" data-method="POST" data-body="${esc(JSON.stringify({ key: item.key }))}" data-reload="true">${esc(fillAll(en.inspect.recordFix, { item: textOf(itemTable, item.key) }))}</button>` +
        `<p class="result" role="status" data-status></p></div>`
      );
    })
    .join("");
  const items = view.items.map((item, index) => checkItem(item, index)).join("");
  const form =
    `<form class="planner-form check-form" data-api="/api/inspections" data-method="POST" data-reload="true">` +
    `<label class="field"><span>${esc(en.inspect.widthLabel)}</span>` +
    `<span class="width-row"><input type="text" inputmode="decimal" name="measuredWidth" data-kind="number-or-null" autocomplete="off">` +
    `<span>${esc(en.inspect.width.unit)}</span></span></label>` +
    items +
    `<div class="actions"><button type="button" class="primary big" data-action="submit-form" data-require-all="true" disabled>${esc(en.inspect.save)}</button></div>` +
    `<p class="result" role="status" data-status></p>` +
    `</form>`;
  const complete =
    `<div class="actions"><button type="button" class="big" data-action="post" data-api="/api/site/complete" data-method="POST" data-reload="true">${esc(en.inspect.recordEnd)}</button>` +
    `<p class="result" role="status" data-status></p></div>`;
  return (
    head +
    `<p class="verdict">${esc(statusLine)}</p>` +
    (fixes === "" ? "" : section(en.inspect.fixHeading, fixes)) +
    section(en.inspect.checkHeading, form) +
    section(en.inspect.completeHeading, complete)
  );
}

/** One check item: its text, its severity, and a large good and a large bad button (F-02). */
function checkItem(item: CheckItemView, index: number): string {
  const name = `results[${index}].good`;
  return (
    `<div class="check-item">` +
    `<input type="hidden" name="results[${index}].key" value="${esc(item.key)}" data-kind="text">` +
    `<input type="hidden" name="${esc(name)}" value="" data-kind="good">` +
    `<p class="check-text">${esc(textOf(itemTable, item.key))}</p>` +
    `<p class="severity">${esc(textOf(severityTable, item.severity))}</p>` +
    `<div class="choices">` +
    `<button type="button" class="big good" data-action="choose" data-target="${esc(name)}" data-value="true" aria-pressed="false">${esc(en.inspect.result.good)}</button>` +
    `<button type="button" class="big bad" data-action="choose" data-target="${esc(name)}" data-value="false" aria-pressed="false">${esc(en.inspect.result.bad)}</button>` +
    `</div></div>`
  );
}

export interface HistoryView {
  readonly from: string;
  readonly to: string;
  readonly today: string;
  readonly summary: InspectionSummary | null;
}

/** The check history (F-05): one row per working day, newest first, with the last verdict of the day. */
export function renderHistoryPage(view: HistoryView): string {
  const head = `<h1>${esc(en.history.title)}</h1>`;
  if (view.summary === null) {
    return head + `<p class="empty">${esc(en.inspect.noPlan)}</p>`;
  }
  const summary = view.summary;
  const counts =
    `<dl class="counts">` +
    `<dt>${esc(en.history.count.closed)}</dt><dd>${summary.counts.stop}</dd>` +
    `<dt>${esc(en.history.count.notInspected)}</dt><dd>${summary.counts.unchecked}</dd>` +
    `<dt>${esc(en.history.count.fixToday)}</dt><dd>${summary.counts.fixToday}</dd>` +
    `</dl>`;
  const rows = summary.days
    .map((day) => {
      const result =
        day.verdict === "unchecked"
          ? day.date === view.today
            ? en.status.not_yet_inspected
            : en.status.missed
          : verdictWord(day.verdict);
      return `<tr><td>${esc(day.date)}</td><td>${esc(result)}</td></tr>`;
    })
    .join("");
  const table =
    `<table class="history"><thead><tr><th scope="col">${esc(en.history.columns.day)}</th>` +
    `<th scope="col">${esc(en.history.columns.result)}</th></tr></thead><tbody>${rows}</tbody></table>`;
  return (
    head +
    `<p class="step">${esc(fillAll(en.history.range, { from: view.from, to: view.to }))}</p>` +
    counts +
    table +
    `<p class="hint">${esc(en.history.note)}</p>`
  );
}
