/**
 * Official client of the OxiSMS API (https://api.oxisms.com/doc/): send SMS, track their delivery,
 * manage your senders and your exclusion lists.
 *
 * ```ts
 * import { OxiSmsClient, Message } from "@oxemis/oxisms";
 *
 * const client = new OxiSmsClient(login, password);
 * const sending = await client.sendAPI.send(
 *   new Message().addRecipientPhoneNumber("+33600000001").setMessage("Hello!"),
 * );
 * ```
 *
 * Works on Node.js 18+, Deno, Bun and edge runtimes (Supabase Edge Functions, Vercel, Cloudflare
 * Workers): only standard Web APIs are used, and there is no dependency.
 *
 * @module
 */

export { OxiSmsClient, type OxiSmsClientOptions } from "./client.ts";
export { OxiSmsError, type ErrorDetails, type OxiSmsErrorInit } from "./error.ts";
export { VERSION } from "./version.ts";
export type { FetchFunction } from "./internal/transport.ts";
export type { DateInput } from "./internal/dates.ts";

// Composants (pour leurs constantes et leurs types : on les atteint par les propriétés du client)
export { UserAPI } from "./components/user.ts";
export { SendAPI } from "./components/send.ts";
export { SendersAPI } from "./components/senders.ts";
export { TrackingAPI, type RepliesCriteria, type StatusCriteria, type StatusPageOptions } from "./components/tracking.ts";
export { HistoryAPI, type HistoryOptions, type HistoryPeriod, type HistorySource, type HistoryType } from "./components/history.ts";
export { BlacklistsAPI, BouncesAPI } from "./components/exclusion.ts";
export { ToolsAPI } from "./components/tools.ts";

// Objets
export { Message, Recipient, type Encoding, type MetaData, type Strategy } from "./objects/message.ts";
export { User, type Rate } from "./objects/user.ts";
export { Sending, SendingRecipient, ScheduledSending, type FilteredReason } from "./objects/sending.ts";
export { Senders, ListUpdateResult, type ListUpdateError } from "./objects/senders.ts";
export { ExclusionEntry, ExclusionList, type ExclusionSource } from "./objects/exclusion.ts";
export {
  MessageStatus, StatusPage, StatusDefinition, Reply, SendingStatistics, StatisticsResult,
  type StatisticsTotals, type StatusState,
} from "./objects/tracking.ts";
export { HistoryEntry, HistoryResult } from "./objects/history.ts";
export { PhoneNumberInfo, ShortenedUrl } from "./objects/tools.ts";
