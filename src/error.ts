/** Details sent by the API with a machine-readable reason (decoded JSON). */
export type ErrorDetails = readonly unknown[] | Readonly<Record<string, unknown>>;

/** Everything an {@link OxiSmsError} can be built with. */
export interface OxiSmsErrorInit {
  /** Error code: the code sent by the API (its HTTP status), 0 for a network error, 666 for an error detected by the library. */
  code: number;
  /** HTTP status of the response, or null when no response was received. */
  httpStatus?: number | null;
  /** Machine-readable reason sent by the API ("Reason" field), e.g. "UNKNOWN_MERGE_FIELDS". */
  reason?: string | null;
  /** Details sent by the API with the reason ("Details" field). */
  details?: ErrorDetails | null;
  /** Raw body of the response, or null when no response was received. */
  responseBody?: string | null;
  /** True when no answer was received from the API (DNS error, timeout, connection refused...). */
  isNetworkError?: boolean;
  /** Original error (network errors, invalid JSON). */
  cause?: unknown;
}

/**
 * The only error thrown by this library for API and network failures.
 *
 * - `code`: the code sent by the API, which is the HTTP status (400, 401, 403, 404, 406...),
 *   0 for a network error, 666 ({@link OxiSmsError.CODE_LIBRARY}) for an error detected by the library
 *   itself (invalid argument, answer that is not valid JSON);
 * - `message`: the message sent by the API (in English);
 * - `reason`: a machine-readable reason, when the API gives one (e.g. "UNKNOWN_MERGE_FIELDS" when a
 *   merge field of the message is missing for some recipients); for an error detected by the library
 *   (code 666): INVALID_ARGUMENT or INVALID_RESPONSE; null otherwise (HTTP error without a reason, 429
 *   included, and network error: see `isNetworkError`);
 * - `details`: the details that come with the reason (e.g. for "UNKNOWN_MERGE_FIELDS":
 *   `[{ Field: "FirstName", MissingFor: 12 }]`);
 * - `httpStatus`: the HTTP status of the response (null for a network error);
 * - `responseBody`: the raw body of the response (null for a network error);
 * - `isNetworkError`: true for a DNS error, a timeout, a refused connection;
 * - `cause`: for a network error, the original error.
 *
 * Invalid arguments (invalid encoding, missing criterion, empty list of numbers...) are detected
 * before any request: code 666, reason INVALID_ARGUMENT. Only an invalid option of the client
 * constructor throws a standard `TypeError`.
 */
export class OxiSmsError extends Error {
  /** Reason sent by /send and /cost when the message uses merge fields that some recipients lack. */
  static readonly REASON_UNKNOWN_MERGE_FIELDS: "UNKNOWN_MERGE_FIELDS" = "UNKNOWN_MERGE_FIELDS";

  /** The API answered something that is not valid JSON: code 666. */
  static readonly REASON_INVALID_RESPONSE: "INVALID_RESPONSE" = "INVALID_RESPONSE";

  /** An argument given to the library is invalid (detected before any request): code 666. */
  static readonly REASON_INVALID_ARGUMENT: "INVALID_ARGUMENT" = "INVALID_ARGUMENT";

  /** Code used when no answer was received (network error). */
  static readonly CODE_NETWORK_ERROR: 0 = 0;

  /** Code used for the errors detected by the library (invalid argument, invalid answer). */
  static readonly CODE_LIBRARY: 666 = 666;

  /** The code sent by the API (its HTTP status), 0 for a network error, 666 for an error detected by the library. */
  readonly code: number;
  /** HTTP status of the response, or null if no response was received (network error). */
  readonly httpStatus: number | null;
  /** Machine-readable reason of the error, when the API gives one (see the REASON_* constants). */
  readonly reason: string | null;
  /** Details that come with the reason (decoded JSON), or null. */
  readonly details: ErrorDetails | null;
  /** Raw body of the response, or null if no response was received (network error). */
  readonly responseBody: string | null;
  /** True if no answer was received from the API (DNS error, timeout, connection refused...). */
  readonly isNetworkError: boolean;

  constructor(message: string, init: OxiSmsErrorInit) {
    super(message, init.cause === undefined ? undefined : { cause: init.cause });
    this.name = "OxiSmsError";
    this.code = init.code;
    this.httpStatus = init.httpStatus ?? null;
    this.reason = init.reason ?? null;
    this.details = init.details ?? null;
    this.responseBody = init.responseBody ?? null;
    this.isNetworkError = init.isNetworkError ?? false;
    // Node 18 ignore l'option « cause » de certaines sous-classes : on la pose à la main si besoin.
    if (init.cause !== undefined && this.cause === undefined) {
      Object.defineProperty(this, "cause", { value: init.cause, writable: true, configurable: true });
    }
  }

  /** Plain object with every field (JSON.stringify() of an Error keeps nothing by default). */
  toJSON(): Record<string, unknown> {
    const cause = this.cause;
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      httpStatus: this.httpStatus,
      reason: this.reason,
      details: this.details,
      responseBody: this.responseBody,
      isNetworkError: this.isNetworkError,
      cause: cause instanceof Error ? `${cause.name}: ${cause.message}` : cause ?? null,
    };
  }
}

/** An invalid argument, detected by the library before any request (code 666). @internal */
export function invalidArgument(message: string): OxiSmsError {
  return new OxiSmsError(message, { code: OxiSmsError.CODE_LIBRARY, reason: OxiSmsError.REASON_INVALID_ARGUMENT });
}
