import { invalidArgument } from "../error.ts";
import { formatDateInput, type DateInput } from "../internal/dates.ts";
import type { Query, Transport } from "../internal/transport.ts";
import { HistoryEntry, HistoryResult } from "../objects/history.ts";

/** Filter on the type of the sendings: see the TYPE_* constants of {@link HistoryAPI}. */
export type HistoryType = "all" | "campaign" | "api";

/** Filter on the tool the sendings were made with: see the SOURCE_* constants of {@link HistoryAPI}. */
export type HistorySource = "software" | "app" | "api";

/** Period of {@link HistoryAPI.getSending}. */
export interface HistoryPeriod {
  /** Minimum sending date. */
  start?: DateInput | null;
  /** Maximum sending date. */
  end?: DateInput | null;
}

/** Options of {@link HistoryAPI.getHistory}. */
export interface HistoryOptions extends HistoryPeriod {
  /** TYPE_ALL (default), TYPE_CAMPAIGN or TYPE_API. */
  type?: HistoryType | null;
  /** SOURCE_SOFTWARE, SOURCE_APP or SOURCE_API (default: all). */
  source?: HistorySource | null;
}

/**
 * The sendings made on your account (campaigns and API sendings). Reached with `client.historyAPI`.
 * API route: https://api.oxisms.com/doc/#/history
 */
export class HistoryAPI {
  /** Filter on the type: every sending (default). */
  static readonly TYPE_ALL: "all" = "all";
  /** Filter on the type: campaigns, sent from the OxiSMS software or from the OxiSMS web application. */
  static readonly TYPE_CAMPAIGN: "campaign" = "campaign";
  /** Filter on the type: what your own program sent through the API. */
  static readonly TYPE_API: "api" = "api";
  /** Filter on the tool: the OxiSMS software installed on a computer. */
  static readonly SOURCE_SOFTWARE: "software" = "software";
  /** Filter on the tool: the OxiSMS web application (sms.oxemis.com). */
  static readonly SOURCE_APP: "app" = "app";
  /** Filter on the tool: your own program calling the API. */
  static readonly SOURCE_API: "api" = "api";

  readonly #transport: Transport;

  /** @internal Use `client.historyAPI`. */
  constructor(transport: Transport) {
    this.#transport = transport;
  }

  /**
   * Sendings made over a period (GET /history).
   *
   * Dates: with no date, the last 7 days; with only one date, the other one is 7 days apart (never
   * after now). The start can't be more than 700 days ago (the API moves it if needed): the period
   * actually used is given by HistoryResult.startDate and endDate.
   *
   * @returns Empty if no sending was made over the period.
   * @throws {OxiSmsError} Code 666 (INVALID_ARGUMENT) if `type` or `source` is not one of the constants.
   */
  async getHistory(options: HistoryOptions = {}): Promise<HistoryResult> {
    return this.#history(query(options));
  }

  /**
   * One sending, searched in the sendings of a period (GET /history?sendingid=).
   *
   * The search is limited to the period (by default the last 7 days, see getHistory()): give the
   * dates when the sending is older.
   *
   * @returns Null if the sending is not found in the period.
   * @throws {OxiSmsError} Code 666 (INVALID_ARGUMENT) if the sending ID is empty (no request is sent).
   */
  async getSending(sendingId: string, period: HistoryPeriod = {}): Promise<HistoryEntry | null> {
    if (sendingId.trim() === "") {
      throw invalidArgument("A sending ID is required.");
    }
    const q = query(period);
    q["sendingid"] = sendingId.trim();
    return (await this.#history(q)).entries[0] ?? null;
  }

  async #history(q: Query): Promise<HistoryResult> {
    return new HistoryResult((await this.#transport.request("GET", "/history", q)).json());
  }
}

function query(options: HistoryOptions): Query {
  const type = options.type === null || options.type === undefined ? null : String(options.type).toLowerCase();
  const source = options.source === null || options.source === undefined ? null : String(options.source).toLowerCase();
  if (type !== null && !["all", "campaign", "api"].includes(type)) {
    throw invalidArgument(`Invalid type '${type}' (expected 'all', 'campaign' or 'api').`);
  }
  if (source !== null && !["software", "app", "api"].includes(source)) {
    throw invalidArgument(`Invalid source '${source}' (expected 'software', 'app' or 'api').`);
  }
  return {
    start: formatDateInput(options.start, "start"),
    end: formatDateInput(options.end, "end"),
    type,
    source,
  };
}
