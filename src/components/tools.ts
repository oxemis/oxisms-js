import { isObject, mapList, phoneNumberList } from "../internal/convert.ts";
import type { Transport } from "../internal/transport.ts";
import { PhoneNumberInfo, ShortenedUrl } from "../objects/tools.ts";

/**
 * Tools: phone number analysis, URL shortener, health check of the API. Reached with `client.toolsAPI`.
 * API routes: https://api.oxisms.com/doc/#/tools
 */
export class ToolsAPI {
  readonly #transport: Transport;

  /** @internal Use `client.toolsAPI`. */
  constructor(transport: Transport) {
    this.#transport = transport;
  }

  /**
   * True if the API answers (GET /health, no authentication needed). Only tells that the API is up:
   * use userAPI.getUser() to check your credentials.
   *
   * @throws {OxiSmsError} On a network error or if the API answers with an error.
   */
  async isApiHealthy(): Promise<boolean> {
    // Réponse en texte brut (« OK »), pas du JSON
    return (await this.#transport.request("GET", "/health")).body.trim() === "OK";
  }

  /**
   * Analyse phone numbers: international and national formats, country, mobile or not
   * (GET /tools/msisdn). Only the format is checked, not the existence of the number.
   *
   * @param phoneNumbers A list of numbers, or numbers separated by ";".
   * @param countryCode  ISO code of the country the numbers are called from (default "FR"): numbers
   *                     in national format are read as numbers of that country.
   * @returns One item per number, in the same order (no request for an empty list).
   */
  async getPhoneNumbersInfo(phoneNumbers: string | readonly string[], countryCode = "FR"): Promise<PhoneNumberInfo[]> {
    const numbers = phoneNumberList(phoneNumbers);
    if (numbers.length === 0) {
      return [];
    }
    // GET seulement : pour cette route, les numéros ne peuvent passer que dans l'URL
    const response = await this.#transport.request("GET", "/tools/msisdn", { phonenumbers: numbers.join(";"), countrycode: countryCode });
    return mapList(response.json(), (i) => new PhoneNumberInfo(i));
  }

  /**
   * Analyse one phone number (GET /tools/msisdn).
   *
   * @param countryCode ISO code of the country the number is called from (default "FR").
   */
  async getPhoneNumberInfo(phoneNumber: string, countryCode = "FR"): Promise<PhoneNumberInfo | null> {
    return (await this.getPhoneNumbersInfo([phoneNumber], countryCode))[0] ?? null;
  }

  /**
   * A short URL (up to 17 characters) for a long one (GET /shortenurl). It also makes safe some URLs
   * refused by mobile operators (other URL shorteners for example). Put `shortenedUrlSms` in your message.
   */
  async shortenUrl(url: string): Promise<ShortenedUrl> {
    let result = (await this.#transport.request("GET", "/shortenurl", { url })).json();
    if (Array.isArray(result)) {
      // La doc décrit une liste : on lit son premier élément si l'API en envoie une un jour
      result = result[0];
    }
    return new ShortenedUrl(isObject(result) ? result : {});
  }
}
