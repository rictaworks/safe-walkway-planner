import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { URL, fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import en from "../../src/i18n/en.json";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** The top-level namespaces: one per screen, plus the codes and the diagram labels. */
const NAMESPACES = [
  "common",
  "status",
  "home",
  "about",
  "site",
  "occupancy",
  "evaluate",
  "review",
  "inspect",
  "history",
  "notice",
  "guidance",
  "settings",
  "errors",
  "defects",
  "routeFail",
  "diagram",
];

type Tree = { readonly [key: string]: unknown };

const root: Tree = en;

function leaves(tree: Tree, prefix = ""): [string, unknown][] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix === "" ? key : `${prefix}.${key}`;
    if (typeof value === "object" && value !== null) {
      return leaves(value as Tree, path);
    }
    return [[path, value]];
  });
}

/** The value at a dotted path, or undefined when the path does not exist. */
function at(path: string): unknown {
  return path.split(".").reduce<unknown>((node, part) => {
    if (typeof node === "object" && node !== null) {
      return (node as Tree)[part];
    }
    return undefined;
  }, root);
}

function hasKey(path: string): boolean {
  return typeof at(path) === "string";
}

function source(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

/** The members of a string union type, read from the source so that the list cannot drift. */
function unionMembers(file: string, typeName: string): string[] {
  const match = new RegExp(`export type ${typeName}\\s*=([\\s\\S]*?);`).exec(source(file));
  if (match === null || match[1] === undefined) {
    throw new Error(`${typeName} was not found in ${file}`);
  }
  const members = [...match[1].matchAll(/"([^"]+)"/g)].map((item) => item[1] ?? "");
  if (members.length === 0) {
    throw new Error(`${typeName} in ${file} has no members`);
  }
  return members;
}

function expectAllKeys(namespace: string, members: readonly string[]): void {
  const missing = members.filter((member) => !hasKey(`${namespace}.${member}`));
  expect(missing, `missing ${namespace} keys`).toEqual([]);
}

function sourceFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".ts"))
    .map((name) => join(dir, name));
}

describe("src/i18n/en.json (structure and wording)", () => {
  it("has a non-empty string at every leaf", () => {
    const bad = leaves(root).filter(([, value]) => typeof value !== "string" || value.trim() === "");
    expect(bad.map(([path]) => path)).toEqual([]);
  });

  it("has a namespace for every screen and every code group", () => {
    const missing = NAMESPACES.filter((name) => typeof root[name] !== "object");
    expect(missing).toEqual([]);
  });

  it("has no emoji, no exclamation mark, and no product, brand or model names", () => {
    const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}]/u;
    const brands = ["VELIORA", "Claude", "Gemini", "GPT", "OpenAI", "Google"];
    const bad = leaves(root)
      .map(([path, value]) => ({ path, value: String(value) }))
      .filter(({ value }) => emoji.test(value) || value.includes("!") || brands.some((name) => value.includes(name)));
    expect(bad.map(({ path }) => path)).toEqual([]);
  });

  it("keeps each value within 200 characters and placeholders as plain names", () => {
    const bad = leaves(root)
      .map(([path, value]) => ({ path, value: String(value) }))
      .filter(({ value }) => value.length > 200 || value.replace(/\{[A-Za-z]+\}/g, "").match(/[{}]/) !== null);
    expect(bad.map(({ path }) => path)).toEqual([]);
  });

  it("states the required notice sentence exactly", () => {
    expect(at("common.staffNotice")).toBe("Follow the instructions of the on-site staff.");
  });

  it("uses the five daily status words of the notice and the history", () => {
    expect(at("status.ok")).toBe("Passable");
    expect(at("status.fix_today")).toBe("Fix today");
    expect(at("status.stop")).toBe("Closed");
    expect(at("status.missed")).toBe("Not inspected");
    expect(at("status.completed")).toBe("Works finished");
  });
});

describe("src/i18n/en.json (every code of the Domain Core and the adapter has a text)", () => {
  it("has a text for every adapter error code", () => {
    expectAllKeys("errors", unionMembers("src/worker/adapter/errors.ts", "ErrorCode"));
  });

  it("has a text for every defect code", () => {
    expectAllKeys("defects", unionMembers("src/core/types.ts", "DefectCode"));
  });

  it("has a text for every route failure code", () => {
    expectAllKeys("routeFail", unionMembers("src/core/routes.ts", "RouteFailCode"));
  });

  it("has a label for every measure kind", () => {
    expectAllKeys("evaluate.measure", unionMembers("src/core/routes.ts", "MeasureKind"));
  });

  it("has a label for every occupancy kind", () => {
    expectAllKeys("occupancy.kind", unionMembers("src/core/types.ts", "OccupancyKind"));
  });

  it("has a label for every sign content", () => {
    expectAllKeys("evaluate.signs.content", unionMembers("src/core/types.ts", "SignContent"));
  });

  it("has a label for every crossing kind", () => {
    expectAllKeys("site.crossing", unionMembers("src/core/types.ts", "CrossingKind"));
  });

  it("has an item for every checklist key", () => {
    expectAllKeys("inspect.items", unionMembers("src/core/checklist.ts", "ChecklistKey"));
  });

  it("has a text for every inspection action and plan difference", () => {
    expectAllKeys("inspect.action", unionMembers("src/core/inspection.ts", "InspectionAction"));
    expectAllKeys("inspect.planDifference", unionMembers("src/core/inspection.ts", "PlanDifference"));
  });

  it("has a step text for every guidance kind that carries text", () => {
    // status, period_from and period_to carry a notice value or a date, not a sentence of their own.
    const textual = unionMembers("src/core/guidance.ts", "GuidanceKind").filter(
      (kind) => !["status", "period_from", "period_to"].includes(kind),
    );
    expectAllKeys("guidance", textual);
  });

  it("has a text for every daily status and the verdicts behind it", () => {
    expectAllKeys("status", ["not_started", "completed", "not_yet_inspected", "missed", "ok", "fix_today", "stop"]);
  });

  it("has a label for every criterion of the settings page", () => {
    expectAllKeys("settings.items", [
      "minWidthNoAccessibility",
      "minWidthDefault",
      "minWidthBusy",
      "minHeadroom",
      "protectionHorizontal",
      "protectionAngle",
      "worksHeightOneTier",
      "worksHeightTwoTiers",
      "largestGapBelowLowest",
      "vehicleWidth",
      "crossingDistance",
      "signDistance",
      "widthTolerance",
      "deadline",
    ]);
  });
});

describe("references from src/ to src/i18n/en.json", () => {
  it("refers only to message keys that exist", () => {
    const literal = new RegExp(`"((?:${NAMESPACES.join("|")})\\.[A-Za-z0-9_.]+)"`, "g");
    const missing: string[] = [];
    const files = sourceFiles("src");
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      for (const match of source(file).matchAll(literal)) {
        const key = match[1] ?? "";
        if (!hasKey(key)) {
          missing.push(`${file}: ${key}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
