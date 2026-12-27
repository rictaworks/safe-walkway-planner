/**
 * Tables in the order that they can be deleted: a table comes after every table that refers to
 * it, so no foreign key ever points at a deleted row (instructions.md 14.3).
 */
const DELETE_ORDER: readonly string[] = [
  "fix",
  "inspection_result",
  "inspection",
  "plan_measure",
  "sign",
  "check_item",
  "plan",
  "marker",
  "shelf_tier",
  "occupancy",
  "detour_condition",
  "overhead",
  "segment",
  "settings",
  "site",
  "session",
];

/**
 * The daily reset at JST 03:00 (instructions.md 11.3 and 14.3): deletes every row of every
 * session-owned table, and every session, in one batch. The sample site is a static file and
 * is not touched.
 */
export async function runDailyReset(db: D1Database): Promise<void> {
  await db.batch(DELETE_ORDER.map((table) => db.prepare(`DELETE FROM ${table}`)));
}

/**
 * Deletes everything that one session owns, and the session itself (instructions.md 10.2, end of
 * the demo). The same order as the daily reset is used, so no foreign key points at a deleted row.
 */
export async function deleteRowsOfSession(db: D1Database, sessionId: string): Promise<void> {
  await db.batch(
    DELETE_ORDER.map((table) =>
      table === "session"
        ? db.prepare("DELETE FROM session WHERE id = ?").bind(sessionId)
        : db.prepare(`DELETE FROM ${table} WHERE owner_session_id = ?`).bind(sessionId),
    ),
  );
}
