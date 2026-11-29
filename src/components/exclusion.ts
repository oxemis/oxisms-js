import { invalidArgument } from "../error.ts";
import { Fields, isObject, mapList, phoneNumberList } from "../internal/convert.ts";
import type { Transport } from "../internal/transport.ts";
import { ExclusionEntry, ExclusionList } from "../objects/exclusion.ts";
import { ListUpdateResult } from "../objects/senders.ts";

/*
 * Code commun à la liste de désabonnés (/blacklist) et à la liste des numéros invalides
 * (/bouncelist) : mêmes paramètres, mêmes réponses.
 */

/** The API sends a bare list; a {"query": ..., "data": [...]} envelope is also read, in case it is ever used. */
function items(result: unknown): unknown {
  if (isObject(result)) {
    const data = new Fields(result).get("data");
    if (data !== undefined) {
      return data;
    }
  }
  return result;
}

/** @internal */
export async function fetchEntries(transport: Transport, route: string, lastId: number, withDetails: boolean): Promise<ExclusionList> {
  const response = await transport.request("GET", route, { lastid: Math.trunc(lastId), details: withDetails ? "1" : null });
  const entries = mapList(items(response.json()), (e) => new ExclusionEntry(e));
  let complete: boolean | null = null;
  if (withDetails) {
    const header = response.header("x-oxisms-details");
    // Pas d'en-tête sur une liste vide (« 204 No Content ») : rien ne manque
    complete = header === null ? entries.length === 0 : header.trim() === "1";
  }
  return new ExclusionList(entries, complete);
}

/**
 * Add or remove phone numbers. The numbers are sent in the JSON body (never in the URL: they are
 * personal data and URLs end up in server logs).
 *
 * @internal
 */
export async function updateList(transport: Transport, method: "POST" | "DELETE", route: string, phoneNumbers: string | readonly string[]): Promise<ListUpdateResult> {
  const numbers = phoneNumberList(phoneNumbers);
  if (numbers.length === 0) {
    throw invalidArgument("Invalid phone number list.");
  }
  return new ListUpdateResult((await transport.request(method, route, {}, { PhoneNumbers: numbers })).json());
}

/**
 * Your unsubscribe list: the recipients who asked to receive no more SMS from you (answer "STOP",
 * unsubscribe link), plus the numbers you added yourself. These numbers are automatically removed from
 * your sendings (see SendingRecipient.FILTERED_UNSUBSCRIBED).
 *
 * Reached with `client.blacklistsAPI` (historical name). API routes: https://api.oxisms.com/doc/#/blacklist
 */
export class BlacklistsAPI {
  readonly #transport: Transport;

  /** @internal Use `client.blacklistsAPI`. */
  constructor(transport: Transport) {
    this.#transport = transport;
  }

  /**
   * Entries of your unsubscribe list, with the date each number was added and its origin
   * (GET /blacklist?details=1).
   *
   * @param lastId      Get only the entries added after this ID (-1, the default: the whole list).
   * @param withDetails false to skip the date and origin (faster on a long list).
   * @returns The entries (origin ExclusionEntry.SOURCE_SMS or SOURCE_MANUAL); empty if the list is empty.
   */
  async getBlacklistEntries(lastId = -1, withDetails = true): Promise<ExclusionList> {
    return fetchEntries(this.#transport, "/blacklist", lastId, withDetails);
  }

  /**
   * Phone numbers of your unsubscribe list (GET /blacklist), in international MSISDN format.
   *
   * @param lastId Get only the numbers added after this ID (-1, the default: the whole list).
   * @returns The numbers; an empty list if the list is empty.
   */
  async getBlacklistedPhoneNumbers(lastId = -1): Promise<string[]> {
    return (await fetchEntries(this.#transport, "/blacklist", lastId, false)).entries.map((e) => e.phoneNumber);
  }

  /**
   * Add phone numbers to your unsubscribe list (POST /blacklist).
   *
   * @param phoneNumbers A list of numbers, or numbers separated by ";".
   * @returns Numbers added (`ok`) and refused (`errors`); `success` is true if every number was added.
   * @throws {OxiSmsError} Code 666 (INVALID_ARGUMENT) if the list is empty (no request is sent), 400 if no number is valid.
   */
  async addToBlacklist(phoneNumbers: string | readonly string[]): Promise<ListUpdateResult> {
    return updateList(this.#transport, "POST", "/blacklist", phoneNumbers);
  }

  /**
   * Remove phone numbers from your unsubscribe list (DELETE /blacklist).
   *
   * @param phoneNumbers A list of numbers, or numbers separated by ";".
   * @returns Numbers removed (`ok`) and refused (`errors`).
   */
  async removeFromBlacklist(phoneNumbers: string | readonly string[]): Promise<ListUpdateResult> {
    return updateList(this.#transport, "DELETE", "/blacklist", phoneNumbers);
  }
}

/**
 * Your bounce list: the invalid phone numbers, detected after failed deliveries or added by you.
 * These numbers are automatically removed from your sendings (see SendingRecipient.FILTERED_BOUNCED).
 *
 * Reached with `client.bouncesAPI`. API routes: https://api.oxisms.com/doc/#/bouncelist
 */
export class BouncesAPI {
  readonly #transport: Transport;

  /** @internal Use `client.bouncesAPI`. */
  constructor(transport: Transport) {
    this.#transport = transport;
  }

  /**
   * Entries of your bounce list, with the date each number was added and its origin
   * (GET /bouncelist?details=1).
   *
   * @param lastId      Get only the entries added after this ID (-1, the default: the whole list).
   * @param withDetails false to skip the date and origin (faster on a long list).
   * @returns The entries (origin ExclusionEntry.SOURCE_DETECTED or SOURCE_MANUAL); empty if the list is empty.
   */
  async getBouncelistEntries(lastId = -1, withDetails = true): Promise<ExclusionList> {
    return fetchEntries(this.#transport, "/bouncelist", lastId, withDetails);
  }

  /**
   * Phone numbers of your bounce list (GET /bouncelist), in international MSISDN format.
   *
   * @param lastId Get only the numbers added after this ID (-1, the default: the whole list).
   * @returns The numbers; an empty list if the list is empty.
   */
  async getBouncedPhoneNumbers(lastId = -1): Promise<string[]> {
    return (await fetchEntries(this.#transport, "/bouncelist", lastId, false)).entries.map((e) => e.phoneNumber);
  }

  /**
   * Add phone numbers to your bounce list (POST /bouncelist).
   *
   * @param phoneNumbers A list of numbers, or numbers separated by ";".
   * @throws {OxiSmsError} Code 666 (INVALID_ARGUMENT) if the list is empty (no request is sent), 400 if no number is valid.
   */
  async addToBouncelist(phoneNumbers: string | readonly string[]): Promise<ListUpdateResult> {
    return updateList(this.#transport, "POST", "/bouncelist", phoneNumbers);
  }

  /**
   * Remove phone numbers from your bounce list (DELETE /bouncelist).
   *
   * @param phoneNumbers A list of numbers, or numbers separated by ";".
   */
  async removeFromBouncelist(phoneNumbers: string | readonly string[]): Promise<ListUpdateResult> {
    return updateList(this.#transport, "DELETE", "/bouncelist", phoneNumbers);
  }
}
