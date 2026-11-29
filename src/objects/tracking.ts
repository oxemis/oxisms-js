import { Fields, mapList, toInt, toNullableInt, toNullableStr, toNumber, toStr, toStringList } from "../internal/convert.ts";
import { parseInstant } from "../internal/dates.ts";

/** Meaning of a status: see the STATE_* constants of {@link MessageStatus}. */
export type StatusState = "delivered" | "pending" | "failed" | "unknown";

/**
 * Delivery status of one message, as returned by GET /status
 * (https://api.oxisms.com/doc/#/tracking/get_status).
 */
export class MessageStatus {
  /** The message reached the handset. */
  static readonly STATE_DELIVERED: "delivered" = "delivered";
  /** The message is still on its way (including messages with no delivery receipt yet, and scheduled ones). */
  static readonly STATE_PENDING: "pending" = "pending";
  /** The message will not be delivered. */
  static readonly STATE_FAILED: "failed" = "failed";
  /** The status could not be classified (e.g. a cancelled scheduling). */
  static readonly STATE_UNKNOWN: "unknown" = "unknown";

  /** ID of the sending (returned by sendAPI.send()). */
  readonly sendingId: string;
  /** ID of the message (SendingRecipient.token in the answer of send()). */
  readonly token: string;
  /** Sender of the message, if one was given. */
  readonly sender: string | null;
  /** Phone number of the recipient (MSISDN format, e.g. "33601020304"). */
  readonly recipient: string;
  /** Text sent. */
  readonly message: string;
  /** Detailed code of the status (see trackingAPI.getStatusList()). Prefer `statusState`. */
  readonly statusCode: number | null;
  /** Description of the status, in English. */
  readonly statusDesc: string | null;
  /** Description of the status, in French. */
  readonly statusDescFr: string | null;
  /** Meaning of the status: one of the STATE_* constants ("delivered", "pending", "failed", "unknown"). */
  readonly statusState: StatusState | (string & {});
  /** Date and time of the last status update, or null. */
  readonly statusUpdatedOn: Date | null;
  /** Date and time the message was sent, or null if it is still scheduled. */
  readonly sentOn: Date | null;
  /** Scheduled date and time, or null if the message was not scheduled. */
  readonly scheduledDate: Date | null;

  constructor(raw: unknown = {}) {
    const f = new Fields(raw);
    this.sendingId = toStr(f.get("SendingId"));
    this.token = toStr(f.get("Token"));
    this.sender = toNullableStr(f.get("Sender"));
    this.recipient = toStr(f.get("Recipient"));
    this.message = toStr(f.get("Message"));
    this.statusCode = toNullableInt(f.get("StatusCode"));
    this.statusDesc = toNullableStr(f.get("StatusDesc"));
    this.statusDescFr = toNullableStr(f.get("StatusDescFr"));
    this.statusState = toStr(f.get("StatusState"), MessageStatus.STATE_UNKNOWN);
    this.statusUpdatedOn = parseInstant(f.get("StatusUpdatedOn"));
    this.sentOn = parseInstant(f.get("SentOn"));
    this.scheduledDate = parseInstant(f.get("ScheduledDate"));
  }

  isDelivered(): boolean {
    return this.statusState === MessageStatus.STATE_DELIVERED;
  }

  isFailed(): boolean {
    return this.statusState === MessageStatus.STATE_FAILED;
  }

  isPending(): boolean {
    return this.statusState === MessageStatus.STATE_PENDING;
  }
}

/**
 * One page of statuses over a period (GET /status?start=&end=), in the order of the sendings.
 *
 * When `hasMore` is true, ask for the next page with the same period and `after: page.nextAfter`
 * (trackingAPI.getStatusPage()), or let trackingAPI.getStatusForPeriod() do it for you.
 * Iterable: `for (const status of page) { ... }`.
 */
export class StatusPage implements Iterable<MessageStatus> {
  readonly statuses: MessageStatus[];
  /** Value to give as `after` to get the next page (the "X-Next-After" header), null on the last page. */
  readonly nextAfter: number | null;
  /** True if more statuses remain after this page. */
  readonly hasMore: boolean;

  constructor(statuses: MessageStatus[] = [], nextAfter: number | null = null) {
    this.statuses = statuses;
    this.nextAfter = nextAfter;
    this.hasMore = nextAfter !== null;
  }

  get length(): number {
    return this.statuses.length;
  }

  [Symbol.iterator](): Iterator<MessageStatus> {
    return this.statuses[Symbol.iterator]();
  }
}

/**
 * A possible status of a message, as returned by GET /status/list
 * (https://api.oxisms.com/doc/#/tracking/get_status_list).
 */
export class StatusDefinition {
  /** Code of the status (MessageStatus.statusCode). */
  readonly statusCode: number | null;
  /** Short description, in English. */
  readonly statusDesc: string;
  /** Long description, in English. */
  readonly statusDescDetail: string;
  /** Short description, in French. */
  readonly statusDescFr: string;
  /** Long description, in French. */
  readonly statusDescDetailFr: string;

  constructor(raw: unknown = {}) {
    const f = new Fields(raw);
    this.statusCode = toNullableInt(f.get("StatusCode"));
    this.statusDesc = toStr(f.get("StatusDesc"));
    this.statusDescDetail = toStr(f.get("StatusDescDetail"));
    this.statusDescFr = toStr(f.get("StatusDescFr"));
    this.statusDescDetailFr = toStr(f.get("StatusDescDetailFr"));
  }
}

