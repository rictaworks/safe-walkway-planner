import { readFileSync } from "node:fs";
import { join } from "node:path";
import { URL, fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

function readRepo(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

describe("static analysis for HTML sinks", () => {
  it("has a rule that names every HTML sink", () => {
    const rule = readRepo(".semgrep/html-sinks.yml");
    expect(rule).toContain("no-html-string-sink");
    expect(rule).toContain("$NODE.insertAdjacentHTML(...)");
    expect(rule).toContain("$NODE.innerHTML = $VALUE");
    expect(rule).toContain("$NODE.outerHTML = $VALUE");
    expect(rule).toContain("document.write(...)");
  });

  it("runs the rule over the whole repository in CI with a pinned Semgrep", () => {
    const ci = readRepo(".github/workflows/ci.yml");
    expect(ci).toMatch(/semgrep==\d+\.\d+\.\d+/);
    expect(ci).toContain("scan --config .semgrep --metrics=off --error .");
  });

  it("pins the runner tool (uv) and the Python version the scan runs on", () => {
    const ci = readRepo(".github/workflows/ci.yml");
    expect(ci).toMatch(/uv==\d+\.\d+\.\d+/);
    expect(ci).toContain("--python 3.12");
  });

  it("does not exclude the test folders from the scan", () => {
    const ignored = readRepo(".semgrepignore")
      .split("\n")
      .filter((line) => line.trim() !== "" && !line.startsWith("#"));
    expect(ignored.some((line) => /^tests?\/?$/.test(line.trim()))).toBe(false);
  });
});
