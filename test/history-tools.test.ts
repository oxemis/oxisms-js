import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { HistoryAPI, HistoryEntry } from "../src/index.ts";
import { assertRoute, json, mock, noContent, rejection } from "./helpers.ts";

function entry(id: string): Record<string, unknown> {
  return { SendingId: id, SentOn: "2026-11-20T10:00:00+01:00", ScheduledDate: null, Sender: "ACME", TotalRecipients: 10, TotalCost: 10.5, Campaign: "Promo", SampleMessage: "Hi", Type: "API", Source: "API", API: true };
}

describe("historyAPI", () => {
  it("gets the sendings of a period with filters", async () => {
    const m = mock([json({ query: { "x-startdate": "2026-11-13T10:00:00+01:00", "x-enddate": "2026-11-20T10:00:00+01:00" }, data: [entry("s1"), entry("s2")] })]);
    const result = await m.client.historyAPI.getHistory({
      start: new Date("2026-11-13T10:00:00+01:00"), type: HistoryAPI.TYPE_API, source: HistoryAPI.SOURCE_API,
    });
    assertRoute(m, "GET", "/history");
    assert.deepEqual(m.query(), { start: "2026-11-13T10:00:00+01:00", type: "api", source: "api" });
    assert.equal(result.length, 2);
    assert.equal(result.endDate?.toISOString(), "2026-11-20T09:00:00.000Z");
    const [first] = result;
    assert.ok(first instanceof HistoryEntry);
    assert.equal(first.type, HistoryEntry.TYPE_API);
    assert.equal(first.source, HistoryEntry.SOURCE_API);
    assert.equal(first.isApi, true);
    assert.equal(first.totalRecipients, 10);
    assert.equal(first.totalCost, 10.5);
    assert.equal(first.sender, "ACME");
  });

  it("reads the single object sent for one sending", async () => {
    const m = mock([json({ query: {}, data: entry("s1") }), noContent()]);
    assert.equal((await m.client.historyAPI.getSending("s1", { start: "2026-10-01", end: "2026-11-30" }))?.sendingId, "s1");
    assert.deepEqual(m.query(), { start: "2026-10-01", end: "2026-11-30", sendingid: "s1" });
    assert.equal(await m.client.historyAPI.getSending("s2"), null);
    assert.equal((await rejection(m.client.historyAPI.getSending(""))).code, 666);
    assert.equal(m.calls.length, 2);
  });

  it("reads an empty history (data: [] or 204)", async () => {
    const m = mock([json({ query: {}, data: [] }), noContent()]);
    assert.equal((await m.client.historyAPI.getHistory()).length, 0);
    assert.deepEqual(m.query(), {});
    assert.equal((await m.client.historyAPI.getHistory()).length, 0);
  });

  it("refuses an invalid filter without any request", async () => {
    const m = mock([]);
    assert.equal((await rejection(m.client.historyAPI.getHistory({ type: "sms" as never }))).code, 666);
    assert.equal((await rejection(m.client.historyAPI.getHistory({ source: "web" as never }))).reason, "INVALID_ARGUMENT");
    assert.equal(m.calls.length, 0);
  });
});

describe("toolsAPI", () => {
  it("reads /health as plain text", async () => {
    const m = mock([new Response("OK", { headers: { "Content-Type": "text/html" } }), new Response("KO")]);
    assert.equal(await m.client.toolsAPI.isApiHealthy(), true);
    assertRoute(m, "GET", "/health");
    assert.equal(await m.client.toolsAPI.isApiHealthy(), false);
  });

  it("reads the real field names of /tools/msisdn (PhoneNumber, CountryIso)", async () => {
    const m = mock([json([
      { PhoneNumber: "06.01.02.03.04", MSISDN: "33601020304", NationalNumber: "0601020304", CountryCode: 33, CountryIso: "FR", IsValid: true, IsMobile: true },
      { PhoneNumber: "12", MSISDN: "", NationalNumber: "", CountryCode: null, CountryIso: null, IsValid: false, IsMobile: false },
    ])]);
    const list = await m.client.toolsAPI.getPhoneNumbersInfo(["06.01.02.03.04", "12"], "BE");
    assertRoute(m, "GET", "/tools/msisdn");
    assert.deepEqual(m.query(), { phonenumbers: "06.01.02.03.04;12", countrycode: "BE" });
    const [first, second] = list;
    assert.equal(first?.originalPhoneNumber, "06.01.02.03.04");
    assert.equal(first?.msisdn, "33601020304");
    assert.equal(first?.nationalNumber, "0601020304");
    assert.equal(first?.countryCode, "33");
    assert.equal(first?.countryIso, "FR");
    assert.equal(first?.isValid, true);
    assert.equal(first?.isMobile, true);
    assert.equal(second?.isValid, false);
    assert.equal(second?.countryIso, null);
  });

  it("analyses one number, documented field names also read", async () => {
    const m = mock([json([{ OriginalPhoneNumber: "0601020304", MSISDN: "33601020304", CountryISO: "FR", IsValid: true }])]);
    const info = await m.client.toolsAPI.getPhoneNumberInfo("0601020304");
    assert.deepEqual(m.query(), { phonenumbers: "0601020304", countrycode: "FR" });
    assert.equal(info?.originalPhoneNumber, "0601020304");
    assert.equal(info?.countryIso, "FR");
    assert.deepEqual(await m.client.toolsAPI.getPhoneNumbersInfo([]), []);
    assert.equal(m.calls.length, 1);
  });

  it("reads /shortenurl as an object (and as the documented list)", async () => {
    const answer = { OriginalUrl: "https://example.com/a/very/long/url", ShortenedUrl: "https://ssms.fr/l/2j5u6n", ShortenedUrlSMS: "ssms.fr/l/2j5u6n" };
    const m = mock([json(answer), json([answer])]);
    const url = await m.client.toolsAPI.shortenUrl("https://example.com/a/very/long/url");
    assertRoute(m, "GET", "/shortenurl");
    assert.deepEqual(m.query(), { url: "https://example.com/a/very/long/url" });
    assert.equal(url.shortenedUrl, "https://ssms.fr/l/2j5u6n");
    assert.equal(url.shortenedUrlSms, "ssms.fr/l/2j5u6n");
    assert.equal(url.originalUrl, "https://example.com/a/very/long/url");
    assert.equal((await m.client.toolsAPI.shortenUrl("https://example.com/a/very/long/url")).shortenedUrlSms, "ssms.fr/l/2j5u6n");
  });
});
