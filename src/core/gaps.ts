import { LENGTH_TOLERANCE_M } from "./tolerance";
import type { Occupancy, Segment } from "./types";

/** A free band across the sidewalk: [ya, yb] with width yb - ya (m). */
export interface Gap {
  readonly ya: number;
  readonly yb: number;
  readonly width: number;
}

/** The free bands of one sub-interval [s1, s2] of the segment. */
export interface SubIntervalGaps {
  readonly index: number;
  readonly s1: number;
  readonly s2: number;
  readonly gaps: readonly Gap[];
}

interface Span {
  readonly start: number;
  readonly end: number;
}

/**
 * Splits the segment at every occupancy boundary and lists the free bands of each part
 * (instructions.md 6.3). Sub-intervals without a gap stay in the result as empty lists.
 * Expects input that has passed validateSegmentInput.
 */
export function computeSidewalkGaps(
  segment: Segment,
  occupancies: readonly Occupancy[],
): SubIntervalGaps[] {
  const bounds = segmentBoundaries(segment.length, occupancies);
  const subIntervals: SubIntervalGaps[] = [];
  for (let index = 0; index + 1 < bounds.length; index += 1) {
    const s1 = bounds[index] ?? 0;
    const s2 = bounds[index + 1] ?? segment.length;
    const covering = occupancies.filter(
      (item) => item.s1 <= s1 + LENGTH_TOLERANCE_M && item.s2 >= s2 - LENGTH_TOLERANCE_M,
    );
    subIntervals.push({ index, s1, s2, gaps: freeBands(covering, segment.sidewalkWidth) });
  }
  return subIntervals;
}

/** Sorted, de-duplicated boundaries of the sub-intervals, always starting at 0 and ending at the length. */
function segmentBoundaries(length: number, occupancies: readonly Occupancy[]): number[] {
  const candidates = [0, length, ...occupancies.flatMap((item) => [item.s1, item.s2])]
    .filter((value) => Number.isFinite(value) && value >= -LENGTH_TOLERANCE_M && value <= length + LENGTH_TOLERANCE_M)
    .map((value) => Math.min(length, Math.max(0, value)))
    .sort((a, b) => a - b);

  const kept: number[] = [];
  for (const value of candidates) {
    const last = kept[kept.length - 1];
    if (last === undefined || value - last > LENGTH_TOLERANCE_M) {
      kept.push(value);
    }
  }
  if (kept.length >= 2) {
    kept[0] = 0;
    kept[kept.length - 1] = length;
  }
  return kept;
}

/** The part of the sidewalk, from the building line (0) to the curb, that no covering occupancy uses. */
function freeBands(covering: readonly Occupancy[], sidewalkWidth: number): Gap[] {
  const spans: Span[] = covering
    .map((item) => ({ start: Math.max(0, item.y1), end: Math.min(sidewalkWidth, item.y2) }))
    .filter((span) => span.end - span.start > LENGTH_TOLERANCE_M)
    .sort((a, b) => a.start - b.start);

  const merged: { start: number; end: number }[] = [];
  for (const span of spans) {
    const last = merged[merged.length - 1];
    if (last !== undefined && span.start <= last.end + LENGTH_TOLERANCE_M) {
      last.end = Math.max(last.end, span.end);
    } else {
      merged.push({ start: span.start, end: span.end });
    }
  }

  const gaps: Gap[] = [];
  let cursor = 0;
  for (const span of merged) {
    appendGap(gaps, cursor, span.start);
    cursor = Math.max(cursor, span.end);
  }
  appendGap(gaps, cursor, sidewalkWidth);
  return gaps;
}

function appendGap(gaps: Gap[], ya: number, yb: number): void {
  const width = yb - ya;
  if (width > LENGTH_TOLERANCE_M) {
    gaps.push({ ya, yb, width });
  }
}
