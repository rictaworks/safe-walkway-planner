import type { Plan } from "./plan";
import type { RouteName } from "./routes";
import type { DailyStatus } from "./status";
import type { DatePeriod } from "./types";

/** The end of the segment where a guidance notice stands (instructions.md 6.19 step 1). */
export type NoticeEnd = "start" | "finish";

export type GuidanceKind =
  | "walk_straight"
  | "walkway_away_from_building"
  | "curb_cut_to_temporary_walkway"
  | "return_to_sidewalk"
  | "cross_ahead"
  | "return_across"
  | "follow_staff"
  | "status"
  | "period_from"
  | "period_to";

/**
 * One part of the guidance, as a kind and a value (6.19 step 5). The value is a number, a date,
 * a status, or null. The wording is set by the screen, not here.
 */
export interface GuidancePart {
  readonly kind: GuidanceKind;
  readonly value: string | number | null;
}

interface DetourDistances {
  readonly startCrossing: number;
  readonly endCrossing: number;
}

/**
 * The guidance parts of a notice (instructions.md 6.19). A stop shows the detour when route D
 * passes, and otherwise only the instruction to follow staff. Otherwise the parts follow the
 * chosen route. The status and the construction period are added last.
 */
export function pedestrianGuidance(
  plan: Plan,
  notice: DailyStatus,
  noticeEnd: NoticeEnd,
  period: DatePeriod | null,
): GuidancePart[] {
  const detour = passingDetour(plan);
  const routeParts: GuidancePart[] =
    notice === "stop"
      ? detour === null
        ? [{ kind: "follow_staff", value: null }]
        : crossingParts(detour, noticeEnd)
      : chosenRouteParts(plan.selectedRoute, detour, noticeEnd);

  return [
    ...routeParts,
    { kind: "status", value: notice },
    ...periodParts(period),
  ];
}

/** The detour distances when route D passes, or null when it does not. */
function passingDetour(plan: Plan): DetourDistances | null {
  const detour = plan.input.detour;
  const passed = plan.evaluations.some(
    (evaluation) => evaluation.route === "D" && evaluation.verdict === "pass",
  );
  if (!passed || detour === null) {
    return null;
  }
  return { startCrossing: detour.startCrossing, endCrossing: detour.endCrossing };
}

function chosenRouteParts(
  route: RouteName,
  detour: DetourDistances | null,
  noticeEnd: NoticeEnd,
): GuidancePart[] {
  switch (route) {
    case "A":
      return [
        { kind: "walk_straight", value: null },
        { kind: "walkway_away_from_building", value: null },
      ];
    case "B":
      return [
        { kind: "curb_cut_to_temporary_walkway", value: null },
        { kind: "return_to_sidewalk", value: null },
      ];
    case "D":
      return detour === null ? [] : crossingParts(detour, noticeEnd);
  }
}

/**
 * Crossing parts in the order a pedestrian reads them from the notice. The crossing nearest
 * the notice comes first, so a notice at the finish end reverses the order (6.19 step 3).
 */
function crossingParts(detour: DetourDistances, noticeEnd: NoticeEnd): GuidancePart[] {
  const near = noticeEnd === "start" ? detour.startCrossing : detour.endCrossing;
  const far = noticeEnd === "start" ? detour.endCrossing : detour.startCrossing;
  return [
    { kind: "cross_ahead", value: near },
    { kind: "return_across", value: far },
  ];
}

function periodParts(period: DatePeriod | null): GuidancePart[] {
  if (period === null) {
    return [];
  }
  return [
    { kind: "period_from", value: period.from },
    { kind: "period_to", value: period.to },
  ];
}
