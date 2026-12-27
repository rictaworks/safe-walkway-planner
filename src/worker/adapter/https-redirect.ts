import { createMiddleware } from "hono/factory";
import type { AdapterEnv } from "./types";

/**
 * Sends a request that reached the edge over plain HTTP to the same address over HTTPS (308 keeps
 * the method). Cloudflare adds the cf-visitor header with the scheme the client used. A request
 * without that header, such as a local test, is not redirected.
 */
export const redirectPlainHttp = createMiddleware<AdapterEnv>(async (context, next) => {
  const visitor = context.req.header("cf-visitor") ?? "";
  if (/"scheme"\s*:\s*"http"/.test(visitor)) {
    const location = new URL(context.req.url);
    location.protocol = "https:";
    return context.redirect(location.toString(), 308);
  }
  await next();
});
