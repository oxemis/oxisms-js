import { Fields, isObject, mapList, toBool, toInt, toNullableStr, toNumber, toStr } from "../internal/convert.ts";
import { parseInstant } from "../internal/dates.ts";

/**
 * A sending made on your account, as returned by GET /history
 * (https://api.oxisms.com/doc/#/history/get_history).
 */
export class HistoryEntry {
  /** A campaign, sent from the OxiSMS software or from the OxiSMS web application. */
  static readonly TYPE_CAMPAIGN: "Campaign" = "Campaign";
  /** A sending made by your own program through the API. */
  static readonly TYPE_API: "API" = "API";
  /** Sent from the OxiSMS software installed on a computer. */
  static readonly SOURCE_SOFTWARE: "SOFTWARE" = "SOFTWARE";
  /** Sent from the OxiSMS web application (sms.oxemis.com). */
  static readonly SOURCE_APP: "APP" = "APP";
  /** Sent by your own program through the API. */
  static readonly SOURCE_API: "API" = "API";

  /** ID of the sending. */
  readonly sendingId: string;
  /** When OxiSMS received the sending (not when the messages were delivered: see trackingAPI). */
  readonly sentOn: Date | null;
  /** Scheduled date and time, or null if the sending was not scheduled. */
  readonly scheduledDate: Date | null;
  /** Sender of the messages, if one was given. */
  readonly sender: string | null;
  /** Number of recipients. */
  readonly totalRecipients: number;
  /** Total cost of the sending, in credits. */
  readonly totalCost: number;
  /** Name of the campaign ("API" if none was given). */
  readonly campaign: string;
  /** One of the messages of the sending (for a customized message, one of the versions). */
  readonly sampleMessage: string;
  /** What the sending is: TYPE_CAMPAIGN or TYPE_API. */
  readonly type: string | null;
  /** Which tool the sending was made with: SOURCE_SOFTWARE, SOURCE_APP or SOURCE_API. */
  readonly source: string | null;
  /** True when the sending was made by your own program through the API (`type` is TYPE_API). */
  readonly isApi: boolean;

  constructor(raw: unknown = {}) {
    const f = new Fields(raw);
    this.sendingId = toStr(f.get("SendingId"));
    this.sentOn = parseInstant(f.get("SentOn"));
    this.scheduledDate = parseInstant(f.get("ScheduledDate"));
    this.sender = toNullableStr(f.get("Sender"));
    this.totalRecipients = toInt(f.get("TotalRecipients"));
    this.totalCost = toNumber(f.get("TotalCost"));
    this.campaign = toStr(f.get("Campaign"));
    this.sampleMessage = toStr(f.get("SampleMessage"));
    this.type = toNullableStr(f.get("Type"));
    this.source = toNullableStr(f.get("Source"));
    this.isApi = toBool(f.get("API"));
  }
}

/**
 * Answer of GET /history: the sendings of the period, and the period actually used by the API.
 * Iterable over the entries.
 */
export class HistoryResult implements Iterable<HistoryEntry> {
  /** The sendings of the period. */
  readonly entries: HistoryEntry[];
  /** Start of the period actually used by the API. */
  readonly startDate: Date | null;
  /** End of the period actually used by the API. */
  readonly endDate: Date | null;

  constructor(raw: unknown = {}) {
    const f = new Fields(raw);
    // Une liste, ou un objet seul quand on filtre sur un sendingid : les deux sont lus
    const data = f.get("data");
    this.entries = mapList(isObject(data) ? [data] : data, (e) => new HistoryEntry(e));
    const query = new Fields(f.get("query"));
    this.startDate = parseInstant(query.get("x-startdate"));
    this.endDate = parseInstant(query.get("x-enddate"));
  }

  get length(): number {
    return this.entries.length;
  }

  [Symbol.iterator](): Iterator<HistoryEntry> {
    return this.entries[Symbol.iterator]();
  }
}
