const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_MINUTE = 60 * 1000;
/** JST is UTC+9, so JST 03:00 is 18:00 UTC of the previous day. */
const RESET_OFFSET_MS = 18 * 60 * 60 * 1000;
/** A session is idle-expired after 30 minutes without a request (instructions.md 11.3). */
const IDLE_LIMIT_MS = 30 * MS_PER_MINUTE;
/** A session expires 12 hours after it was issued (instructions.md 11.3). */
const LIFETIME_LIMIT_MS = 12 * 60 * MS_PER_MINUTE;

/** Whether a session is within its idle and lifetime limits at the given time. */
export function isWithinLimits(createdAtMs: number, lastSeenAtMs: number, nowMs: number): boolean {
  return nowMs - lastSeenAtMs <= IDLE_LIMIT_MS && nowMs - createdAtMs <= LIFETIME_LIMIT_MS;
}

/** The most recent JST 03:00 at or before the given instant (instructions.md 11.3). */
export function mostRecentResetMs(nowMs: number): number {
  return Math.floor((nowMs - RESET_OFFSET_MS) / MS_PER_DAY) * MS_PER_DAY + RESET_OFFSET_MS;
}

/** A session is current when it was created at or after the most recent reset. */
export function isSessionCurrent(createdAtMs: number, nowMs: number): boolean {
  return createdAtMs >= mostRecentResetMs(nowMs);
}
