# Changelog

All notable changes to this library are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-11-29

First version of the TypeScript / JavaScript client of the OxiSMS API, published on npm and JSR as `@oxemis/oxisms`.
It covers the same features as the PHP library [oxisms-php](https://github.com/oxemis/oxisms-php) 1.1.

### Added

- Runs on Node.js 18+, Deno, Bun and the edge runtimes (Supabase Edge Functions, Vercel, Cloudflare Workers):
  standard Web APIs only (`fetch`, `Headers`, `URL`, `TextEncoder`, `Intl`), no dependency. ES module with its
  type declarations (`dist/`); the TypeScript source is published on JSR.
- `OxiSmsClient(login, password, options?)` with the `baseUrl`, `timeout` (milliseconds, 30000 by default),
  `maxRetries` (retries on `429 Too Many Requests`, honoring `Retry-After`), `userAgent` and `fetch` (to simulate
  the API in tests) options. Standard HTTP Basic authentication, UTF-8 credentials accepted. User-Agent
  `oxisms-js/1.0.0 (<runtime>)`, the runtime being `navigator.userAgent` (`Node.js/22`, `Deno/2.9.8`...) or
  `JavaScript`, followed by the `userAgent` option.
- Every documented route of the API, through the same components as the PHP library:
  - `userAPI` (`/user`): `getUser()`, with `User.isCreditsValidOn()` and `User.getRateForCountryCode()`;
  - `sendAPI` (`/send`, `/cost`, `/scheduled`): `send()`, `sendJSON()`, `getCostOfMessage()`,
    `getCostOfMessageJSON()`, `getScheduled()`, `deleteScheduled()` (returns nothing, throws if the sending could
    not be cancelled);
  - `sendersAPI` (`/senders`): `getSenders()`, `addSender()`, `deleteSender()`;
  - `trackingAPI` (`/status`, `/status/list`, `/replies`, `/statistics`): status by sending, message (token),
    recipient or several criteria, status over a period page by page (`getStatusPage()`, which reads the
    `X-Next-After` header) or as an async iterator over every page (`getStatusForPeriod()`), list of the status
    codes, replies by sending, message or period, statistics by sending or period;
  - `historyAPI` (`/history`): `getHistory()` with the `type` and `source` filters, `getSending()`;
  - `blacklistsAPI` (`/blacklist`) and `bouncesAPI` (`/bouncelist`): entries with the date each number was added and
    its origin (`details=1`, `x-oxisms-details` header read into `ExclusionList.detailsComplete`), plain list of the
    numbers, additions and removals with the accepted and refused numbers;
  - `toolsAPI`: `isApiHealthy()` (`/health`, plain text answer), `getPhoneNumbersInfo()` and `getPhoneNumberInfo()`
    (`/tools/msisdn`), `shortenUrl()` (`/shortenurl`).
- `Message` (chainable setters, `JSON.stringify()` gives the body sent to the API) and `Recipient`, with the
  `ENCODING_*` and `STRATEGY_*` constants, the reply mode, scheduling and the maximum cost of a sending.
- Typed response objects with `readonly` properties, serializable by `JSON.stringify()`; lists and dictionaries
  are always present (empty when there is nothing), a single missing object is `null`; `ExclusionList`,
  `StatusPage`, `HistoryResult` and `StatisticsResult` can be iterated with `for...of`.
- `OxiSmsError`, the only error of the library: `code`, `message`, `reason`, `details` (e.g.
  `UNKNOWN_MERGE_FIELDS` with the missing fields), `httpStatus`, `responseBody`, `isNetworkError`, `cause`.

### Behaviors carried over from the fixes of oxisms-php 1.1

- Numbers added to or removed from the unsubscribe and bounce lists are sent in the JSON body
  (`{"PhoneNumbers": [...]}`), never in the URL.
- The `{"OK": [...], "ERRORS": ...}` answers (HTTP 200, without `Code`) are read as results: refused items are in
  `ListUpdateResult.errors` (refused numbers as a list, refused senders with their reason), not an exception.
- Each recipient carries its own meta data: a recipient without meta data never receives those of the previous one.
- `/send` with no valid recipient left (`SendingId` and `OK` are `null`) gives `sendingId: null` and empty lists.
- The real field names of the API are read (`PhoneNumber` and `CountryIso` in `/tools/msisdn`, a single object in
  `/shortenurl` and in `/history?sendingid=`); field names are compared without case; unknown fields are ignored.
- A valid but empty JSON answer (`[]`) and `204 No Content` are answers, not errors.
- `CreditsValidBefore` is the last day of validity, included, in Paris time.
- Network errors (DNS, timeout, connection refused) are `OxiSmsError`s (code 0) with the original error in `cause`.
