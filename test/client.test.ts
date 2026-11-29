import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  BlacklistsAPI, BouncesAPI, HistoryAPI, OxiSmsClient, OxiSmsError, SendAPI, SendersAPI, ToolsAPI, TrackingAPI,
  UserAPI, VERSION,
} from "../src/index.ts";
import { apiError, json, mock, noContent, rejection } from "./helpers.ts";

const root = new URL("..", import.meta.url);

describe("client", () => {
  it("gives access to every component", () => {
    const client = new OxiSmsClient("login", "password");
    assert.ok(client.userAPI instanceof UserAPI);
    assert.ok(client.sendAPI instanceof SendAPI);
    assert.ok(client.sendersAPI instanceof SendersAPI);
    assert.ok(client.trackingAPI instanceof TrackingAPI);
    assert.ok(client.historyAPI instanceof HistoryAPI);
    assert.ok(client.blacklistsAPI instanceof BlacklistsAPI);
    assert.ok(client.bouncesAPI instanceof BouncesAPI);
    assert.ok(client.toolsAPI instanceof ToolsAPI);
    assert.equal(client.baseUrl, "https://api.oxisms.com");
    assert.equal(client.userAgent, `oxisms-js/${VERSION} (${navigator.userAgent})`);
    assert.match(client.userAgent, /^oxisms-js\/1\.0\.0 \((Node\.js|Deno)\/[\d.]+\)$/);
  });

  it("has the same version as package.json and jsr.json", () => {
    const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8")) as { version: string };
    const jsr = JSON.parse(readFileSync(new URL("jsr.json", root), "utf8")) as { version: string };
    assert.equal(VERSION, "1.0.0");
    assert.equal(pkg.version, VERSION);
    assert.equal(jsr.version, VERSION);
  });

  it("says \"JavaScript\" when the runtime gives no navigator.userAgent", () => {
    const saved = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    Object.defineProperty(globalThis, "navigator", { value: undefined, configurable: true, writable: true });
    try {
      assert.equal(new OxiSmsClient("l", "p", { userAgent: "App/1" }).userAgent, `oxisms-js/${VERSION} (JavaScript) App/1`);
    } finally {
      if (saved) {
        Object.defineProperty(globalThis, "navigator", saved);
      }
    }
  });

  it("does not leak the credentials when serialized", () => {
    const client = new OxiSmsClient("login", "secret-password");
    assert.ok(!JSON.stringify(client).includes(btoa("login:secret-password")));
  });

  it("sends standard Basic authentication, User-Agent and Accept headers", async () => {
    const m = mock([json({ CompanyName: "ACME" })], { userAgent: "MyApp/2.0" });
    await m.client.userAPI.getUser();
    const headers = m.call().headers;
    assert.equal(headers.get("Authorization"), "Basic " + Buffer.from("my-login:my-password").toString("base64"));
    assert.equal(headers.get("User-Agent"), `oxisms-js/${VERSION} (${navigator.userAgent}) MyApp/2.0`);
    assert.equal(headers.get("Accept"), "application/json");
    assert.equal(m.call().url.toString(), "https://api.oxisms.com/user");
  });

  it("encodes non Latin-1 credentials in UTF-8", async () => {
    let authorization: string | null = null;
    const client = new OxiSmsClient("login", "pässwörd€", {
      fetch: async (_input, init) => {
        authorization = new Headers(init?.headers).get("Authorization");
        return json({});
      },
    });
    await client.userAPI.getUser();
    assert.equal(authorization, "Basic " + Buffer.from("login:pässwörd€", "utf8").toString("base64"));
  });

  it("uses the baseUrl option", async () => {
    const m = mock([json({ CompanyName: "ACME" })], { baseUrl: "http://localhost:8080/" });
    await m.client.userAPI.getUser();
    assert.equal(m.call().url.toString(), "http://localhost:8080/user");
    assert.equal(m.client.baseUrl, "http://localhost:8080");
  });

  it("refuses unknown and invalid options", () => {
    assert.throws(() => new OxiSmsClient("l", "p", { timeoutMs: 10 } as never), TypeError);
    assert.throws(() => new OxiSmsClient("l", "p", { baseUrl: " " }), TypeError);
    assert.throws(() => new OxiSmsClient("l", "p", { timeout: -1 }), TypeError);
    assert.throws(() => new OxiSmsClient("l", "p", { maxRetries: 1.5 }), TypeError);
    assert.throws(() => new OxiSmsClient("l", "p", { fetch: "fetch" as never }), TypeError);
  });

  it("calls the given fetch bound to globalThis", async () => {
    let self: unknown = null;
    const client = new OxiSmsClient("l", "p", {
      fetch: function (this: unknown) {
        self = this;
        return Promise.resolve(json({}));
      },
    });
    await client.userAPI.getUser();
    assert.equal(self, globalThis);
  });
});

