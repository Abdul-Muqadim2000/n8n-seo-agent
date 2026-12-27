export * from './constants';
export * from './digest';
export * from './domain';
export * from './list-entries';   // F-07 (2026-11-12): how typed or pasted text becomes list entries; the services' limits
export * from './schemas';
export * from './payload';
export * from './tables';
export * from './api';
export * from './data';
export * from './gsc-connection';
export * from './format';
export * from './profile';
export * from './cost';
export * from './estimate';
export * from './pipeline-notices';
export * from './ai-target-status';   // client report 2026-11-16 (issue 1): a question to win in plain words, its state from the content log
export * from './ai-question-action';   // client report 2026-11-16 (issue 1): every "write a page for this AI question" button, one resolver
export * from './publish-verify';
export * from './meta-description';   // W0-A (2026-10-29): the meta description's field rule, the same as the engine's PF.meta
export * from './live-grade';   // client reports 2026-11-11: the grade of the live page (Page Finalize grade_only), stored by the app's job
export * from './page-review';   // H3 (2026-10-28): delivery status, client questions, business facts kept once, the editor, finalise, approve   // 2026-10-27: "I published it" warns when the live page is not the page that was written
export * from './ladders';
export * from './technical-live';   // client report 2026-11-11: the technical page's "not indexed" finding follows the daily index check
export * from './keywords';
export * from './link-import';
export * from './link-funnel';   // BL-D (backlinks upgrade 2026-12-10): the one funnel rule (found -> live) per tactic
export * from './backlinks';   // client report 2026-11-11 (N45): what each referring site is (real, listing, automatic report page, farm), Bing check
export * from './outreach';
export * from './pitch-types';   // review of backlinks round 3 (R3-1, R3-13): the types a pitch is written for, and the ones sent automatically
export * from './backlink-pitch';   // R3-P2 (contract 9): what the Link Builder made of one mention / gap site (Backlinks page rows)
export * from './rel-label';   // R3-P4 (backlinks round 3, contract 11): dofollow / nofollow on every link row
export * from './anchor-mix';   // R3-P4 (item 10): the anchor mix of the live links, the per-keyword warning
export * from './backlink-scorecard';   // R3-P4 (contract 12): the weekly backlink scorecard
export * from './competitor-links';   // B3 (launch gaps 2026-12-16): competitors' links (seo_competitor_links), groups, filters, CSV
export * from './brand-links';   // R3-P5 (backlinks round 3, items 7 + 11): brand links, the dofollow label, the profile gate, expert requests
export * from './link-status';   // CR17-E (client report 2026-11-17, F9 + C4): one link-building status model (linkStates / linkStatusCounts), the won rule, the link text
export * from './draft-qa';
export * from './placeholders';
export * from './findings';
export * from './lineage';
export * from './annotations';
export * from './change-test';
export * from './share';
export * from './brand';
export * from './queue';
export * from './report-delivery';
export * from './first-cycle';   // launch gaps 2026-12-16 (A1): a new website's first cycle, expected reports vs received
export * from './ai-visibility';
export * from './ai-claims';   // CR1201-CLAIM (2026-12-01): what AI says about the client that differs from its facts (the engine's kit _ai_claims.js, generated) + its lifecycle
export * from './ai-focus';   // AI-FOCUS (2026-10-27): the AI panel follows the client's focus (the engine's kit _ai_focus.js, generated) + its two warnings
export * from './ai-panel';   // G6 (2026-10-18): the AI question panel at scale, the one cost formula (estimateAiPanelCost), mirrored from the engine
export * from './ai-detail';   // W2-A (2026-10-23): readers of the engine's wave-2 answer and visibility columns (WAVE2_CONTRACTS.md §1-§2)
export * from './ai-trends';   // W2-A: the page filter, trend lines with breaks, owner alert rules, the open-run note
export * from './ai-import';   // W2-A: Bing AI Performance / Search Console AI uploads -> seo_ai_imports (§5)
export * from './ai-export';   // W2-A: the AI page's CSV downloads, the panel import's keyword column (§6)
export * from './ai-compare';   // F3 (2026-10-23): like-for-like deltas, the engine's separators, pulse sampling (APP_AUDIT.md A1 A4 A7 A8)
// The setup guides are imported from '@seo/shared/guides', not from here: the catalogue is a sizeable chunk of text and only
// the help panel (and the recommendation -> guide map) needs it, so it stays out of every bundle that imports this barrel.
export * from './api-v1';
export * from './integrations';
export * from './identity';
export * from './cms';
export * from './crawlers';
export * from './agency';
export * from './admin';
export * from './billing';   // credits: what customers see and pay (app/docs/CREDITS.md)
export * from './autopilot'; // one breakdown of a website's schedules, for the settings card, the forecast and the reserve
export * from './credit-forecast';   // CR17-I (2026-11-17, M2): the credit forecast from the ledger, two runways, cost per outcome
export * from './tracked-keywords';   // CR17-I (2026-11-17, F8): what "tracked keywords" means, one definition for every screen
export * from './rank-move';   // RANK PROTECTION C1.3 (2026-12-15): a drop counts only when two readings confirm it
export * from './cycle-clock'; // the per-website cycle's clock (v5/code/_cycle.js mirrored): due times, monthly cycles, previews
export * from './ladder-rules';   // LADDER PACKAGE (2026-11-09): the engine's ladder rules (v5/code/_ladder_rules.js), generated: market lock, rung reasons, stuck rungs
export * from './site-pages';   // CR23 (2026-11-23): the engine's page action and site pages (v5/code/_site_pages.js), generated
export * from './ladder-ways';   // CR23-L (2026-11-23): a ladder with no pages left: its ways forward (candidates, the new rung's row, the panel's data)
export * from './page-plan';   // CR23 (2026-11-23, PLAN.md D1-D3): one page plan for every page run (improve which page, or a new page), the engine's SP kit
export * from './competitor-roles';   // CR17-F (2026-11-17): the engine's one competitor role classifier (v5/code/_competitors.js), generated: roles, one list, AI named split
export * from './fit-gate';  // the engine's fit gate (v5/code/_fit_gate.js), generated from the kit by build_v4.py (KW-PARITY), the same code
export * from './search-advice';   // F-10 (2026-11-12): the fit gate + address searches + the client's brand names, for every keyword list Recommendations shows
export * from './cycles';    // the per-website 7-day cycle and keyword-first autopilot contract (SCHEDULING_KEYWORDS_PLAN.md §14)
export * from './readiness';   // P1 (2026-10-20): author profile + business facts before a written page (the engine's v5/code/_readiness.js)
export * from './markets';   // MKT (2026-10-27): which market a website, a keyword or a text points to (the engine's gazetteer)
export * from './consistency';   // MKT (2026-10-27): the one mismatch mechanism: warnings, Accept, Continue anyway (AUDIT.md §2)
export * from './consistency-more';   // MKT (2026-10-27): the remaining cases (D1-D7, S1-S8, C1, I1-I3, I7, B1) of the same registry
export * from './robots';   // site tasks: the engine's robots.txt matcher (v5/code/_ai_access_kit.js), ported line for line
export * from './indexing';   // Index coverage (2026-10-29): which pages Google left out, why, and what to do (DESIGN.md in docs/indexing-2026-10-29)
export * from './site-tasks';   // site tasks (2026-10-28, app/docs/SITE_TASKS.md): steps on the client's own website, checked by us
export * from './site-health';   // CR17-C (client report 2026-11-17 C3 / F6): Technical health and Pages in Google, one rule each
export * from './ai-rank';   // AIR (2026-11-06, docs/ai-ranking-2026-11-05): the AI-ranking settings, plan, memo and the ai_growth callback's ai_rank key
export * from './ai-rank-client';   // FX-C RC-1 (2026-11-06): the AI ranking plan in the client's words (the engine kit's AIRC.view, mirrored)
export * from './hold';   // W0-D (2026-10-29): a page held for the client's OK before writing (verdict under 50, or a page the website already has)
export * from './run-watch';   // 2026-11-05: when a run with no result is overdue (the watcher and the run page share it)
export * from './plan-dropped';   // CR23-F (2026-11-23): a plan item the run did not write keeps a line with its reason
export * from './ki-api';   // KI A1 (2026-11-08): the KI routes' response shapes and readers (fixes/A1_ROUTES.md)
export * from './ki';   // KI (2026-11-08, docs/keyword-intel-2026-11-08/CONTRACTS.md): keyword intelligence rows, callbacks, words, the per-site switch
export * from './ki-refresh';   // A3 (launch gaps 2026-12-16): the monthly KI refresh (who, when, which kind) and "what changed since the last research"
export * from './alert-fix';   // launch gaps 2026-12-16 (A2): what to do about each alert, its guide, how it closes, how long it is open
export * from './alerts';   // CR17-D (2026-11-17, build section 194): alert states (open / seen / resolved), the open count, check-in numbers that were not recorded
export * from './draft-fix';   // 2026-10-21: a not-ready draft is finished by hand (the engine's qa_next_step / qa_owner_edits), never re-run
export * from './legal';   // CR17-B (2026-11-17): the Terms / Privacy version agreed at sign-up, their links, what deleting one's account does
export * from './engine-purge';   // CR17-B (2026-11-17): the engine tables a deleted website's history is purged from (one list, ladder_common.SITE_PURGE)
export * from './client-copy';   // CR17-H (client report 2026-11-17, F1): what a client may read, one guard for every screen and report
export * from './recommendation-rules';   // CR17-H (Q4): a rule per recommendation family, one card per issue, the state machine
export * from './ai-source-items';   // CR26-R (client report 2026-11-26, I4): the places an AI visibility item names pass the one host rule (CMP.pitchTarget)
export * from './search-duplicates';   // CR23 (client report 2026-11-23): one search, one page: the pairs of live pages that answer one search, and the words for them
export * from './rec-family';   // CR26-W (client report 2026-11-26, I3): recommendations of one family as one row (the first in full, the rest folded)
export * from './page-update';   // CR26 (client report 2026-11-26): a page run that improves a live page is a new version of it ("New version of <path>")
export * from './redirect-plan';   // TR28-F H17 (tester report 2026-11-28): one redirect plan per website, checked for loops and chains
export * from './report-since';   // LT-TR-F2 / F1 (launch test 2026-12-01): a stored report's alerts and steps read against the newest page reading
export * from './bl-internal';   // R3-P3 (backlinks spec item 1): internal links from the pages other websites link to (step bl_internal, card bl:internal)
export * from './lost-links';   // R3-P1 (backlinks round 3, 2026-12-11, item 2): a reason and one action per Lost row; one "Redirects to add" list (reclaim + Wayback)
export * from './link-assets';   // R3-P6 (backlinks round 3, items 6 and 8): the monthly data report and the free tool plan, reviewed and approved in Link building
export * from './rank-protect';
export * from './rank-state';   // rank protection (2026-12-15): the engine's states of a protected search (v5/code/_rank_state.js), generated
export * from './rank-decisions';   // RANK PROTECTION A2 (2026-12-15): decisions, cards, suppression, Look after, page snapshots (CONTRACTS C7, C9-C11)
export * from './monthly-summary';   // R1 (launch gaps 2026-12-16): the monthly client summary, what we did and what it won (composer, pure)
export * from './click-rate';   // CLICKS TO WIN (2026-12-27, app/docs/CLICK_RATE.md): clicks against what the place earns, why clicks moved, title checks, before / after proof
export * from './click-rate-api';   // CLICKS TO WIN: what the server answers and the web shows
