# Clicks to win: report (2026-12-27)

For the owner and the team that wrote the build spec. Design and contracts: `CLICK_RATE.md`. Branch `feature/ctr-loop`. Nothing is deployed. The feature is
**off for every website** until a platform admin switches it to Trial or On.

## 1. The short answer
- On the two production websites clicks were **not falling**. One went from 31 to 44 clicks per 28 days in seven weeks while times shown went from 5,758 to 18,905. The
  click rate fell because most new showings are on page 3 and deeper, where nobody clicks (production snapshot, mid-December).
- The spec's rule (28% curve, single searches, 5 expected clicks) would have flagged ten rows on that website: four searches for the client's own name, one for another
  company, four or five that read like requests to an AI assistant, and one possible title problem. On the other website it flags nothing.
- So the tab first says **why** clicks moved and **where** the next ones can come from. Title work is offered only where the page itself earns clearly less than this website
  usually earns at the same places. Pages that are shown too low are sent to the work that moves them up.
- On small websites expect few title suggestions and many "Not enough data" results. That is honest: at 40 expected clicks a real lift of 30% is seen on one page in
  2-21% of tests, and on all changed pages together in 12-48%.

## 2. What was reused
Search Console access and the property check of the website's own domain; the engine's query rules (brand, other companies, tools), copied by a generator with a parity
test; the settle and rank-protection holds; Page Watch, the page inventory and the index facts; stored results pages (nothing new is bought); credits, quotes, the daily ceiling, the
final-version run pattern; Recommendations, Needs you, the weekly digest and the monthly summary; setup guides; the audit log; the engine's Reply Reader pattern, run
ledger and claims kit.

## 3. What was built
1. **Core algorithm** (`app/shared/src/click-rate.ts`): expected clicks per page from researched rates per place and device, corrected to the website's own level; a one-sided
   test with over-dispersion and a false-discovery limit; the split of a click change into how often, how high, how often clicked, and unnamed searches; the title checks; the proof.
2. **Weekly reading** (final figures, 28 against 28 days), causes in order with evidence and dates.
3. **Title options**: one new engine workflow (`POST /webhook/seo-snippet`), up to three options, each checked in the engine and again in the app.
4. **Approval** by an owner or admin, copy / send to the developer / guide, live detection by reading the page, one-step way back to the earlier text.
5. **Proof**: from the day Google read the page, 28 final days (once extended to 56, decided from the days before), against the pages that did not change.
6. **The tab** "Clicks to win" on Search & traffic, cards in Recommendations and Needs you, the switch for platform admins, the guide, the business site entry.

## 4. Where it differs from the build spec, and why
### Done differently
| The spec | Built | Why |
|---|---|---|
| 3.2: judge page and search together: a group rate with k = 500 impressions, at least 5 expected clicks, Wilson range below it | Judge the whole page over all its searches against this website's own level: at least 10 expected clicks, 20 on its other pages, an over-dispersed test, a false-discovery limit | One title serves all searches of a page. 500 impressions weigh far more at place 1 than at place 10. With 5 expected clicks chance alone flags too many rows. The spec's fixed example (E = 6.18%) therefore does not apply |
| Brand split with Google's `brandedClassification` | Our own brand rules for everyone, plus other companies' names and AI-style requests set apart | Google's split exists only for larger properties and cannot be combined with the search itself |
| 3.3: buy one results page when none is stored | Stored readings only, with their date; "not read" when there is none | The reading stays free. The price is that the cause is more often "not known" |
| 3.6: publish through the connected CMS | By hand: copy, send to the developer, guide, daily detection | The connectors write whole pages. That only the title changes could not be proven without a customer's CMS |
| 3.7: a core update makes a test "Not clean" | A note beside the result | The compared pages went through the same update, and in 2026 no 57-day window was free of one: no clean test would be left |
| 3.7: before against after | The earlier clicks are first pulled towards the website's usual rate; all changes are also judged together | A page picked because it was low rises by itself (more than 20% in our simulation); small websites rarely have the clicks for one page |
| 3.7: weekly report and chart markers | The weekly digest (waiting decisions) and the monthly summary (titles seen live, results) | They exist for every customer already. The chart has no markers yet |
| Reversible migrations | Migration 0034 only adds three tables and columns with defaults; the code before it runs on the new schema | The project's migrations go forward only. Going back = Off, or the earlier API image |

### Not built
- The flag for a page whose click rate fell while its place held (the tab says it for the whole website, not page by page).
- One template task when many pages share a faulty title pattern; suggestions for structured data; sorting by business value; the website's win rate by cause (needs 10 finished tests).
- The advice to wait with publishing while a Google core update rolls out.
- The same title checks inside the content engine for new pages (3.4 "Prevention"): it would have changed a workflow every customer uses today.
- Adding the finding to an open refresh or ladder task: a page that is settling or under rank protection asks for nothing new here instead.
- 3.13 (a new section for related searches).
- 3.9 to 3.12: Keyword research, internal links, Indexing and Link building do this work already; the tab leads to them for pages that are shown too low.

