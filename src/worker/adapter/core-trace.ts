import { writeLog } from "./log";

/**
 * Calls a Domain Core function and logs its entry and exit with the trace ID, the function name,
 * and the result kind (instructions.md 7). The wrapper sits in the adapter, so the Domain Core
 * functions stay pure. The result kind is "ok" or "planned" etc. for a status, or "error:CODE"
 * for an error result, and "value" for a result without a status.
 */
export function traceCore<T>(traceId: string, functionName: string, call: () => T): T {
  writeLog({ event: "core", traceId, functionName, phase: "enter" });
  const result = call();
  writeLog({
    event: "core",
    traceId,
    functionName,
    phase: "exit",
    resultKind: resultKindOf(result),
  });
  return result;
}

function resultKindOf(result: unknown): string {
  if (typeof result !== "object" || result === null || !("status" in result)) {
    return "value";
  }
  const status = result.status;
  if (status === "error" && "code" in result && typeof result.code === "string") {
    return `error:${result.code}`;
  }
  return typeof status === "string" ? status : "value";
}
