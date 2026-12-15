// Rank protection (2026-12-15, n8n/seo-agent/docs/rank-protect-2026-12-15/CONTRACTS.md C5): the engine's states of a protected search, for the app.
//
// The rules are the engine's kit (n8n/seo-agent/v5/code/_rank_state.js), written unchanged to rank-state.generated.js by build_v4.py
// (rank_state_app.py); rank-state.parity.test.ts fails while it is stale. One rule for "is this a fall" (fall lines, clean readings, Google's
// figure by country), the state machine with its episodes, the cause (diagnosis) and the choices a card offers, used by the decision route
// (409 when a choice is not offered), the cards and the cadence mirror. The engine's Site Tracker writes seo_keyword_state; the app reads it.

export { RST } from './rank-state.generated.js';
export type {
  RstRow, RstState, RstBand, RstCode, RstSure, RstHoldReason, RstFallLine, RstClean, RstWindow, RstDayWindow, RstShareTest, RstGoogle, RstGoogleAnswer,
  RstGoogleInput, RstSettle, RstUpdateWindow, RstFreeze, RstDisplaced, RstBasis, RstDecision, RstInput, RstStateRow, RstDiagnosis, RstDiagnoseInput,
  RstChoice, RstLookAfterCount, RstChoiceCtx, RstStepCtx,
} from './rank-state.generated.js';
