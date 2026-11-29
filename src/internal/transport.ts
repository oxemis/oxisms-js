import { OxiSmsError, type ErrorDetails } from "../error.ts";
import { isObject } from "./convert.ts";

/**
 * A function compatible with the global `fetch` (the default). Give your own to simulate the API in
 * your tests, or to go through a proxy.
 */
export type FetchFunction = (input: string, init?: RequestInit) => Promise<Response>;

/** Query parameters of a request: null and undefined values are not sent. */
export type Query = Record<string, string | number | null | undefined>;

/** Default URL of the API. */
export const DEFAULT_BASE_URL = "https://api.oxisms.com";

/** Default timeout of a request, in milliseconds. */
export const DEFAULT_TIMEOUT = 30_000;

/** Default number of retries when the API answers 429 (too many requests). */
export const DEFAULT_MAX_RETRIES = 3;

/** Longest wait accepted on a 429, in seconds: beyond, the error is thrown at once. */
const MAX_RETRY_AFTER = 60;

/**
 * A successful (2xx) answer of the API: status, headers and raw body.
 *
 * @internal
 */
export class ApiResponse {
  readonly status: number;
  readonly headers: Headers;
  readonly body: string;

  constructor(status: number, headers: Headers, body: string) {
    this.status = status;
    this.headers = headers;
    this.body = body;
  }

  /** Value of a response header (name compared without case), or null if absent. */
  header(name: string): string | null {
    return this.headers.get(name);
  }

  /** True for "204 No Content" (or an empty body): the API has nothing to return. */
  get isEmpty(): boolean {
    return this.status === 204 || this.body.trim() === "";
  }

  /**
   * Decoded JSON body, or null for an empty answer. A valid but "empty" JSON value ([], 0, false)
   * is returned as is.
   *
   * @throws {OxiSmsError} If the body is not valid JSON (code 666).
   */
  json(): unknown {
    if (this.isEmpty) {
      return null;
    }
    try {
      return JSON.parse(this.body) as unknown;
    } catch (e) {
      throw new OxiSmsError(`Invalid JSON answer from API: ${this.body.slice(0, 200)}`, {
        code: OxiSmsError.CODE_LIBRARY,
        reason: OxiSmsError.REASON_INVALID_RESPONSE,
        httpStatus: this.status,
        responseBody: this.body,
        cause: e,
      });
    }
  }
}

/** Settings of the transport (see OxiSmsClientOptions). @internal */
export interface TransportSettings {
  authorization: string;
  userAgent: string;
  baseUrl: string;
  timeout: number;
  maxRetries: number;
  fetch: FetchFunction;
}

/**
 * The single HTTP client shared by all the components of an OxiSmsClient.
 *
 * - "Authorization: Basic <base64(login:password)>" on every request;
 * - errors (4xx, 5xx) and network failures become an OxiSmsError;
 * - "429 Too Many Requests" is retried (maxRetries times), waiting for Retry-After.
 *
 * @internal Use the *API components of OxiSmsClient instead.
 */
export class Transport {
  readonly #settings: TransportSettings;

  constructor(settings: TransportSettings) {
    this.#settings = settings;
  }

  get baseUrl(): string {
    return this.#settings.baseUrl;
  }

