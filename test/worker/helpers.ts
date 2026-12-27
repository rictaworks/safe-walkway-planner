import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

/** A local D1 database from Miniflare (the real D1 implementation, not a fake). */
export interface TestDatabase {
  readonly db: D1Database;
  readonly dispose: () => Promise<void>;
}

const MIGRATIONS_DIR = fileURLToPath(new URL("../../migrations", import.meta.url));

/** The migration files in the order of their names (0001, 0002, ...). */
export function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => `${MIGRATIONS_DIR}/${name}`);
}

export async function openEmptyDatabase(): Promise<TestDatabase> {
  const miniflare = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: "export default { fetch() { return new Response('ok'); } }",
      d1Databases: { DB: "test-database" },
    }),
  );
  const db = await miniflare.getD1Database("DB");
  return { db, dispose: () => miniflare.dispose() };
}

/**
 * Splits a migration file into single statements. D1's exec() reads one statement per line, so
 * a multi-line CREATE TABLE cannot be passed to it whole. The migration file has no semicolon
 * inside a comment or a string, so splitting on semicolons is safe for it.
 */
export function splitStatements(sql: string): string[] {
  return sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .split(";")
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
}

/** Applies every migration file to the database, in order, as a migration run would. */
export async function applyMigrations(db: D1Database): Promise<void> {
  for (const file of migrationFiles()) {
    const sql = readFileSync(file, "utf8");
    await db.batch(splitStatements(sql).map((statement) => db.prepare(statement)));
  }
}

/** Runs the test with a fresh migrated database, and disposes of it afterwards. */
export async function withDatabase(run: (db: D1Database) => Promise<void>): Promise<void> {
  const database = await openEmptyDatabase();
  try {
    await applyMigrations(database.db);
    await run(database.db);
  } finally {
    await database.dispose();
  }
}

/** The number of rows in a table. The table names are fixed by the tests, not by input. */
export async function countRows(db: D1Database, table: string): Promise<number> {
  const row = await db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>();
  return row?.n ?? 0;
}
