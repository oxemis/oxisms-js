/**
 * Reading the JSON answers of the API.
 *
 * - field names are compared without case ("CountryIso" and "CountryISO" are the same field);
 * - unknown fields are ignored (the API may add new ones);
 * - every reader accepts anything the API may send (null, a number as a string, "12,5"...) and
 *   falls back to a default value: building an object never fails.
 *
 * @internal
 */

/** A JSON object whose fields are read without case. */
export class Fields {
  readonly #values: Map<string, unknown>;

  constructor(raw: unknown) {
    this.#values = new Map();
    if (isObject(raw)) {
      for (const [key, value] of Object.entries(raw)) {
        this.#values.set(key.toLowerCase(), value);
      }
    }
  }

  /** Value of the first of these fields present (names compared without case), or undefined. */
  get(...names: string[]): unknown {
    for (const name of names) {
      const key = name.toLowerCase();
      if (this.#values.has(key)) {
        return this.#values.get(key);
      }
    }
    return undefined;
  }

  has(name: string): boolean {
    return this.#values.has(name.toLowerCase());
  }
}

/** True for a plain JSON object (not an array, not null). */
export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isScalar(value: unknown): value is string | number | boolean {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

export function toNullableStr(value: unknown): string | null {
  return isScalar(value) ? String(value) : null;
}

export function toStr(value: unknown, fallback = ""): string {
  return toNullableStr(value) ?? fallback;
}

export function toNullableNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const text = value.trim().replace(",", ".");
    if (text !== "" && /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(text)) {
      return Number(text);
    }
  }
  if (typeof value === "boolean") {
    return value ? 1 : 0;
  }
  return null;
}

export function toNumber(value: unknown, fallback = 0): number {
  return toNullableNumber(value) ?? fallback;
}

export function toNullableInt(value: unknown): number | null {
  const number = toNullableNumber(value);
  return number === null ? null : Math.trunc(number);
}

export function toInt(value: unknown, fallback = 0): number {
  return toNullableInt(value) ?? fallback;
}

export function toNullableBool(value: unknown): boolean | null {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "number") {
    return value !== 0;
  }
  if (typeof value === "string") {
    const text = value.trim().toLowerCase();
    if (["1", "true", "yes", "on"].includes(text)) {
      return true;
    }
    if (["0", "false", "no", "off", ""].includes(text)) {
      return false;
    }
  }
  return null;
}

export function toBool(value: unknown, fallback = false): boolean {
  return toNullableBool(value) ?? fallback;
}

/** A list of strings (non scalar items are ignored); anything else gives an empty list. */
export function toStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(isScalar).map(String) : [];
}

/** A JSON list; anything else gives an empty list. */
export function toList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** A JSON object kept as received (a copy), or null. */
export function toRecord(value: unknown): Record<string, unknown> | null {
  return isObject(value) ? { ...value } : null;
}

/** Objects of a JSON list mapped with `build`; other items are ignored, anything else gives an empty list. */
export function mapList<T>(value: unknown, build: (raw: Record<string, unknown>) => T): T[] {
  return toList(value).filter(isObject).map(build);
}

/**
 * Phone numbers given as a list or as a string separated by ";", trimmed, empty ones removed.
 */
export function phoneNumberList(phoneNumbers: string | readonly string[]): string[] {
  const list: readonly unknown[] = typeof phoneNumbers === "string" ? phoneNumbers.split(";") : phoneNumbers;
  return list.filter(isScalar).map((n) => String(n).trim()).filter((n) => n !== "");
}

/** A criterion given to a method: trimmed, null when empty. */
export function nonEmpty(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const text = value.trim();
  return text === "" ? null : text;
}
