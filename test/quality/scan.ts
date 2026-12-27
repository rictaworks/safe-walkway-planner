import { readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import ts from "typescript";

/** One place where a rule of the project is broken. */
export interface Finding {
  readonly file: string;
  readonly line: number;
  readonly rule: "dialog" | "emoji" | "sink" | "text-node" | "attribute" | "response";
  readonly text: string;
}

/** Native dialogs are banned in the code (CLAUDE.md). */
const DIALOG = /\b(alert|confirm|prompt)\s*\(/g;

/** Emoji and the variation selector that turns a symbol into an emoji. */
const EMOJI = /\p{Extended_Pictographic}|\u{FE0F}/gu;

/** Text between two tags, such as the words in "<h1>Demo home</h1>". */
const TEXT_NODE = />([^<>]*)</g;

/** Attributes that a person reads or hears. */
const VISIBLE_ATTRIBUTE = /\b(?:aria-label|title|placeholder|alt)="([^"]*)"/g;

/** Calls whose arguments leave the program: a response body, or a page. */
const RESPONSE_CALL = /(\.json|\.html|\bhtmlPage|\bpageShell)$/;

/** Two words of letters in a row: a sentence rather than a class name or a code. */
const TWO_WORDS = /[A-Za-z]{2,} [A-Za-z]{2,}/;

/** Stands in for a value that is put into a template, so the text around it stays whole. */
const PLACEHOLDER = "\u0001";

/** The files of a directory, recursively, with one of the extensions. */
export function sourceFiles(dir: string, extensions: readonly string[]): string[] {
  const names = readdirSync(dir, { recursive: true }) as string[];
  return names.map((name) => join(dir, name)).filter((file) => extensions.includes(extname(file)));
}

/** The line of a position in a text, counted from 1. */
function lineOf(text: string, position: number): number {
  return text.slice(0, position).split("\n").length;
}

/** Every match of a pattern in a text, as findings of one rule. */
function matchesOf(file: string, text: string, rule: Finding["rule"], pattern: RegExp): Finding[] {
  return [...text.matchAll(pattern)].map((match) => ({
    file,
    line: lineOf(text, match.index ?? 0),
    rule,
    text: match[0].trim().slice(0, 80),
  }));
}

/** Calls to the native dialogs. */
export function dialogFindings(file: string, text: string): Finding[] {
  return matchesOf(file, text, "dialog", DIALOG);
}

/** Emoji in a text of code or of a static file. */
export function emojiFindings(file: string, text: string): Finding[] {
  return matchesOf(file, text, "emoji", EMOJI);
}

/**
 * Text that a person reads, written in the code instead of the text file: text between tags, a
 * visible attribute, and a sentence passed to a response or to HTML. Markup without words is allowed.
 */
export function hardcodedFindings(file: string, text: string): Finding[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
  const findings: Finding[] = [];

  const check = (value: string, position: number, response: boolean): void => {
    const line = lineOf(text, position);
    for (const match of value.matchAll(TEXT_NODE)) {
      if (/[A-Za-z]/.test(match[1] ?? "")) {
        findings.push({ file, line, rule: "text-node", text: match[1]?.trim() ?? "" });
      }
    }
    for (const match of value.matchAll(VISIBLE_ATTRIBUTE)) {
      if (/[A-Za-z]/.test(match[1] ?? "")) {
        findings.push({ file, line, rule: "attribute", text: match[1] ?? "" });
      }
    }
    if (response && !/[<>="]/.test(value) && TWO_WORDS.test(value)) {
      findings.push({ file, line, rule: "response", text: value.trim().slice(0, 80) });
    }
  };

  const visit = (node: ts.Node, inResponse: boolean): void => {
    const response = inResponse || (ts.isCallExpression(node) && RESPONSE_CALL.test(node.expression.getText(source)));
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      check(node.text, node.getStart(source), response);
    } else if (ts.isTemplateExpression(node)) {
      const joined = node.head.text + node.templateSpans.map((span) => PLACEHOLDER + span.literal.text).join("");
      check(joined, node.getStart(source), response);
    }
    ts.forEachChild(node, (child) => visit(child, response));
  };

  visit(source, false);
  return findings;
}

/** Writes of HTML text into a page: the sinks of cross-site scripting in browser code. */
const HTML_SINK = /\binsertAdjacentHTML\s*\(|\b(inner|outer)HTML\s*=(?!=)|\bdocument\.write(ln)?\s*\(/g;

/** HTML written as text into the page by the browser code (SAST sinks). */
export function sinkFindings(file: string, text: string): Finding[] {
  return matchesOf(file, text, "sink", HTML_SINK);
}

/** The dotted paths of the leaves of a text tree, such as "home.start". */
export function leafPaths(tree: unknown, prefix = ""): string[] {
  if (typeof tree !== "object" || tree === null) {
    return [prefix];
  }
  return Object.entries(tree).flatMap(([key, value]) => leafPaths(value, prefix === "" ? key : `${prefix}.${key}`));
}

/**
 * The keys whose last name does not appear in the code. A key read with a computed name, such as
 * errors[code], counts as used when its name is written in the code somewhere.
 */
export function unusedKeys(keys: readonly string[], code: string): string[] {
  return keys.filter((key) => {
    const leaf = key.slice(key.lastIndexOf(".") + 1).replace(/[^A-Za-z0-9_]/g, "\\$&");
    return !new RegExp(`\\b${leaf}\\b`).test(code);
  });
}

/** The text of a file. */
export function readText(file: string): string {
  return readFileSync(file, "utf8");
}
