import { invalidArgument } from "../error.ts";
import { mapList, nonEmpty } from "../internal/convert.ts";
import { formatDateInput, type DateInput } from "../internal/dates.ts";
import type { Query, Transport } from "../internal/transport.ts";
import { MessageStatus, Reply, StatisticsResult, StatusDefinition, StatusPage } from "../objects/tracking.ts";

/** Criteria of {@link TrackingAPI.getStatus}: at least one is required. */
export interface StatusCriteria {
  /** ID of the sending. */
  sendingId?: string | null;
  /** ID of a message (SendingRecipient.token). */
  token?: string | null;
  /** Phone number of the recipient (MSISDN format, e.g. "33601020304"). */
  recipient?: string | null;
}

/** Options of {@link TrackingAPI.getStatusPage}. */
export interface StatusPageOptions {
  /** `nextAfter` of the previous page (omit for the first page). */
  after?: number | null;
  /** Messages per page, 1 to 10000 (default 10000). */
  limit?: number | null;
}

/** Criteria of {@link TrackingAPI.getReplies}: at least one is required; start and end go together. */
export interface RepliesCriteria {
  /** ID of the sending. */
  sendingId?: string | null;
  /** ID of a message (SendingRecipient.token). */
  token?: string | null;
  /** Start of the reception period (included). */
  start?: DateInput | null;
  /** End of the reception period (excluded). The period can't exceed 31 days. */
  end?: DateInput | null;
}

/**
 * Follow your messages: delivery status, replies of your recipients, statistics per sending.
 * Reached with `client.trackingAPI`. API routes: https://api.oxisms.com/doc/#/tracking
 *
 * Dates: a `Date`, or a string sent as is (RFC 3339, e.g. "2026-11-01T00:00:00+01:00").
 */
export class TrackingAPI {
  /** Largest page of /status over a period (and default size). */
  static readonly STATUS_PAGE_MAX: 10000 = 10000;

  /** Longest period accepted by /status and /replies, in days. */
  static readonly PERIOD_MAX_DAYS: 31 = 31;

  readonly #transport: Transport;

  /** @internal Use `client.trackingAPI`. */
  constructor(transport: Transport) {
    this.#transport = transport;
  }

  /**
   * Status of every message of a sending (GET /status?sendingid=).
   *
   * @param sendingId ID of the sending (Sending.sendingId).
   * @returns Empty if there is no information (yet).
   */
  async getStatusBySendingId(sendingId: string): Promise<MessageStatus[]> {
    return this.getStatus({ sendingId });
  }

  /**
   * Status of one message (GET /status?token=).
   *
   * @param token ID of the message (SendingRecipient.token in the answer of send()).
   * @returns Null if the message is unknown.
   */
  async getStatusByToken(token: string): Promise<MessageStatus | null> {
    return (await this.getStatus({ token }))[0] ?? null;
  }

  /**
   * Status of the messages sent to a phone number (GET /status?recipient=).
   *
   * @param recipient Phone number, in international MSISDN format (e.g. "33601020304").
   */
  async getStatusByRecipient(recipient: string): Promise<MessageStatus[]> {
    return this.getStatus({ recipient });
  }

  /**
   * Status of messages, by sending, message and/or recipient (GET /status). At least one criterion
   * is required.
   *
   * @returns Empty if there is no information.
   * @throws {OxiSmsError} Code 666 (INVALID_ARGUMENT) if no criterion is given (no request is sent).
   */
  async getStatus(criteria: StatusCriteria): Promise<MessageStatus[]> {
    const query: Query = {
      sendingid: nonEmpty(criteria.sendingId),
      token: nonEmpty(criteria.token),
      recipient: nonEmpty(criteria.recipient),
    };
    if (Object.values(query).every((value) => value === null)) {
      throw invalidArgument("A sending ID, a token or a recipient is required.");
    }
    return mapList((await this.#transport.request("GET", "/status", query)).json(), (s) => new MessageStatus(s));
  }

  /**
   * One page of the status of all the messages sent over a period (GET /status?start=&end=).
   *
   * @param start Start of the period (included).
   * @param end   End of the period (excluded). The period can't exceed 31 days.
   * @returns Statuses, in the order of the sendings, and the value to get the next page (`nextAfter`).
   * @throws {OxiSmsError} Code 400 for invalid dates or a period longer than 31 days.
   */
  async getStatusPage(start: DateInput, end: DateInput, options: StatusPageOptions = {}): Promise<StatusPage> {
    const response = await this.#transport.request("GET", "/status", {
      start: formatDateInput(start, "start"),
      end: formatDateInput(end, "end"),
      after: options.after ?? null,
      limit: options.limit ?? null,
    });
    const header = response.header("X-Next-After")?.trim() ?? "";
    const next = /^\d+$/.test(header) ? Number(header) : null;
    return new StatusPage(mapList(response.json(), (s) => new MessageStatus(s)), next);
  }

