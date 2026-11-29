import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MessageStatus, OxiSmsError, StatisticsResult } from "../src/index.ts";
import { assertRoute, json, mock, noContent, rejection } from "./helpers.ts";

function statusItem(token: string, state = "delivered"): Record<string, unknown> {
  return {
    SendingId: "s1", Token: token, Sender: null, Recipient: "33600000001", Message: "Hi",
    StatusCode: "0", StatusDesc: "Message received", StatusDescFr: "Message reçu", StatusState: state,
    StatusUpdatedOn: "2026-11-20T10:00:05+01:00", SentOn: "2026-11-20T10:00:00+01:00", ScheduledDate: null,
  };
}

describe("trackingAPI: status", () => {
  it("gets the status by sending, token and recipient", async () => {
    const m = mock([json([statusItem("t1"), statusItem("t2", "failed")]), json([statusItem("t1")]), noContent(), json([statusItem("t1")])]);

    const list = await m.client.trackingAPI.getStatusBySendingId("s1");
    assertRoute(m, "GET", "/status");
    assert.deepEqual(m.query(), { sendingid: "s1" });
    assert.equal(list.length, 2);
    assert.ok(list[0] instanceof MessageStatus);
    assert.equal(list[0].isDelivered(), true);
    assert.equal(list[0].statusCode, 0);
    assert.equal(list[0].statusDescFr, "Message reçu");
    assert.equal(list[0].sentOn?.toISOString(), "2026-11-20T09:00:00.000Z");
    assert.equal(list[0].scheduledDate, null);
    assert.equal(list[1]?.statusState, MessageStatus.STATE_FAILED);
    assert.equal(list[1]?.isFailed(), true);

    assert.equal((await m.client.trackingAPI.getStatusByToken("t1"))?.token, "t1");
    assert.deepEqual(m.query(), { token: "t1" });
    assert.equal(await m.client.trackingAPI.getStatusByToken("unknown"), null);

    assert.equal((await m.client.trackingAPI.getStatusByRecipient("33600000001")).length, 1);
    assert.deepEqual(m.query(), { recipient: "33600000001" });
  });

  it("combines criteria and refuses a request without any", async () => {
    const m = mock([json([])]);
    await m.client.trackingAPI.getStatus({ sendingId: " s1 ", token: "t1", recipient: "" });
    assert.deepEqual(m.query(), { sendingid: "s1", token: "t1" });
    const e = await rejection(m.client.trackingAPI.getStatus({ sendingId: " " }));
    assert.equal(e.code, OxiSmsError.CODE_LIBRARY);
    assert.equal(e.reason, OxiSmsError.REASON_INVALID_ARGUMENT);
    assert.equal(e.httpStatus, null);
    assert.equal(e.isNetworkError, false);
    assert.equal(m.calls.length, 1);
  });

  it("reads an unknown state as 'unknown'", () => {
    const status = new MessageStatus({ StatusState: null });
    assert.equal(status.statusState, MessageStatus.STATE_UNKNOWN);
    assert.equal(status.isPending(), false);
  });

  it("reads every page of a period with the X-Next-After header", async () => {
    const m = mock([
      json([statusItem("t1"), statusItem("t2")], 200, { "X-Next-After": "1234" }),
      json([statusItem("t3")]),
    ]);
    const start = new Date("2026-11-01T00:00:00+01:00");
    const end = new Date("2026-12-01T00:00:00+01:00");
    const tokens: string[] = [];
    for await (const status of m.client.trackingAPI.getStatusForPeriod(start, end, 2)) {
      tokens.push(status.token);
    }
    assert.deepEqual(tokens, ["t1", "t2", "t3"]);
    assert.deepEqual(m.query(0), { start: "2026-11-01T00:00:00+01:00", end: "2026-12-01T00:00:00+01:00", limit: "2" });
    assert.deepEqual(m.query(1), { start: "2026-11-01T00:00:00+01:00", end: "2026-12-01T00:00:00+01:00", after: "1234", limit: "2" });
  });

  it("reads one page of a period", async () => {
    const m = mock([json([statusItem("t1")], 200, { "X-Next-After": "99" }), noContent()]);
    const page = await m.client.trackingAPI.getStatusPage("2026-11-01", "2026-11-02");
    assert.deepEqual(m.query(), { start: "2026-11-01", end: "2026-11-02" });
    assert.equal(page.hasMore, true);
    assert.equal(page.nextAfter, 99);
    assert.equal(page.length, 1);
    assert.equal([...page][0]?.token, "t1");
    const last = await m.client.trackingAPI.getStatusPage("2026-11-01", "2026-11-02", { after: 99, limit: 50 });
    assert.deepEqual(m.query(), { start: "2026-11-01", end: "2026-11-02", after: "99", limit: "50" });
    assert.equal(last.hasMore, false);
    assert.equal(last.nextAfter, null);
    assert.deepEqual(last.statuses, []);
  });

  it("lists the status codes", async () => {
    const m = mock([json([{ StatusCode: 0, StatusDesc: "Message received", StatusDescDetail: "Received on the phone.", StatusDescFr: "Message reçu", StatusDescDetailFr: "Reçu sur le mobile." }])]);
    const list = await m.client.trackingAPI.getStatusList();
    assertRoute(m, "GET", "/status/list");
    assert.equal(list[0]?.statusCode, 0);
    assert.equal(list[0]?.statusDescDetail, "Received on the phone.");
    assert.equal(list[0]?.statusDescDetailFr, "Reçu sur le mobile.");
  });
});

