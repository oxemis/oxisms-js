import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatParis, parseDay, parseInstant } from "../src/internal/dates.ts";
import { User } from "../src/index.ts";
import { assertRoute, json, mock } from "./helpers.ts";

describe("userAPI", () => {
  it("gets the account", async () => {
    const m = mock([json({
      CompanyName: "ACME",
      Credits: 1520,
      CreditsValidBefore: "2026-12-31",
      Rates: [{ CountryCode: 33, Country: "France", Cost: 1 }, { CountryCode: "+32", Country: "Belgium", Cost: "1,7" }],
      SomethingNew: true,
    })]);
    const user = await m.client.userAPI.getUser();
    assertRoute(m, "GET", "/user");
    assert.ok(user instanceof User);
    assert.equal(user.companyName, "ACME");
    assert.equal(user.credits, 1520);
    assert.equal(user.creditsValidBefore, "2026-12-31");
    assert.deepEqual(user.rates[1], { country: "Belgium", countryCode: "32", cost: 1.7 });
    assert.equal(user.getRateForCountryCode(32), 1.7);
    assert.equal(user.getRateForCountryCode("+33"), 1);
    assert.equal(user.getRateForCountryCode("1"), null);
    assert.equal("SomethingNew" in user, false);
  });

  it("tells whether the credits are valid, the last day included, in Paris time", () => {
    const user = new User({ CreditsValidBefore: "2026-12-31" });
    assert.equal(user.isCreditsValidOn(new Date("2026-12-31T23:30:00+01:00")), true);
    assert.equal(user.isCreditsValidOn(new Date("2026-12-31T22:59:00Z")), true);
    assert.equal(user.isCreditsValidOn(new Date("2027-01-01T00:10:00+01:00")), false);
    assert.equal(user.isCreditsValidOn(new Date("2026-12-31T23:10:00Z")), false);
  });

  it("accepts null and unusual values without failing", async () => {
    const m = mock([json({ CompanyName: null, Credits: "12,5", CreditsValidBefore: null, Rates: null })]);
    const user = await m.client.userAPI.getUser();
    assert.equal(user.companyName, "");
    assert.equal(user.credits, 12.5);
    assert.equal(user.creditsValidBefore, null);
    assert.equal(user.isCreditsValidOn(), true);
    assert.deepEqual(user.rates, []);
    assert.deepEqual(new User(null).rates, []);
  });

  it("reads field names without case", async () => {
    const m = mock([json({ companyname: "ACME", CREDITS: 3 })]);
    const user = await m.client.userAPI.getUser();
    assert.equal(user.companyName, "ACME");
    assert.equal(user.credits, 3);
  });

  it("is serializable with JSON.stringify", () => {
    const user = new User({ CompanyName: "ACME", Credits: 3, CreditsValidBefore: "2026-12-31", Rates: [] });
    assert.deepEqual(JSON.parse(JSON.stringify(user)), { companyName: "ACME", credits: 3, creditsValidBefore: "2026-12-31", rates: [] });
  });
});

describe("dates", () => {
  it("formats in Paris time, winter and summer", () => {
    assert.equal(formatParis(new Date("2026-12-01T09:00:00Z")), "2026-12-01T10:00:00+01:00");
    assert.equal(formatParis(new Date("2026-07-01T08:00:00.789Z")), "2026-07-01T10:00:00+02:00");
    assert.equal(formatParis(new Date("2026-03-29T00:59:59Z")), "2026-03-29T01:59:59+01:00");
    assert.equal(formatParis(new Date("2026-03-29T01:00:00Z")), "2026-03-29T03:00:00+02:00");
    assert.equal(formatParis(new Date("2026-12-31T23:30:00Z")), "2027-01-01T00:30:00+01:00");
  });

  it("reads instants with an offset, and without one in Paris time", () => {
    assert.equal(parseInstant("2026-11-20T10:00:00+01:00")?.toISOString(), "2026-11-20T09:00:00.000Z");
    assert.equal(parseInstant("2026-11-20T09:00:00Z")?.toISOString(), "2026-11-20T09:00:00.000Z");
    assert.equal(parseInstant("2026-11-20 10:00:00")?.toISOString(), "2026-11-20T09:00:00.000Z");
    assert.equal(parseInstant("2026-07-20 10:00:00.5")?.toISOString(), "2026-07-20T08:00:00.500Z");
    assert.equal(parseInstant("2026-12-31")?.toISOString(), "2026-12-30T23:00:00.000Z");
    assert.equal(parseInstant(""), null);
    assert.equal(parseInstant("0000-00-00 00:00:00"), null);
    assert.equal(parseInstant("not a date"), null);
    assert.equal(parseInstant(1234), null);
  });

  it("reads calendar days", () => {
    assert.equal(parseDay("2026-12-31"), "2026-12-31");
    assert.equal(parseDay("2026-12-31T23:30:00Z"), "2027-01-01");
    assert.equal(parseDay(null), null);
    assert.equal(parseDay("0000-00-00"), null);
  });
});