  /**
   * Status of all the messages sent over a period, reading every page for you
   * (GET /status?start=&end=). Pages are requested as you iterate:
   *
   * ```ts
   * for await (const status of client.trackingAPI.getStatusForPeriod(start, end)) { ... }
   * ```
   *
   * @param start    Start of the period (included).
   * @param end      End of the period (excluded). The period can't exceed 31 days.
   * @param pageSize Messages per request, 1 to 10000 (default 10000).
   */
  async *getStatusForPeriod(start: DateInput, end: DateInput, pageSize?: number | null): AsyncGenerator<MessageStatus, void, undefined> {
    let after: number | null = null;
    do {
      const page: StatusPage = await this.getStatusPage(start, end, { after, limit: pageSize ?? null });
      yield* page.statuses;
      after = page.nextAfter;
    } while (after !== null);
  }

  /** All the possible statuses of a message, with their descriptions (GET /status/list). */
  async getStatusList(): Promise<StatusDefinition[]> {
    return mapList((await this.#transport.request("GET", "/status/list")).json(), (s) => new StatusDefinition(s));
  }

  /**
   * Replies to a sending (GET /replies?sendingid=). Only for messages sent with
   * Message.setAllowReply(true).
   *
   * @returns Empty if there is no reply (yet).
   */
  async getRepliesForSending(sendingId: string): Promise<Reply[]> {
    return this.getReplies({ sendingId });
  }

  /** Replies to one message (GET /replies?token=). */
  async getRepliesForMessage(token: string): Promise<Reply[]> {
    return this.getReplies({ token });
  }

  /**
   * All the replies received over a period, on their reception date (GET /replies?start=&end=).
   *
   * @param start Start of the period (included).
   * @param end   End of the period (excluded). The period can't exceed 31 days.
   * @throws {OxiSmsError} Code 400 for invalid dates or a period longer than 31 days.
   */
  async getRepliesForPeriod(start: DateInput, end: DateInput): Promise<Reply[]> {
    return this.getReplies({ start, end });
  }

  /**
   * Replies of your recipients (GET /replies), by sending, message and/or period. At least one
   * criterion is required; start and end go together. Not paged.
   *
   * @throws {OxiSmsError} Code 666 (INVALID_ARGUMENT) if no criterion is given, or only one date (no request is sent).
   */
  async getReplies(criteria: RepliesCriteria): Promise<Reply[]> {
    const start = formatDateInput(criteria.start, "start");
    const end = formatDateInput(criteria.end, "end");
    if ((start === null) !== (end === null)) {
      throw invalidArgument("start and end are required together.");
    }
    const query: Query = { sendingid: nonEmpty(criteria.sendingId), token: nonEmpty(criteria.token), start, end };
    if (Object.values(query).every((value) => value === null)) {
      throw invalidArgument("A sending ID, a token, or a period (start and end) is required.");
    }
    return mapList((await this.#transport.request("GET", "/replies", query)).json(), (r) => new Reply(r));
  }

  /**
   * Delivery counters of one or more sendings (GET /statistics?sendingid=).
   * Unknown sendings are not an error: see StatisticsResult.sendingIdsNotFound.
   *
   * @param sendingIds One ID, a list of IDs, or IDs separated by commas.
   * @throws {OxiSmsError} Code 666 (INVALID_ARGUMENT) if no ID is given (no request is sent).
   */
  async getStatistics(sendingIds: string | readonly string[]): Promise<StatisticsResult> {
    const list = typeof sendingIds === "string" ? sendingIds.split(",") : sendingIds;
    const ids = list.map((id) => String(id).trim()).filter((id) => id !== "");
    if (ids.length === 0) {
      throw invalidArgument("At least one sending ID is required.");
    }
    return this.#statistics({ sendingid: ids.join(",") });
  }

  /**
   * Delivery counters of all the sendings made over a period (GET /statistics?start=&end=).
   *
   * With only one date, the other one is 30 days apart; the start can't be more than 365 days ago
   * (the API moves it if needed: see StatisticsResult.startDate).
   *
   * @throws {OxiSmsError} Code 666 (INVALID_ARGUMENT) if no date is given (no request is sent).
   */
  async getStatisticsForPeriod(start?: DateInput | null, end?: DateInput | null): Promise<StatisticsResult> {
    const query: Query = { start: formatDateInput(start, "start"), end: formatDateInput(end, "end") };
    if (query["start"] === null && query["end"] === null) {
      throw invalidArgument("start and/or end is required.");
    }
    return this.#statistics(query);
  }

  async #statistics(query: Query): Promise<StatisticsResult> {
    return new StatisticsResult((await this.#transport.request("GET", "/statistics", query)).json());
  }
}