## 5. Test results
Commit tested: `f008053b`. Logs: private folder `~/seo-agent-secrets/ctr-2026-12-27/final4/`.

| Suite | Passed | Failed |
|---|---|---|
| Server (two halves) | 1,945 and 1,006 (50 skipped: they need a real Postgres, see below) | 0 |
| Shared | 2,625 | 0 |
| Web | 783 | 1, also failing on main: `rankProtect.test.tsx`, a fixed calendar date |
| Engine harness | 23,744 | 7, the same 7 as on main: S24 (2), S111 (3), S138 (2) |
| Type check, web build | clean | 0 |

- GitHub's checks on the pull request: the harness shows 20 failures there, 18 of them also on main's last run (that runner lacks parts of the n8n image) and the 2 of
  S138, which also fail on main when run today. The dependency audit fails on advisories published since; this branch changes no dependency. Four code-scanning alerts were false alarms: three are
  reworded, the fourth is a pattern copied unchanged from the engine (7 ms on a 2,000-character search).
- Real Postgres: 50 passed on a throwaway database; migration 0034 applied on top of 0033 (run on an earlier commit of this branch, the migration has not changed since).
- Off: 204 answers of the API compared with main by the browser reviewer, 202 identical, the other 2 are not product differences; the pages read the same (on the commit before the review fixes).
- Browser: options, editing, approval, check, result, way back, links to a row, focus and announcements, 1440 and 375 px, light and dark, no console errors. Invented data; the last check ran against a mocked API.
- Four independent reviews (statistics, security and money, browser, and the fixes themselves). All findings fixed except the ones in section 7.
- False alarms, simulated: 1.4% of websites a reading when all pages are equal, 4.0% when pages differ by up to 25%, 26% when they differ by up to 50%.

## 6. Cost
| Step | Cost |
|---|---|
| Weekly reading, causes, live check, proof, way back | 0 credits; Google's figures and stored results only |
| Write 3 options | 3 credits, shown before the click. We reserve $0.04 and expect about $0.03 for the model. **Calculated, not measured: no live call has been made** |
| A run without a safe option | Free for the customer, paid by us, at most three a page and day, counted in the platform's daily ceiling |

## 7. Known limits
- **The loop has not run on real data yet**, so the spec's "Done when" is not met: no live reading of Search Console by this code, no live model call, no import into n8n, and not tried on
  three real websites. Everything was tested with recorded and invented figures. Quality and cost of the options are first seen in the trial.
- The website of a company with access to one folder only is not read; the tab says so.
- Numbers written as several words ("twenty five years") are not recognised as numbers in the check of an edited text.
- When unchanged pages drift strongly by themselves, a result can be wrong. Every result says that it does not prove a cause.
- The Search page of a website that is off asks one extra short question ("is it on?") and gets "off".
- Prices on the business site for this capability are placeholders. The CMS steps of the guide were written from the vendors' documentation, not tried in each tool.

## 8. Switching it on
1. Backup, then the API (migration 0034 runs at start; it only adds), then the engine with `deploy_engine.py --create-missing` (one new workflow), then the web by merging.
2. Website settings, Tracking, "Clicks to win": **Trial** on one website. Only platform admins see the tab. Wait for the first weekly reading and compare it with Search Console.
3. **On** for that website, one page's options, check the text and the real cost in the run, then decide about the others.
4. Back: switch to Off (hides it, stops the jobs, keeps the data) or set `CLICK_RATE_JOBS=false` for all.

