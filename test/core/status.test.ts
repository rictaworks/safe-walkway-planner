import { describe, expect, it } from "vitest";
import { dailyStatus, operationalDateOf, type DailyStatusRequest } from "../../src/core/status";

/** A working site on 2026-12-27 with the 08:00 deadline and no inspection yet. */
function requestAt(now: string, overrides: Partial<DailyStatusRequest> = {}): DailyStatusRequest {
  return {
    date: "2026-12-27",
    verdict: null,
    now,
    deadline: "08:00",
    siteState: "working",
    ...overrides,
  };
}

describe("operationalDateOf (instructions.md 6.18 step 1)", () => {
  it("keeps 02:59 JST in the previous date, because the day starts at 03:00 JST", () => {
    // 2026-12-27T17:59Z is 02:59 JST on 2026-12-28.
    expect(operationalDateOf("2026-12-27T17:59:00Z")).toBe("2026-12-27");
  });

  it("starts the next date at 03:00 JST", () => {
    // 2026-12-27T18:00Z is 03:00 JST on 2026-12-28.
    expect(operationalDateOf("2026-12-27T18:00:00Z")).toBe("2026-12-28");
  });

  it("returns null for a time that cannot be read", () => {
    expect(operationalDateOf("not a time")).toBeNull();
  });
});

describe("dailyStatus (instructions.md 6.18)", () => {
  it("reports that the work has not started while the site is planning or ready", () => {
    for (const siteState of ["planning", "ready"] as const) {
      expect(dailyStatus(requestAt("2026-12-26T23:00:00Z", { siteState }))).toEqual({
        status: "ok",
        notice: "not_started",
      });
    }
  });

  it("reports that the work has ended when the site is completed", () => {
    expect(dailyStatus(requestAt("2026-12-26T23:00:00Z", { siteState: "completed" }))).toEqual({
      status: "ok",
      notice: "completed",
    });
  });

  it.each(["ok", "fix_today", "stop"] as const)(
    "returns the recorded verdict %s, whatever the time",
    (verdict) => {
      expect(dailyStatus(requestAt("2026-12-27T14:00:00Z", { verdict }))).toEqual({
        status: "ok",
        notice: verdict,
      });
    },
  );

  it("says the inspection is still to come before the deadline", () => {
    // 2026-12-26T22:59:59Z is 07:59:59 JST on 2026-12-27, one second before the 08:00 deadline.
    expect(dailyStatus(requestAt("2026-12-26T22:59:59Z"))).toEqual({
      status: "ok",
      notice: "not_yet_inspected",
    });
  });

  it("says the inspection was missed at the deadline and after", () => {
    // 2026-12-26T23:00:00Z is exactly 08:00 JST on 2026-12-27.
    expect(dailyStatus(requestAt("2026-12-26T23:00:00Z"))).toEqual({
      status: "ok",
      notice: "missed",
    });
  });

  it("counts the day from 03:00 JST, so an inspection after midnight still belongs to the same day", () => {
    // 2026-12-27T18:30Z is 03:30 JST on 2026-12-28. The day 2026-12-27 has passed its deadline.
    expect(dailyStatus(requestAt("2026-12-27T18:30:00Z"))).toEqual({
      status: "ok",
      notice: "missed",
    });
  });

  it("places a deadline before 03:00 JST in the next calendar day", () => {
    // A 02:00 deadline for the day 2026-12-27 is 02:00 JST on 2026-12-28, which is 17:00Z.
    const early = { deadline: "02:00" };
    expect(dailyStatus(requestAt("2026-12-27T16:59:00Z", early))).toEqual({
      status: "ok",
      notice: "not_yet_inspected",
    });
    expect(dailyStatus(requestAt("2026-12-27T17:00:00Z", early))).toEqual({
      status: "ok",
      notice: "missed",
    });
  });

  it("refuses to decide without a deadline, instead of guessing one", () => {
    expect(dailyStatus(requestAt("2026-12-26T22:00:00Z", { deadline: null }))).toEqual({
      status: "error",
      code: "SETTING_MISSING",
    });
  });

  it("refuses a time that cannot be read", () => {
    expect(dailyStatus(requestAt("not a time"))).toEqual({
      status: "error",
      code: "INVALID_TIME",
    });
  });
});
