import { Fields, toBool, toNullableStr, toStr } from "../internal/convert.ts";

/**
 * Analysis of a phone number, as returned by GET /tools/msisdn
 * (https://api.oxisms.com/doc/#/tools/get_tools_msisdn). Only the format is checked: a valid number
 * may not exist.
 */
export class PhoneNumberInfo {
  /** The phone number as you gave it (e.g. "06.01.02.03.04"). */
  readonly originalPhoneNumber: string;
  /** The number in international MSISDN format (e.g. "33601020304"). */
  readonly msisdn: string | null;
  /** The number in national format, to call it from within its country (e.g. "0601020304"). */
  readonly nationalNumber: string | null;
  /** International dialing code of the country of the number (e.g. "33"). */
  readonly countryCode: string | null;
  /** ISO code of the country of the number (e.g. "FR"). */
  readonly countryIso: string | null;
  /** True if the format of the number is valid (its existence is not checked). */
  readonly isValid: boolean;
  /** True if the number is a mobile phone. */
  readonly isMobile: boolean;

  constructor(raw: unknown = {}) {
    const f = new Fields(raw);
    // L'API envoie « PhoneNumber » (sa doc dit « OriginalPhoneNumber ») : les deux sont lus
    this.originalPhoneNumber = toStr(f.get("PhoneNumber", "OriginalPhoneNumber"));
    this.msisdn = toNullableStr(f.get("MSISDN"));
    this.nationalNumber = toNullableStr(f.get("NationalNumber"));
    this.countryCode = toNullableStr(f.get("CountryCode"));
    this.countryIso = toNullableStr(f.get("CountryISO"));
    this.isValid = toBool(f.get("IsValid"));
    this.isMobile = toBool(f.get("IsMobile"));
  }
}

/**
 * A short URL, as returned by GET /shortenurl (https://api.oxisms.com/doc/#/send/get_shortenurl).
 */
export class ShortenedUrl {
  /** The URL you wanted to shorten. */
  readonly originalUrl: string;
  /** The short URL, with "https://" (e.g. "https://ssms.fr/l/2j5u6n"). */
  readonly shortenedUrl: string;
  /**
   * The short URL to put in your message, without "https://" (e.g. "ssms.fr/l/2j5u6n"): phones
   * recognize it as a link and it saves 8 characters.
   */
  readonly shortenedUrlSms: string;

  constructor(raw: unknown = {}) {
    const f = new Fields(raw);
    this.originalUrl = toStr(f.get("OriginalUrl"));
    this.shortenedUrl = toStr(f.get("ShortenedUrl"));
    this.shortenedUrlSms = toStr(f.get("ShortenedUrlSMS"));
  }
}
