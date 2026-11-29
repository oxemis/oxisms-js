import { Fields, mapList, toNullableNumber, toNullableStr, toNumber, toStr } from "../internal/convert.ts";
import { parisDay, parseDay } from "../internal/dates.ts";

/** Cost of one SMS sent to a destination (one item of {@link User.rates}). */
export interface Rate {
  /** Name of the destination, e.g. "Belgium". */
  readonly country: string | null;
  /** International dialing code, e.g. "32". */
  readonly countryCode: string | null;
  /** Cost, in credits, of each SMS sent to this destination, e.g. 1.7. */
  readonly cost: number | null;
}

/**
 * Your OxiSMS account, as returned by GET /user (https://api.oxisms.com/doc/#/user).
 */
export class User {
  /** Name of the company or the organization. */
  readonly companyName: string;

  /** Exact number of remaining credits (may have decimals: some destinations cost 1.7 credits). */
  readonly credits: number;

  /**
   * Last day of validity of your credits, INCLUDED, as "YYYY-MM-DD" (a day of Paris time), or null if
   * your credits do not expire. Your credits can still be used during that whole day: to check
   * whether they are still valid, use {@link User.isCreditsValidOn} rather than comparing dates.
   */
  readonly creditsValidBefore: string | null;

  /** Cost of one SMS, per destination. */
  readonly rates: Rate[];

  /** @param raw JSON answer of GET /user (field names compared without case). */
  constructor(raw: unknown = {}) {
    const f = new Fields(raw);
    this.companyName = toStr(f.get("CompanyName"));
    this.credits = toNumber(f.get("Credits"));
    this.creditsValidBefore = parseDay(f.get("CreditsValidBefore"));
    this.rates = mapList(f.get("Rates"), (item): Rate => {
      const r = new Fields(item);
      const code = toNullableStr(r.get("CountryCode"));
      return {
        country: toNullableStr(r.get("Country")),
        countryCode: code === null ? null : code.replace(/^\+/, ""),
        cost: toNullableNumber(r.get("Cost")),
      };
    });
  }

  /**
   * True if the credits can be used on the given day (today by default), the last day of validity
   * included. Days are compared in Paris time.
   */
  isCreditsValidOn(date: Date = new Date()): boolean {
    if (this.creditsValidBefore === null) {
      return true;
    }
    return parisDay(date) <= this.creditsValidBefore;
  }

  /**
   * Cost (in credits) of one SMS sent to this international dialing code (e.g. 33 or "33" or "+33"),
   * or null if the destination is not covered.
   */
  getRateForCountryCode(countryCode: number | string): number | null {
    const wanted = String(countryCode).trim().replace(/^\+/, "");
    return this.rates.find((rate) => rate.countryCode === wanted)?.cost ?? null;
  }
}
