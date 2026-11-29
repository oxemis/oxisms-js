import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Message, OxiSmsError, Recipient, SendingRecipient } from "../src/index.ts";
import { apiError, assertRoute, json, mock, noContent, rejection } from "./helpers.ts";

function sendAnswer(): Record<string, unknown> {
  return {
    SendingId: "abc123",
    TotalCost: 2,
    Filtered: [{ PhoneNumber: "+33600000003", MSISDN: "33600000003", IsValidFormat: true, IsMobile: true, CountryCode: "33", CountryISO: "FR", FilteredReason: "Blacklist" }],
    Invalid: [{ PhoneNumber: "12", MSISDN: "12", IsValidFormat: false, IsMobile: false, CountryCode: null, CountryISO: null }],
    OK: [
      { PhoneNumber: "+33600000001", MSISDN: "33600000001", IsValidFormat: true, IsMobile: true, CountryCode: "33", CountryISO: "FR", Encoding: "gsm", Cost: 1, TextMessage: "Hi Joe", MetaData: { Name: "Joe" }, Token: "tok1" },
      { PhoneNumber: "+33600000002", MSISDN: "33600000002", IsValidFormat: true, IsMobile: true, CountryCode: "33", CountryISO: "FR", Encoding: "gsm", Cost: 1, TextMessage: "Hi", Token: "tok2" },
    ],
  };
}

