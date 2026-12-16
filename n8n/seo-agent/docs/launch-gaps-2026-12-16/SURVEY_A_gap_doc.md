# Survey A: the gap document checked against main (2026-12-16)

Surveyor A, read-only. Code read: worktree `/Users/abdul.muqadim/alaventra-launch`, branch `launch/gaps-2026-12-16` = origin/main `4214eff6`.
Input: `INPUT_gap_analysis.md`, sections 1, 2, 3, 5, 6, 7, 8, 9, 12, 13, 14, 15. Section 4 (Rankings) is only described for overlap; sections
10 and 11 belong to the other surveyor. Production was NOT read in this survey; anything about production data is marked UNVERIFIED.

Paths below are short: `app/...` = `/Users/abdul.muqadim/alaventra-launch/app/...`, `code/...` = `n8n/seo-agent/v5/code/...`.

Verdict key: **True** (the gap is real), **Partly** (some of it exists), **False** (it already exists, or the premise is wrong).
Size: S (under a day), M (1 to 3 days), L (a week or more). "Engine" = n8n sources + rebuild + harness; "App" = app/ (shared, server, web).

---

## Section 4 (Rankings): overlap only

`git log origin/main..origin/feature/rank-protect` shows 10 commits (P0 design + contracts, the RST kit `code/_rank_state.js` 634 lines, A1
"a drop counts only when two readings confirm it, on every app surface", E1 rank state kit complete with app copy generated, E4 + E5 cadence
hold (engine + app mirror) and Site Admin `rank_protect`, Needs-you kind `rank_fall`; 66 files, +10,335 lines). Its DESIGN.md (draft 2,
CONTRACTS.md is the source of truth) covers: a confirming second reading from DataForSEO's normal-priority queue when a reading moves past
its band's noise (new table, never the weekly `seo_rank_history`), Search Console by market as confirmation, a per-search state machine,
"one reading is never a fall" on every app surface, the 28 / 56-day settle period, a freeze during Google updates, one cadence hold for any page
that earned a ranking, a priced decision card ("Refresh the page" = the existing improve-the-page run after a copy of the live page is
stored), a per-ladder "Look after this ladder" switch, and measurement against untouched pages. Switch `seo_monitors.rank_protect` off /
shadow / on, kill `seo_cache rp:kill`. Step 2 (after 2-4 shadow weeks): small fix links, restore a ranked version, AI Overview cause.
**Overlap with this survey:** gap 2 (refresh of stalled / fallen pages) and gap 9 (alerts) touch the same cadence hold and decision card. Any
"refresh stalled pages" work must use rank-protect's hold and RST states, not a parallel rule. Gap 4's "second source when Google cannot
be read" is rank-protect's confirming reading; "daily check for top keywords" is not in its design (weekly + confirm only).

---

## 1. Recommendations and Overview

