import { BlacklistsAPI, BouncesAPI } from "./components/exclusion.ts";
import { HistoryAPI } from "./components/history.ts";
import { SendAPI } from "./components/send.ts";
import { SendersAPI } from "./components/senders.ts";
import { ToolsAPI } from "./components/tools.ts";
import { TrackingAPI } from "./components/tracking.ts";
import { UserAPI } from "./components/user.ts";
import {
  basicAuthorization, DEFAULT_BASE_URL, DEFAULT_MAX_RETRIES, DEFAULT_TIMEOUT, Transport, type FetchFunction,
} from "./internal/transport.ts";
import { VERSION } from "./version.ts";

/** Optional settings of {@link OxiSmsClient}. */
export interface OxiSmsClientOptions {
  /** URL of the API (default "https://api.oxisms.com"). */
  baseUrl?: string | undefined;
  /** Maximum duration of a request, in milliseconds (default 30000; 0 to disable). */
  timeout?: number | undefined;
  /**
   * Retries when the API answers "429 Too Many Requests", waiting for its Retry-After header (up to
   * 60 seconds; default 3, 0 to disable).
   */
  maxRetries?: number | undefined;
  /** Text added at the end of the User-Agent header (e.g. "MyApp/2.0"). */
  userAgent?: string | undefined;
  /**
   * A function compatible with `fetch` (default: the global `fetch`): to simulate the API in your
   * tests, or to go through a proxy.
   */
  fetch?: FetchFunction | undefined;
}

const OPTIONS = ["baseUrl", "timeout", "maxRetries", "userAgent", "fetch"];

/**
 * Client of the OxiSMS API (https://api.oxisms.com/doc/).
 *
 * Each feature of the API is reached through a property:
 *
 * - userAPI       : your account (company name, credits, rates)
 * - sendAPI       : send SMS now or later, compute their cost, list and cancel scheduled sendings
 * - sendersAPI    : your custom senders (list, add, remove)
 * - trackingAPI   : delivery status of your messages, replies of your recipients, statistics
 * - historyAPI    : the sendings made on your account
 * - blacklistsAPI : your unsubscribe list (recipients who asked to receive no more SMS)
 * - bouncesAPI    : your bounce list (invalid phone numbers)
 * - toolsAPI      : phone number analysis, URL shortener, API health check
 *
 * Every method is async and throws an {@link OxiSmsError} when the API refuses the request or
 * can't be reached.
 */
export class OxiSmsClient {
  readonly userAPI: UserAPI;
  readonly sendAPI: SendAPI;
  readonly sendersAPI: SendersAPI;
  readonly trackingAPI: TrackingAPI;
  readonly historyAPI: HistoryAPI;
  readonly blacklistsAPI: BlacklistsAPI;
  readonly bouncesAPI: BouncesAPI;
  readonly toolsAPI: ToolsAPI;

  /** URL of the API, without trailing slash (e.g. "https://api.oxisms.com"). */
  readonly baseUrl: string;

  /** User-Agent sent with each request (e.g. "oxisms-js/1.0.0 (Node.js/22) MyApp/2.0"). */
  readonly userAgent: string;

  /**
   * @param apiLogin    Your API login (create API keys in https://account.oxemis.com).
   * @param apiPassword Your API password.
   * @param options     Optional settings (see {@link OxiSmsClientOptions}).
   * @throws {TypeError} If an option is unknown or invalid.
   */
  constructor(apiLogin: string, apiPassword: string, options: OxiSmsClientOptions = {}) {
    for (const name of Object.keys(options)) {
      if (!OPTIONS.includes(name)) {
        throw new TypeError(`Unknown option '${name}' (accepted: ${OPTIONS.join(", ")}).`);
      }
    }

    const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
    if (typeof baseUrl !== "string" || baseUrl.trim() === "") {
      throw new TypeError("Option 'baseUrl' must be a non-empty string.");
    }
    this.baseUrl = baseUrl.trim().replace(/\/+$/, "");

    const timeout = options.timeout ?? DEFAULT_TIMEOUT;
    if (typeof timeout !== "number" || !Number.isFinite(timeout) || timeout < 0) {
      throw new TypeError("Option 'timeout' must be a positive number of milliseconds.");
    }

    const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    if (!Number.isInteger(maxRetries) || maxRetries < 0) {
      throw new TypeError("Option 'maxRetries' must be a positive integer.");
    }

    const suffix = (options.userAgent ?? "").trim();
    this.userAgent = `oxisms-js/${VERSION} (${environment()})` + (suffix === "" ? "" : ` ${suffix}`);

    const customFetch = options.fetch;
    if (customFetch !== undefined && typeof customFetch !== "function") {
      throw new TypeError("Option 'fetch' must be a function compatible with fetch.");
    }
    // Appel toujours rattaché à globalThis : certains moteurs (Workers) refusent un fetch « détaché »
    const fetchFunction: FetchFunction = customFetch
      ? (input, init) => customFetch.call(globalThis, input, init)
      : (input, init) => globalThis.fetch(input, init);

    const transport = new Transport({
      authorization: basicAuthorization(apiLogin, apiPassword),
      userAgent: this.userAgent,
      baseUrl: this.baseUrl,
      timeout,
      maxRetries,
      fetch: fetchFunction,
    });

    this.userAPI = new UserAPI(transport);
    this.sendAPI = new SendAPI(transport);
    this.sendersAPI = new SendersAPI(transport);
    this.trackingAPI = new TrackingAPI(transport);
    this.historyAPI = new HistoryAPI(transport);
    this.blacklistsAPI = new BlacklistsAPI(transport);
    this.bouncesAPI = new BouncesAPI(transport);
    this.toolsAPI = new ToolsAPI(transport);
  }
}

/**
 * Runtime of the client, as given by `navigator.userAgent` ("Node.js/22", "Deno/2.9.8", "Bun/1.2.0",
 * "Cloudflare-Workers"), or "JavaScript" when the runtime does not tell.
 */
function environment(): string {
  const nav = (globalThis as { navigator?: { userAgent?: unknown } }).navigator;
  const ua = typeof nav?.userAgent === "string" ? nav.userAgent.replace(/[()\r\n]/g, "").trim() : "";
  return ua === "" ? "JavaScript" : ua;
}
