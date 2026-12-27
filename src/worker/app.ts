import { Hono } from "hono";

/**
 * Builds the HTTP application. Routes are added here as the adapter grows.
 * Kept as a factory so that tests can create a fresh app for each case.
 */
export function createApp(): Hono {
  const app = new Hono();

  app.get("/health", (context) => context.json({ status: "ok" }));

  return app;
}
