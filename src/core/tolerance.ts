/** Comparison tolerance for lengths, in metres (instructions.md section 6). */
export const LENGTH_TOLERANCE_M = 0.001;

/** True when value is at least bound, allowing for the tolerance. */
export function atLeast(value: number, bound: number): boolean {
  return value >= bound - LENGTH_TOLERANCE_M;
}

/** True when value is at most bound, allowing for the tolerance. */
export function atMost(value: number, bound: number): boolean {
  return value <= bound + LENGTH_TOLERANCE_M;
}

/** True when value is less than bound by more than the tolerance. */
export function isBelow(value: number, bound: number): boolean {
  return value < bound - LENGTH_TOLERANCE_M;
}

/** True when value is greater than bound by more than the tolerance. */
export function isAbove(value: number, bound: number): boolean {
  return value > bound + LENGTH_TOLERANCE_M;
}
