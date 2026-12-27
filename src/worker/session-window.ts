const MS_PER_DAY = 24 * 60 * 60 * 1000;
/** JST is UTC+9, so JST 03:00 is 18:00 UTC of the previous day. */
const RESET_OFFSET_MS = 18 * 60 * 60 * 1000;

/** The most recent JST 03:00 at or before the given instant (instructions.md 11.3). */
export function mostRecentResetMs(nowMs: number): number {
  return Math.floor((nowMs - RESET_OFFSET_MS) / MS_PER_DAY) * MS_PER_DAY + RESET_OFFSET_MS;
}

/** A session is current when it was created at or after the most recent reset. */
export function isSessionCurrent(createdAtMs: number, nowMs: number): boolean {
  return createdAtMs >= mostRecentResetMs(nowMs);
}
