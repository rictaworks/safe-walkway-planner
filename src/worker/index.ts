import { createApp } from "./app";
import type { Env } from "./env";
import { runDailyReset } from "./storage/reset";

const app = createApp();

export default {
  fetch: (request: Request, env: Env, context: ExecutionContext): Response | Promise<Response> =>
    app.fetch(request, env, context),
  /** Cron Trigger at UTC 18:00, which is JST 03:00 (instructions.md 9.2 and 14.3). */
  scheduled: async (_controller: ScheduledController, env: Env): Promise<void> => {
    await runDailyReset(env.DB);
  },
} satisfies ExportedHandler<Env>;
