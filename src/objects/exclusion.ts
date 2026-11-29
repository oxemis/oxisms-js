import { Fields, toInt, toNullableStr, toStr } from "../internal/convert.ts";
import { parseInstant } from "../internal/dates.ts";

/** How a number got into a list: see the SOURCE_* constants of {@link ExclusionEntry}. */
export type ExclusionSource = "sms" | "detected" | "manual";

/**
 * A phone number of your unsubscribe list (GET /blacklist) or of your bounce list (GET /bouncelist).
 */
export class ExclusionEntry {
  /** Unsubscribe list: the recipient answered STOP (or used the unsubscribe link) after one of your messages. */
  static readonly SOURCE_SMS: "sms" = "sms";
  /** Bounce list: detected automatically after failed deliveries. */
  static readonly SOURCE_DETECTED: "detected" = "detected";
  /** Both lists: added manually (in the application or with the API). */
  static readonly SOURCE_MANUAL: "manual" = "manual";

  /** Internal ID of the entry: give the highest one you know as `lastId` to get only the newer entries. */
  readonly id: number;
  /** Phone number, in international MSISDN format (e.g. "33601020304"). */
  readonly phoneNumber: string;
  /** When the number was added (only with details, null if not known yet). */
  readonly dateAdded: Date | null;
  /** How the number got there (only with details, null if not known yet): one of the SOURCE_* constants. */
  readonly source: ExclusionSource | (string & {}) | null;

  constructor(raw: unknown = {}) {
    const f = new Fields(raw);
    this.id = toInt(f.get("Id"));
    this.phoneNumber = toStr(f.get("PhoneNumber"));
    this.dateAdded = parseInstant(f.get("DateAdded"));
    this.source = toNullableStr(f.get("Source"));
  }
}

/**
 * Entries of your unsubscribe list or of your bounce list, with their details.
 * Iterable: `for (const entry of list) { ... }`.
 */
export class ExclusionList implements Iterable<ExclusionEntry> {
  /** The entries, in the order of the API. */
  readonly entries: ExclusionEntry[];
  /**
   * True when every entry carries its details (date added and source), false when some could not be
   * retrieved yet (their `dateAdded` and `source` are null: ask again later), null when the details
   * were not requested.
   */
  readonly detailsComplete: boolean | null;
  /** Highest ID of the list (to give as `lastId` next time), or null if the list is empty. */
  readonly lastId: number | null;

  constructor(entries: ExclusionEntry[] = [], detailsComplete: boolean | null = null) {
    this.entries = entries;
    this.detailsComplete = detailsComplete;
    this.lastId = entries.length > 0 ? Math.max(...entries.map((e) => e.id)) : null;
  }

  /** Number of entries. */
  get length(): number {
    return this.entries.length;
  }

  [Symbol.iterator](): Iterator<ExclusionEntry> {
    return this.entries[Symbol.iterator]();
  }
}
