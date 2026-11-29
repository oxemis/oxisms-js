import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertRoute, json, mock, noContent, rejection } from "./helpers.ts";

describe("sendersAPI", () => {
  it("lists the senders by status", async () => {
    const m = mock([json({ OK: ["ACME", "Promo"], PENDING: ["NewOne"], BLOCKED: ["Bank"] })]);
    const senders = await m.client.sendersAPI.getSenders();
    assertRoute(m, "GET", "/senders");
    assert.deepEqual(senders.validated, ["ACME", "Promo"]);
    assert.deepEqual(senders.pending, ["NewOne"]);
    assert.deepEqual(senders.blocked, ["Bank"]);
    assert.equal(senders.isValidated("acme"), true);
    assert.equal(senders.isValidated("NewOne"), false);
  });

  it("reads empty lists", async () => {
    const m = mock([json({ OK: [], PENDING: [], BLOCKED: [] })]);
    const senders = await m.client.sendersAPI.getSenders();
    assert.deepEqual([senders.validated, senders.pending, senders.blocked], [[], [], []]);
  });

  it("adds a sender", async () => {
    const m = mock([json({ OK: ["ACME"], ERRORS: [] })]);
    const result = await m.client.sendersAPI.addSender("ACME");
    assertRoute(m, "POST", "/senders");
    assert.deepEqual(m.query(), { sender: "ACME" });
    assert.equal(result.success, true);
    assert.deepEqual(result.ok, ["ACME"]);
  });

  it("reads a refused sender (HTTP 200, ERRORS indexed by the sender) as an answer", async () => {
    const m = mock([json({ OK: [], ERRORS: { "My Sender": "Invalid sender: must be alphanumeric, no spaces, and 11 characters max." } })]);
    const result = await m.client.sendersAPI.addSender("My Sender");
    assert.equal(result.success, false);
    assert.deepEqual(result.errors, [{ item: "My Sender", reason: "Invalid sender: must be alphanumeric, no spaces, and 11 characters max." }]);
  });

  it("removes a sender (200 with a JSON answer, or 204)", async () => {
    const m = mock([noContent(), json({ OK: ["ACME"], ERRORS: [] })]);
    assert.equal((await m.client.sendersAPI.deleteSender("ACME")).success, true);
    assertRoute(m, "DELETE", "/senders");
    assert.deepEqual((await m.client.sendersAPI.deleteSender("ACME")).ok, ["ACME"]);
  });

  it("refuses an empty sender without any request", async () => {
    const m = mock([]);
    assert.equal((await rejection(m.client.sendersAPI.addSender(" "))).code, 666);
    assert.equal(m.calls.length, 0);
  });
});
