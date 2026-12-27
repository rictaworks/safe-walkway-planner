import { Hono } from "hono";
import { fail } from "./adapter/errors";
import { attachSession, guardStateChanging } from "./adapter/session";
import { traceRequests } from "./adapter/trace";
import type { AdapterEnv, AppOptions } from "./adapter/types";
import { sessionRoute } from "./routes/session";

/**
 * Builds the HTTP application. The adapter middleware (trace, session, CSRF, and honeypot) runs
 * for every request, in this order. Routes are added here as the adapter grows.
 * Kept as a factory so that tests can create a fresh app with a fixed clock.
 */
export function createApp(options: AppOptions = {}): Hono<AdapterEnv> {
  const now = options.now ?? ((): number => Date.now());
  const app = new Hono<AdapterEnv>();

  app.use("*", traceRequests);
  app.get("/health", (context) => context.json({ status: "ok" }));

  app.use("/api/*", attachSession(now));
  app.use("/api/*", guardStateChanging);
  app.get("/api/session", sessionRoute(now));

  app.notFound((context) => fail(context, 404, "NOT_FOUND"));
  // The error itself is not logged: its message could hold data from the request. The trace
  // middleware logs the request with the error code.
  app.onError((_error, context) => fail(context, 500, "INTERNAL_ERROR"));

  return app;
}