## 9. Changed files
New (51):
- `app/docs/CLICK_RATE.md`
- `app/server/drizzle/0034_clicks_to_win.sql`
- `app/server/drizzle/meta/0034_snapshot.json`
- `app/server/src/routes/clickRate.ts`
- `app/server/src/services/clickCards.ts`
- `app/server/src/services/clickRate.ts`
- `app/server/src/services/clickReading.ts`
- `app/server/src/services/snippetChanges.ts`
- `app/server/src/services/snippetProof.ts`
- `app/server/test/clickCards.test.ts`
- `app/server/test/clickRateDb.test.ts`
- `app/server/test/clickRateGoogle.test.ts`
- `app/server/test/clickReading.test.ts`
- `app/server/test/helpers/clicks.ts`
- `app/server/test/helpers/snippets.ts`
- `app/server/test/snippetChanges.test.ts`
- `app/server/test/snippetOptions.test.ts`
- `app/server/test/snippetProof.test.ts`
- `app/shared/src/click-rate-api.ts`
- `app/shared/src/click-rate.test.ts`
- `app/shared/src/click-rate.ts`
- `app/shared/src/gsc-queries.generated.d.ts`
- `app/shared/src/gsc-queries.generated.js`
- `app/shared/src/gsc-queries.ts`
- `app/web/src/components/site/ClickRateModeCard.tsx`
- `app/web/src/lib/click-rate.ts`
- `app/web/src/pages/site/_components/clicks.tsx`
- `app/web/src/pages/site/_components/snippet-change.tsx`
- `app/web/test/clickRate.test.tsx`
- `n8n/seo-agent/gsc_queries_app.py`
- `n8n/seo-agent/harness/code_v4/After_Count_Snippet_Writer_.js`
- `n8n/seo-agent/harness/code_v4/After_Run_Ledger_Snippet_.js`
- `n8n/seo-agent/harness/code_v4/Alert_Retry_Plan_Snippet_.js`
- `n8n/seo-agent/harness/code_v4/Alert_Retry_Result_Snippet_.js`
- `n8n/seo-agent/harness/code_v4/DFS_Balance_End_Snippet_.js`
- `n8n/seo-agent/harness/code_v4/DFS_Balance_Snippet_.js`
- `n8n/seo-agent/harness/code_v4/Ledger_Settle_Snippet_.js`
- `n8n/seo-agent/harness/code_v4/Refusal_Notice_Snippet_.js`
- `n8n/seo-agent/harness/code_v4/Run_Ledger_Row_Snippet_.js`
- `n8n/seo-agent/harness/code_v4/Snippet_Context.js`
- `n8n/seo-agent/harness/code_v4/Snippet_Input.js`
- `n8n/seo-agent/harness/code_v4/Snippet_Plan.js`
- `n8n/seo-agent/harness/code_v4/Snippet_Result.js`
- `n8n/seo-agent/harness/code_v4/Snippet_Writer.prompt.txt`
- `n8n/seo-agent/harness/scenarios_snippet.js`
- `n8n/seo-agent/v5/code/Snippet_Context.js`
- `n8n/seo-agent/v5/code/Snippet_Input.js`
- `n8n/seo-agent/v5/code/Snippet_Result.js`
- `n8n/seo-agent/v5/prompts/snippet_writer.txt`
- `n8n/seo-agent/workflows/SEO_Agent_Snippet_Writer.json`
- `app/docs/CLICK_RATE_REPORT.md`

Changed (64):
- `app/.env.example`
- `app/API.md`
- `app/server/drizzle/meta/_journal.json`
- `app/server/src/app.ts`
- `app/server/src/config.ts`
- `app/server/src/db/schema.ts`
- `app/server/src/index.ts`
- `app/server/src/lib/htmlScan.ts`
- `app/server/src/n8n/client.ts`
- `app/server/src/services/admin/costSync.ts`
- `app/server/src/services/data.ts`
- `app/server/src/services/google.ts`
- `app/server/src/services/ladders.ts`
- `app/server/src/services/monthlySummary.ts`
- `app/server/src/services/pipeline.ts`
- `app/server/src/services/rankProtect.ts`
- `app/server/src/services/recommendationStates.ts`
- `app/server/src/services/recommendations.ts`
- `app/server/src/services/reportDelivery.ts`
- `app/server/src/services/spend.ts`
- `app/server/src/services/verify.ts`
- `app/server/test/htmlScan.test.ts`
- `app/server/test/verifyHeaders.test.ts`
- `app/shared/src/billing.ts`
- `app/shared/src/cost.ts`
- `app/shared/src/data.ts`
- `app/shared/src/guide-links.ts`
- `app/shared/src/guides.test.ts`
- `app/shared/src/guides.ts`
- `app/shared/src/identity.ts`
- `app/shared/src/index.ts`
- `app/shared/src/monthly-summary.test.ts`
- `app/shared/src/monthly-summary.ts`
- `app/shared/src/recommendation-rules.ts`
- `app/web/src/components/reports/meta.tsx`
- `app/web/src/components/ui/show-all.tsx`
- `app/web/src/lib/queries.ts`
- `app/web/src/marketing/content/changelog.ts`
- `app/web/src/marketing/content/features.ts`
- `app/web/src/marketing/content/pricing.ts`
- `app/web/src/marketing/content/solutions.ts`
- `app/web/src/pages/runs/RunDetailPage.tsx`
- `app/web/src/pages/site/AlertsPage.tsx`
- `app/web/src/pages/site/SearchPage.tsx`
- `app/web/src/pages/site/SiteSettingsPage.tsx`
- `app/web/src/pages/site/_components/pipeline/home.tsx`
- `n8n/seo-agent/build_monitors.py`
- `n8n/seo-agent/build_v4.py`
- `n8n/seo-agent/deploy_manifest.json`
- `n8n/seo-agent/harness/a9_cost_wiring.json`
- `n8n/seo-agent/harness/alert_retry_wiring.json`
- `n8n/seo-agent/harness/claude_count.json`
- `n8n/seo-agent/harness/cost_truth.json`
- `n8n/seo-agent/harness/env_guard.json`
- `n8n/seo-agent/harness/ledger_order.json`
- `n8n/seo-agent/harness/ledger_wiring.json`
- `n8n/seo-agent/harness/llm_limits.json`
- `n8n/seo-agent/harness/retry_wiring.json`
- `n8n/seo-agent/harness/rule4.json`
- `n8n/seo-agent/harness/scenarios_llmlimits.js`
- `n8n/seo-agent/harness/scenarios_v5.js`
- `n8n/seo-agent/ladder_common.py`
- `n8n/seo-agent/llm_limits.py`
- `CLAUDE.md`