  /**
   * Run a request and return the successful answer.
   *
   * @param method HTTP verb (GET, POST, DELETE).
   * @param route  Path of the route, e.g. "/user".
   * @param query  Query parameters (null and undefined values are not sent).
   * @param json   Body, sent as JSON ("Content-Type: application/json"); a string is sent as is.
   * @throws {OxiSmsError} On an API error (4xx, 5xx) or a network error.
   */
  async request(method: string, route: string, query: Query = {}, json?: unknown): Promise<ApiResponse> {
    const settings = this.#settings;
    const url = new URL(settings.baseUrl + route);
    for (const [name, value] of Object.entries(query)) {
      if (value !== null && value !== undefined) {
        url.searchParams.set(name, String(value));
      }
    }

    const headers: Record<string, string> = {
      "Authorization": settings.authorization,
      "User-Agent": settings.userAgent,
      "Accept": "application/json",
    };
    let body: string | undefined;
    if (json !== undefined) {
      body = typeof json === "string" ? json : JSON.stringify(json);
      headers["Content-Type"] = "application/json";
    }

    for (let attempt = 0; ; attempt++) {
      const init: RequestInit = { method, headers };
      if (body !== undefined) {
        init.body = body;
      }
      if (settings.timeout > 0) {
        init.signal = AbortSignal.timeout(settings.timeout);
      }

      let response: Response;
      let text: string;
      try {
        response = await settings.fetch(url.toString(), init);
        text = await response.text();
      } catch (e) {
        throw networkError(e, settings.timeout);
      }

      if (response.status === 429 && attempt < settings.maxRetries) {
        const wait = retryAfter(response.headers.get("Retry-After"));
        if (wait !== null) {
          if (wait > 0) {
            await new Promise((resolve) => setTimeout(resolve, Math.round(wait * 1000)));
          }
          continue;
        }
      }

      if (response.status >= 400) {
        throw errorFromResponse(response, text);
      }

      return new ApiResponse(response.status, response.headers, text);
    }
  }
}

/** DNS, timeout, connection refused...: no answer at all. */
function networkError(e: unknown, timeout: number): OxiSmsError {
  const name = e instanceof Error ? e.name : "";
  const detail = e instanceof Error ? e.message : String(e);
  const message = name === "TimeoutError"
    ? `Network error while calling the OxiSMS API: no answer after ${timeout} ms.`
    : `Network error while calling the OxiSMS API: ${detail}`;
  return new OxiSmsError(message, {
    code: OxiSmsError.CODE_NETWORK_ERROR,
    isNetworkError: true,
    cause: e,
  });
}

/** Seconds to wait before retrying a 429, or null if the wait is too long to retry. */
function retryAfter(header: string | null): number | null {
  const value = (header ?? "").trim();
  let wait: number;
  if (value === "") {
    wait = 1;
  } else if (/^\d+(\.\d+)?$/.test(value)) {
    wait = Number(value);
  } else {
    const date = Date.parse(value);
    wait = Number.isNaN(date) ? 1 : Math.max(0, (date - Date.now()) / 1000);
  }
  return wait > MAX_RETRY_AFTER ? null : wait;
}

/** Error answer of the API ({"Code": 400, "Message": "...", "Reason": "...", "Details": [...]}). */
function errorFromResponse(response: Response, body: string): OxiSmsError {
  const status = response.status;
  let message = `${status} ${response.statusText}`.trim();
  let code = status;
  let reason: string | null = null;
  let details: ErrorDetails | null = null;

  let json: unknown = null;
  try {
    json = JSON.parse(body) as unknown;
  } catch {
    // Pas du JSON (page d'erreur d'un proxy...) : on garde le statut HTTP
  }
  if (isObject(json)) {
    const fields = new Map(Object.entries(json).map(([k, v]) => [k.toLowerCase(), v]));
    const apiMessage = fields.get("message");
    if ((typeof apiMessage === "string" || typeof apiMessage === "number") && String(apiMessage) !== "") {
      message = String(apiMessage);
    }
    const apiCode = fields.get("code");
    if ((typeof apiCode === "number" || typeof apiCode === "string") && /^\d+$/.test(String(apiCode).trim())) {
      code = Number(String(apiCode).trim());
    }
    const apiReason = fields.get("reason");
    if (typeof apiReason === "string" || typeof apiReason === "number") {
      reason = String(apiReason);
    }
    const apiDetails = fields.get("details");
    if (Array.isArray(apiDetails)) {
      details = apiDetails;
    } else if (isObject(apiDetails)) {
      details = apiDetails;
    }
  }

  return new OxiSmsError(message, { code, httpStatus: status, reason, details, responseBody: body });
}

/** "Basic <base64(login:password)>", UTF-8 safe (btoa alone only takes Latin-1). */
export function basicAuthorization(login: string, password: string): string {
  const bytes = new TextEncoder().encode(`${login}:${password}`);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return `Basic ${btoa(binary)}`;
}
