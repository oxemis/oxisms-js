# Official OxiSMS TypeScript / JavaScript client

![MIT License](https://img.shields.io/badge/license-MIT-007EC7.svg?style=flat-square)
![Current Version](https://img.shields.io/badge/version-1.0.0-green.svg)

## Overview

This repository contains the official TypeScript / JavaScript client of the [OxiSMS API](https://api.oxisms.com/doc/).
You don't have to know how the API works to use it: every route is available through typed objects and `async`
methods, documented with TSDoc.

It runs on **Node.js 18+, Deno, Bun** and the **edge runtimes** (Supabase Edge Functions, Vercel, Cloudflare Workers,
Netlify): it only uses standard Web APIs (`fetch`, `Headers`, `URL`, `TextEncoder`, `Intl`), and it has **no
dependency**.

To get started, create an account on [account.oxemis.com](https://account.oxemis.com/) (a free trial is available).

## What is OxiSMS?

OxiSMS is a solution designed to let you **send your SMS quickly and easily**, from our web application,
our software, or your own programs with this library.

We offer worldwide coverage and sender personalization when it is allowed by the operators of your recipients
(see [the destinations](https://faq.oxemis.com/en/faq/oxisms/to-which-destinations-can-i-send-my-sms-messages/)).
All our SMS are sent via **Premium routes**, for the best possible deliverability.

We're a small team, but we're recognized for the quality of our support and expertise.

## Table of contents

- [Requirements](#requirements)
- [Installation](#installation)
- [Quick start](#quick-start)
- [Authentication and client options](#authentication-and-client-options)
- [Runtimes: Node.js, Deno, Bun, edge functions](#runtimes-nodejs-deno-bun-edge-functions)
- [Getting information about your account](#getting-information-about-your-account)
- [Sending SMS](#sending-sms)
  - [Your first SMS](#your-first-sms)
  - [Customized messages](#customized-messages)
  - [Using a custom sender](#using-a-custom-sender)
  - [How many characters can I put in my message?](#how-many-characters-can-i-put-in-my-message)
  - [How many credits will a sending use?](#how-many-credits-will-a-sending-use)
  - [Choosing the strategy](#choosing-the-strategy)
  - [Scheduling a sending](#scheduling-a-sending)
  - [Letting your recipients reply](#letting-your-recipients-reply)
  - [Shortening a URL](#shortening-a-url)
- [Tracking your messages](#tracking-your-messages)
  - [Status of a sending](#status-of-a-sending)
  - [Status over a period (pagination)](#status-over-a-period-pagination)
  - [Replies](#replies)
  - [Statistics](#statistics)
- [History of your sendings](#history-of-your-sendings)
- [Unsubscribe list and bounce list](#unsubscribe-list-and-bounce-list)
- [Phone number analysis](#phone-number-analysis)
- [Dates](#dates)
- [Error handling](#error-handling)
- [Testing your code without calling the API](#testing-your-code-without-calling-the-api)
- [Links](#links)
- [Contribute](#contribute)

## Requirements

- **Node.js 18** or higher, **Deno**, **Bun**, or any runtime that provides `fetch`
  (Supabase Edge Functions, Vercel, Cloudflare Workers...);
- nothing else: the library has no dependency.

The library is an ES module. In a CommonJS project, load it with `await import("@oxemis/oxisms")`
(or `require()` on Node.js 22.12 and higher).

> Use it **on a server only**: your API credentials must never be sent to a browser.

## Installation

```bash
npm install @oxemis/oxisms        # or: pnpm add @oxemis/oxisms / yarn add @oxemis/oxisms
bun add @oxemis/oxisms
deno add jsr:@oxemis/oxisms        # Deno (JSR)
```

With Deno and Supabase Edge Functions, you can also import it directly, without installing anything:

```ts
import { OxiSmsClient } from "jsr:@oxemis/oxisms";   // or "npm:@oxemis/oxisms"
```

## Quick start

```ts
import { Message, OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

const message = new Message()
  .addRecipientPhoneNumber("+33600000001")
  .setMessage("Hi there! This is my first SMS sent with the oxisms-js library.");

const sending = await client.sendAPI.send(message);
console.log(`Sending ID: ${sending.sendingId}, cost: ${sending.totalCost} credit(s)`);
```

The examples of this README use Node.js (`process.env`) and top-level `await` (ES modules). With Deno or in an edge
function, read your credentials with `Deno.env.get(...)` instead (see [Runtimes](#runtimes-nodejs-deno-bun-edge-functions)).

## Authentication and client options

You can create your API keys in your [Oxemis account](https://account.oxemis.com).
We recommend keeping them out of your code, in environment variables:

```bash
export OXISMS_API_LOGIN='your API login'
export OXISMS_API_PWD='your API password'
```

```ts
import { OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

// Optional settings (third parameter), all optional:
const custom = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!, {
  timeout: 30_000,         // maximum duration of a request, in milliseconds (default 30000, 0 to disable)
  maxRetries: 3,           // retries on "429 Too Many Requests", honoring Retry-After (default 3, 0 to disable)
  userAgent: "MyApp/2.0",  // added at the end of the User-Agent header ("oxisms-js/1.0.0 (Node.js/22) MyApp/2.0")
  // baseUrl: "https://api.oxisms.com",   // URL of the API
  // fetch: myFetch,                      // a function compatible with fetch, for your tests (see below)
});
```

An unknown or invalid option throws a `TypeError`.

The client gives access to every feature of the API through these properties:

| Property         | What for                                                                      |
|------------------|-------------------------------------------------------------------------------|
| `userAPI`        | your account: company name, credits, rates                                    |
| `sendAPI`        | send SMS now or later, compute their cost, list and cancel scheduled sendings |
| `sendersAPI`     | your custom senders                                                           |
| `trackingAPI`    | delivery status, replies of your recipients, statistics                       |
| `historyAPI`     | the sendings made on your account                                             |
| `blacklistsAPI`  | your unsubscribe list (historical name)                                       |
| `bouncesAPI`     | your bounce list (invalid numbers)                                            |
| `toolsAPI`       | phone number analysis, URL shortener, health check of the API                 |

Every method is `async`. The objects it returns have `readonly` properties and can be serialized with
`JSON.stringify()` (dates become ISO 8601 strings).

## Runtimes: Node.js, Deno, Bun, edge functions

The same code runs everywhere; only the way you read your credentials changes.

**Node.js** (18+) and **Bun**:

```ts
import { OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);
console.log(await client.userAPI.getUser());
```

**Deno** (run with `deno run --allow-net --allow-env app.ts`):

```ts
import { OxiSmsClient } from "jsr:@oxemis/oxisms";

const client = new OxiSmsClient(Deno.env.get("OXISMS_API_LOGIN")!, Deno.env.get("OXISMS_API_PWD")!);
console.log(await client.userAPI.getUser());
```

**Supabase Edge Function** (`supabase/functions/send-sms/index.ts`, secrets set with
`supabase secrets set OXISMS_API_LOGIN=... OXISMS_API_PWD=...`):

```ts
import { Message, OxiSmsClient, OxiSmsError } from "jsr:@oxemis/oxisms";

const client = new OxiSmsClient(Deno.env.get("OXISMS_API_LOGIN")!, Deno.env.get("OXISMS_API_PWD")!);

Deno.serve(async (req) => {
  const { phoneNumber, code } = await req.json();
  try {
    const sending = await client.sendAPI.send(
      new Message()
        .setStrategy(Message.STRATEGY_NOTIFICATION)
        .addRecipientPhoneNumber(phoneNumber)
        .setMessage(`Your verification code: ${code}`),
    );
    return Response.json({ sendingId: sending.sendingId });
  } catch (e) {
    if (e instanceof OxiSmsError) {
      return Response.json({ error: e.message }, { status: 502 });
    }
    throw e;
  }
});
```

**Cloudflare Workers** (secrets in `env`):

```ts
import { OxiSmsClient } from "@oxemis/oxisms";

export default {
  async fetch(_request: Request, env: { OXISMS_API_LOGIN: string; OXISMS_API_PWD: string }): Promise<Response> {
    const client = new OxiSmsClient(env.OXISMS_API_LOGIN, env.OXISMS_API_PWD);
    return Response.json(await client.userAPI.getUser());
  },
};
```

## Getting information about your account

```ts
import { OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);
const user = await client.userAPI.getUser();

console.log(`Name: ${user.companyName}`);
console.log(`Remaining credits: ${user.credits}`);   // may have decimals

// Last day of validity of your credits, INCLUDED, as "YYYY-MM-DD" (null if they don't expire)
if (user.creditsValidBefore !== null) {
  console.log(`Valid until: ${user.creditsValidBefore} (included)`);
}
if (!user.isCreditsValidOn()) {
  console.log("Your credits have expired.");
}

// Rates: cost in credits of one SMS, per destination
for (const rate of user.rates) {
  console.log(`${rate.country} (+${rate.countryCode}): ${rate.cost} credit(s)`);
}
console.log(`France: ${user.getRateForCountryCode(33)} credit(s) per SMS`);
```

> `creditsValidBefore` is a day of Paris time: your credits can be used during that whole day. Use
> `isCreditsValidOn(date?)` rather than comparing it with the current time yourself.

## Sending SMS

### Your first SMS

Build a `Message`, then send it with `client.sendAPI.send()`:

```ts
import { Message, OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

const message = new Message()
  .addRecipientPhoneNumber("+33600000001")
  .addRecipientPhoneNumber("+33600000002")
  .setCampaignName("Welcome")   // optional, groups your sendings in your history and statistics
  .setMessage("Hi there! This is my first SMS sent with the oxisms-js library.");

const sending = await client.sendAPI.send(message);

console.log(`Sending ID: ${sending.sendingId}`);   // to follow it with trackingAPI
console.log(`Cost: ${sending.totalCost} credit(s)`);

for (const recipient of sending.okRecipients) {
  console.log(`${recipient.msisdn}: message ${recipient.token}`);
}
for (const recipient of sending.filteredRecipients) {
  // SendingRecipient.FILTERED_UNSUBSCRIBED, FILTERED_BOUNCED or FILTERED_NOT_COVERED
  console.log(`${recipient.phoneNumber} was removed: ${recipient.filteredReason}`);
}
for (const recipient of sending.invalidRecipients) {
  console.log(`${recipient.phoneNumber} is not a valid number`);
}
```

Phone numbers should be given in international format (`+33600000001` or `33600000001`); French national
numbers (`0600000001`) are also accepted. If no valid recipient is left, nothing is sent and `sendingId` is `null`.

`JSON.stringify(message)` gives the body sent to the API; `client.sendAPI.sendJSON()` sends a body you built
yourself (a JSON string or an object, see the [API reference](https://api.oxisms.com/doc/#/send/post_send)).

### Customized messages

Every `{{Name}}` in the text is replaced by the meta data `Name` of each recipient:

```ts
import { Message, OxiSmsClient, Recipient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

const message = new Message()
  .addRecipient(new Recipient("+33600000001", { Name: "Joe", ID: 1 }))
  .addRecipient(new Recipient("+33600000002", { Name: "Jane", ID: 2 }))
  .setMessage("Hi {{Name}}! This is your ID: {{ID}}");

// Two messages in one call: "Hi Joe! This is your ID: 1" and "Hi Jane! This is your ID: 2"
await client.sendAPI.send(message);
```

> If a merge field is missing for some recipients, the sending is refused with an `OxiSmsError`
> whose `reason` is `UNKNOWN_MERGE_FIELDS` (see [Error handling](#error-handling)).

### Using a custom sender

By default, SMS are sent with a short code (36xxx in France for example). You can display your own sender
instead:

- an **alphanumeric sender**: 3 to 11 characters (letters A-Z, digits, spaces), with at least one letter.
  It **must first be added to your senders and validated by our team**;
- a **numeric sender**: 3 to 15 digits.

Some operators don't accept custom senders: a short code is then used. With the `commercial` strategy,
an unsubscribe mention is added to your message ("STOP au 36111" for example), which makes it longer.

```ts
import { Message, OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

// 1. Add the sender (once): it stays pending until our team validates it
const result = await client.sendersAPI.addSender("MyShop");
if (!result.success) {
  console.log(result.errors);   // e.g. [{ item: "My Shop", reason: "Invalid sender: must be alphanumeric, no spaces, ..." }]
}

// 2. Check its status
const senders = await client.sendersAPI.getSenders();
console.log(senders.validated);   // usable senders
console.log(senders.pending);     // waiting for validation
console.log(senders.blocked);     // refused (contact the support to know why)

// 3. Use it
if (senders.isValidated("MyShop")) {
  await client.sendAPI.send(
    new Message().setSender("MyShop").addRecipientPhoneNumber("+33600000001").setMessage("Your order is ready!"),
  );
}

// Remove a sender
await client.sendersAPI.deleteSender("OldName");
```

A refused sender is not an exception: the API answers "200 OK" and the reason is in `errors`.

### How many characters can I put in my message?

It depends on the encoding (see [What is encoding?](https://faq.oxemis.com/en/faq/oxisms/what-is-encoding/)):

- **GSM** (letters, digits, common punctuation and some accents): up to **160 characters** per SMS;
- **Unicode** (emojis, other accents such as `ê`...): up to **70 characters** per SMS;
- longer messages are sent as a **long SMS** of up to 8 parts, displayed as one message on the phone;
  each part then holds **153 characters** (GSM) or **67 characters** (Unicode), and costs one SMS.

Keep the default `Message.ENCODING_AUTO`: OxiSMS uses GSM when the text allows it, Unicode otherwise.
You can force it with `setEncoding(Message.ENCODING_GSM)` (characters outside the GSM alphabet are
replaced, `ê` becomes `e`) or `setEncoding(Message.ENCODING_UNICODE)`.
More details in the [FAQ](https://faq.oxemis.com/en/faq/oxisms/what-is-the-maximum-number-of-characters-of-a-text-message/).

### How many credits will a sending use?

Use `getCostOfMessage()`: nothing is sent and no credit is used.

```ts
import { Message, OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

const message = new Message()
  .addRecipientPhoneNumber("+33600000001")
  .addRecipientPhoneNumber("+32470000001")
  .setMessage("Our sales start tomorrow!");

const cost = await client.sendAPI.getCostOfMessage(message);
console.log(`This sending will use ${cost.totalCost} credit(s), you have ${cost.credits}`);
if (cost.insufficientCredits) {
  console.log("Not enough credits: the sending would be refused.");
}
for (const recipient of cost.okRecipients) {
  console.log(`${recipient.msisdn}: ${recipient.cost} credit(s), ${recipient.encoding}`);
}
```

You can also set a maximum with `setMaxCreditsPerSending()`: if the sending would cost more, it is refused.

```ts
import { OxiSmsError } from "@oxemis/oxisms";

message.setMaxCreditsPerSending(1);

try {
  await client.sendAPI.send(message);
} catch (e) {
  if (e instanceof OxiSmsError) {
    // Code 406: "Total credits needed to send the message (2) exceeds the MaxCreditsPerSending parameter (1)."
    console.log(`${e.code}: ${e.message}`);
  }
}
```

### Choosing the strategy

| Strategy                    | Use it for                                                         | Restrictions                                                                                                                                                                  |
|-----------------------------|--------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **Commercial** (default)    | **marketing** messages, i.e. anything that promotes your activities or events, even free ones | Not sent after 9:00 p.m., before 8:00 a.m., on Sundays and public holidays. **They are not rejected**: they are automatically postponed to the next allowed period. |
| **Notification**            | **notifications** (password reset, two-factor code, appointment reminder...) | None                                                                                                                                                                           |

> **Please be very careful selecting the strategy.** Sending marketing messages with the "notification" strategy
> will probably get your account locked because of complaints from your recipients.
> See [What strategy should I choose?](https://faq.oxemis.com/en/faq/oxisms/what-strategy-should-i-choose-to-send-my-sms-messages/)

```ts
import { randomInt } from "node:crypto";
import { Message, OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);
const twoFactorCode = randomInt(100000, 1000000);

await client.sendAPI.send(
  new Message()
    .setStrategy(Message.STRATEGY_NOTIFICATION)
    .addRecipientPhoneNumber("+33600000001")
    .setMessage(`Here is your code to authenticate: ${twoFactorCode}`),
);
```

### Scheduling a sending

The date must be at least 5 minutes away and no more than 90 days away. The credits are used when the sending
is scheduled and given back if you cancel it.

```ts
import { Message, OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
const sending = await client.sendAPI.send(
  new Message()
    .addRecipientPhoneNumber("+33600000001")
    .setMessage("Reminder: your appointment is tomorrow at 10:00.")
    .setScheduledDateTime(tomorrow),   // or a string: "2026-12-01T18:00:00+01:00"
);

// List the scheduled sendings (an empty list if there is none)
for (const scheduled of await client.sendAPI.getScheduled()) {
  console.log(`${scheduled.sendingId} on ${scheduled.scheduledDateTime?.toISOString()}: `
    + `${scheduled.nbSms} SMS, ${scheduled.cost} credit(s)`);
}

// Cancel one
if (sending.sendingId !== null) {
  await client.sendAPI.deleteScheduled(sending.sendingId);
}
```

### Letting your recipients reply

With the reply mode, your recipients can answer your SMS (a custom sender can't be used with it).
See [How does the response mode work?](https://faq.oxemis.com/en/faq/oxisms/how-does-the-response-mode-work/)

```ts
import { Message, OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

const sending = await client.sendAPI.send(
  new Message()
    .setAllowReply(true)
    .addRecipientPhoneNumber("+33600000001")
    .setMessage("Will you attend our meeting on Friday? Answer YES or NO."),
);

// Later: read the replies (see "Replies" below)
for (const reply of await client.trackingAPI.getRepliesForSending(sending.sendingId ?? "")) {
  console.log(`${reply.from} answered: ${reply.message}`);
}
```

### Shortening a URL

Short URLs save characters, and some URLs refused by the operators (other URL shorteners for example) are made
safe:

```ts
import { Message, OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

const url = await client.toolsAPI.shortenUrl("https://www.example.com/sales/2026/winter?utm_source=sms");
console.log(url.shortenedUrl);      // with "https://"
console.log(url.shortenedUrlSms);   // without "https://": the one to put in your SMS

await client.sendAPI.send(
  new Message().addRecipientPhoneNumber("+33600000001").setMessage(`Our winter sales: ${url.shortenedUrlSms}`),
);
```

## Tracking your messages

### Status of a sending

Each message gets a `statusState`, which tells what its (many) status codes mean:
`delivered`, `pending` (still on its way, or no delivery receipt yet), `failed` or `unknown`.

```ts
import { MessageStatus, OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

for (const status of await client.trackingAPI.getStatusBySendingId("abc1234def")) {
  console.log(`${status.recipient}: ${status.statusState} (${status.statusDesc})`);
  if (status.statusState === MessageStatus.STATE_FAILED) {   // or status.isFailed()
    // ...
  }
}

// One message (token returned by send()), or every message sent to a number
const one = await client.trackingAPI.getStatusByToken("1234abc567");   // null if unknown
const toNumber = await client.trackingAPI.getStatusByRecipient("33600000001");
// Several criteria at once
const both = await client.trackingAPI.getStatus({ sendingId: "abc1234def", recipient: "33600000001" });

// Every possible status code, with its description
for (const definition of await client.trackingAPI.getStatusList()) {
  console.log(`${definition.statusCode}: ${definition.statusDescDetail}`);
}
```

### Status over a period (pagination)

You can get the status of every message sent over a period of up to 31 days (start included, end excluded).
The results are paged (up to 10,000 messages per page, header `X-Next-After`). `getStatusForPeriod()` is an
async iterator that reads every page for you:

```ts
import { OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

const start = new Date("2026-11-01T00:00:00+01:00");
const end = new Date("2026-12-01T00:00:00+01:00");

for await (const status of client.trackingAPI.getStatusForPeriod(start, end)) {
  console.log(`${status.sentOn?.toISOString()} ${status.recipient}: ${status.statusState}`);
}
```

Or page by page, if you want to stop and resume later:

```ts
let after: number | null = null;
do {
  const page = await client.trackingAPI.getStatusPage(start, end, { after, limit: 1000 });
  for (const status of page) {
    // ...
  }
  after = page.nextAfter;   // null on the last page (page.hasMore is false)
} while (after !== null);
```

### Replies

Replies are available for the messages sent with `setAllowReply(true)` (they are not paged):

```ts
import { OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

const toSending = await client.trackingAPI.getRepliesForSending("abc1234def");   // replies to a sending
const toMessage = await client.trackingAPI.getRepliesForMessage("1234abc567");   // replies to one message
const replies = await client.trackingAPI.getRepliesForPeriod(                    // received over a period (31 days max)
  new Date("2026-11-01T00:00:00+01:00"),
  new Date("2026-11-08T00:00:00+01:00"),
);

for (const reply of replies) {
  console.log(`${reply.receivedOn?.toISOString()} ${reply.from}: ${reply.message}`);
}
```

### Statistics

Delivery counters per sending, already computed: use them instead of the status of each message whenever you
need an overview.

```ts
import { OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

// Some sendings...
const some = await client.trackingAPI.getStatistics(["abc1234def", "ghi5678jkl"]);
console.log(some.sendingIdsNotFound);   // unknown sendings are not an error

// ...or every sending of a period (the period actually used is in startDate / endDate)
const stats = await client.trackingAPI.getStatisticsForPeriod(new Date("2026-11-01"), new Date("2026-11-30"));
for (const sending of stats) {
  console.log(`${sending.sendingId}: ${sending.nbDelivered}/${sending.nbMessages} delivered, `
    + `${sending.nbFailed} failed, ${sending.nbPending} pending`);
}
console.log(stats.totals);   // { nbMessages, nbDelivered, nbFailed, nbPending, nbScheduled, nbCancelled, totalCost }
```

## History of your sendings

```ts
import { HistoryAPI, OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

// Without dates: the last 7 days
const history = await client.historyAPI.getHistory({
  start: new Date("2026-11-01T00:00:00+01:00"),
  end: new Date("2026-11-30T00:00:00+01:00"),
  type: HistoryAPI.TYPE_API,         // optional: TYPE_ALL (default), TYPE_CAMPAIGN or TYPE_API
  // source: HistoryAPI.SOURCE_APP,  // optional: SOURCE_SOFTWARE, SOURCE_APP or SOURCE_API
});

console.log(`From ${history.startDate?.toISOString()} to ${history.endDate?.toISOString()}`);
for (const sending of history) {
  console.log(`${sending.sentOn?.toISOString()} ${sending.campaign}: `
    + `${sending.totalRecipients} recipient(s), ${sending.totalCost} credit(s)`);
}

// One sending (searched in the last 7 days unless you give the dates; null if not found)
const one = await client.historyAPI.getSending("abc1234def", { start: "2026-10-01", end: "2026-11-30" });
```

## Unsubscribe list and bounce list

Numbers of your **unsubscribe list** (`blacklistsAPI`: recipients who answered STOP, or numbers you added) and of
your **bounce list** (`bouncesAPI`: invalid numbers) are automatically removed from your sendings.

```ts
import { ExclusionEntry, OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

// Just the numbers (an empty list if the list is empty)
const numbers = await client.blacklistsAPI.getBlacklistedPhoneNumbers();

// Entries with the date they were added and their origin
const list = await client.blacklistsAPI.getBlacklistEntries();
for (const entry of list) {
  const origin = entry.source === ExclusionEntry.SOURCE_SMS ? "answered STOP" : "added manually";
  console.log(`${entry.phoneNumber} added on ${entry.dateAdded?.toISOString()} (${origin})`);
}
if (list.detailsComplete === false) {
  console.log("Some details are not available yet, ask again later.");
}

// Only the numbers added since your last call
const newer = await client.blacklistsAPI.getBlacklistEntries(list.lastId ?? -1);

// Add or remove numbers: a list, or numbers separated by ";"
const result = await client.blacklistsAPI.addToBlacklist(["+33600000002", "+33600000003"]);
console.log(result.success, result.ok, result.errors);   // refused numbers are not an exception
await client.blacklistsAPI.removeFromBlacklist("+33600000002");

// Same methods for the bounce list
await client.bouncesAPI.getBouncelistEntries();
await client.bouncesAPI.getBouncedPhoneNumbers();
await client.bouncesAPI.addToBouncelist("+33600000009");
await client.bouncesAPI.removeFromBouncelist("+33600000009");
```

The numbers you add or remove are sent in the body of the requests, never in the URL (they are personal data).

## Phone number analysis

Check the format of numbers before sending (their existence is not checked):

```ts
import { OxiSmsClient } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

// Second parameter: the country the numbers are called from, for numbers in national format (default "FR")
for (const info of await client.toolsAPI.getPhoneNumbersInfo(["06.00.00.00.01", "+32470000001", "123"], "FR")) {
  console.log(`${info.originalPhoneNumber} => ${info.msisdn} (${info.countryIso}, `
    + `${info.isMobile ? "mobile" : "not mobile"}, ${info.isValid ? "valid" : "invalid"})`);
}
const single = await client.toolsAPI.getPhoneNumberInfo("0600000001");

// Is the API up? (no authentication needed)
console.log(await client.toolsAPI.isApiHealthy());
```

## Dates

- Dates returned by the library are `Date` objects (instants), or `null` when the API gives none.
- Calendar days (`User.creditsValidBefore`) are `"YYYY-MM-DD"` strings: days of Paris time, with no implicit
  time zone.
- Methods that take a date accept a `Date`, or a string sent as is to the API (RFC 3339, e.g.
  `"2026-11-01T00:00:00+01:00"`; a date without offset such as `"2026-11-01"` is read by the API in Paris time).
  A `Date` is sent with the offset of Paris (`2026-12-01T10:00:00+01:00`).

## Error handling

Every error of the API, and every network error, is an `OxiSmsError` (which extends `Error`):

| Property         | Content                                                                                       |
|------------------|-----------------------------------------------------------------------------------------------|
| `code`           | the code sent by the API: the HTTP status (400, 401, 403, 404, 406...); 0 for a network error; 666 for an error detected by the library (invalid argument, answer that is not JSON) |
| `message`        | the message of the API, in English                                                            |
| `reason`         | a machine-readable reason: `UNKNOWN_MERGE_FIELDS` (from the API), `INVALID_ARGUMENT` or `INVALID_RESPONSE` (code 666, from the library), `null` otherwise |
| `details`        | the details of the reason (e.g. which merge fields are missing, for how many recipients)     |
| `httpStatus`     | the HTTP status (`null` when no answer was received)                                          |
| `responseBody`   | the raw answer of the API                                                                     |
| `isNetworkError` | `true` for a DNS error, a timeout, a refused connection (the original error is in `cause`)    |

```ts
import { Message, OxiSmsClient, OxiSmsError } from "@oxemis/oxisms";

const client = new OxiSmsClient(process.env.OXISMS_API_LOGIN!, process.env.OXISMS_API_PWD!);

const message = new Message()
  .addRecipientPhoneNumber("+33600000001")
  .setMessage("Hi {{FirstName}}!");   // no meta data "FirstName" for this recipient

try {
  await client.sendAPI.send(message);
} catch (e) {
  if (!(e instanceof OxiSmsError)) {
    throw e;
  }
  if (e.isNetworkError) {
    console.log(`The API could not be reached: ${e.message}`);
  } else if (e.reason === OxiSmsError.REASON_UNKNOWN_MERGE_FIELDS) {
    for (const detail of (e.details ?? []) as { Field: string; MissingFor: number }[]) {
      console.log(`Missing ${detail.Field} for ${detail.MissingFor} recipient(s)`);
    }
  } else {
    console.log(`Error ${e.code}: ${e.message}`);
  }
}
```

When the API answers `429 Too Many Requests`, the request is retried automatically (`maxRetries` option),
after the delay given by its `Retry-After` header (up to 60 seconds).

Invalid arguments are detected before any request (code 666, reason `INVALID_ARGUMENT`): an invalid encoding,
a status request without any criterion, an empty list of numbers... Only an invalid option of the
`OxiSmsClient` constructor throws a standard `TypeError`.

Additions and removals that are partly refused are not exceptions: `addToBlacklist()`, `addSender()`...
return a `ListUpdateResult` whose `success` is `false` and whose `errors` lists the refused items.

`JSON.stringify(error)` gives every property of the error (useful in your logs).

## Testing your code without calling the API

Give your own `fetch` function to the client to simulate the answers of the API:

```ts
import { OxiSmsClient } from "@oxemis/oxisms";

const fakeFetch = async (url: string, init?: RequestInit): Promise<Response> =>
  Response.json({ CompanyName: "ACME", Credits: 100, CreditsValidBefore: null, Rates: [] });

const client = new OxiSmsClient("login", "password", { fetch: fakeFetch });

console.log((await client.userAPI.getUser()).companyName);   // "ACME", without any request to the API
```

## Links

- [API reference](https://api.oxisms.com/doc/)
- [OxiSMS FAQ](https://faq.oxemis.com/en/)
- [Oxemis APIs for developers](https://www.oxemis.com/en/api-developer)
- [Your account](https://account.oxemis.com)
- [The PHP version of this library](https://github.com/oxemis/oxisms-php)

## Contribute

Feel free to ask anything, and contribute to this project. The source (`src/*.ts`) runs as is on Deno and on
Node.js 22.18+ (type stripping). To check the types, run the tests (no network) and build `dist/`:

```bash
npm install
npm run check     # tsc --noEmit (strict)
npm test          # node --test, Node.js 22.18 or higher
npm run build     # dist/: ES modules and .d.ts
```

Need help? Write to support@oxemis.com.