describe("transport", () => {
  it("retries on 429, honoring Retry-After", async () => {
    const m = mock([
      new Response(null, { status: 429, headers: { "Retry-After": "0" } }),
      new Response(null, { status: 429, headers: { "Retry-After": new Date(Date.now() - 1000).toUTCString() } }),
      json({ CompanyName: "ACME" }),
    ]);
    assert.equal((await m.client.userAPI.getUser()).companyName, "ACME");
    assert.equal(m.calls.length, 3);
  });

  it("gives up after maxRetries", async () => {
    const m = mock([new Response(null, { status: 429, headers: { "Retry-After": "0" } }), apiError(429, "Too many requests")], { maxRetries: 1 });
    const e = await rejection(m.client.userAPI.getUser());
    assert.equal(e.code, 429);
    assert.equal(e.httpStatus, 429);
    assert.equal(e.message, "Too many requests");
    assert.equal(m.calls.length, 2);
  });

  it("does not wait for a Retry-After longer than 60 seconds", async () => {
    const m = mock([new Response("", { status: 429, statusText: "Too Many Requests", headers: { "Retry-After": "3600" } })]);
    const e = await rejection(m.client.userAPI.getUser());
    assert.equal(e.code, 429);
    assert.equal(e.message, "429 Too Many Requests");
    assert.equal(m.calls.length, 1);
  });

  it("does not retry when maxRetries is 0", async () => {
    const m = mock([new Response(null, { status: 429, headers: { "Retry-After": "0" } })], { maxRetries: 0 });
    assert.equal((await rejection(m.client.userAPI.getUser())).code, 429);
    assert.equal(m.calls.length, 1);
  });

  it("turns a network error into an OxiSmsError", async () => {
    const cause = new TypeError("fetch failed");
    const m = mock([cause]);
    const e = await rejection(m.client.userAPI.getUser());
    assert.equal(e.code, 0);
    assert.equal(e.code, OxiSmsError.CODE_NETWORK_ERROR);
    assert.equal(e.isNetworkError, true);
    assert.equal(e.reason, null);
    assert.equal(e.cause, cause);
    assert.equal(e.httpStatus, null);
    assert.equal(e.responseBody, null);
    assert.match(e.message, /fetch failed/);
  });

  it("aborts a request after the timeout", async () => {
    const m = mock([
      (init) => new Promise<Response>((_resolve, reject) => {
        // Comme une vraie connexion, la requête en attente garde la boucle d'événements en vie
        // (le minuteur d'AbortSignal.timeout ne la retient pas).
        const pending = setTimeout(() => reject(new Error("The timeout did not abort the request.")), 5000);
        init.signal?.addEventListener("abort", () => {
          clearTimeout(pending);
          reject(init.signal?.reason);
        });
      }),
    ], { timeout: 20 });
    const e = await rejection(m.client.userAPI.getUser());
    assert.equal(e.isNetworkError, true);
    assert.equal(e.code, 0);
    assert.match(e.message, /no answer after 20 ms/);
  });

  it("sends no signal when the timeout is disabled", async () => {
    const m = mock([json({})], { timeout: 0 });
    await m.client.userAPI.getUser();
    assert.equal(m.call().signal, null);
  });

  it("keeps code, message, reason and details of an API error", async () => {
    const m = mock([apiError(400, "Unknown merge fields", {
      Reason: "UNKNOWN_MERGE_FIELDS",
      Details: [{ Field: "FirstName", MissingFor: 2 }],
    })]);
    const e = await rejection(m.client.sendAPI.sendJSON("{}"));
    assert.ok(e instanceof Error);
    assert.equal(e.name, "OxiSmsError");
    assert.equal(e.code, 400);
    assert.equal(e.message, "Unknown merge fields");
    assert.equal(e.reason, OxiSmsError.REASON_UNKNOWN_MERGE_FIELDS);
    assert.deepEqual(e.details, [{ Field: "FirstName", MissingFor: 2 }]);
    assert.equal(e.httpStatus, 400);
    assert.match(e.responseBody ?? "", /UNKNOWN_MERGE_FIELDS/);
    assert.equal(e.isNetworkError, false);
    const serialized = JSON.parse(JSON.stringify(e)) as Record<string, unknown>;
    assert.equal(serialized["reason"], "UNKNOWN_MERGE_FIELDS");
    assert.equal(serialized["message"], "Unknown merge fields");
  });

  it("keeps the Code of the body when it differs from the HTTP status", async () => {
    const m = mock([json({ Code: 406, Message: "Not enough credits" }, 400)]);
    const e = await rejection(m.client.sendAPI.sendJSON("{}"));
    assert.equal(e.code, 406);
    assert.equal(e.httpStatus, 400);
  });

  it("handles an error without JSON body", async () => {
    const m = mock([new Response("<html>Bad gateway</html>", { status: 502, statusText: "Bad Gateway" })]);
    const e = await rejection(m.client.userAPI.getUser());
    assert.equal(e.code, 502);
    assert.equal(e.message, "502 Bad Gateway");
    assert.equal(e.reason, null);
    assert.equal(e.details, null);
  });

  it("reports an invalid JSON answer with code 666", async () => {
    const m = mock([new Response("not json", { status: 200 })]);
    const e = await rejection(m.client.userAPI.getUser());
    assert.equal(e.code, 666);
    assert.equal(e.code, OxiSmsError.CODE_LIBRARY);
    assert.equal(e.reason, OxiSmsError.REASON_INVALID_RESPONSE);
    assert.equal(e.httpStatus, 200);
    assert.equal(e.responseBody, "not json");
    assert.ok(e.cause instanceof SyntaxError);
  });

  it("takes an empty JSON list as an answer, not an error", async () => {
    const m = mock([json([])]);
    assert.deepEqual(await m.client.blacklistsAPI.getBlacklistedPhoneNumbers(), []);
  });

  it("takes 204 No Content as an empty answer", async () => {
    const m = mock([noContent()]);
    assert.deepEqual(await m.client.sendAPI.getScheduled(), []);
  });
});

describe("portability", () => {
  // Le code de la lib ne doit utiliser que les API Web standard : rien de node:*, ni process, ni Buffer
  it("uses no Node.js API in src/", () => {
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) {
          walk(path);
        } else if (name.endsWith(".ts")) {
          files.push(path);
        }
      }
    };
    walk(new URL("src", root).pathname);
    assert.ok(files.length > 10);
    for (const file of files) {
      const code = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      assert.doesNotMatch(code, /from\s+["']node:|require\(|\bprocess\.|\bBuffer\b|\bDeno\.|\bBun\./, file);
      // Imports relatifs avec l'extension .ts (Deno, Node strip-types)
      for (const [, spec] of code.matchAll(/from\s+["'](\.[^"']*)["']/g)) {
        assert.match(spec ?? "", /\.ts$/, `${file}: ${spec}`);
      }
    }
  });
});