describe("sendAPI", () => {
  it("posts the message as JSON and reads the answer", async () => {
    const m = mock([json(sendAnswer())]);
    const message = new Message()
      .setMessage("Hi {{Name}}")
      .setCampaignName("Test")
      .setStrategy(Message.STRATEGY_NOTIFICATION)
      .addRecipient(new Recipient("+33600000001", { Name: "Joe" }))
      .addRecipientPhoneNumber("+33600000002");
    const sending = await m.client.sendAPI.send(message);

    assertRoute(m, "POST", "/send");
    assert.equal(m.call().headers.get("Content-Type"), "application/json");
    assert.equal(m.call().url.search, "");
    assert.deepEqual(m.body(), {
      Options: { CampaignName: "Test", Encoding: "auto", Strategy: "notification", Vocalization: false, AllowDuplicates: false },
      Message: { Sender: null, Text: "Hi {{Name}}" },
      Recipients: [{ PhoneNumber: "+33600000001", MetaData: { Name: "Joe" } }, { PhoneNumber: "+33600000002" }],
    });

    assert.equal(sending.sendingId, "abc123");
    assert.equal(sending.totalCost, 2);
    assert.equal(sending.okRecipients.length, 2);
    const [first] = sending.okRecipients;
    assert.ok(first instanceof SendingRecipient);
    assert.equal(first.token, "tok1");
    assert.equal(first.textMessage, "Hi Joe");
    assert.deepEqual(first.metaData, { Name: "Joe" });
    assert.equal(first.countryIso, "FR");
    assert.equal(first.msisdn, "33600000001");
    assert.equal(first.encoding, "gsm");
    assert.equal(first.cost, 1);
    assert.deepEqual(sending.okRecipients[1]?.metaData, {});
    assert.equal(sending.filteredRecipients[0]?.filteredReason, SendingRecipient.FILTERED_UNSUBSCRIBED);
    assert.equal(sending.invalidRecipients[0]?.isValidFormat, false);
    assert.equal(sending.credits, null);
    assert.equal(sending.insufficientCredits, null);
  });

  it("gives its own meta data to each recipient, never those of the previous one", () => {
    const meta = { Name: "Joe" };
    const message = new Message().setMessage("Hi")
      .addRecipient(new Recipient("+33600000001", meta))
      .addRecipientPhoneNumber("+33600000002")
      .addRecipient(new Recipient("+33600000003", {}))
      .addRecipient({ phoneNumber: "+33600000004", metaData: { Name: "Jane" } });
    const body = message.toJSON();
    assert.deepEqual(body["Recipients"], [
      { PhoneNumber: "+33600000001", MetaData: { Name: "Joe" } },
      { PhoneNumber: "+33600000002" },
      { PhoneNumber: "+33600000003" },
      { PhoneNumber: "+33600000004", MetaData: { Name: "Jane" } },
    ]);
    // Une copie : modifier le corps ne touche pas aux meta data du destinataire
    const sent = message.toJSON()["Recipients"] as unknown as { MetaData: Record<string, unknown> }[];
    sent[0]!.MetaData["Name"] = "Changed";
    assert.equal(meta.Name, "Joe");
    assert.equal(JSON.stringify(message), JSON.stringify(message.toJSON()));
  });

  it("sends the sender, reply mode, scheduled date and max credits", () => {
    const message = new Message().setMessage("Reply YES").setAllowReply(true).addRecipientPhoneNumber("+33600000001")
      .setSender("OxiSMS")
      .setScheduledDateTime(new Date("2026-12-01T09:00:00Z"))
      .setMaxCreditsPerSending(5)
      .setVocalization(true)
      .setAllowDuplicates(true)
      .setEncoding("unicode");
    const body = message.toJSON();
    assert.deepEqual(body["Message"], { Sender: "OxiSMS", Text: "Reply YES", AllowReply: true });
    assert.deepEqual(body["Options"], {
      ScheduledDateTime: "2026-12-01T10:00:00+01:00", MaxCreditsPerSending: 5,
      Encoding: "unicode", Strategy: "commercial", Vocalization: true, AllowDuplicates: true,
    });
    // Sans mode réponse, la clé n'est pas envoyée
    assert.deepEqual(new Message().setMessage("x").toJSON()["Message"], { Sender: null, Text: "x" });
    // Une chaîne part telle quelle
    assert.equal((new Message().setScheduledDateTime("2026-07-01T10:00:00+02:00").toJSON()["Options"] as Record<string, unknown>)["ScheduledDateTime"], "2026-07-01T10:00:00+02:00");
  });

  it("validates encoding, strategy and scheduled date", () => {
    assert.equal(new Message().setEncoding("GSM" as never).encoding, "gsm");
    assert.equal(new Message().setStrategy("Notification" as never).strategy, "notification");
    const invalid = (e: unknown): boolean => e instanceof OxiSmsError && e.code === 666 && e.reason === OxiSmsError.REASON_INVALID_ARGUMENT;
    assert.throws(() => new Message().setEncoding("utf8" as never), invalid);
    assert.throws(() => new Message().setStrategy("marketing" as never), invalid);
    assert.throws(() => new Message().setScheduledDateTime(new Date("nope")), invalid);
  });

  it("has defaults that never fail", () => {
    const message = new Message();
    assert.equal(message.message, "");
    assert.equal(message.sender, null);
    assert.deepEqual(message.recipients, []);
    assert.equal(message.encoding, Message.ENCODING_AUTO);
    assert.equal(message.strategy, Message.STRATEGY_COMMERCIAL);
    assert.equal(message.scheduledDateTime, null);
    assert.equal(message.maxCreditsPerSending, null);
    assert.equal(new Recipient().phoneNumber, "");
    assert.equal(new Recipient().metaData, null);
    // La liste rendue est une copie
    const copy: Recipient[] = message.recipients;
    copy.push(new Recipient("+33600000001"));
    assert.equal(message.recipients.length, 0);
    assert.equal(message.setRecipients([new Recipient("+33600000001")]).recipients.length, 1);
  });

  it("reads a sending with no valid recipient left (SendingId and OK are null)", async () => {
    const m = mock([json({ SendingId: null, TotalCost: 0, Filtered: [], Invalid: [{ PhoneNumber: "12" }], OK: null })]);
    const sending = await m.client.sendAPI.send(new Message().setMessage("Hi").addRecipientPhoneNumber("12"));
    assert.equal(sending.sendingId, null);
    assert.deepEqual(sending.okRecipients, []);
    assert.equal(sending.invalidRecipients.length, 1);
    assert.equal(sending.invalidRecipients[0]?.phoneNumber, "12");
  });

  it("sends a message given as JSON", async () => {
    const m = mock([json(sendAnswer()), json(sendAnswer())]);
    await m.client.sendAPI.sendJSON('{"Message":{"Text":"Hi"}}');
    assert.equal(m.call().body, '{"Message":{"Text":"Hi"}}');
    await m.client.sendAPI.sendJSON({ Message: { Text: "Hi" } });
    assert.deepEqual(m.body(), { Message: { Text: "Hi" } });
  });

  it("computes the cost without MaxCreditsPerSending and without changing the message", async () => {
    const m = mock([json({ Credits: "1", Filtered: [], InsufficientCredits: true, Invalid: [], OK: [{ PhoneNumber: "+33600000001", Cost: 1.7, Token: null }], TotalCost: 1.7 })]);
    const message = new Message().setMessage("Hi").addRecipientPhoneNumber("+33600000001").setMaxCreditsPerSending(1);
    const cost = await m.client.sendAPI.getCostOfMessage(message);
    assertRoute(m, "POST", "/cost");
    assert.equal("MaxCreditsPerSending" in (m.body() as { Options: object }).Options, false);
    assert.equal(message.maxCreditsPerSending, 1);
    assert.equal(cost.sendingId, null);
    assert.equal(cost.totalCost, 1.7);
    assert.equal(cost.credits, 1);
    assert.equal(cost.insufficientCredits, true);
    assert.equal(cost.okRecipients[0]?.cost, 1.7);
    assert.equal(cost.okRecipients[0]?.token, null);
  });

  it("refuses a sending with an API error", async () => {
    const m = mock([apiError(406, "Total credits needed to send the message (2) exceeds the MaxCreditsPerSending parameter (1).")]);
    const e = await rejection(m.client.sendAPI.send(new Message().setMessage("Hi").addRecipientPhoneNumber("+33600000001")));
    assert.equal(e.code, 406);
    assert.match(e.message, /MaxCreditsPerSending/);
  });

  it("lists the scheduled sendings", async () => {
    const m = mock([
      json([
        { SendingId: "s1", ScheduledDateTime: "2026-12-01T10:00:00+01:00", NbSMS: 3, Cost: "4.5", Message: null, Campaign: "Promo" },
        { SendingId: "s2", ScheduledDateTime: null },
        "garbage",
      ]),
      noContent(),
    ]);
    const list = await m.client.sendAPI.getScheduled();
    assertRoute(m, "GET", "/scheduled");
    assert.equal(list.length, 2);
    assert.equal(list[0]?.sendingId, "s1");
    assert.equal(list[0]?.scheduledDateTime?.toISOString(), "2026-12-01T09:00:00.000Z");
    assert.equal(list[1]?.scheduledDateTime, null);
    assert.equal(list[0]?.nbSms, 3);
    assert.equal(list[0]?.cost, 4.5);
    assert.equal(list[0]?.message, "");
    assert.equal(list[0]?.campaign, "Promo");
    assert.deepEqual(await m.client.sendAPI.getScheduled(), []);
  });

  it("cancels a scheduled sending", async () => {
    const m = mock([json({ Code: 200, Message: "OK" }), apiError(404, "SendingId not found"), json({ Code: 404, Message: "SendingId not found" })]);
    assert.equal(await m.client.sendAPI.deleteScheduled("s1"), undefined);
    assertRoute(m, "DELETE", "/scheduled");
    assert.deepEqual(m.query(), { sendingid: "s1" });
    const e = await rejection(m.client.sendAPI.deleteScheduled("unknown"));
    assert.equal(e.code, 404);
    // Code d'échec dans une réponse HTTP 200
    const inBody = await rejection(m.client.sendAPI.deleteScheduled("s2"));
    assert.equal(inBody.code, 404);
    assert.equal(inBody.httpStatus, 200);
    assert.equal(inBody.message, "SendingId not found");
    assert.equal((await rejection(m.client.sendAPI.deleteScheduled(" "))).code, 666);
    assert.equal(m.calls.length, 3);
  });
});
