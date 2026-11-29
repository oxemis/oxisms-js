import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ExclusionEntry, ExclusionList } from "../src/index.ts";
import { assertRoute, json, mock, noContent, rejection } from "./helpers.ts";

describe("blacklistsAPI (unsubscribe list)", () => {
  it("reads the numbers from the bare list of the API", async () => {
    const m = mock([json([{ Id: 7, PhoneNumber: "33600000001" }, { Id: 9, PhoneNumber: "33600000002" }]), noContent()]);
    assert.deepEqual(await m.client.blacklistsAPI.getBlacklistedPhoneNumbers(5), ["33600000001", "33600000002"]);
    assertRoute(m, "GET", "/blacklist");
    assert.deepEqual(m.query(), { lastid: "5" });
    assert.deepEqual(await m.client.blacklistsAPI.getBlacklistedPhoneNumbers(), []);
  });

  it("also reads a {data: [...]} envelope", async () => {
    const m = mock([json({ query: {}, data: [{ Id: 1, PhoneNumber: "33600000001" }] })]);
    assert.deepEqual(await m.client.blacklistsAPI.getBlacklistedPhoneNumbers(), ["33600000001"]);
  });

  it("reads the entries with their details and the x-oxisms-details header", async () => {
    const m = mock([json([
      { Id: 7, PhoneNumber: "33600000001", DateAdded: "2026-11-16T10:00:00+01:00", Source: "sms" },
      { Id: 9, PhoneNumber: "33600000002", DateAdded: null, Source: null },
    ], 200, { "x-oxisms-details": "0" })]);
    const list = await m.client.blacklistsAPI.getBlacklistEntries();
    assert.deepEqual(m.query(), { lastid: "-1", details: "1" });
    assert.ok(list instanceof ExclusionList);
    assert.equal(list.length, 2);
    assert.equal(list.detailsComplete, false);
    assert.equal(list.lastId, 9);
    const [first, second] = [...list];
    assert.ok(first instanceof ExclusionEntry);
    assert.equal(first.source, ExclusionEntry.SOURCE_SMS);
    assert.equal(first.dateAdded?.toISOString(), "2026-11-16T09:00:00.000Z");
    assert.equal(second?.dateAdded, null);
    assert.equal(second?.source, null);
    const serialized = JSON.parse(JSON.stringify(list)) as { entries: { dateAdded: string }[]; lastId: number };
    assert.equal(serialized.entries[0]?.dateAdded, "2026-11-16T09:00:00.000Z");
    assert.equal(serialized.lastId, 9);
  });

  it("adds numbers, sent in the JSON body and never in the URL", async () => {
    const m = mock([json({ OK: ["33600000001", "33600000002"], ERRORS: [] })]);
    const result = await m.client.blacklistsAPI.addToBlacklist("+33600000001; +33600000002");
    assertRoute(m, "POST", "/blacklist");
    assert.equal(m.call().url.search, "");
    assert.equal(m.call().headers.get("Content-Type"), "application/json");
    assert.deepEqual(m.body(), { PhoneNumbers: ["+33600000001", "+33600000002"] });
    assert.equal(result.success, true);
    assert.deepEqual(result.ok, ["33600000001", "33600000002"]);
  });

  it("reads a {OK, ERRORS} answer without Code: refused numbers are not an exception", async () => {
    const m = mock([json({ OK: ["33600000001"], ERRORS: ["12"] })]);
    const result = await m.client.blacklistsAPI.addToBlacklist(["+33600000001", "12"]);
    assert.equal(result.success, false);
    assert.deepEqual(result.ok, ["33600000001"]);
    assert.deepEqual(result.errors, [{ item: "12", reason: null }]);
  });

  it("removes numbers", async () => {
    const m = mock([json({ OK: ["33600000001"], ERRORS: [] })]);
    assert.equal((await m.client.blacklistsAPI.removeFromBlacklist(["+33600000001"])).success, true);
    assertRoute(m, "DELETE", "/blacklist");
    assert.deepEqual(m.body(), { PhoneNumbers: ["+33600000001"] });
  });

  it("refuses an empty list of numbers without any request", async () => {
    const m = mock([]);
    assert.equal((await rejection(m.client.blacklistsAPI.addToBlacklist(" ; "))).code, 666);
    assert.equal((await rejection(m.client.bouncesAPI.removeFromBouncelist([]))).code, 666);
    assert.equal(m.calls.length, 0);
  });
});

describe("bouncesAPI (bounce list)", () => {
  it("covers every route of /bouncelist", async () => {
    const m = mock([
      json([{ Id: 3, PhoneNumber: "33600000009", DateAdded: "2026-11-01T08:00:00+01:00", Source: "detected" }], 200, { "x-oxisms-details": "1" }),
      json([{ Id: 3, PhoneNumber: "33600000009" }]),
      json({ OK: ["33600000009"], ERRORS: [] }),
      json({ OK: ["33600000009"], ERRORS: [] }),
    ]);
    const list = await m.client.bouncesAPI.getBouncelistEntries();
    assertRoute(m, "GET", "/bouncelist");
    assert.equal(list.detailsComplete, true);
    assert.equal(list.entries[0]?.source, ExclusionEntry.SOURCE_DETECTED);
    assert.deepEqual(await m.client.bouncesAPI.getBouncedPhoneNumbers(), ["33600000009"]);
    assert.deepEqual(m.query(), { lastid: "-1" });
    assert.equal((await m.client.bouncesAPI.addToBouncelist("+33600000009")).success, true);
    assertRoute(m, "POST", "/bouncelist");
    assert.deepEqual(m.body(), { PhoneNumbers: ["+33600000009"] });
    assert.equal((await m.client.bouncesAPI.removeFromBouncelist("+33600000009")).success, true);
    assertRoute(m, "DELETE", "/bouncelist");
  });

  it("reads entries without details, and an empty list (204)", async () => {
    const m = mock([json([{ Id: 1, PhoneNumber: "33600000001" }]), noContent()]);
    const list = await m.client.bouncesAPI.getBouncelistEntries(-1, false);
    assert.deepEqual(m.query(), { lastid: "-1" });
    assert.equal(list.detailsComplete, null);
    const empty = await m.client.bouncesAPI.getBouncelistEntries();
    assert.equal(empty.length, 0);
    assert.equal(empty.detailsComplete, true);
    assert.equal(empty.lastId, null);
  });

  it("takes a 204 answer to an update as a success", async () => {
    const m = mock([noContent()]);
    const result = await m.client.bouncesAPI.removeFromBouncelist("+33600000009");
    assert.equal(result.success, true);
    assert.deepEqual(result.ok, []);
  });
});
