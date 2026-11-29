import {
  Fields, mapList, toBool, toInt, toNullableBool, toNullableNumber, toNullableStr, toNumber, toRecord, toStr,
} from "../internal/convert.ts";
import { parseInstant } from "../internal/dates.ts";

/** Why a recipient was removed from a sending: see the FILTERED_* constants of {@link SendingRecipient}. */
export type FilteredReason = "Blacklist" | "Bouncelist" | "Destination not covered";

/**
 * One recipient in the answer of /send or /cost (lists `okRecipients`, `filteredRecipients` and
 * `invalidRecipients` of {@link Sending}).
 */
export class SendingRecipient {
  /** Filtered because the number is in your unsubscribe list. */
  static readonly FILTERED_UNSUBSCRIBED: "Blacklist" = "Blacklist";
  /** Filtered because the number is in your bounce list (invalid number). */
  static readonly FILTERED_BOUNCED: "Bouncelist" = "Bouncelist";
  /** Filtered because the destination country is not covered. */
  static readonly FILTERED_NOT_COVERED: "Destination not covered" = "Destination not covered";

  /** Phone number as you gave it. */
  readonly phoneNumber: string;
  /** Phone number in international MSISDN format (e.g. "33601020304"). */
  readonly msisdn: string | null;
  /** True if the format of the number is valid. */
  readonly isValidFormat: boolean;
  /** True if the number is a mobile phone. */
  readonly isMobile: boolean;
  /** International dialing code (e.g. "33"). */
  readonly countryCode: string | null;
  /** ISO code of the country (e.g. "FR"). */
  readonly countryIso: string | null;
  /** Meta data you gave for this recipient (merge fields); empty if there is none. */
  readonly metaData: Record<string, unknown>;
  /** Unique identifier of the message (only in the OK list of /send), to follow it with trackingAPI. */
  readonly token: string | null;
  /** Encoding selected for this recipient: "gsm" or "unicode" (only in the OK list). */
  readonly encoding: string | null;
  /** Cost, in credits, of the message for this recipient (only in the OK list). */
  readonly cost: number | null;
  /** Text that will be sent to this recipient, merge fields replaced (only in the OK list). */
  readonly textMessage: string | null;
  /** Why the recipient was filtered (only in the Filtered list): one of the FILTERED_* constants. */
  readonly filteredReason: FilteredReason | (string & {}) | null;

  constructor(raw: unknown = {}) {
    const f = new Fields(raw);
    this.phoneNumber = toStr(f.get("PhoneNumber"));
    this.msisdn = toNullableStr(f.get("MSISDN"));
    this.isValidFormat = toBool(f.get("IsValidFormat"));
    this.isMobile = toBool(f.get("IsMobile"));
    this.countryCode = toNullableStr(f.get("CountryCode"));
    this.countryIso = toNullableStr(f.get("CountryISO"));
    this.metaData = toRecord(f.get("MetaData")) ?? {};
    this.token = toNullableStr(f.get("Token"));
    this.encoding = toNullableStr(f.get("Encoding"));
    this.cost = toNullableNumber(f.get("Cost"));
    this.textMessage = toNullableStr(f.get("TextMessage"));
    this.filteredReason = toNullableStr(f.get("FilteredReason"));
  }
}

/**
 * Answer of POST /send (https://api.oxisms.com/doc/#/send/post_send) and of POST /cost
 * (https://api.oxisms.com/doc/#/send/post_cost).
 *
 * The recipients are split in three lists:
 * - okRecipients       : valid recipients, who will receive the message;
 * - filteredRecipients : recipients removed because they are in your unsubscribe or bounce list, or
 *                        because their destination is not covered (see SendingRecipient.filteredReason);
 * - invalidRecipients  : recipients whose phone number is not valid.
 */
export class Sending {
  /**
   * ID of the sending, to follow it with trackingAPI. Null when nothing was sent: no valid recipient
   * left, or answer of /cost.
   */
  readonly sendingId: string | null;
  /** Total cost of the sending, in credits. */
  readonly totalCost: number;
  /** Valid recipients, who will receive the message (with their token, encoding, cost and text). */
  readonly okRecipients: SendingRecipient[];
  /** Recipients removed from the sending (see SendingRecipient.filteredReason). */
  readonly filteredRecipients: SendingRecipient[];
  /** Recipients whose phone number is not valid. */
  readonly invalidRecipients: SendingRecipient[];
  /** Your remaining credits (answer of /cost only, null otherwise). */
  readonly credits: number | null;
  /** True if the cost exceeds your remaining credits: /send would refuse it (answer of /cost only, null otherwise). */
  readonly insufficientCredits: boolean | null;

  constructor(raw: unknown = {}) {
    const f = new Fields(raw);
    const sendingId = toNullableStr(f.get("SendingId"));
    this.sendingId = sendingId === "" ? null : sendingId;
    this.totalCost = toNumber(f.get("TotalCost"));
    this.okRecipients = mapList(f.get("OK"), (r) => new SendingRecipient(r));
    this.filteredRecipients = mapList(f.get("Filtered"), (r) => new SendingRecipient(r));
    this.invalidRecipients = mapList(f.get("Invalid"), (r) => new SendingRecipient(r));
    this.credits = toNullableNumber(f.get("Credits"));
    this.insufficientCredits = toNullableBool(f.get("InsufficientCredits"));
  }
}

/**
 * A sending scheduled for later, as returned by GET /scheduled
 * (https://api.oxisms.com/doc/#/send/get_scheduled).
 */
export class ScheduledSending {
  /** ID of the sending (to cancel it with sendAPI.deleteScheduled()). */
  readonly sendingId: string;
  /** Scheduled date and time (null if the API did not give it). */
  readonly scheduledDateTime: Date | null;
  /** Number of messages (recipients). */
  readonly nbSms: number;
  /** Total cost of the sending, in credits (given back if you cancel it). */
  readonly cost: number;
  /** The message that will be sent (for a customized message, one of the messages). */
  readonly message: string;
  /** Name of the campaign of the sending (empty if none was given). */
  readonly campaign: string;

  constructor(raw: unknown = {}) {
    const f = new Fields(raw);
    this.sendingId = toStr(f.get("SendingId"));
    this.scheduledDateTime = parseInstant(f.get("ScheduledDateTime"));
    this.nbSms = toInt(f.get("NbSMS"));
    this.cost = toNumber(f.get("Cost"));
    this.message = toStr(f.get("Message"));
    this.campaign = toStr(f.get("Campaign"));
  }
}
