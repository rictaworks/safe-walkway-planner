import { LENGTH_TOLERANCE_M } from "./tolerance";

/**
 * Sorted, de-duplicated boundaries that split the segment [0, length] into parts.
 * Positions within the tolerance of each other count as one boundary. The result starts at 0
 * and ends at length, so every part is between two boundaries.
 */
export function spanBoundaries(length: number, positions: readonly number[]): number[] {
  const candidates = [0, length, ...positions]
    .filter(
      (value) =>
        Number.isFinite(value) &&
        value >= -LENGTH_TOLERANCE_M &&
        value <= length + LENGTH_TOLERANCE_M,
    )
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
