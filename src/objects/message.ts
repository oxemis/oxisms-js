import { invalidArgument } from "../error.ts";
import { formatDateInput, type DateInput } from "../internal/dates.ts";

/** Encoding of a message: see {@link Message.setEncoding}. */
export type Encoding = "auto" | "gsm" | "unicode";

/** Strategy of a message: see {@link Message.setStrategy}. */
export type Strategy = "commercial" | "notification";

/** Meta data of a recipient: every "{{Name}}" of the text is replaced by the value of "Name". */
export type MetaData = Record<string, string | number | boolean | null>;

/**
 * A recipient of a {@link Message}: a phone number and, optionally, meta data for the merge fields.
 */
export class Recipient {
  /**
   * Phone number of the recipient. Use the international format ("+33601020304" or "33601020304");
   * a national French number ("0601020304") is also accepted. Spaces, dots and "+" are removed by the API.
   */
  phoneNumber: string;

  /**
   * Optional data used to customize the message: with `{ CustomerName: "Joe" }`, "{{CustomerName}}"
   * in the text becomes "Joe" for this recipient.
   */
  metaData: MetaData | null;

  constructor(phoneNumber = "", metaData: MetaData | null = null) {
    this.phoneNumber = phoneNumber;
    this.metaData = metaData;
  }
}

/**
 * A message to send, with its recipients and options (JSON body of POST /send and POST /cost,
 * see https://api.oxisms.com/doc/#/send/post_send).
 *
 * All setters return the message, so that calls can be chained. `JSON.stringify(message)` gives the
 * body sent to the API.
 */
export class Message {
  /** Let OxiSMS choose, for each recipient, the cheapest encoding able to carry the text (default). */
  static readonly ENCODING_AUTO: "auto" = "auto";
  /** GSM 03.38 alphabet: 160 characters per SMS (153 per part for long messages). */
  static readonly ENCODING_GSM: "gsm" = "gsm";
  /** Unicode (emojis, all accents...): 70 characters per SMS (67 per part for long messages). */
  static readonly ENCODING_UNICODE: "unicode" = "unicode";

  /** Marketing messages (default): postponed outside the hours allowed by the law. */
  static readonly STRATEGY_COMMERCIAL: "commercial" = "commercial";
  /** Notifications (password reset, two-factor code...): sent at once, at any time. */
  static readonly STRATEGY_NOTIFICATION: "notification" = "notification";

  #recipients: Recipient[] = [];
  #message = "";
  #sender: string | null = null;
  #campaignName = "";
  #scheduledDateTime: Date | string | null = null;
  #encoding: Encoding = Message.ENCODING_AUTO;
  #strategy: Strategy = Message.STRATEGY_COMMERCIAL;
  #vocalization = false;
  #maxCreditsPerSending: number | null = null;
  #allowDuplicates = false;
  #allowReply = false;

  /** Text of the message. */
  get message(): string {
    return this.#message;
  }

  /**
   * Set the text of the message.
   *
   * Every "{{Name}}" is replaced by the meta data "Name" of each recipient (see {@link Recipient.metaData}).
   * The sending is refused (OxiSmsError with reason "UNKNOWN_MERGE_FIELDS") if a merge field is missing
   * for some recipients.
   */
  setMessage(message: string): this {
    this.#message = message;
    return this;
  }

  /** Custom sender of the SMS (null: a short code is used). */
  get sender(): string | null {
    return this.#sender;
  }

  /**
   * Set the name displayed as sender of the SMS. If not provided, a short code (like 36111) is used.
   *
   * Accepted values:
   * - an alphanumeric sender: 3 to 11 characters (letters A-Z, digits and spaces), with at least one
   *   letter. It MUST first be added to your senders and validated (see `client.sendersAPI`);
   * - a numeric sender: 3 to 15 digits (an optional leading "+" is accepted).
   *
   * Some networks don't accept a custom sender (a short code is then used), and with the "commercial"
   * strategy an unsubscribe mention is added to your message ("STOP au 36111" for example), which makes
   * it longer. A custom sender can't be used with {@link Message.setAllowReply}.
   */
  setSender(sender: string | null): this {
    this.#sender = sender;
    return this;
  }

