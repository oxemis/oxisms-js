import { invalidArgument, OxiSmsError } from "../error.ts";
import { Fields, isObject, mapList, toNullableInt, toStr } from "../internal/convert.ts";
import type { Transport } from "../internal/transport.ts";
import type { Message } from "../objects/message.ts";
import { ScheduledSending, Sending } from "../objects/sending.ts";

/**
 * Send SMS, now or later, compute their cost, list and cancel scheduled sendings.
 * Reached with `client.sendAPI`. API routes: https://api.oxisms.com/doc/#/send
 */
export class SendAPI {
  readonly #transport: Transport;

  /** @internal Use `client.sendAPI`. */
  constructor(transport: Transport) {
    this.#transport = transport;
  }

  /**
   * Send a message to its recipients (POST /send).
   *
   * Recipients of your unsubscribe and bounce lists, and those whose destination is not covered, are
   * removed (`filteredRecipients`); invalid numbers too (`invalidRecipients`). If no valid recipient
   * is left, nothing is sent and `sendingId` is null.
   *
   * @returns The SendingId (to follow it with trackingAPI), the total cost and the recipients.
   * @throws {OxiSmsError} The sending is refused, with the reason in the message: code 406 (not enough
   *   credits, MaxCreditsPerSending exceeded, forbidden content...), 403 (duplicates), 400 (invalid
   *   content; reason "UNKNOWN_MERGE_FIELDS" when merge fields are missing, see `details`).
   */
  async send(message: Message): Promise<Sending> {
    return this.sendJSON(message.toJSON());
  }

  /**
   * Send a message given as JSON (POST /send): a JSON string, or an object to encode.
   * See https://api.oxisms.com/doc/#/send/post_send
   */
  async sendJSON(message: string | Record<string, unknown>): Promise<Sending> {
    return new Sending((await this.#transport.request("POST", "/send", {}, message)).json());
  }

  /**
   * Compute the cost of a message without sending it (POST /cost). No credit is used.
   *
   * The cost is given even if it exceeds your credits: see `insufficientCredits` and `credits`. The
   * other checks of send() apply (duplicates, scheduled date, merge fields...). The
   * MaxCreditsPerSending option of the message is ignored here (the message is not changed).
   */
  async getCostOfMessage(message: Message): Promise<Sending> {
    const json = message.toJSON();
    if (isObject(json["Options"])) {
      delete json["Options"]["MaxCreditsPerSending"];
    }
    return this.getCostOfMessageJSON(json);
  }

  /**
   * Compute the cost of a message given as JSON, without sending it (POST /cost).
   * See https://api.oxisms.com/doc/#/send/post_cost
   */
  async getCostOfMessageJSON(message: string | Record<string, unknown>): Promise<Sending> {
    return new Sending((await this.#transport.request("POST", "/cost", {}, message)).json());
  }

  /**
   * Your sendings scheduled for later (GET /scheduled).
   *
   * @returns The scheduled sendings; an empty list if there is none.
   */
  async getScheduled(): Promise<ScheduledSending[]> {
    return mapList((await this.#transport.request("GET", "/scheduled")).json(), (s) => new ScheduledSending(s));
  }

  /**
   * Cancel a scheduled sending (DELETE /scheduled). Its credits are given back.
   *
   * @param sendingId ID of the sending (ScheduledSending.sendingId or Sending.sendingId).
   * @throws {OxiSmsError} Code 404 if the sending is unknown or no longer scheduled.
   */
  async deleteScheduled(sendingId: string): Promise<void> {
    if (sendingId.trim() === "") {
      throw invalidArgument("A sending ID is required.");
    }
    const response = await this.#transport.request("DELETE", "/scheduled", { sendingid: sendingId.trim() });
    // Réponse {"Code": 200, "Message": "OK"} ; un Code d'échec dans un HTTP 2xx devient une erreur
    const fields = new Fields(response.json());
    const code = toNullableInt(fields.get("Code"));
    if (code !== null && (code < 200 || code >= 300)) {
      throw new OxiSmsError(toStr(fields.get("Message"), "The sending could not be cancelled."), {
        code, httpStatus: response.status, responseBody: response.body,
      });
    }
  }
}
