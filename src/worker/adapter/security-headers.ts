import { createMiddleware } from "hono/factory";
import type { AdapterEnv } from "./types";

/**
 * Sets the headers that every response carries, including the 404 and error responses. The
 * headers are set after the route has run, so that they are added to whatever response it made.
 * nosniff keeps browsers from reading a response as another type; HSTS asks for HTTPS only; no
 * referrer keeps the page address out of requests to other sites.
 */
export const securityHeaders = createMiddleware<AdapterEnv>(async (context, next) => {
  await next();
  context.header("X-Content-Type-Options", "nosniff");
  context.header("Strict-Transport-Security", "max-age=31536000");
  context.header("Referrer-Policy", "no-referrer");
});
