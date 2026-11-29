import { invalidArgument } from "../error.ts";

/**
 * Dates exchanged with the API.
 *
 * - The API sends instants in RFC 3339 (with their offset) and calendar days as "YYYY-MM-DD"
 *   (days of Paris time). An instant without offset is read in Paris time, like the API does.
 * - The library sends instants in RFC 3339 with the offset of Paris ("2026-12-01T10:00:00+01:00"),
 *   the form the API has always received.
 *
 * Only Intl (standard in Node, Deno, Bun and the edge runtimes) is used for the time zone.
 *
 * @internal
 */

/** Time zone of the API (calendar days, instants without offset). */
export const API_TIMEZONE = "Europe/Paris";

/** A date given to the library: a Date, or a string sent as is (e.g. "2026-11-01T00:00:00+01:00"). */
export type DateInput = Date | string;

interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

let parisFormat: Intl.DateTimeFormat | undefined;

function parisWallClock(date: Date): WallClock {
  parisFormat ??= new Intl.DateTimeFormat("en-US", {
    timeZone: API_TIMEZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts: Record<string, number> = {};
  for (const part of parisFormat.formatToParts(date)) {
    if (part.type !== "literal") {
      parts[part.type] = Number(part.value);
    }
  }
  return {
    year: parts["year"] ?? 1970,
    month: parts["month"] ?? 1,
    day: parts["day"] ?? 1,
    // Certains moteurs rendent « 24 » pour minuit malgré hourCycle h23
    hour: (parts["hour"] ?? 0) % 24,
    minute: parts["minute"] ?? 0,
    second: parts["second"] ?? 0,
  };
}

/** Offset of Paris time at this instant, in minutes (60 in winter, 120 in summer). */
function parisOffsetMinutes(date: Date): number {
  const w = parisWallClock(date);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  const seconds = Math.floor(date.getTime() / 1000) * 1000;
  return Math.round((asUtc - seconds) / 60000);
}

const pad = (n: number, size = 2): string => String(Math.abs(n)).padStart(size, "0");

/** "YYYY-MM-DD" of this instant in Paris time. */
export function parisDay(date: Date): string {
  const w = parisWallClock(date);
  return `${pad(w.year, 4)}-${pad(w.month)}-${pad(w.day)}`;
}

/** RFC 3339 in Paris time, e.g. "2026-12-01T10:00:00+01:00" (no milliseconds). */
export function formatParis(date: Date): string {
  const w = parisWallClock(date);
  const offset = parisOffsetMinutes(date);
  const sign = offset < 0 ? "-" : "+";
  return `${pad(w.year, 4)}-${pad(w.month)}-${pad(w.day)}T${pad(w.hour)}:${pad(w.minute)}:${pad(w.second)}`
    + `${sign}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
}

/** Instant of a wall-clock time in Paris (DST handled). */
function fromParisWallClock(year: number, month: number, day: number, hour: number, minute: number, second: number, ms: number): Date {
  const asUtc = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  // Deux passes : le décalage dépend de l'instant cherché (changements d'heure)
  let result = asUtc - parisOffsetMinutes(new Date(asUtc)) * 60000;
  result = asUtc - parisOffsetMinutes(new Date(result)) * 60000;
  return new Date(result);
}

/**
 * Value of a date given to a method, as sent to the API, or null.
 *
 * @throws {OxiSmsError} Code 666 (INVALID_ARGUMENT) for an invalid Date.
 */
export function formatDateInput(value: DateInput | null | undefined, name: string): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw invalidArgument(`Invalid date for ${name}.`);
    }
    return formatParis(value);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }
  throw invalidArgument(`${name} must be a Date or a string.`);
}

const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?)?$/;

/** An instant sent by the API (RFC 3339), or null if empty or unreadable. Without offset: Paris time. */
export function parseInstant(value: unknown): Date | null {
  if (typeof value !== "string") {
    return null;
  }
  const text = value.trim();
  if (text === "" || text.startsWith("0000-00-00")) {
    return null;
  }
  const local = LOCAL_DATE_TIME.exec(text);
  if (local) {
    const [, y, mo, d, h, mi, s, frac] = local;
    return fromParisWallClock(
      Number(y), Number(mo), Number(d), Number(h ?? 0), Number(mi ?? 0), Number(s ?? 0),
      frac ? Number(frac.slice(0, 3).padEnd(3, "0")) : 0,
    );
  }
  const date = new Date(text.replace(" ", "T"));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** A calendar day sent by the API, as "YYYY-MM-DD" (a full date is converted to its day in Paris), or null. */
export function parseDay(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const text = value.trim();
  if (text === "" || text.startsWith("0000-00-00")) {
    return null;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return text;
  }
  const instant = parseInstant(text);
  return instant === null ? null : parisDay(instant);
}
