import { Hono } from "hono";
import { fail } from "./adapter/errors";
import { attachSession, guardStateChanging, requireActive } from "./adapter/session";
import { redirectPlainHttp } from "./adapter/https-redirect";
import { securityHeaders } from "./adapter/security-headers";
import { attachSiteConfig } from "./adapter/site-config";
import { traceRequests } from "./adapter/trace";
import type { AdapterEnv, AppOptions } from "./adapter/types";
import { sessionRoute } from "./routes/session";
import { endSessionRoute } from "./routes/session-end";
import { completeSiteRoute, putOccupanciesRoute, putSettingsRoute, putSiteRoute, startSiteRoute } from "./routes/site";
import {
  approvePlanRoute,
  createPlanRoute,
  evaluatePlanRoute,
  returnPlanRoute,
  revisePlanRoute,
  saveDraftRoute,
  submitPlanRoute,
} from "./routes/plans";
import { recordFixRoute, recordInspectionRoute, summaryRoute } from "./routes/inspections";
import { noticeRoute } from "./routes/notice";
import {
  historyPageRoute,
  inspectPageRoute,
  planEvaluatePageRoute,
  planOccupancyPageRoute,
  planSitePageRoute,
  reviewPageRoute,
} from "./routes/pages";
import {
  aboutPageRoute,
  homePageRoute,
  legalPageRoute,
  manualPageRoute,
  noticePageRoute,
  overviewPageRoute,
  settingsPageRoute,
} from "./routes/pages";

/**
 * Builds the HTTP application. The adapter middleware (trace, session, CSRF, and honeypot) runs
 * for every request, in this order. Routes are added here as the adapter grows.
 * Kept as a factory so that tests can create a fresh app with a fixed clock.
 */
export function createApp(options: AppOptions = {}): Hono<AdapterEnv> {
  const now = options.now ?? ((): number => Date.now());
  const app = new Hono<AdapterEnv>();

  app.use("*", traceRequests);
  app.use("*", redirectPlainHttp);
  app.use("*", securityHeaders);
  app.get("/health", (context) => context.json({ status: "ok" }));
  app.use("*", attachSiteConfig);

  app.use("/api/*", attachSession(now));
  app.use("/api/*", guardStateChanging);
  app.get("/api/session", sessionRoute(now));
  app.use("/plan/*", attachSession(now));
  app.get("/plan/site", planSitePageRoute());
  app.get("/plan/occupancy", planOccupancyPageRoute());
  app.get("/plan/evaluate", planEvaluatePageRoute());
  app.use("/review", attachSession(now));
  app.get("/review", reviewPageRoute());
  app.use("/inspect", attachSession(now));
  app.use("/inspect/*", attachSession(now));
  app.get("/inspect", inspectPageRoute(now));
  app.get("/inspect/history", historyPageRoute(now));
  app.use("/", attachSession(now));
  app.get("/", homePageRoute());
  app.use("/n/*", attachSession(now));
  app.get("/n/:markerId", noticePageRoute(now));
  app.use("/settings", attachSession(now));
  app.get("/settings", settingsPageRoute());
  app.get("/about", aboutPageRoute());
  app.get("/legal", legalPageRoute());
  app.get("/lp", overviewPageRoute());
  app.get("/manual", manualPageRoute());

  // Every other API route needs an active session. The routes below run after this guard.
  app.use("/api/*", requireActive);
  app.put("/api/site", putSiteRoute());
  app.put("/api/site/occupancies", putOccupanciesRoute());
  app.put("/api/settings", putSettingsRoute(now));
  app.post("/api/site/start", startSiteRoute());
  app.post("/api/site/complete", completeSiteRoute());
  app.post("/api/plan/evaluate", evaluatePlanRoute());
  app.post("/api/plans", createPlanRoute());
  app.put("/api/plans/:planId", saveDraftRoute());
  app.post("/api/plans/:planId/submit", submitPlanRoute(now));
  app.post("/api/plans/:planId/approve", approvePlanRoute(now));
  app.post("/api/plans/:planId/return", returnPlanRoute());
  app.post("/api/plans/:planId/revise", revisePlanRoute());
  app.post("/api/inspections", recordInspectionRoute(now));
  app.post("/api/inspections/:inspectionId/fixes", recordFixRoute(now));
  app.get("/api/inspections/summary", summaryRoute(now));
  app.get("/api/notice/:markerId", noticeRoute(now));
  app.post("/api/session/end", endSessionRoute());

  app.notFound((context) => fail(context, 404, "NOT_FOUND"));
  // The error itself is not logged: its message could hold data from the request. The trace
  // middleware logs the request with the error code.
  app.onError((_error, context) => fail(context, 500, "INTERNAL_ERROR"));

  return app;
}
