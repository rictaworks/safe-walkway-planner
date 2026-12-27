/**
 * Log lines of the adapter. The types have no field for a session id or a cookie value, so a
 * line cannot carry one (instructions.md 11.3). Only the trace ID, the route, and the result kind
 * are written.
 */
export type LogEntry =
  | {
      readonly event: "request";
      readonly traceId: string;
      readonly route: string;
      readonly status: number;
      readonly result: string;
    }
  | {
      readonly event: "core";
      readonly traceId: string;
      readonly functionName: string;
      readonly phase: "enter";
    }
  | {
      readonly event: "core";
      readonly traceId: string;
      readonly functionName: string;
      readonly phase: "exit";
      readonly resultKind: string;
    };

export function writeLog(entry: LogEntry): void {
  console.log(JSON.stringify(entry));
}
