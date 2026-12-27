import type { InspectionVerdict } from "./inspection";
import type { SiteState } from "./transitions";

/** The notice that shows the state of the day (instructions.md 6.18 and 16.3). */
export type DailyStatus = "not_started" | "completed" | "not_yet_inspected" | "missed" | InspectionVerdict;

export interface DailyStatusRequest {
  /** The operational day, "YYYY-MM-DD" in JST. The day runs from 03:00 JST to the next 03:00. */
  readonly date: string;
  /** The verdict of the last inspection recorded on that day, or null when there is none. */
  readonly verdict: InspectionVerdict | null;
  /** The current time as an ISO 8601 instant, such as "2026-12-27T10:00:00Z". */
  readonly now: string;
  /** The inspection deadline in JST as "HH:MM" (criteria inspectionDeadlineJst), or null when not set. */
  readonly deadline: string | null;
  readonly siteState: SiteState;
}

export type DailyStatusResult =
  | { readonly status: "ok"; readonly notice: DailyStatus }
  | { readonly status: "error"; readonly code: "SETTING_MISSING" | "INVALID_TIME" };

/** The operational day starts at 03:00 JST, the same time as the daily reset. */
const DAY_START_MINUTES = 180;
const MINUTES_PER_DAY = 1440;
const MS_PER_MINUTE = 60000;
const SIX_HOURS_MS = 6 * 60 * MS_PER_MINUTE;
const DEADLINE_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * The operational day of an instant (instructions.md 6.18 step 1). A time before 03:00 JST still
 * belongs to the previous date. Returns null when the instant cannot be read.
 */
export function operationalDateOf(now: string): string | null {
  const ms = Date.parse(now);
  if (Number.isNaN(ms)) {
    return null;
  }
  // JST is UTC + 9 hours, and the day starts 3 hours into it, so UTC + 6 hours gives the date.
  return new Date(ms + SIX_HOURS_MS).toISOString().slice(0, 10);
}

/**
 * The notice of the day (instructions.md 6.18). The deadline is compared in code, from the
 * start of the operational day, so a deadline before 03:00 JST falls on the next calendar date.
 */
export function dailyStatus(request: DailyStatusRequest): DailyStatusResult {
  const nowMs = Date.parse(request.now);
  if (Number.isNaN(nowMs)) {
    return { status: "error", code: "INVALID_TIME" };
  }
  if (request.siteState === "completed") {
    return { status: "ok", notice: "completed" };
  }
  if (request.siteState !== "working") {
    return { status: "ok", notice: "not_started" };
  }
  if (request.verdict !== null) {
    return { status: "ok", notice: request.verdict };
  }

  const dayStart = Date.parse(`${request.date}T03:00:00+09:00`);
  if (Number.isNaN(dayStart)) {
    return { status: "error", code: "INVALID_TIME" };
  }
  const offset = deadlineOffsetMinutes(request.deadline);
  if (offset === null) {
    return { status: "error", code: "SETTING_MISSING" };
  }
  const deadlineMs = dayStart + offset * MS_PER_MINUTE;
  return { status: "ok", notice: nowMs < deadlineMs ? "not_yet_inspected" : "missed" };
}

/** Minutes from 03:00 JST to the deadline, or null when the deadline is missing or malformed. */
function deadlineOffsetMinutes(deadline: string | null): number | null {
  const match = deadline === null ? null : DEADLINE_PATTERN.exec(deadline);
  if (match === null) {
    return null;
  }
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return (minutes - DAY_START_MINUTES + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}