/**
 * A reply sent by one of your recipients, as returned by GET /replies
 * (https://api.oxisms.com/doc/#/tracking/get_replies). Only for messages sent with
 * Message.setAllowReply(true).
 */
export class Reply {
  /** ID of the sending the reply answers. */
  readonly sendingId: string;
  /** ID of the message the reply answers. */
  readonly token: string;
  /** Phone number of the recipient who replied (MSISDN format, e.g. "33601020304"). */
  readonly from: string;
  /** Text of the reply. */
  readonly message: string;
  /** Date and time the reply was received. */
  readonly receivedOn: Date | null;

  constructor(raw: unknown = {}) {
    const f = new Fields(raw);
    this.sendingId = toStr(f.get("SendingId"));
    this.token = toStr(f.get("Token"));
    this.from = toStr(f.get("From"));
    this.message = toStr(f.get("Message"));
    this.receivedOn = parseInstant(f.get("ReceivedOn"));
  }
}

/**
 * Delivery counters of one sending, as returned by GET /statistics
 * (https://api.oxisms.com/doc/#/tracking/get_statistics).
 *
 * The counters use the same states as MessageStatus.statusState. Messages scheduled but not sent yet
 * are only counted in `nbScheduled`.
 */
export class SendingStatistics {
  /** ID of the sending. */
  readonly sendingId: string;
  /** ID of the campaign the sending belongs to. */
  readonly campaignId: string | null;
  /** Number of messages of the sending (recipients, not SMS parts). */
  readonly nbMessages: number;
  /** Messages delivered to the recipient. */
  readonly nbDelivered: number;
  /** Messages that will not be delivered. */
  readonly nbFailed: number;
  /** Messages still on their way, including those with no delivery receipt yet. */
  readonly nbPending: number;
  /** Messages scheduled for a future date, not sent yet. */
  readonly nbScheduled: number;
  /** Messages whose scheduling was cancelled. */
  readonly nbCancelled: number;
  /** Total cost of the sending, in credits. */
  readonly totalCost: number;
  /** Date and time of the first message sent, or null. */
  readonly firstSentOn: Date | null;
  /** Date and time of the most recent status update, or null if none was received yet. */
  readonly lastStatusOn: Date | null;

  constructor(raw: unknown = {}) {
    const f = new Fields(raw);
    this.sendingId = toStr(f.get("SendingId"));
    this.campaignId = toNullableStr(f.get("CampaignId"));
    this.nbMessages = toInt(f.get("NbMessages"));
    this.nbDelivered = toInt(f.get("NbDelivered"));
    this.nbFailed = toInt(f.get("NbFailed"));
    this.nbPending = toInt(f.get("NbPending"));
    this.nbScheduled = toInt(f.get("NbScheduled"));
    this.nbCancelled = toInt(f.get("NbCancelled"));
    this.totalCost = toNumber(f.get("TotalCost"));
    this.firstSentOn = parseInstant(f.get("FirstSentOn"));
    this.lastStatusOn = parseInstant(f.get("LastStatusOn"));
  }
}

/** Sum of the counters of all the sendings of a {@link StatisticsResult}. */
export interface StatisticsTotals {
  readonly nbMessages: number;
  readonly nbDelivered: number;
  readonly nbFailed: number;
  readonly nbPending: number;
  readonly nbScheduled: number;
  readonly nbCancelled: number;
  readonly totalCost: number;
}

/**
 * Answer of GET /statistics: one SendingStatistics per sending, the period actually used (period
 * mode) and the requested sendings that were not found. Iterable over the sendings.
 */
export class StatisticsResult implements Iterable<SendingStatistics> {
  /** Statistics of each sending found. */
  readonly sendings: SendingStatistics[];
  /** Start of the period actually used by the API (period mode only, null otherwise). */
  readonly startDate: Date | null;
  /** End of the period actually used by the API (period mode only, null otherwise). */
  readonly endDate: Date | null;
  /** Requested sending IDs with no result (unknown, deleted, or belonging to another account). */
  readonly sendingIdsNotFound: string[];
  /** Sum of the counters of all the sendings. */
  readonly totals: StatisticsTotals;

  constructor(raw: unknown = {}) {
    const f = new Fields(raw);
    this.sendings = mapList(f.get("data"), (s) => new SendingStatistics(s));
    const query = new Fields(f.get("query"));
    this.startDate = parseInstant(query.get("x-startdate"));
    this.endDate = parseInstant(query.get("x-enddate"));
    const notFound = f.get("SendingIdsNotFound");
    const ids = Array.isArray(notFound) ? toStringList(notFound) : toStr(notFound).split(",");
    this.sendingIdsNotFound = ids.map((id) => id.trim()).filter((id) => id !== "");
    const sum = (pick: (s: SendingStatistics) => number): number => this.sendings.reduce((t, s) => t + pick(s), 0);
    this.totals = {
      nbMessages: sum((s) => s.nbMessages),
      nbDelivered: sum((s) => s.nbDelivered),
      nbFailed: sum((s) => s.nbFailed),
      nbPending: sum((s) => s.nbPending),
      nbScheduled: sum((s) => s.nbScheduled),
      nbCancelled: sum((s) => s.nbCancelled),
      totalCost: sum((s) => s.totalCost),
    };
  }

  get length(): number {
    return this.sendings.length;
  }

  [Symbol.iterator](): Iterator<SendingStatistics> {
    return this.sendings[Symbol.iterator]();
  }
}
