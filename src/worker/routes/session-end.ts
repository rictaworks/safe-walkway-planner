import type { Context } from "hono";
import { sessionClearCookie } from "../adapter/cookie";
import type { AdapterEnv } from "../adapter/types";
import { deleteRowsOfSession } from "../storage/reset";
import { ownerIdOf } from "./context";

/** POST /api/session/end: deletes every row of the session and clears its cookie (instructions.md 10.2). */
export function endSessionRoute() {
  return async (context: Context<AdapterEnv>): Promise<Response> => {
    const owner = ownerIdOf(context);
    await deleteRowsOfSession(context.env.DB, owner);
    context.header("Set-Cookie", sessionClearCookie());
    return context.json({ ended: true });
  };
}
