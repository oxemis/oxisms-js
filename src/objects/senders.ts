import { Fields, isObject, toNullableStr, toStr, toStringList } from "../internal/convert.ts";

/**
 * Your custom senders, by status, as returned by GET /senders (https://api.oxisms.com/doc/#/senders).
 */
export class Senders {
  /** Senders validated by our team: they can be used with Message.setSender(). */
  readonly validated: string[];
  /** Senders waiting for the validation of our team: they can't be used yet. */
  readonly pending: string[];
  /** Senders refused by our team (contact the support to know why). */
  readonly blocked: string[];

  constructor(raw: unknown = {}) {
    const f = new Fields(raw);
    this.validated = toStringList(f.get("OK"));
    this.pending = toStringList(f.get("PENDING"));
    this.blocked = toStringList(f.get("BLOCKED"));
  }

  /** True if this sender is validated and can be used (names compared without case). */
  isValidated(sender: string): boolean {
    const wanted = sender.toLowerCase();
    return this.validated.some((validated) => validated.toLowerCase() === wanted);
  }
}

/** An item refused by an addition or a removal (see {@link ListUpdateResult.errors}). */
export interface ListUpdateError {
  /** The refused item: a phone number or a sender. */
  readonly item: string;
  /** Why it was refused, when the API says it (e.g. "Invalid sender: must be alphanumeric..."), or null. */
  readonly reason: string | null;
}

/**
 * Result of an addition or a removal ({"OK": [...], "ERRORS": ...}): senders (/senders),
 * unsubscribe list (/blacklist) and bounce list (/bouncelist).
 *
 * The API answers "200 OK" even when some items were refused: check `success` or `errors`.
 */
export class ListUpdateResult {
  /** Items (phone numbers or senders) that were added or removed. */
  readonly ok: string[];
  /** Items that were refused, with the reason when the API gives one. */
  readonly errors: ListUpdateError[];
  /** True if every item was accepted (no error). */
  readonly success: boolean;

  constructor(raw: unknown = {}) {
    const f = new Fields(raw);
    this.ok = toStringList(f.get("OK"));
    this.errors = readErrors(f.get("ERRORS"));
    this.success = this.errors.length === 0;
  }
}

/**
 * ERRORS comes in two forms: a list (refused numbers of /blacklist and /bouncelist) or an object
 * indexed by the refused item, whose value is the reason (/senders).
 */
function readErrors(value: unknown): ListUpdateError[] {
  const text = (item: unknown): string | null =>
    toNullableStr(item) ?? (item === null || item === undefined ? null : JSON.stringify(item));
  if (Array.isArray(value)) {
    return value.map((item): ListUpdateError => {
      if (isObject(item)) {
        const f = new Fields(item);
        const name = toNullableStr(f.get("PhoneNumber", "Sender", "Item", "Value"));
        const reason = toNullableStr(f.get("Reason", "Error", "Message"));
        return { item: name ?? JSON.stringify(item), reason };
      }
      return { item: toStr(item, JSON.stringify(item) ?? ""), reason: null };
    });
  }
  if (isObject(value)) {
    return Object.entries(value).map(([item, reason]): ListUpdateError => ({ item, reason: text(reason) }));
  }
  return [];
}
