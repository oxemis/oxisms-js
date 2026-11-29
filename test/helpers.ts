// Outils des tests : l'API est simulée par une fonction fetch, aucune requête ne quitte la machine.
import assert from "node:assert/strict";
import { OxiSmsClient, OxiSmsError, type OxiSmsClientOptions } from "../src/index.ts";

export interface RecordedCall {
  method: string;
  url: URL;
  headers: Headers;
  body: string | null;
  signal: AbortSignal | null;
}

/** An answer of the simulated API: a Response, an error thrown by fetch, or a function of the request. */
export type Answer = Response | Error | ((init: RequestInit) => Response | Promise<Response>);

export interface Mock {
  client: OxiSmsClient;
  calls: RecordedCall[];
  /** The last request (or the one at this index). */
  call(index?: number): RecordedCall;
  /** Query parameters of a request. */
  query(index?: number): Record<string, string>;
  /** JSON body of a request. */
  body(index?: number): unknown;
}

/** Client whose answers are taken, in order, from `queue`. */
export function mock(queue: Answer[], options: Omit<OxiSmsClientOptions, "fetch"> = {}): Mock {
  const calls: RecordedCall[] = [];
  const fetch = async (input: string, init: RequestInit = {}): Promise<Response> => {
    calls.push({
      method: init.method ?? "GET",
      url: new URL(input),
      headers: new Headers(init.headers),
      body: typeof init.body === "string" ? init.body : null,
      signal: init.signal ?? null,
    });
    const next = queue.shift();
    if (next === undefined) {
      throw new Error("Unexpected request: no answer left in the queue.");
    }
    if (next instanceof Error) {
      throw next;
    }
    return typeof next === "function" ? next(init) : next;
  };
  const call = (index = -1): RecordedCall => {
    assert.ok(calls.length > 0, "No request was sent.");
    const found = calls.at(index);
    assert.ok(found, `No request at index ${index}.`);
    return found;
  };
  return {
    client: new OxiSmsClient("my-login", "my-password", { ...options, fetch }),
    calls,
    call,
    query: (index = -1) => Object.fromEntries(call(index).url.searchParams),
    body: (index = -1) => JSON.parse(call(index).body ?? "null") as unknown,
  };
}

/** A JSON answer. */
export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...headers } });
}

export function noContent(): Response {
  return new Response(null, { status: 204 });
}

/** The error answer of the API ({"Code", "Message", ...}). */
export function apiError(code: number, message: string, extra: Record<string, unknown> = {}): Response {
  return json({ Code: code, Message: message, ...extra }, code);
}

/** The OxiSmsError thrown by `promise` (fails if it resolves or throws something else). */
export async function rejection(promise: Promise<unknown>): Promise<OxiSmsError> {
  try {
    await promise;
  } catch (e) {
    assert.ok(e instanceof OxiSmsError, `Unexpected ${String(e)}`);
    return e;
  }
  assert.fail("No error was thrown.");
}

/** Same route as expected. */
export function assertRoute(m: Mock, method: string, path: string, index = -1): void {
  const c = m.call(index);
  assert.equal(c.method, method);
  assert.equal(c.url.pathname, path);
}
