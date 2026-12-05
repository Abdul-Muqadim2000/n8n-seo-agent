# Launch test fixes (2026-12-01/02)

The team tested production through the app on 28 Nov with the shared checklist (claude.ai artifact "Launch Test Checklist", 55 checks
from the tester report #77 and the UX review #78/#79). 15 checks failed and 7 passed with notes. Each was reproduced against production
data first (read-only: app database through `psql.sh`, engine tables through `vmexec.sh`), classified, fixed at the root with a test
that fails on `main` 0d412d00, merged here, reviewed independently, and fixed again from the review.

Branch `fix/launch-test-2026-12-01`, six cluster branches `lt/{kw,ai,links,ix,cred,words}` + `lt/review`. App only (shared / server /
web); **no engine change, no schema change**. API responses only add fields (`SearchData.tracked`, `MetricsPoint.alertItems`,
`EngineAction.since`, `IndexPageRow.sighted_at`): an older web keeps working with the new API and the reverse.

A parallel session (alaventra-4b, branch `fix/client-report-2026-12-01`) owns the "Some of your pages are not in Google yet" card, the
Indexing page reasons, AI wrong-claim cards and the AI-questions coverage To-do; agreed split, no file edited by both except two
additive lines (see "Coordination").

## Deployed (2026-12-02)
- Web: PR #82 merged 2026-12-02 09:18 UTC (main c43e50aa), Vercel live.
- API: VM repo at c43e50aa (git bundle, detached), `up -d --build app` exit 0 at ~12:10 UTC, healthy, `api.alaventra.com/api/health` 200.
  Backup `gs://alaventra-prod-backups/pg/2026-12-02/{app,n8n}-2026-12-02T104334Z.dump`; rollback image `alaventra-app:rollback-0e4db670`
  (`rollback-1be0e6bc` kept; `a029c875` / `511e215e` removed for disk: root 79%, ~4 GB free). No engine change: production engine unchanged.
- Next deploy on top: session alaventra-4b's PR #83 (`fix/client-report-2026-12-01`, already contains c43e50aa): engine first, then the API from
  `main` once #83 is merged. Rule agreed by both sessions: the API is only ever deployed from origin/main HEAD.

## Checks

| Check | Verdict | Root cause | Fix (commit) |
|---|---|---|---|
| TR-A2 tracked keywords | Bug | Search & traffic "Tracked" counted every Search Console spelling of a tracked keyword (devaicon 11 rows for 9 keywords); the Pipeline site-tracker card counted only the typed list (0 / 2) | one row per tracked keyword + `trackedTotalsOf`; Pipeline reads the Overview's rank board (d72324c2) |
| TR-A4 close to page one | Bug | the keyword research card counted its own 8-20 rows ("4 searches just off page one") | `closeToPageOneCount` / `closeToPageOneLine`, card opens Search & traffic (techand 13, as Overview) (d72324c2, 7a1ae867) |
| UX-1 note | Gap | Overview tiles still showed signs | ChangeVerdict / PositionChange on Overview (776873d2) |
| TR-B1 ladder position | Bug | four places, four reasons (status, note, hero, Rankings "-"); production: the two checks since go-live failed on the provider ("Internal SE Server Error") | `noPositionReason(history)` read everywhere (5b8168ea, review 7481f9a4) |
| TR-C1 settings estimate | Bug | the settings card priced every row from the price list before the ladder plan loaded (1,398 vs measured 644) | `measuredForecastOf` / `forecastWithChanges`; loading state (6e7bdf1f, review 7481f9a4) |
| UX-8 credit wording | Bug | mixed formats on the tools page and forms | one wording via `credit-format.ts` (fed9f625, 7481f9a4) |
| TR-D3 profile | Partly | the save rule worked; nothing showed on load (devaicon: Sharjah + Pakistan + UAE phone, readiness 100%) | field messages on load, a 12th readiness check only while contradicting (768613df) |
| TR-D1 note | Bug (copy) | headline cut the list to 3 "main" | "You follow 5 competitors; the 3 closest are ..." (3d6266cf) |
| TR-D2 note | Data from before the fix | "Start a Project" saved 30 Oct as an answer | answers that look like button text get "Check this answer" (92d67c16); owner deletes the row |
| TR-E2 AI questions | Bug | header and Pipeline counted retired questions / the brand question (27 / 10 vs 9 asked) | `aiPanelQuestions` = the engine's rule, `aiRunQuestions` wording (cfc5d050); pulse line (7481f9a4) |
| UX-9 tip | Gap | the "How we measured this" tip had no range or answers | AiDelta `method` from the page's figures (cfc5d050) |
| TR-F2 alert part | Bug | Search & traffic showed stored weekly-report alerts as current; split on "," not " \| "; the 500-char cut left a broken address | `report-since.ts`: `engineAlertsOf`, `sinceReport` (dated, settled lines left out with a note) (7ccc4411, review 7481f9a4) |
| TR-F1 note | Partly | "link to the -2 page" shown as a current step although it now redirects | same `sinceReport` on the report's steps (7ccc4411) |
| TR-G2 backlinks | Bug | tabs counted a different population (missed-once links, an automatic page); the "534" farm line is the engine's count incl. lost farms | `newLinksThatCount` for tiles and tabs; `farmAlertText` says what it counts (b3e06388) |
| TR-G4 pitches | Bug | headline counted only pitches ready to approve (0) not those needing an edit (3); report list said "0 pitches to approve" | `pitchesWaitingText`; "new pitches this run" (f4061b4f) |
| TR-H1 raw values | Bug | run inputs printed stored codes; AI window printed ISO times | `inputValueLabel`, readable dates (9808b1e8) |
| TR-H2 plurals / today | Bug | every "(s)" is engine text; day counting in UTC (Karachi sites) | `fixPlurals` (count-aware), `calendarDaysSince` in the site's time zone (9808b1e8, 7481f9a4) |
| UX-17 | Bug | competitor run parts had no words | `kiPartialWhat` names them ("2 of 8 competitor homepages") (3839e606) |
| UX-16 note | Gap | the engine's plan text carries the range | `kiWhyParts`: score shown, range in the tip (3839e606) |
| UX-11 note | Layout | tip clipped at the right edge | opens to the left (3839e606); check in a browser |
| UX-13 | Expected | the header's "Upload a log" stays on purpose (hiding it shifted the layout) | checklist expectation corrected |
| UX-18 | Blocked (team) | phone width not testable from the side panel | retest |

Changelog 4.23 (marketing) covers the UX review and these fixes; tutorials backlog rows added (video-skills 96e973c).

## Independent review (code only)
No blocking issue. Fixed: settings forecast for a row that stays on with a new setting; Pipeline pulse count (brand question out before
the cut); `fixPlurals` with a count glued to a bracket; a results sighting before the report never says "since this report" (H18
still counts it; `sighted_at` added); rank note when every check was unreadable; ids in run settings; keyword tool card "from"; list
keys. Left: `farmAlertText` drops the engine's sample domains; web `climb.tsx` counts days in the viewer's zone while the server uses
the site's; the tracked-keyword matcher rebuilds a test per query (performance, small).

## Checks (52cefe28)
Typecheck clean (shared, server, web). Shared 2,085 passed; server 2,440 passed (76 skipped: need Postgres); web 632 passed; web build
and prerender (126 pages) pass. `linear-text` and `adminPanel` failed once under machine load and pass alone.

## Open (owner / engine, not built)
- Engine: "(s)" strings (`IX_Run_Rows.js`, `_index_kit.js`, `AI_Rank_Plan.js`, `AI_Readiness.js`, `Audit_Diff.js`); Backlink farm line
  counts lost farms (`Parse_Backlinks.js:375`); Site Tracker stores alerts cut at 500 characters; the Rank Tracker request for
  "agentic ai development in uae" (UAE) failed twice ("Internal SE Server Error"). The app handles all of them today.
- Data: devaicon's "Start a Project" answer (row in `fact_answers`, report 9afd093d); devaicon profile office (client confirms).
- Follow-ups: rename keyword research's own "Just off page one" (a different measure from Search Console's close to page 1); match
  report lines by `indexIssueKey` (from the other session's unification); Page Watch key-page tile counts a redirected key page as
  not in Google (found by the other session); `apiV1` `questions.tracked` still counts retired questions (public API, decide).

## Coordination
alaventra-4b agreed the split. Two additive lines in shared files they read: `IndexPageRow.sighted_at` and `withResultsSightings`
setting it. They will unify their per-page status with `sinceReport` when they merge `main`; keep `report-since.ts` exports stable.