describe("trackingAPI: replies", () => {
  it("gets the replies by sending, message and period", async () => {
    const reply = { SendingId: "s1", Token: "t1", From: "33600000001", Message: "YES", ReceivedOn: "2026-11-20T11:00:00+01:00" };
    const m = mock([json([reply]), json([reply]), json([reply]), noContent()]);

    const replies = await m.client.trackingAPI.getRepliesForSending("s1");
    assertRoute(m, "GET", "/replies");
    assert.deepEqual(m.query(), { sendingid: "s1" });
    assert.equal(replies[0]?.message, "YES");
    assert.equal(replies[0]?.from, "33600000001");
    assert.equal(replies[0]?.receivedOn?.toISOString(), "2026-11-20T10:00:00.000Z");

    await m.client.trackingAPI.getRepliesForMessage("t1");
    assert.deepEqual(m.query(), { token: "t1" });

    await m.client.trackingAPI.getRepliesForPeriod(new Date("2026-11-01T00:00:00+01:00"), new Date("2026-11-08T00:00:00+01:00"));
    assert.deepEqual(m.query(), { start: "2026-11-01T00:00:00+01:00", end: "2026-11-08T00:00:00+01:00" });

    assert.deepEqual(await m.client.trackingAPI.getRepliesForSending("s2"), []);
  });

  it("needs both dates, and a criterion", async () => {
    const m = mock([]);
    assert.equal((await rejection(m.client.trackingAPI.getReplies({ start: new Date() }))).code, 666);
    assert.equal((await rejection(m.client.trackingAPI.getReplies({}))).code, 666);
    assert.equal(m.calls.length, 0);
  });
});

describe("trackingAPI: statistics", () => {
  it("gets the statistics by sending and by period", async () => {
    const stats = { SendingId: "s1", CampaignId: "c1", NbMessages: 10, NbDelivered: 7, NbFailed: 1, NbPending: 2, NbScheduled: 0, NbCancelled: 0, TotalCost: 10.5, FirstSentOn: "2026-11-20T10:00:00+01:00", LastStatusOn: null };
    const m = mock([
      json({ query: {}, data: [stats], SendingIdsNotFound: "s9" }),
      json({ query: { "X-StartDate": "2026-11-01T00:00:00+01:00", "x-enddate": "2026-12-01T00:00:00+01:00" }, data: [stats, stats], SendingIdsNotFound: "" }),
      noContent(),
      json({ query: {}, data: [], SendingIdsNotFound: ["s1", " s2 "] }),
    ]);

    const result = await m.client.trackingAPI.getStatistics(["s1", "s9"]);
    assertRoute(m, "GET", "/statistics");
    assert.deepEqual(m.query(), { sendingid: "s1,s9" });
    assert.ok(result instanceof StatisticsResult);
    assert.equal(result.length, 1);
    assert.deepEqual(result.sendingIdsNotFound, ["s9"]);
    const [s] = result;
    assert.equal(s?.campaignId, "c1");
    assert.equal(s?.nbDelivered, 7);
    assert.equal(s?.totalCost, 10.5);
    assert.equal(s?.lastStatusOn, null);
    assert.equal(result.startDate, null);

    const period = await m.client.trackingAPI.getStatisticsForPeriod(new Date("2026-11-01T00:00:00+01:00"));
    assert.deepEqual(m.query(), { start: "2026-11-01T00:00:00+01:00" });
    assert.equal(period.startDate?.toISOString(), "2026-10-31T23:00:00.000Z");
    assert.equal(period.endDate?.toISOString(), "2026-11-30T23:00:00.000Z");
    assert.deepEqual(period.sendingIdsNotFound, []);
    assert.equal(period.totals.nbMessages, 20);
    assert.equal(period.totals.totalCost, 21);

    assert.equal((await m.client.trackingAPI.getStatisticsForPeriod(null, new Date())).length, 0);
    assert.deepEqual((await m.client.trackingAPI.getStatistics("s1, s2")).sendingIdsNotFound, ["s1", "s2"]);
    assert.deepEqual(m.query(), { sendingid: "s1,s2" });
  });

  it("refuses a request without sending or date", async () => {
    const m = mock([]);
    assert.equal((await rejection(m.client.trackingAPI.getStatistics(" , "))).code, 666);
    assert.equal((await rejection(m.client.trackingAPI.getStatisticsForPeriod())).code, 666);
    assert.equal(m.calls.length, 0);
  });
});
