/**
 * Reads of request bodies. A body is checked field by field, and the result is either the
 * checked values or the dotted path of the first wrong field (such as "segment.length"). The
 * checked values are typed by the caller after this check.
 */

export interface ParsedOk<T> {
  readonly ok: true;
  readonly value: T;
}

export interface ParsedWrong {
  readonly ok: false;
  readonly field: string;
}

export type Parsed<T> = ParsedOk<T> | ParsedWrong;

/** The kinds of field that readFields checks. */
export type FieldKind =
  | "number"
  | "nullable_number"
  | "boolean"
  | "string"
  | "nullable_string"
  | "array"
  | "record"
  | "nullable_record";

export function ok<T>(value: T): ParsedOk<T> {
  return { ok: true, value };
}

export function wrong(field: string): ParsedWrong {
  return { ok: false, field };
}

export function joinPath(path: string, key: string): string {
  return path === "" ? key : `${path}.${key}`;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function matches(kind: FieldKind, value: unknown): boolean {
  switch (kind) {
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "nullable_number":
      return value === null || (typeof value === "number" && Number.isFinite(value));
    case "boolean":
      return typeof value === "boolean";
    case "string":
      return typeof value === "string";
    case "nullable_string":
      return value === null || typeof value === "string";
    case "array":
      return Array.isArray(value);
    case "record":
      return isRecord(value);
    case "nullable_record":
      return value === null || isRecord(value);
  }
}

/**
 * Checks the fields of an object against their kinds, and returns only those fields. The first
 * field that is missing or of the wrong kind is reported by its path.
 */
export function readFields(
  source: unknown,
  path: string,
  spec: Readonly<Record<string, FieldKind>>,
): Parsed<Record<string, unknown>> {
  if (!isRecord(source)) {
    return wrong(path === "" ? "body" : path);
  }
  const out: Record<string, unknown> = {};
  for (const [key, kind] of Object.entries(spec)) {
    const value = source[key];
    if (!matches(kind, value)) {
      return wrong(joinPath(path, key));
    }
    out[key] = value;
  }
  return ok(out);
}

/** Whether the value is one of the allowed words. */
export function oneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

/** A date written as YYYY-MM-DD in the calendar sense (no time zone). */
export function isDateText(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1));
  return date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month && date.getUTCDate() === day;
}

/** Reads an array of records with the same field spec. Each item is checked and reported by its index. */
export function readItems(
  source: unknown,
  path: string,
  spec: Readonly<Record<string, FieldKind>>,
): Parsed<Record<string, unknown>[]> {
  if (!Array.isArray(source)) {
    return wrong(path === "" ? "body" : path);
  }
  const items: Record<string, unknown>[] = [];
  for (let index = 0; index < source.length; index += 1) {
    const item = readFields(source[index], `${path}[${index}]`, spec);
    if (!item.ok) {
      return item;
    }
    items.push(item.value);
  }
  return ok(items);
}
