import { createMiddleware } from "hono/factory";
import { writeLog } from "./log";
import { newTraceId } from "./ids";
import type { AdapterEnv } from "./types";

/**
 * Gives each request its own trace ID, sets it as the X-Trace-Id response header, and logs the
 * request with the route, the status, and the result kind when it ends (instructions.md 7).
 * The route is the method and the path. A session id is never in a path, because it is only
 * sent in the cookie.
 */
export const traceRequests = createMiddleware<AdapterEnv>(async (context, next) => {
  const traceId = newTraceId();
  context.set("traceId", traceId);
  context.set("failure", null);
  context.header("X-Trace-Id", traceId);
  await next();
  writeLog({
    event: "request",
    traceId,
    route: `${context.req.method} ${context.req.path}`,
    status: context.res.status,
    result: context.get("failure") ?? "ok",
  });
});
