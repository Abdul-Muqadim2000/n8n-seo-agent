// CR23 (2026-11-23, techand.ai "the CRM ladder is stuck"): the engine's page action and site pages, for the app.
//
// The rules are the engine's kit (n8n/seo-agent/v5/code/_site_pages.js), written unchanged to site-pages.generated.js by build_v4.py
// (site_pages_app.py); site-pages.parity.test.ts fails while it is stale. One rule for "which page, improve or new" (SP.pageAction), "our
// own pages are pages of the site" (SP.ownPages / SP.sitePages) and "whose page is this" (SP.ownerOf / SP.mayRefresh), used by the server
// before a page run starts, by the cadence mirror and by the screens that offer "Improve this page". The engine re-decides and wins.

export { SP } from './site-pages.generated.js';
export type { SitePage, SpLogRow, SpLadderRow, OwnPage, PageLive, ConsolidateStep, PageAction, PageActionInput, PageOwner, OwnCtx, ConsolidationPair, ConsolidationInput, Consolidation, Settle, SettleCtx, SettleFacts } from './site-pages.generated.js';