| Point | Claim | Evidence | Smallest fix | Size | Where |
|---|---|---|---|---|---|
| Gap: items give steps and open a page; most do not apply the fix | **Partly true** | Almost every recommendation's `action` is `{ page: ... }` or `{ mode: ... }` (start a run): `app/server/src/services/recommendations.ts:366-857` (e.g. `bl:reclaim` 784 only opens Backlinks; `ai:indexnow` 419 "Get the file"). Applying exists in three places: (1) CMS publishing of a written page, draft or live, WordPress / Webflow / Contentful / signed webhook (`app/server/src/services/cms/service.ts:407 publishReport`, `:535 refreshReport`, connectors in `cms/connectors/`); a new version of a live page replaces that page's text in place (`service.ts:461-470`); (2) the Pipeline's "publish" items become "Send to your CMS" when the site has a connection (`service.ts:599 annotatePublishNeeds`, called only from `pipeline.ts:619`); (3) site tasks with "I've done it, check now" and a daily re-check (`services/siteTasks.ts`, SITE_TASKS.md). The fix pack (robots.txt, llms.txt, redirects, schema, internal-links.csv) is a zip download (`code/Fix_Pack.js`). FEATURES.md row 10: CMS publishing is built but "first live publish to a customer CMS not in the record". | (a) Reuse `annotatePublishNeeds` in recommendations: `content:publish:*` (`recommendations.ts:826`) gets "Send to your CMS" with the report id when a connection exists, same as the Pipeline. (b) Nothing else can be applied today: redirects, schema, robots.txt and internal links need write access the connectors do not have. | (a) S | App |
| Improve: an "Apply" button wherever a fix exists (CMS draft, pull request, redirect file) | **Partly exists** | CMS draft: exists for pages (above). Pull request: no GitHub connector anywhere (`grep api.github.com` empty); the signed webhook is described as able to feed "a bot that opens a pull request" (`app/shared/src/cms.ts:75`) but we do not open one. Redirect file: produced inside the fix pack, never applied. | (1) "Send to your CMS" on every page-shaped recommendation (S, above). (2) Redirects: WordPress has no core redirect API; options are the Redirection plugin's REST API (`/wp-json/redirection/v1/redirect`), Webflow's 301 settings (no public API for redirects, UNVERIFIED), Cloudflare Bulk Redirects API, Vercel `redirects` in config (= a PR). Start with one: a GitHub App connector that opens a PR with the fix-pack files (redirects for Next.js / Vercel / Netlify `_redirects`, robots.txt, llms.txt). (3) Schema: push into the page via CMS only for pages we created. | (2) L, (3) M | App (+ owner GitHub App) |
| Beyond: approved fixes applied automatically, re-checked, with before / after proof | Later | Re-check machinery exists: site tasks daily check, two misses reopen (`siteTasks.ts`), Page Watch "I fixed this" re-check within a day (`app/server/src/services/pageWatch.ts:5-9`, `code/_page_watch.js:5`). Before / after proof is not stored. | After (2) above: store the fetched before-state on the site task, show it next to the after-state. | L | App + engine |

---

## 2. Content engine and Pipeline

