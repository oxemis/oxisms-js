import type { Transport } from "../internal/transport.ts";
import { User } from "../objects/user.ts";

/**
 * Your OxiSMS account. Reached with `client.userAPI`.
 * API route: https://api.oxisms.com/doc/#/user
 */
export class UserAPI {
  readonly #transport: Transport;

  /** @internal Use `client.userAPI`. */
  constructor(transport: Transport) {
    this.#transport = transport;
  }

  /**
   * Information about your account: company name, remaining credits and their last day of validity,
   * rates per destination (GET /user).
   *
   * @throws {OxiSmsError} Code 401 if your API login or password is wrong.
   */
  async getUser(): Promise<User> {
    return new User((await this.#transport.request("GET", "/user")).json());
  }
}
