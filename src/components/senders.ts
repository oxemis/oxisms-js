import { invalidArgument } from "../error.ts";
import type { Transport } from "../internal/transport.ts";
import { ListUpdateResult, Senders } from "../objects/senders.ts";

/**
 * Your custom senders (the name displayed instead of a short code, see Message.setSender()).
 *
 * An alphanumeric sender must be added here, then validated by our team, before it can be used:
 * until then it stays "pending". Reached with `client.sendersAPI`.
 * API routes: https://api.oxisms.com/doc/#/senders
 */
export class SendersAPI {
  readonly #transport: Transport;

  /** @internal Use `client.sendersAPI`. */
  constructor(transport: Transport) {
    this.#transport = transport;
  }

  /** All your senders, by status: validated, pending, blocked (GET /senders). */
  async getSenders(): Promise<Senders> {
    return new Senders((await this.#transport.request("GET", "/senders")).json());
  }

  /**
   * Add a sender (POST /senders). It may need to be validated by our team: until then it is pending.
   *
   * A refused sender is not an error: the API answers "200 OK" with the reason in `errors`
   * (`success` is false).
   *
   * @param sender Up to 11 characters, letters and digits only (no space, no accent).
   */
  async addSender(sender: string): Promise<ListUpdateResult> {
    return this.#update("POST", sender);
  }

  /**
   * Remove a sender (DELETE /senders). As for addSender(), a refusal comes in `errors`.
   *
   * @param sender The sender to remove (letters and digits only, 11 characters max).
   */
  async deleteSender(sender: string): Promise<ListUpdateResult> {
    return this.#update("DELETE", sender);
  }

  async #update(method: string, sender: string): Promise<ListUpdateResult> {
    if (sender.trim() === "") {
      throw invalidArgument("A sender is required.");
    }
    return new ListUpdateResult((await this.#transport.request(method, "/senders", { sender })).json());
  }
}
