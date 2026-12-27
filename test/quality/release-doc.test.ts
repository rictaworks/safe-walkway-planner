import { readFileSync } from "node:fs";
import { join } from "node:path";
import { URL, fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const doc = readFileSync(join(ROOT, "DOCS/RELEASE.md"), "utf8");

describe("release procedure (DOCS/RELEASE.md)", () => {
  it("gives the commands for the database, migrations, deploy and the tag", () => {
    expect(doc).toContain("npx wrangler d1 create safe-walkway-planner");
    expect(doc).toContain("npx wrangler d1 migrations apply DB --remote");
    expect(doc).toContain("npx wrangler deploy");
    expect(doc).toContain("git push origin");
  });

  it("gives no command that deletes files or folders", () => {
    const deleting = [/\brm\b/, /\brmdir\b/, /\bunlink\b/, /--delete\b/, /\bgit clean\b/, /-delete\b/];
    const found = deleting.filter((pattern) => pattern.test(doc));
    expect(found).toEqual([]);
  });

  it("names the secret files that must never be committed", () => {
    expect(doc).toContain("config/master.key");
    expect(doc).toContain("CLOUDFLARE_API_TOKEN");
  });

  it("tells the reader not to write real company, facility or person names", () => {
    expect(doc).toContain("Do not write a real company, facility or person name.");
  });

  it("states that the SAST gate scans the repository root", () => {
    expect(doc).toContain("repository root");
  });
});
