// Barrel for the AI service boundary. Route handlers should import from here
// (or from the specific agent module) instead of reaching into `openai`
// directly — see `client.ts` for why.
export { aiEnabled, embedText, tryEmbedText } from "./client";
export * as coachAgent from "./coachAgent";
export * as contentAgent from "./contentAgent";
export {
  refreshCertificationContent,
  runScheduledContentRefresh,
  getContentRefreshStatus,
  ensureTopicSummary,
  type ContentRefreshState,
  type ContentRefreshStatus,
} from "./contentPollingJob";
