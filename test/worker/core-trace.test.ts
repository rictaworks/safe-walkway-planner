import { describe, expect, it, vi } from "vitest";
import { traceCore } from "../../src/worker/adapter/core-trace";
import { dailyStatus } from "../../src/core/status";

interface CoreLog {
  readonly event: string;
  readonly traceId: string;
  readonly functionName: string;
  readonly phase: string;
  readonly resultKind?: string;
}

/** Captures the lines written with console.log while the function runs, and returns them. */
function captureCoreLogs(run: () => void): CoreLog[] {
  const lines: string[] = [];
  const spy = vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    lines.push(args.map((arg) => String(arg)).join(" "));
  });
  try {
    run();
  } finally {
    spy.mockRestore();
  }
  return lines
    .map((line) => JSON.parse(line) as CoreLog)
    .filter((entry) => entry.event === "core");
}

describe("traceCore (instructions.md 7 and CLAUDE.md)", () => {
  it("logs the entry and the exit of a Domain Core call with the trace ID, the name, and the result kind", () => {
    let result: unknown = undefined;
    const logs = captureCoreLogs(() => {
      result = traceCore("trace-1", "dailyStatus", () =>
        dailyStatus({
          date: "2026-12-27",
          verdict: null,
          now: "2026-12-26T22:00:00Z",
          deadline: "08:00",
          siteState: "working",
        }),
      );
    });

    expect(result).toEqual({ status: "ok", notice: "not_yet_inspected" });
    expect(logs).toEqual([
      { event: "core", traceId: "trace-1", functionName: "dailyStatus", phase: "enter" },
      {
        event: "core",
        traceId: "trace-1",
        functionName: "dailyStatus",
        phase: "exit",
        resultKind: "ok",
      },
    ]);
  });

  it("records an error result as the error code", () => {
    const logs = captureCoreLogs(() => {
      traceCore("trace-2", "dailyStatus", () =>
        dailyStatus({
          date: "2026-12-27",
          verdict: null,
          now: "2026-12-26T22:00:00Z",
          deadline: null,
          siteState: "working",
        }),
      );
    });

    const exit = logs.find((entry) => entry.phase === "exit");
    expect(exit?.resultKind).toBe("error:SETTING_MISSING");
  });
});
