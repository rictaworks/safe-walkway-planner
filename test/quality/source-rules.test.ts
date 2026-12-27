import { readFileSync } from "node:fs";
import { join } from "node:path";
import { URL, fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import en from "../../src/i18n/en.json";
import { dialogFindings, emojiFindings, hardcodedFindings, leafPaths, sinkFindings, sourceFiles, unusedKeys } from "./scan";
import { UNUSED_TEXT_ALLOWED } from "./unused-text";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

describe("banned dialogs (CLAUDE.md: no native alert, confirm or prompt)", () => {
  it("finds a call to each banned dialog", () => {
    expect(dialogFindings("a.ts", 'alert("Saved");')).toHaveLength(1);
    expect(dialogFindings("a.ts", "if (confirm('Sure?')) {}")).toHaveLength(1);
    expect(dialogFindings("a.ts", 'const v = window.prompt("Name");')).toHaveLength(1);
  });

  it("does not flag names that only contain the word", () => {
    expect(dialogFindings("a.ts", "const confirmed = true; confirmPlan(plan);")).toEqual([]);
  });

  it("has no call to a banned dialog in src/", () => {
    expect(scanSrc((file, text) => dialogFindings(file, text))).toEqual([]);
  });
});

describe("emoji (CLAUDE.md: no emoji in src/ or src/web/static/)", () => {
  it("finds an emoji in code and in static files", () => {
    expect(emojiFindings("a.ts", "const label = '\u{1F642} Done';")).toHaveLength(1);
    expect(emojiFindings("app.css", "/* \u2705 */")).toHaveLength(1);
  });

  it("does not flag plain punctuation or arrows", () => {
    expect(emojiFindings("a.ts", "const s = 'Start \u2192 Finish \u2014 done';")).toEqual([]);
  });

  it("has no emoji in src/", () => {
    expect(scanSrc((file, text) => emojiFindings(file, text))).toEqual([]);
  });
});

describe("HTML sinks in browser code (no text written as HTML into the page)", () => {
  it("finds each sink", () => {
    expect(sinkFindings("a.js", "container.insertAdjacentHTML('beforeend', html);")).toHaveLength(1);
    expect(sinkFindings("a.js", "node.innerHTML = html;")).toHaveLength(1);
    expect(sinkFindings("a.js", "node.outerHTML = html;")).toHaveLength(1);
    expect(sinkFindings("a.js", "document.write(html);")).toHaveLength(1);
  });

  it("does not flag a read of innerHTML or a comparison", () => {
    expect(sinkFindings("a.js", "const html = template.innerHTML; if (node.innerHTML == html) {}")).toEqual([]);
  });

  it("has no HTML sink in src/web/static", () => {
    const findings = sourceFiles(join(ROOT, "src/web/static"), [".js"]).flatMap((file) => sinkFindings(file, readText(file)));
    expect(findings).toEqual([]);
  });
});

describe("hard-coded user-facing strings (outside src/i18n)", () => {
  it("finds text between HTML tags written in the code", () => {
    expect(hardcodedFindings("a.ts", "const html = '<h1>Demo home</h1>';")).toHaveLength(1);
    expect(hardcodedFindings("a.ts", "const html = `<p>${esc(en.home.title)} Demo</p>`;")).toHaveLength(1);
  });

  it("finds a user-visible attribute written in the code", () => {
    expect(hardcodedFindings("a.ts", "const h = '<input aria-label=\"Close the menu\">';")).toHaveLength(1);
  });

  it("finds a sentence passed to a response or to HTML", () => {
    expect(hardcodedFindings("a.ts", 'return context.json({ message: "Something went wrong here" });')).toHaveLength(1);
  });

  it("accepts text read from the text file and markup without words", () => {
    expect(hardcodedFindings("a.ts", "const h = `<p class=\"primary big\">${esc(en.home.start)}</p>`;")).toEqual([]);
    expect(hardcodedFindings("a.ts", "return context.json({ status: 'ok' }, 200, { 'cache-control': 'no-store' });")).toEqual([]);
  });

  it("has no hard-coded user-facing string in src/web or src/worker", () => {
    const findings = [
      ...sourceFiles(join(ROOT, "src/web"), [".ts"]),
      ...sourceFiles(join(ROOT, "src/worker"), [".ts"]),
    ].flatMap((file) => hardcodedFindings(file, readText(file)));
    expect(findings).toEqual([]);
  });
});

describe("unused text (every key of en.json is read by the code)", () => {
  it("lists the leaf paths of a tree", () => {
    expect(leafPaths({ a: { b: "x", c: { d: "y" } } })).toEqual(["a.b", "a.c.d"]);
  });

  it("finds a key whose name is not in the code", () => {
    expect(unusedKeys(["a.used", "a.unused"], "const t = en.a.used;")).toEqual(["a.unused"]);
  });

  it("has no unused key in en.json outside the reviewed list", () => {
    const unused = unusedKeys(leafPaths(en), readSrcCode());
    expect(unused.filter((key) => !Object.hasOwn(UNUSED_TEXT_ALLOWED, key))).toEqual([]);
  });

  it("keeps the reviewed list to keys that are still unused", () => {
    const unused = unusedKeys(leafPaths(en), readSrcCode());
    expect(Object.keys(UNUSED_TEXT_ALLOWED).filter((key) => !unused.includes(key))).toEqual([]);
  });
});

/** Runs a rule over every .ts file in src/ except src/i18n, and returns the findings. */
function scanSrc(rule: (file: string, text: string) => readonly unknown[]): unknown[] {
  return sourceFiles(join(ROOT, "src"), [".ts", ".js", ".css", ".json"])
    .filter((file) => !file.includes("/src/i18n/") || !file.endsWith(".ts"))
    .flatMap((file) => rule(file, readText(file)));
}

/** The code of src/ outside src/i18n, joined: the text the unused-key check searches. */
function readSrcCode(): string {
  return sourceFiles(join(ROOT, "src"), [".ts", ".js"])
    .filter((file) => !file.includes("/src/i18n/"))
    .map((file) => readText(file))
    .join("\n");
}

function readText(file: string): string {
  return readFileSync(file, "utf8");
}
