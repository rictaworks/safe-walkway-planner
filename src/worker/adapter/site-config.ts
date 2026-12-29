import { createMiddleware } from "hono/factory";
import { siteConfigOf } from "../site-config";
import type { AdapterEnv } from "./types";

/**
 * Reads the deploy-specific values from the environment for every request after the health check.
 * A value of the wrong form stops the request with an error code: nothing is replaced by a default.
 */
export const attachSiteConfig = createMiddleware<AdapterEnv>(async (context, next) => {
  const result = siteConfigOf(context.env);
  if (!result.ok) {
    return context.json({ error: result.code }, 500);
  }
  context.set("siteConfig", result.value);
  await next();
});
