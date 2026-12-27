import { describe, expect, it } from "vitest";
import { isSessionCurrent, mostRecentResetMs } from "../../src/worker/session-window";

describe("mostRecentResetMs (instructions.md 11.3)", () => {
  it("is the JST 03:00 of the same JST day when the request is after it", () => {
    // 2026-12-27 19:00 JST
    expect(mostRecentResetMs(Date.parse("2026-12-27T10:00:00Z"))).toBe(Date.parse("2026-12-26T18:00:00Z"));
  });

  it("is the previous day's JST 03:00 when the request is before today's 03:00 JST", () => {
    // 2026-12-28 02:59 JST: the most recent 03:00 JST is 2026-12-27 03:00 JST
    expect(mostRecentResetMs(Date.parse("2026-12-27T17:59:00Z"))).toBe(Date.parse("2026-12-26T18:00:00Z"));
  });

  it("is the instant itself when the request is exactly at 03:00 JST", () => {
    // 2026-12-28 03:00 JST
    expect(mostRecentResetMs(Date.parse("2026-12-27T18:00:00Z"))).toBe(Date.parse("2026-12-27T18:00:00Z"));
  });
});

describe("isSessionCurrent (instructions.md 11.3)", () => {
  const reset = Date.parse("2026-12-26T18:00:00Z");
  const now = Date.parse("2026-12-27T10:00:00Z");

  it("accepts a session created at or after the most recent reset", () => {
    expect(isSessionCurrent(reset, now)).toBe(true);
    expect(isSessionCurrent(reset + 1, now)).toBe(true);
  });

  it("rejects a session created one millisecond before the most recent reset", () => {
    expect(isSessionCurrent(reset - 1, now)).toBe(false);
  });
});