  /** Recipients of the message (a copy of the list). */
  get recipients(): Recipient[] {
    return [...this.#recipients];
  }

  /** Use this list of recipients (replaces the current one). */
  setRecipients(recipients: readonly Recipient[]): this {
    this.#recipients = [...recipients];
    return this;
  }

  /** Add a recipient (a {@link Recipient}, or any object with `phoneNumber` and optional `metaData`). */
  addRecipient(recipient: Recipient): this {
    this.#recipients.push(recipient);
    return this;
  }

  /**
   * Add this phone number as a recipient. Use the international format ("+33601020304" or
   * "33601020304"); a national French number ("0601020304") is also accepted.
   */
  addRecipientPhoneNumber(phoneNumber: string): this {
    this.#recipients.push(new Recipient(phoneNumber));
    return this;
  }

  /** Are duplicates allowed? */
  get allowDuplicates(): boolean {
    return this.#allowDuplicates;
  }

  /**
   * Set it to true to allow the same phone number more than once.
   * If false (default), a sending with duplicates is refused (OxiSmsError, code 403).
   */
  setAllowDuplicates(allowDuplicates: boolean): this {
    this.#allowDuplicates = allowDuplicates;
    return this;
  }

  /** Campaign name. */
  get campaignName(): string {
    return this.#campaignName;
  }

  /**
   * Set the campaign name. It groups your sendings in your history and statistics, and is never
   * shown to your recipients.
   */
  setCampaignName(campaignName: string): this {
    this.#campaignName = campaignName;
    return this;
  }

  /** Scheduled date and time (null: sent immediately). */
  get scheduledDateTime(): Date | string | null {
    return this.#scheduledDateTime;
  }

  /**
   * Set the date and time to send the message (null: send immediately). This date must be at least
   * 5 minutes away and must not exceed 90 days. A string is sent as is (RFC 3339, e.g.
   * "2026-12-01T10:00:00+01:00"). Scheduled sendings can be listed and cancelled with
   * `client.sendAPI.getScheduled()` and `deleteScheduled()`.
   *
   * @throws {OxiSmsError} Code 666 (INVALID_ARGUMENT) for an invalid Date.
   */
  setScheduledDateTime(scheduledDateTime: DateInput | null): this {
    formatDateInput(scheduledDateTime, "scheduledDateTime");
    this.#scheduledDateTime = scheduledDateTime instanceof Date ? new Date(scheduledDateTime.getTime()) : scheduledDateTime;
    return this;
  }

  /** Encoding of the message. */
  get encoding(): Encoding {
    return this.#encoding;
  }

  /**
   * Set the encoding of the message:
   * - ENCODING_AUTO (default): OxiSMS uses GSM when the text allows it, Unicode otherwise;
   * - ENCODING_GSM: GSM 03.38 alphabet only (characters outside it are replaced or lost);
   * - ENCODING_UNICODE: always Unicode (fewer characters per SMS, so a higher cost).
   *
   * See https://faq.oxemis.com/en/faq/oxisms/what-is-encoding/
   *
   * @throws {OxiSmsError} Code 666 (INVALID_ARGUMENT) if the encoding is not one of the three values (compared without case).
   */
  setEncoding(encoding: Encoding): this {
    const value = String(encoding).toLowerCase();
    if (value !== Message.ENCODING_AUTO && value !== Message.ENCODING_GSM && value !== Message.ENCODING_UNICODE) {
      throw invalidArgument(`Invalid encoding '${String(encoding)}' (expected 'auto', 'gsm' or 'unicode').`);
    }
    this.#encoding = value;
    return this;
  }

  /** Strategy of the message. */
  get strategy(): Strategy {
    return this.#strategy;
  }

  /**
   * Set the strategy of the message:
   * - STRATEGY_COMMERCIAL (default): for all commercial communications, i.e. messages that promote
   *   your activities or events (even free ones). As required by the law, they are not sent after
   *   9:00 p.m., before 8:00 a.m., on Sundays and on public holidays: they are not rejected but
   *   automatically postponed to the next allowed period (in the time zone of the recipient).
   * - STRATEGY_NOTIFICATION: for all other messages (password reset, two-factor authentication...).
   *
   * Sending marketing messages with the notification strategy will probably get your account locked.
   *
   * @throws {OxiSmsError} Code 666 (INVALID_ARGUMENT) if the strategy is not one of the two values (compared without case).
   */
  setStrategy(strategy: Strategy): this {
    const value = String(strategy).toLowerCase();
    if (value !== Message.STRATEGY_COMMERCIAL && value !== Message.STRATEGY_NOTIFICATION) {
      throw invalidArgument(`Invalid strategy '${String(strategy)}' (expected 'commercial' or 'notification').`);
    }
    this.#strategy = value;
    return this;
  }

  /** Is the vocalization enabled? */
  get vocalization(): boolean {
    return this.#vocalization;
  }

  /**
   * Enable the vocalization: when the SMS is received by a French landline, it is read to your
   * recipient. Only available for French recipients.
   */
  setVocalization(vocalization: boolean): this {
    this.#vocalization = vocalization;
    return this;
  }

  /** Maximum number of credits accepted for the sending (null: no limit). */
  get maxCreditsPerSending(): number | null {
    return this.#maxCreditsPerSending;
  }

  /**
   * Set the maximum number of credits you accept to spend for this sending (null: no limit).
   * If the sending would cost more, it is refused (OxiSmsError, code 406).
   */
  setMaxCreditsPerSending(maxCreditsPerSending: number | null): this {
    this.#maxCreditsPerSending = maxCreditsPerSending;
    return this;
  }

  /** Are replies allowed? */
  get allowReply(): boolean {
    return this.#allowReply;
  }

  /**
   * Allow your recipients to reply to the message. Their replies can then be read with
   * `client.trackingAPI.getRepliesForSending()` and the other getReplies* methods.
   * The reply mode can't be used with a custom sender: the sending is refused (code 400).
   */
  setAllowReply(allowReply: boolean): this {
    this.#allowReply = allowReply;
    return this;
  }

  /** JSON body sent to POST /send and POST /cost. */
  toJSON(): Record<string, unknown> {
    const options: Record<string, unknown> = {};
    if (this.#campaignName !== "") {
      options["CampaignName"] = this.#campaignName;
    }
    const scheduled = formatDateInput(this.#scheduledDateTime, "scheduledDateTime");
    if (scheduled !== null) {
      options["ScheduledDateTime"] = scheduled;
    }
    if (this.#maxCreditsPerSending !== null) {
      options["MaxCreditsPerSending"] = this.#maxCreditsPerSending;
    }
    options["Encoding"] = this.#encoding;
    options["Strategy"] = this.#strategy;
    options["Vocalization"] = this.#vocalization;
    options["AllowDuplicates"] = this.#allowDuplicates;

    const message: Record<string, unknown> = { Sender: this.#sender, Text: this.#message };
    if (this.#allowReply) {
      message["AllowReply"] = true;
    }

    // Un objet neuf par destinataire : les meta data d'un destinataire ne passent jamais au suivant
    const recipients = this.#recipients.map((recipient) => {
      const item: Record<string, unknown> = { PhoneNumber: recipient.phoneNumber };
      if (recipient.metaData !== null && recipient.metaData !== undefined && Object.keys(recipient.metaData).length > 0) {
        item["MetaData"] = { ...recipient.metaData };
      }
      return item;
    });

    return { Options: options, Message: message, Recipients: recipients };
  }
}
