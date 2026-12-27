import { describe, expect, it } from "vitest";
import { summarizeInspections, type InspectionEntry } from "../../src/core/summary";

const period = { from: "2026-12-20", to: "2026-12-28" };

describe("summarizeInspections (instructions.md 6.20)", () => {
  it("lists the working days newest first, and marks days with no inspection as unchecked", () => {
    const result = summarizeInspections(["2026-12-20", "2026-12-21", "2026-12-22"], [], period);
    expect(result.days).toEqual([
      { date: "2026-12-22", verdict: "unchecked" },
      { date: "2026-12-21", verdict: "unchecked" },
      { date: "2026-12-20", verdict: "unchecked" },
    ]);
  });

  it("uses the last inspection recorded on a day", () => {
    const inspections: InspectionEntry[] = [
      { date: "2026-12-21", verdict: "stop" },
      { date: "2026-12-21", verdict: "ok" },
    ];
    const result = summarizeInspections(["2026-12-21"], inspections, period);
    expect(result.days).toEqual([{ date: "2026-12-21", verdict: "ok" }]);
  });

  it("counts the stop, unchecked, and fix-today days", () => {
    const inspections: InspectionEntry[] = [
      { date: "2026-12-20", verdict: "stop" },
      { date: "2026-12-21", verdict: "fix_today" },
      { date: "2026-12-23", verdict: "ok" },
    ];
    const result = summarizeInspections(
      ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"],
      inspections,
      period,
    );
    expect(result.counts).toEqual({ stop: 1, unchecked: 1, fixToday: 1 });
  });

  it("leaves out working days outside the period, and inspections for them", () => {
    const inspections: InspectionEntry[] = [{ date: "2026-12-19", verdict: "stop" }];
    const result = summarizeInspections(
      ["2026-12-19", "2026-12-20", "2026-12-29"],
      inspections,
      period,
    );
    expect(result.days).toEqual([{ date: "2026-12-20", verdict: "unchecked" }]);
    expect(result.counts).toEqual({ stop: 0, unchecked: 1, fixToday: 0 });
  });
});
