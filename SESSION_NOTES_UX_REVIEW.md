# Session notes: UX review (branch `fix/ux-review-2026-11-28`)

Third parallel session of 2026-11-28 (the others: launch readiness `fix/launch-readiness-2026-11-28`, tester report
`fix/tester-report-2026-11-28`). Presentation only: no API, billing, engine, metric calculation or schema change. Triage and
results: `UX_REVIEW_TRIAGE.md`.

## Ownership check (re-run before every commit)

| When (UTC) | launch-readiness vs main | tester-report vs main | Notes |
|---|---|---|---|
| 2026-11-28 08:20 | 0 commits ahead, no uncommitted edits | 0 commits ahead, no uncommitted edits | both branches sit at main 2758eb0c |
| 2026-11-28 08:45 | idle | sub-branches `fix/tr28-a..k` in `../alaventra-tr-*`: tr-f, tr-g editing shared (indexing, redirects, outreach) | my agents told to keep existing-file edits small |
| 2026-11-28 11:30 | idle (merged to main, PR #76) | 128 app files touched (uncommitted, tr-a/b/d/e/g/h/k); **16 overlap** with this branch | overlapping changes moved to `ux-review-deferred/*.patch`, not applied |
| 2026-11-28 12:15 | idle | 154 app files; IndexingPage.tsx and TechnicalPage.tsx newly overlap | moved to `dense-health.patch` |

## Files changed by this branch

| File | Item | Why |
|---|---|---|
| `app/web/src/lib/flags.ts` (new) | UX-FLAGS | build-time + per-browser switches for the structural changes (simplify, advancedNav) |
| `app/web/src/lib/user-prefs.ts` (new) | UX-FLAGS | per-person UI preferences in localStorage keyed by user id |
| `SESSION_NOTES_UX_REVIEW.md`, `UX_REVIEW_TRIAGE.md` (new) | - | this record |
| `app/web/src/components/ui/download-menu.tsx` (new) | UX-2 | one Download control per item |
| `app/web/src/components/ui/card-actions.tsx` (new) | UX-2 | one filled primary + "More actions" menu |
| `app/web/src/components/ui/show-all.tsx` (new) | UX-8 | first N items then "Show all" |
| `app/web/src/components/insight/once.tsx` (new) | UX-3 | OnceExplainer, DetailsDisclosure, sentence split helpers |
| `app/web/src/components/insight/verdict.tsx` (new) | UX-4 | ChangeVerdict, PositionChange, RateWithMethod |
| `app/web/src/components/layout/AdvancedNavGroup.tsx` (new, unwired) | UX-5 | the Advanced sidebar group |
| `app/web/src/lib/nav-advanced.ts` (new, unwired) | UX-5 | per-person Advanced switch resolution |
| `app/web/src/lib/copy.ts`, `lib/terms.ts`, `lib/credit-format.ts` (new) | UX-6, UX-11, UX-10 | central strings, term label map, credit formatter |
| `app/web/src/pages/site/_components/content-card-actions.tsx` (new, unwired) | UX-2 | Content card action row (wired by `comp.patch`) |
| `app/web/src/components/reports/files.tsx`, `visuals.tsx`, `pages/site/_components/reports.tsx` | UX-2 | Download menu in file lists / report downloads |
| `app/web/src/components/ui/misc.tsx` | UX-4 | `Delta` gets an opt-in `words` prop (default unchanged) |
| `app/web/src/pages/site/_components/ai-compare.tsx`, `ai-filter.tsx` | UX-4 | plain AI verdicts, range in a tip |
| `app/web/src/pages/site/_components/recommendations.tsx`, `components/site/SiteTasks.tsx` | UX-3 | one-line card, rest behind Details |
| `app/web/src/pages/site/_components/review-status.tsx` | UX-6 | "Update the grade (free)" |
| `app/web/src/pages/site/CrawlersPage.tsx` | UX-7 | not-connected state (Technical / Indexing changes deferred: `dense-health.patch`) |
| `app/web/src/pages/tools/{ToolsPage.tsx,_components/kit.tsx,_components/KeywordStatsCheck.tsx,_components/forms/research.tsx}` | UX-10 | credit formatter |
| `app/web/test/ux-{a11y,comp,copy,dense,disc,nav,stats}.test.ts[x]` (new); `finalFiles`, `pageReview`, `aiVisibilityF3`, `ki` tests updated | all | tests |
| `ux-review-deferred/*.patch` (new) | - | changes to files the tester-report session edits; apply after it lands |

## Working notes
- The Mac rebooted around 10:10 UTC (load average above 500); the session scratchpad (test stack config, audit scripts and the
  audit's partial results) was lost; five agents' work was recovered from their worktrees (`../alaventra-ux-{comp,disc,stats,nav,copy}`,
  committed there as "wip"), reviewed and integrated here. Agent branches: `ux/{comp,disc,stats,nav,a11y,copy,dense}`.
- Local test stack (if rebuilt): clones of the tutorial demo volumes `alvux-appdb`, `alvux-n8ndata`, containers `alvux-*` on network
  `alvux` (web 5185, API 4310, db 5446, n8n 5689). Nothing touches production or the other sessions' containers.
