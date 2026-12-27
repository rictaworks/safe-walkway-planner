import en from "../../i18n/en.json";
import type { GuidancePart, NoticeEnd } from "../../core/guidance";
import type { DailyStatus } from "../../core/status";
import type { SiteRegistration } from "../../core/types";
import { esc, fillAll, section, textOf } from "./planner";

/** What the notice page shows: the route, the day's status, and the works period (W-01 to W-04). */
export interface NoticeView {
  readonly notice: DailyStatus;
  readonly end: NoticeEnd;
  readonly parts: readonly GuidancePart[];
  readonly date: string;
  readonly period: SiteRegistration["period"];
}

const guidanceTable: Readonly<Record<string, string>> = en.guidance;
const statusTable: Readonly<Record<string, string>> = en.status;

/** The guidance kinds of the route on the sidewalk and the staff line (W-01). */
const ROUTE_KINDS: readonly string[] = [
  "walk_straight",
  "walkway_away_from_building",
  "curb_cut_to_temporary_walkway",
  "return_to_sidewalk",
];

/** The guidance kinds of the detour: where to cross and where to come back (W-02). */
const DETOUR_KINDS: readonly string[] = ["cross_ahead", "return_across"];

/** The text of one guidance part, with its value (a distance) in place of {distance}. */
function partText(part: GuidancePart): string {
  return fillAll(textOf(guidanceTable, part.kind), { distance: String(part.value ?? "") });
}

/** The detail under the status word: the day's check, in the words of the text file (W-03). */
function detailOf(notice: DailyStatus): string | null {
  switch (notice) {
    case "ok":
      return en.notice.checked.ok;
    case "fix_today":
      return en.notice.checked.fix_today;
    case "stop":
      return en.notice.checked.stop;
    case "missed":
      return en.notice.checked.missed;
    case "not_yet_inspected":
      return en.notice.checked.notYet;
    case "completed":
      return en.notice.checked.finished;
    case "not_started":
      return null;
  }
}

/**
 * The notice of one marker. It has no image and no form: the route is at the top in large text,
 * the status of the day follows, and the staff notice is always shown.
 */
export function renderNoticePage(view: NoticeView): string {
  const route = view.parts.filter((part) => ROUTE_KINDS.includes(part.kind)).map((part) => `<p class="banner-text">${esc(partText(part))}</p>`).join("");
  const banner =
    `<section class="route-banner" aria-labelledby="where-heading">` +
    `<h1 id="where-heading" class="banner-label">${esc(en.notice.whereToWalk)}</h1>` +
    `<p class="banner-place">${esc(view.end === "start" ? en.notice.youAre.start : en.notice.youAre.finish)}</p>` +
    route +
    `</section>`;
  const detourParts = view.parts.filter((part) => DETOUR_KINDS.includes(part.kind));
  const detour = detourParts.length === 0 ? "" : section(en.notice.detourHeading, detourParts.map((part) => `<p class="banner-text">${esc(partText(part))}</p>`).join(""));
  const detail = detailOf(view.notice);
  const today = section(
    fillAll(en.notice.today, { date: view.date }),
    `<p class="status-word">${esc(textOf(statusTable, view.notice))}</p>` + (detail === null ? "" : `<p>${esc(detail)}</p>`),
  );
  const staff = `<p class="staff-notice">${esc(en.common.staffNotice)}</p>`;
  const period = `<p class="period">${esc(fillAll(en.notice.period, { from: view.period.from, to: view.period.to }))}</p>`;
  return `<article class="notice-page">${banner}${detour}${today}${staff}${period}<p class="thanks">${esc(en.notice.thanks)}</p></article>`;
}
