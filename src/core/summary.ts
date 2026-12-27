import type { InspectionVerdict } from "./inspection";
import type { DatePeriod } from "./types";

export interface InspectionEntry {
  /** The operational day, "YYYY-MM-DD" in JST. */
  readonly date: string;
  readonly verdict: InspectionVerdict;
}

export interface DaySummary {
  readonly date: string;
  /** unchecked: the working day has no inspection (6.20 step 2). */
  readonly verdict: InspectionVerdict | "unchecked";
}

export interface InspectionSummary {
  /** Working days in the period, newest first. */
  readonly days: readonly DaySummary[];
  readonly counts: {
    readonly stop: number;
    readonly unchecked: number;
    readonly fixToday: number;
  };
}

/**
 * Lists the working days of the period, newest first, with the last inspection of each day
 * (instructions.md 6.20). Days with no inspection are unchecked. Dates are compared as text,
 * which orders "YYYY-MM-DD" correctly.
 */
export function summarizeInspections(
  workingDays: readonly string[],
  inspections: readonly InspectionEntry[],
  period: DatePeriod,
): InspectionSummary {
  const dates = [...new Set(workingDays)]
    .filter((date) => date >= period.from && date <= period.to)
    .sort()
    .reverse();

  const days = dates.map((date) => ({ date, verdict: lastVerdictOf(inspections, date) }));
  return {
    days,
    counts: {
      stop: days.filter((day) => day.verdict === "stop").length,
      unchecked: days.filter((day) => day.verdict === "unchecked").length,
      fixToday: days.filter((day) => day.verdict === "fix_today").length,
    },
  };
}

/** The verdict of the last inspection recorded on the date, or unchecked when there is none. */
function lastVerdictOf(
  inspections: readonly InspectionEntry[],
  date: string,
): InspectionVerdict | "unchecked" {
  let verdict: InspectionVerdict | "unchecked" = "unchecked";
  for (const entry of inspections) {
    if (entry.date === date) {
      verdict = entry.verdict;
    }
  }
  return verdict;
}