| Point | Claim | Evidence | Smallest fix | Size | Where |
|---|---|---|---|---|---|
| Gap: no visible rewrite queue for published pages that stall | **Partly true** | A refresh queue exists and is visible: the cadence queues **decay** refreshes (pages losing clicks, Poisson test, stored on `seo_pages.decay_state`) ahead of **striking distance** refreshes (positions 4-20, >= 30 impressions) (`code/Cadence_Plan.js:519-554`, at most 2 decay refreshes a week `:102`), automatic at autopilot level 2+ (`:111`; default level 2, `app/shared/src/cycles.ts:36`), shown in the Pipeline with "Losing visitors" / "Close to page one" labels (`app/web/src/pages/site/_components/pipeline/always-on.tsx:24`) and on the Content page ("Losing traffic", `ContentPage.tsx:80`). A **stuck ladder** (pages live 8+ weeks, nothing improved; `seo_monitors.stuck_weeks`) gets a re-plan proposal "Improve the page that is closest" but it **proposes, never applies** (`code/_replan.js:1-60`). **Missing:** a per-page rule for our own published pages that never gained a position (not decaying, not in 4-20): e.g. a ladder page at 25-50 or not found 6 weeks after publishing is in no queue. | New cadence source `stalled`: a page we published 4-8 weeks ago (content log `published_at`), no position better than 20 in rank history / GSC, not settling (`SP.settle`), not held by rank-protect; queued after decay, before striking, one a week; the brief gets the page's own Search Console queries. Must reuse rank-protect's RST states and hold (branch `feature/rank-protect`), so build it after that merges. Mirror in `app/server/src/services/cadence.ts` + `SOURCE_LABEL`. | M | Engine + app mirror |
| Improve: after 4-8 weeks refresh stalled pages using their Search Console queries | **Partly** | Decay refresh uses one query (the page's top query: `Cadence_Plan.js:535-541`). Whether the improve-page brief receives the page's other Search Console queries: I found no input carrying them (grep for `top_queries`/`page_queries` in brief code and prompts finds only report / audit nodes: `code/Query_Rows.js`, `Build_Site_Callback.js`, `GSC_Audit_Findings.js`). UNVERIFIED beyond that grep. Refresh re-checks the live page's cited figures (`code/Refresh_Source_Plan.js:1-9`). | Pass the page's top 10 GSC queries (by page, last 28 days, from `seo_query_history`) into the brief for every `existing_page_url` run; prompt line in `v5/prompts/strategy_brief.txt`. | S-M | Engine |
| Beyond: closed loop per page (write, publish, link, track, refresh, report) | Mostly exists in pieces | Write (main workflow), publish (CMS, publish check `published` mode), internal links from the new page (`code/_link_pick.js`) and link suggestions to it after publish, track (Rank Tracker, Site Tracker), refresh (decay / striking / AI refresh), report (weekly). What is missing is one per-page timeline view and the "stalled" step above. | A per-page timeline on the Content page reading content log + rank history + refresh runs. | M | App |

---

## 3. Keyword research

| Point | Claim | Evidence | Smallest fix | Size | Where |
|---|---|---|---|---|---|
| Gap: results do not refresh by themselves; every re-run costs credits | **True** for Keyword intelligence (KI) | KI runs are on demand only. `seo_monitors.ki_refresh` exists (`ladder_common.py:257`, `code/Monitor_Row_Admin.js:66`) and `kiRefreshOf()` is defined (`app/shared/src/ki.ts:67`) but **never called** (grep: only its definition). The design promised it (`docs/keyword-intel-2026-11-08/DESIGN.md:131-132`, decision K2 `:187`) and the review recorded it as not built (`REVIEW_CONSISTENCY.md:278`, "W2"). KI costs ~$0.45 AI + $0.90 data a run (`app/shared/src/cost.ts:99`), billed as credits. The older discovery research does refresh, but only at autopilot level 3 and only when the keyword-proposal logic asks for research, at most once per 7 days, every 90 days by the autopilot table (`app/server/src/services/autoStart.ts:393-407`, `app/shared/src/autopilot.ts:31,119`), and it is charged. | Wire the monthly refresh: an app job (like `autoStart`) that, for sites with `ki_mode = on` and `kiRefreshOf(ki_refresh)`, starts `keyword_research` (and `competitors`) once a month on the site's cycle date, through `startRun` with `startedBy: 'auto'` so the credit guard applies; add `research` to `SCHEDULED_STAGES`. Decide with the owner whether it is charged (cost ~$1.20/site/month). | M | App (+ owner pricing decision) |
| Improve: monthly refresh with a "what changed" summary | **True (not built)** | No diff against the previous KI run exists in `code/KI_*.js` (no previous-run read) or in `KeywordsPage.tsx`. | `KI_Research_Result.js` / app: compare the new run's topics with the previous run's `seo_ki_keywords` rows (new topics, gone topics, verdict changes, volume moves over a threshold); show as a card. App-side diff is enough (both runs are stored). | M | App |
| Beyond: weekly alert "a new keyword you can win now" | Later | Pieces: Site Tracker striking-distance queries (free, weekly), Keyword Check reach (`SEOagentAssess`). | A weekly free pass over new GSC queries with impressions + the fit gate, alert when one is in reach. | M-L | Engine |

---

## 5. Competitors

| Point | Claim | Evidence | Smallest fix | Size | Where |
|---|---|---|---|---|---|
| Gap: results do not auto-refresh | **True** | Same as 3: the monthly `competitors` refresh (DESIGN.md:131) is not built. | Same job as 3 (one refresh starts both modes). | (in 3) | App |
| Gap: some competitor homepages cannot be read | **True** | One plain GET per homepage, no fallback reader (`code/KI_Comp_Home_Requests.js:1-8`); failures are reported as "N of M homepages could not be read: placed by their results-page titles only" (`code/KI_Comp_Result.js:34`). Cached 14 days. | Retry unread homepages through the existing fallback reader (Jina, W07-A pattern; `reader_fallback.py` / the page reader nodes) in the same run, at most N a run; keep the "could not be read" note only for the rest. | S-M | Engine |
| Gap: competitor backlinks and traffic are not shown | **Partly false** | Traffic and referring-domain counts ARE shown for chosen competitors: "Visits a month from Google" (etv) and "Websites linking to it" (refdomains), plus top pages with visits (`app/web/src/pages/site/_components/ki/CompetitorDrawer.tsx:89-118`; engine `code/KI_Comp_Result.js:68-95`, DataForSEO Labs + Backlinks). What is missing: the list of WHO links to them (link gap) on the Competitors page; the backlink link gap lives in the Backlink Monitor (other surveyor's area). | Show the existing link-gap rows for each chosen competitor in the drawer (read from the backlinks data); coordinate with Backlinks plan item 5. | S-M | App |
| Improve: automatic refresh, retry unread sites, competitor link intelligence | see above | | | | |
| Beyond: weekly "competitor moved" alert with a ready response | **Not built** | DESIGN.md:129-133 planned a free weekly diff of tracked keywords' stored top 10 (`seo_rank_history.competitors_json`, already written by `code/_rank_serp.js:121-147`); grep for any competitor-moves alert finds nothing. | The free half is in reach: diff `competitors_json` week over week per chosen competitor (new page in a tracked top 10, a move of 5+ on 3+ keywords), alert line in the weekly report + `alert.raised`. Needs two readings (rank-protect's rule) to avoid poisoned SERPs. | M | Engine |

---

## 6. Technical health

| Point | Claim | Evidence | Smallest fix | Size | Where |
|---|---|---|---|---|---|
| Gap: full audit runs monthly | **True, and understated** | Audit Scheduler, 1st of the month; it skips a site whose sitemap fingerprint did not change, so a full audit can be **60 days** apart (`code/Audit_Sched_Plan.js:1-30`, CONFIG `min_days_between 25, safety_net_days 60`). Between audits there IS a daily Page Watch of up to 25 key pages (home, menu pages, GSC pages, ladder / AI pages): status, redirects, noindex, canonical, title, robots.txt hash, alert the same day, auto-resolve (`code/_page_watch.js:1-10`, `code/Watch_Plan.js:1-6`, CONFIG `max_watch_pages: 25`), plus the daily Index coverage check. | | | |
| Improve: weekly mini-audit on changed pages | **Partly exists** | Daily watch covers indexability signals on key pages only. Not covered between audits: schema, H1 / thin content, internal links, speed, new pages that are not key pages. | Weekly: pages whose sitemap `lastmod` changed (or new URLs) since the last audit, capped (e.g. 20), crawled with the audit's on-page checks; findings merged into `seo_audit_findings` with `checked_of`. Reuses the audit crawler with a URL list; the scheduler already reads the sitemap. | M | Engine |
| Beyond: fix pack as a pull request or CMS draft, re-checked automatically | Later | See 1 (no PR connector; CMS connectors write pages only). Re-check exists (site tasks, Page Watch recheck). | GitHub App PR connector. | L | App (+ owner GitHub App) |

---

## 7. Indexing

| Point | Claim | Evidence | Smallest fix | Size | Where |
|---|---|---|---|---|---|
| Gap: for new pages Google has not visited, the fix is manual | **True, and it must stay mostly manual** | Google offers no API to request indexing for ordinary pages (the Indexing API is jobs / livestreams only; `docs/indexing-2026-10-29/RESEARCH.md`). The product already does the automatic parts: daily Index coverage, escalation after 21 days, priority, "Ask Google" as a daily to-do (3 a day / 10 a week, `code/_index_kit.js:1096-1146`), and link suggestions. | | | |
| Improve: ping IndexNow automatically for every new or changed page | **False: already built**, and **wrong premise** | Index coverage sends every page that should be found to IndexNow once, and again when it changes (sitemap lastmod, `improved_at`, `fix_seen_at`), one POST per site per day, up to 500 URLs (`code/_index_kit.js:1925-1937`, `code/IX_IndexNow_Submit_Requests.js:1-27`; `SEO_INDEXNOW` default on, `build_index_coverage.py:46-47,275`). AI Growth also submits pages published / updated this week to Bing + IndexNow (`code/Growth_Plan.js:450-455`). Condition: the client must host the key file (site task + "Check the file"). **IndexNow does not reach Google** (Google does not take part), so this does not fix the stated gap. | Remove the key-file step where possible: (a) WordPress connections: guide them to the IndexNow plugin or Yoast / Rank Math's IndexNow switch (no key file needed); (b) Cloudflare sites: "Crawler Hints" sends IndexNow automatically. Guide-only changes. Research to confirm both. | S | App (guides) |
| Beyond: auto-suggest and apply internal links from indexed pages to pages Google has not visited | **Suggest: built. Apply: not built** | Up to 3 indexed pages with real topic overlap are suggested per unvisited page (`code/_index_kit.js:53,1167-1196`, stored `seo_index_pages.link_from`, careers / contact / about never a source `:1487`). Applying needs editing a page we did not write; the CMS connectors only write our own pages or replace a whole page's text (`app/server/src/services/cms/service.ts:461-470`). | "Apply" through WordPress REST: fetch the source post, insert one sentence with the link (approval first, show the diff), update. Only for WordPress connections first. | L | App |

---

## 8. Crawlers

| Point | Claim | Evidence | Smallest fix | Size | Where |
|---|---|---|---|---|---|
| Gap: needs a server log upload before any data shows | **Partly false** | Besides upload there is a push endpoint with a per-site key (`app/server/src/routes/crawlers.ts:69 push-key`, `:150 POST /api/ingest/logs/:siteId`) that accepts Cloudflare Logpush, Vercel log drains, Akamai, Fastly, CloudFront formats (`app/server/src/services/crawlers/parse.ts:9,27`, `ingest.ts:118`), with a guide "Send Cloudflare's logs automatically (Logpush)" (`app/shared/src/guides.ts:2958-2974`). But Cloudflare Logpush of HTTP requests is Enterprise only (the guide itself says so, `guides.ts:2970`), and Vercel log drains are a paid-plan feature (UNVERIFIED for 2026 pricing). So for most small sites data still starts with an upload. | | | |
| Improve: one-click Cloudflare and Vercel connection, and a simple tracking snippet | **Not built** | No OAuth to Cloudflare / Vercel. A JavaScript snippet would not see most AI crawlers (GPTBot, ClaudeBot, PerplexityBot fetch HTML and do not run scripts), so the snippet must be server-side. | (1) A Cloudflare Worker template (works on the free plan) that forwards bot requests (user agent matches) to the push endpoint with the site key; copy-paste install + guide. (2) A Next.js / Vercel middleware snippet and a WordPress plugin-less PHP snippet doing the same. Both reuse the existing push ingest. | M | App (guides + templates) |
| Beyond: AI crawler fetches next to whether AI answers cite the page | **Not built, in reach** | Crawler analytics has no join with citations (`grep cited` in `services/crawlers/analytics.ts` is empty); citations are stored (`seo_ai_answers.cited_urls`). | Per URL: last fetch by each AI bot (crawler data) + times cited in AI answers (last 30 days). App-only join, one table on the Crawlers page. | M | App |

---

## 9. Alerts

| Point | Claim | Evidence | Smallest fix | Size | Where |
|---|---|---|---|---|---|
| Gap: a critical alert can stay open for weeks with no suggested fix | **True (no fix text); partly (lifecycle)** | Page Watch alerts have a lifecycle: one row per condition, auto-resolved when the watch sees it gone (`app/shared/src/alerts.ts:1-11`, `code/_page_watch.js:348-387`). Search Console mail alerts and check-in alerts have **no** lifecycle: open until someone resolves them (`alerts.ts:8`). No alert carries a "what to do": the Alerts page shows subject + summary + resolution only (`app/web/src/pages/site/AlertsPage.tsx:295-298`); alert texts state the change, not the step (e.g. `_page_watch.js:314`). | Add a `fix` (one sentence) and optional `guide` id per alert condition in `_page_watch.js` (noindex_added, page_gone, redirect_bad, robots_blocked, canonical...) and for index-coverage drops; render it on the Alerts page and in the webhook lines. Needs a Data Table column (`seo_console_alerts.fix`) via `ladder_common.py` + `sync_tables.py`, or derive the fix text in the app from the condition key (no column: smaller). | S (app-derived) / M (engine column) | App first |
| Improve: send alerts to Slack or Teams with the suggested fix | **Delivery exists; fix missing** | Company event endpoints with formats json / slack / teams (`app/shared/src/integrations.ts:24-39`), `alert.raised` from page watch, Search Console, weekly report alert lines and index-coverage drops (`integrations.ts:171-190`), Slack blocks / Teams Adaptive Card (`:269-298`). Lines carry level + text only (`:241-249`). | Append the fix line from the row above to `eventLines` for `alert.raised`. | S | App |
| Beyond: one-click approval for redirect and 404 fixes | **Not built** | Redirects are client site tasks with our check (`siteTasks.ts`, `bl:reclaim` in `recommendations.ts:784`). Needs write access (see 1). | After a write connector exists (WordPress Redirection plugin API, Cloudflare Bulk Redirects, or a PR). | L | App |

---

## 12. Reports

| Point | Claim | Evidence | Smallest fix | Size | Where |
|---|---|---|---|---|---|
| Gap: many report types; a client-ready summary was not seen | **True** | Reports per stage; share links per report with expiry and revocation (`app/server/src/services/shareLinks.ts`); scheduled delivery off / each / daily / weekly / monthly by e-mail or signed webhook, the digest lists the reports with share links (`app/shared/src/report-delivery.ts:31-41`); agency portal for clients. No single cross-feature summary page exists (grep for a monthly summary / "what we did" finds only `ai-rank-client.ts:283`, AI ranking's own "What we did" block). | | | |
| Improve: one shareable monthly page per site | **Not built** | | App-only page composed from stored data: pages written / published (content log), rank moves (rank history, confirmed only, rank-protect rule), Search Console clicks / impressions month vs month (site metrics), links won (outreach / ledger), AI mention rate (AI visibility), credits used; shared through the existing share-link mechanism (add a `site_summary` kind). Snapshot it monthly so the link does not change under the reader. | M-L | App (+1 migration for the snapshot) |
| Beyond: "what Alaventra did and what it won" | same page | Pieces exist: cost per outcome (`app/shared/src/credit-forecast.ts`), link impact vs control (`seo_link_impact`), AI "won" targets. | The page above with a "did" and a "won" column; "won" only with evidence (never "caused"). | (in above) | App |

---

## 13. Agency, enterprise and credits

| Point | Claim | Evidence | Smallest fix | Size | Where |
|---|---|---|---|---|---|
| Gap: agency mode exists | True (exists) | `app/server/src/services/agency.ts`, portal hosts / shell / mail. | | | |
| Gap: credits can run out mid-month; refreshes cost credits | **True** | Credits charged per run; schedules pause when the balance is empty or the company's autopilot monthly cap is hit (`app/server/src/services/billing.ts:930-947`). | | | |
| Improve: auto top-up | **Partly exists** | "Automatic top-up" is an automatic **request** to the platform admins once per low episode, invoiced and confirmed by hand; there is no card payment (no Stripe anywhere: grep `stripe` only finds comments) (`billing.ts:646-680`, `schema.ts:350-352 autoTopUpPackId / autoTopUpArmed`). GAPS.md G-1 already names self-serve checkout as a launch decision. | Card payment (Stripe) is the real fix: owner decision + keys. | L | App (+ owner Stripe) |
| Improve: a credit budget per automation | **Partly** | Company-level limits only: `onDemandMonthly`, `autopilotMonthly`, `reserveForAutopilot` (`app/shared/src/billing.ts:94-101`). Not per automation. | Add per-row caps keyed by the autopilot row ids (`app/shared/src/autopilot.ts:11`) to `creditLimitsSchema`; the guard pauses that row only. Engine has no per-monitor pause from the app except Site Admin `monitors` switches (could reuse). | M | App |
| Improve: free refresh for core data | Not built; pricing decision | | Owner decision (which refreshes are free); then a flag in run credits (`runCredits.ts`) for `startedBy: 'auto'` research refreshes. | S after decision | App |
| Beyond: a credit forecast that warns before a run would fail | **False: already built** | Forecast from real charges (`app/shared/src/credit-forecast.ts:1-60`, ForecastCard), runway status `low` (< 14 days) / `critical` (few days) / `empty` / `paused` (`app/shared/src/billing.ts:112-128`), the credit guard runs every 10 minutes and e-mails billing contacts when the level worsens ("Your credits will run out within two weeks", "...in the next few days"; `billing.ts:828-831,955-965`). | Small gap: the warning is by daily burn, not "the next scheduled run needs X and you have Y". Add a check in the guard: available < the next 7 days of that site's scheduled charges (forecast rows already exist) -> the critical notice naming the run. | S | App |

---

## 14. Features to push ahead of the market (map to what exists)

| Idea | State on main | Main dependency |
|---|---|---|
| Closed-loop autopilot: write, publish, link, track, refresh | Write / track / decay + striking refresh automatic at level 2; publish automatic only with a CMS connection and live mode chosen; stalled-page refresh missing (2); rank-protect adds the hold and the decision card | rank-protect merge; CMS live publishing proven once |
| Approval-first link agent | Link Builder + approvals + mailbox sending built (FEATURES rows 24-26); first real customer send not in the record | other surveyor (11) |
| AI citation seeding with a tracked "Named" count | Earned media lists + drafts + AIR exist | other surveyor (10) |
| Competitor moves alert with ready responses | Not built; free weekly diff in reach (5) | two-reading rule from rank-protect |
| Fixes applied as pull requests with proof | Not built (1, 6) | owner GitHub App |
| Zero to hero on any website | Onboarding + kickoff plan (`code/Kickoff_Plan.js`), KI for any niche, but KI is gated to selected sites (15e) | KI default on |

---

## 15. Fix before launch

| Point | Claim | Evidence | Smallest fix | Size | Where |
|---|---|---|---|---|---|
| a. Mixed city / country / phone blocks pitches: add a one-click consistency check | **Partly false: the check exists; the one-click fix does not** | `profileLocationProblems` (city / region / phone calling code vs country, gazetteer + 26 calling codes; `app/shared/src/profile.ts:80-140`) is enforced on save (`app/shared/src/schemas.ts:477`), shown on the form when a stored profile is mixed (`app/web/src/components/site/ProfileForm.tsx:200-203`), counted in readiness, and gates pitches that quote the profile and brand-link bios (`app/shared/src/brand-links.ts:1-8,60-80`, `PROFILE_FIRST`). Content QA leaves the country out of schema on a clash (`code/Content_QA.js:1046-1049`). The block is by design (R3-P5). Gap: no one-click "make it one office" action, and a profile stored before the rule (devaicon: Sharjah + PK + +971) stays blocked until a person edits it (prod state UNVERIFIED). | On the profile form and on the blocked pitch: "Fix it" that proposes the one consistent set (country from the city if the city is known and unique; else the phone's country), shows it, saves on click. Uses `placeCountries` / `phoneCountries` already in `profile.ts`. | S | App |
| b. Microsoft 365 mailbox fails 535 5.7.139: add Sign in with Microsoft | **False in code, true in production config** | Microsoft 365 OAuth through Graph (Mail.Send + Mail.Read, refresh token sealed with MAILBOX_KEY) is built (`app/server/src/services/mailOauth.ts:12-40`), offered in the UI ("ConnectOauth", `app/web/src/pages/settings/_components/MailboxesTab.tsx:33-123`) **only when** `MS_OAUTH_CLIENT_ID` and `MS_OAUTH_CLIENT_SECRET` are set (`app/server/src/config.ts:74-76,263-266`). In the local `app/.env` (copy of the main checkout) both are **empty** (checked for presence only; Gmail's is set). Production value UNVERIFIED (likely empty too). Redirect URI must be `${APP_URL}/api/mailbox-oauth/callback`. The 535 5.7.139 error text is not mapped to a plain message (no match for `5.7.139` in app). The MS365 guide already says "use the one-click Microsoft 365 connection" (`app/shared/src/guides.ts:1650`), which is not offered while the vars are empty. | Owner: register a multi-tenant Azure app (Mail.Send, Mail.Read, offline_access, User.Read), set the redirect URI, put the 3 vars in prod `app/.env`, restart; Microsoft publisher verification is likely needed for consent outside our tenant (research). Code: map `535 5.7.139` (SmtpClientAuthentication disabled) to "Your Microsoft 365 tenant blocks SMTP sign-in: use Sign in with Microsoft" and show the button even in the error state. | S code + owner setup | App + owner |
| c. Low credits: warn the owner days before a weekly run would fail | **Mostly false (built)** | See 13: low (< 14 days) and critical notices by e-mail to billing contacts, automatic top-up request (`billing.ts:828-831,930-965`). | The per-run check described in 13 (S). | S | App |
| d. First weekly run on a new site: confirm every report is delivered | **True as a risk; not verifiable from code** | Report delivery is **off by default** for every company (`app/shared/src/report-delivery.ts:89-90,127`), and onboarding does not set it (no delivery step in `app/web/src/pages/onboarding`), so a new client gets no report e-mail unless they open Settings > Delivery; they do get the weekly "Coming up" e-mail (`app/server/src/services/comingUp.ts:722-740`). The Pipeline shows "missed on <date>" per schedule (`app/server/src/services/pipeline.ts:206-237`), but nothing checks after a site's first cycle that each expected stage arrived. | (1) Default delivery to `weekly` e-mail to the owner for new companies (or a step in onboarding). (2) A first-cycle check job: 24 h after a new site's first cycle, list expected stages (site report, AI visibility, backlinks, audit, index coverage, rank checks when a ladder exists) vs reports received; e-mail ops + show in admin. Then run it live on a test site (paid run). | S + M | App |
| e. Homepage says competitor analysis is rolling out to selected sites | **True (the text is accurate today)** | "Rolling out to selected websites" in `app/web/src/marketing/content/solutions.ts:86,131`, `features.ts:205,239,258,285,853,887`, `pricing.ts:292-293`, `changelog.ts:333-334`. It matches the code: KI is per site `ki_mode` off / trial / on, platform admins only (`app/shared/src/ki.ts:17`), on for 2 sites; AI ranking likewise (`AI_RANK_OPEN_TO_CLIENTS=false`). | Owner decision. Either (a) switch KI on for every new site (default `ki_mode = on` when tracking is saved; the first run costs the client ~$1.35 in credits and takes ~21 min) and remove the phrase in the 9 places, or (b) keep it and move the claim off the home / pricing pages. The KI pages are hidden for Off sites. | S either way | App + marketing |

---

## Other launch-relevant findings (separate, short)

1. **KI refresh setting is dead code**: `ki_refresh` is stored and validated (Site Admin) but nothing reads it (`kiRefreshOf` unused, `app/shared/src/ki.ts:67`). Either wire it (3) or remove it from settings.
2. **Report delivery default off** (15d): a client who never opens Settings > Delivery never receives a report outside the app.
3. **Microsoft OAuth env vars empty locally** (15b): the guide promises a button that is not shown.
4. **CMS publishing has never published to a real customer CMS** (FEATURES.md row 10; GAPS.md row 7 "not live"). Any "Apply" built on it needs one live proof first.
5. **Search Console mail alerts have no lifecycle** (`app/shared/src/alerts.ts:8`): they stay open until a person resolves them; this is the likely source of "open for weeks". Whether the IMAP Console Alerts watcher is live in production: UNVERIFIED.
6. **Full audit can be 60 days apart** when the sitemap fingerprint does not change (`code/Audit_Sched_Plan.js:3-9`); the marketing "monthly audit" wording should be checked against this (UNVERIFIED wording).
7. **IndexNow depends on a client-hosted key file**; the guides could offer the WordPress plugin / Cloudflare Crawler Hints routes that need no file (7).
