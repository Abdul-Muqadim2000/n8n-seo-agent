# Tester report triage, 2026-11-28 (TR28)

Pre-launch tester report "Alaventra Pre-Launch Bug Report" on techand.ai (T) and devaicon.com (D): 20 high (H1-H20), 38 medium (M1-M38)
and 26 low (L1-L26) items. Ids M and L follow the order of the report's second table. Branch `fix/tester-report-2026-11-28` (from origin/main
2758eb0c = production after LR28). **Nothing deployed, nothing pushed to main, production only read, every repair a dry run.** Private
evidence (production ids, dumps, dry-run outputs, the nine handoffs, the review): `~/seo-agent-secrets/tester-report-2026-11-28/`.

## Read this first
- The testers worked on production before today's 07:50 UTC deploy (CR26 + LR28). Every item was re-checked on current production rows and
  current code before any change. Several were already fixed (H1 for D, H2 Open edX, H9 input, L11, M21) and are pinned by tests instead.
- **One launch blocker: H17.** Production shows devaicon two opposite redirect steps for the same two pages right now (Pipeline: -2 copy to
  the original; Indexing: the original to the -2 copy). Following both makes a loop. It is the only such pair on any client. The fix is
  on this branch and needs the engine (Index coverage), API and web deployed together.
- Classification of the 84 items (counted from the table below, after the independent review): 58 confirmed bugs, 13 partly correct
  (the real problem differs), 9 expected behaviour with confusing wording, 3 already fixed by earlier rounds (H9, M21, L11; pinned by
  tests), 1 not a bug (M10). Open with a written plan: M14, L4 and the axes part of L20. Everything else is fixed on this branch.

## How it was done
Nine agents in parallel, one per cluster, each in its own worktree (A metrics, B planner, C credits, D settings and facts, E AI visibility,
F indexing and redirects, G links, K keyword research, H wording and accessibility). Each reproduced every item on production first,
classified it, and wrote a test that fails on 2758eb0c and passes after the fix, on anonymised production cases. The integrator merged
the nine branches (conflicts were appended sections plus five hand-merged spots in `pipeline.ts`, `summaries.ts`, `format.ts`,
`web/src/lib/ki.ts`, `tracker.tsx`), applied the H20 planner rule, rebuilt the engine once, ran every suite and the full harness, and fixed
nine tests that still expected the old wording. An independent reviewer then read the whole diff and challenged the triage (section 6).

## Deployed 2026-11-28 (owner: "go ahead")
- The owner merged PR #77 (this branch) at 16:23 UTC and PR #78 (`fix/ux-review-2026-11-28`) right after; main = 0e4db670. The combined
  main was tested before the API went out: typecheck 0, server 2,457 (+46 skipped), shared 2,050, web 592 (+10 skipped).
- 16:24 UTC production engine == old main 2758eb0c by fingerprints (0 differences): no other session's deploy overwritten.
- 16:25 UTC backup `gs://alaventra-prod-backups/pg/2026-11-28/{app,n8n}-2026-11-28T162528Z.dump`.
- Engine `deploy_engine.py --no-build --apply` (deploy guard ok, no column, 22 updated, 29 published); production == build after (0).
- API on the VM at 0e4db670 (git bundle), healthy; `api.alaventra.com/api/health` 200; rollback image `alaventra-app:rollback-1be0e6bc`.
- Web: Vercel from main; the live bundle carries the new text (changelog 4.22, "Searches your name", "Visits if you rank", update list).
- Repairs applied (dry runs re-checked first, identical): `repair_f` (index row 112's stale "improved at the -2 copy" cleared, now indexed
  with no advice; techand alert row 9 closed), `repair_e` (heading labels removed from 2 AI visibility rows + 1 cache row),
  `apply_repair_g.py` (G's 63 field changes on 57 rows, each written only when unchanged since the dry run: 63 written, 0 skipped).
  Outputs and rollback values: `~/seo-agent-secrets/tester-report-2026-11-28/applied/`. `repair_d` waits for the client's confirmation.
- Owner decisions taken by the integrator on the owner's go-ahead: the "in Google from the live results" rule (10 days), "close to page
  one" at 30+ impressions, the stricter resource-page rule, free no-page runs: all kept as built.
- Left to the owner (needs the admin login or the client): refunds in the admin panel, devaicon rows 56 / 57, KI / competitors re-runs,
  client notes, `repair_d` after the client confirms.

## 1. Triage table
Class: **Bug** confirmed bug; **Partly** partly correct, the real problem differs; **UX** expected behaviour, confusing wording; **Fixed
before** already fixed by CR23 / CR26 / LR28 (verified on today's rows); **Not a bug**. Tests: harness scenario names `TR28<X><n>`, app test
files named in the commit. Every listed fix has a test that fails on 2758eb0c.

| ID | Site | Tester's claim | Class | What was actually happening | Root cause / cluster | Fix, commit |
|---|---|---|---|---|---|---|
| H1 | Both | Duplicate pages at one URL; rung planned at an existing URL; D "-2" copy | Partly + Fixed before | T: one page improved four times; the fourth run (another search, 19 Nov) is refused since CR23. The rung "at an existing URL" improves the page that holds its search, as designed. D: the -2 copy is fixed by CR26 U1 + repair_u1 (deployed today); the client's 301 is live | B (planner) | Pinned: harness TR28B1-B3, 4c0bfbd1 |
| H2 | Both | Credits charged for work that never appears | Bug (T) + Partly (D) | T: "Write it anyway" run 8f0a4bc3 (10 Nov) wrote nothing and kept 6.27 cr. D: the 32.71 cr keyword run is in Runs and Reports, just not on the Keyword research page (another tool). Open edX: fixed by LR28-E | C (billing); B for Open edX | `noPageQuote`: a run that ends with no page and no hold is quoted 0 or the check. e32aa80c; refund in the dry run |
| H3 | Both | Recommendation count differs on every page; D "most urgent" omits both High | Bug | Overview got the top 6 and printed "6+"; two unscored High items sorted last, so the top 6 left them out. Pipeline "Needs you" is a different, labelled list | A (metrics) | Overview shows the real To do total; `queueOrder` puts High first within a band. 2c38f0cf, 6bd5367b |
| H4 | Both | Tracked keyword count differs (T 6/2/9/11/12) | Bug | Each page built its own row list (merged / stopped rungs counted, rows per source) | A | `rankBoardOf` (one board) read by Overview, Rankings, Pipeline, Search & traffic. 2c38f0cf |
| H5 | Both | Indexed counts differ; percentages wrong (98% for 96%) | Partly | Overview, Technical health and Indexing already showed one count; the badge was another set's share (existing pages), reports used every known address, a Technical health tile counts the key-page watch | F (indexing) | Badge is the share of the figure shown; reports use `indexReportFigures`; key-pages tile labelled. 36d9a82e, 0540d3b0 |
| H6 | Both | Ladder state differs (T 4/4 vs 3/4; D "not checked" vs >50) | Bug | Rankings read the raw ladder-row status, Pipeline the built ladder; the main keyword said "not checked yet" after 5 checks | B | Rankings uses the Pipeline's ladder builder; reasons for no position. c76a4279, 8d72d1b6 |
| H7 | Both | Two volumes for one keyword; topic count 266 vs 166 | Bug | The topic row showed click demand under "Searches a month"; searches stopped before their results page were counted as topics | K (keyword research) | One volume + "Visits if you rank"; `kiIsTopic` for every count (engine section 221). 7a891b02, bfc99b77 |
| H8 | Both | Settings show 0 competitors / brand names; saving may wipe them | Partly | No data lost: chosen competitors are on the Competitors page (D 5, T 3), the typed list and brand names are really empty. Hidden risk found: if loading the chosen list failed, one save demoted them all | D (settings) | Only a competitor the person saw and removed is demoted; older web pages demote nothing; one place for the lists. 44be7d34 |
| H9 | Both | "What do you sell" split at commas, truncated | Fixed before (input) | Input fixed 12 / 16 Nov; what the tester saw is data saved before. Help text corrected | D | Help text + regression test 6c056c4b; data: repair_d (client confirms) |
| H10 | Both | Brand counted twice; share of voice over 100%; "names you" contradicts | Bug | The page compared the engine's name ("Tech&") with the domain and added the client again (101% / 100.9%); the answers section counted link-only answers and the brand question as "named" | E (AI visibility) | One self rule (`aiIsSelfBrand`), one bar list, one "names you" rule. cc5ddb03 |
| H11 | Both | Same question asked 5-6 times; contradictory facts kept | Bug | The engine keys questions by wording; each answer was kept as a fact | D | A stored answer answers the same question again; only the newest is a fact. 6c056c4b |
| H12 | T | www vs non-www instruction names the same host twice | Bug | A working bare-to-www redirect was read as a host split | F | Engine section 219 + app hides it in old reports. 418e6bb4 |
| H13 | T | "Do not publish" on a live page; its button would charge | Bug | A weekly report's "fix the draft" card stayed open for a page live since 26 Nov | B | Cards dropped when the content log knows the page. 85051244 |
| H14 | T | Month-old rank shown as this week's mover | Bug | Movers took the last two readings of any row, a reading from 25 Oct included | A | Movers only from the latest weekly check (`rankMoveOf`). 2c38f0cf |
| H15 | T | HTML entity sent raw in outreach e-mails | Partly | No e-mail was ever sent (0 mailboxes / sequences / messages); no drafted subject or body has an entity. Three pitch rows' link text showed "Buyer&#x27;s" from our own page's raw title | G (links) | One decoder (`mailText`) at compose, approve and display; engine decodes titles where they enter. 0a9de11d, 24ffe7b9 |
| H16 | D | Fact says "no Open edX"; true AI answers flagged wrong; prospects dropped | Partly | No such fact: "Open edX Services" was the 21st service, the AI check read 20 and the writer 8; the prompt called unlisted services wrong | D | A missing service is unknown, never wrong; both read all 30. 70133633 (section 217) |
| H17 | D | Opposite redirect instructions; following both loops | **Bug, launch blocker** | Index row 112 kept "improved at the -2 address" from 23 Nov (before CR23); the app read it as "redirect there"; nothing compared redirect advice | F | One redirect plan per site (`redirect-plan.ts`): authority order, refuses self / conflicts / loops, chains to their end; engine drops the stale value. e834c4fc; repair_f |
| H18 | D | Page ranking #3-#10 shown as "not in Google" | Bug | Google's inspection said not indexed while the results page showed it at #10 | F | A page seen in Google's results in the last 10 days, after Google's last read, counts as in Google. 5c88f84f |
| H19 | D | Profile accepts Sharjah + Pakistan + UAE phone; wrong country in schema | Bug (scope smaller) | The address reaches local pages' schema, the profile snippet and the fix pack, not every page | D | Profile refuses a city / phone of another country; Content QA leaves the country out on a clash. 68567b20, 70133633 |
| H20 | D | Planner writes pages research says not to write; head first | Bug (planner) + by design (head first) | `LRU.kiPool` passed research heads whatever their page action, so "get listed" searches became ladder pages; the ladder's own fallback research could plan them again. Head first is the Direct plan's rule | K research + integrator | A `list` search goes to Link building in both paths (kiPool `listed`, Ladder Pool); new plans only, existing rows 56 / 57 are your decision. dba25dd0, b6b751dc, harness TR28I1 |
| M1 | Both | Raw internal keys in the UI | Bug | The Coming up plan report had no view and printed its summary keys and raw JSON; run pages showed ids | H (wording) | `keyLabel` / `isInternalKey` / `valueLabel`; raw viewer admin-only. c3238f72 |
| M2 | Both | "Close to page one" means different things | Bug | Four rules (4-20 any impressions, 4-20 20+, 11-20, the engine's 4-20 30+) | A | `closeToPageOne` everywhere. 2c38f0cf |
| M3 | T | "2 days ago" under Yesterday | Bug | Relative time rounded up | H | `timeAgo` by calendar day. c3238f72 |
| M4 | D | One page, three positions | UX | Live check #10, Search Console query average 17.7, page average 16.8: three measures | A | Labelled; averages never written like ranks. 6bd5367b |
| M5 | Both | Query counts disagree (998 vs 106) | UX | 998 = queries Search Console named, 106 = rows we keep | A | Explained on the page. 6bd5367b |
| M6 | T | Chart range does not match caption | Bug (caption) | The weekly chart used the 28-day lineage caption | A | Caption covers the span shown. 6bd5367b |
| M7 | Both | Average position worse shows "-" next to "a rise means you moved up" | UX | The sign was right (places), the tip read as "the number rose" | A | One tip: lower is better, + means you moved up. 6bd5367b |
| M8 | Both | Clicks / sessions do not add up | UX | Search Console withholds rare searches; GA4 counts every engine | A | Notes say why. 6bd5367b |
| M9 | Both | Google Trends change always 0% | Bug (display) | The engine stores 0 when it has too little data | A | `trendChangeOf`: no figure for sparse data. 2c38f0cf |
| M10 | D | /login, /dashboard get visits; no noindex advice | Not a bug | People reach sign-in pages from Google on purpose (navigational search); hiding them would hurt users | F | none |
| M11 | Both | Credit estimates do not add up | Bug | Pipeline priced every page at the 114-credit list price; Credits uses the measured forecast (D 1,404 vs 645) | C | `siteCreditForecast` / `typicalPageCredits` everywhere. 85d4b294 |
| M12 | Both | "No pages left" while pages are planned | Bug | A refill card from a report written before the ladder got a new page stayed open | B | Stale card dropped. 85051244 |
| M13 | T | Card title vs body; conflicting advice | Bug | Three cards for one draft, two conflicting; titles cut mid-list | B | One card per page; titles cut at a sentence. 85051244 |
| M14 | D | Orphan pages flagged while Pipeline step Done | Bug (reviewer) | Two checks, two definitions; the `indexing:links` step was ticked Done from a half-written run while page row 107 still needed a link | F | **Open, not fixed**: plan in section 10 |
| M15 | D | Headings counted as competitors | Bug | The entity reader took answer labels as businesses | E | 36 label words refused in the engine (all 34 production labels, 43 real businesses kept). f0fe50ea (section 218) |
| M16 | D | "Write page" on a page the pipeline writes | Partly | No page was paid twice; Rankings offered it on merged / stopped rows | B | Rankings opens the ladder instead. c76a4279 |
| M17 | Both | Stale competitors data, permanent banner | Bug + missing feature | Last reading 10 Nov; the monthly refresh was designed, never built | E | The page says the reading's date; no promise of a re-run. 9413f9b2. Refresh: owner decision |
| M18 | D | "Gaps 0: choose competitors" with 5 chosen | Bug (copy) | Competitors chosen after the last run | E | "Run it again" with the last run date. 9413f9b2 |
| M19 | Both | Keyword research half-loaded since 12 Nov | Bug | The plan lived only in a Trial run's report; a 299-of-300 run showed "part missing" | K | Overview carries the plan; the engine's 90% rule for stored runs. bfc99b77 |
| M20 | Both | Grades contradict | UX | Opportunity score, our final grade and the live grade are three measures | K | Columns name their measure. deba9360 |
| M21 | D | Moved pages keep the old path in the slug | Fixed before | CR26 U1 (deployed today) | B | Pinned TR28B1 |
| M22 | Both | Technical health counts do not add up | Bug | Header, chips and chart read three severities | F | `openFindingCounts`. 0540d3b0 |
| M23 | Both | Indexing group counts do not add up | Partly | "Need you" includes the 3-week panel | F | Split shown by tab. 5c88f84f |
| M24 | Both | Redirect shown as "answered 200" | Bug | The final status after following was printed | F | "redirects to X, which answered 200". 5c88f84f |
| M25 | T | Spam-update "lost" list includes gains | Partly | Pages lost impressions while clicks rose; the list showed clicks only | F | Leads with impressions. 5c88f84f |
| M26 | D | Indexed page under "Dropped out" | Bug | Same page as H18 | F | As H18 |
| M27 | Both | Question / engine counts disagree | Bug (copy) | "above 50 questions" for 9-11; brand question counted in one place | E | `aiPanelQuestions`, `aiEnginesSummary`. cc5ddb03 |
| M28 | D | Cited % vs citations disagree | UX | 5.9% of answers link to you; 2.7% of all citations are yours | E | Labelled. cc5ddb03 |
| M29 | Both | Lost / new / prospect counts disagree | Bug | Pipeline counted 1,308 automatic and spam pages | G | One population (`backlinkFigures`). 2df7c56c |
| M30 | Both | Source counts disagree | Bug | DataForSEO's index count vs ledger sites | G | `sourcesFromLedger`, labelled. 2df7c56c |
| M31 | Both | Poor prospects | Bug | Short name counted as a mention; OCR scans; resource pages that are not lists | G | Engine rules (section 220). 24ffe7b9 |
| M32 | T | Anchor percentages do not match the list | Bug | Two populations in one panel | G | Shares from the listed anchors, farms apart. 2df7c56c |
| M33 | Both | Report says 0 to approve while page shows pitches | UX | 0 new pitches that week, older ones waiting | G | "New pitches this run". 2df7c56c |
| M34 | Both | Link parsing errors | Bug | `http://b`, trailing `%22`, URL fragments as topics | G | One address rule. 24ffe7b9 |
| M35 | D | "6 won links" vs "Links won 0" | Partly | 0 is right; the 6 were new links that appeared on their own | G | "What your new links did". 2df7c56c |
| M36 | D | "No open alerts" while other pages show alerts | UX | All 10 alerts resolved; another tile shows changes | F | Wording. 0540d3b0 |
| M37 | Both | Page text saved as "Confirmed" answers | Bug | The engine suggested headings / buttons; one click saved them | D | Never offered as suggestions. 6c056c4b; repair_d |
| M38 | D | Autopilot runs missing; completed runs show "quote" | Bug + UX | 13 runs settled at $0 had no ledger entry; Runs lists only runs people start | C | Settled cost read; a line says where autopilot work is. e32aa80c, 9daccbc2 |
| L1 | Both | "Rung 4" main pages; no rung 1 | Partly | "Rung 4" was ours; short plans start at rung 2 by design | B | One name, "Main page". 4c0bfbd1, c76a4279 |
| L2 | Both | Plurals and casing | Bug | ~25 "(s)" strings, "1 days ago", "Ai Answer", "Claude state this" | H (+E, integrator) | `plural`, `keepAcronyms`. c3238f72, f06514a6, 6d370260 |
| L3 | All | Screen readers read stats twice | Bug | `CountUp` kept two copies | H | One text node once landed. c3238f72 |
| L4 | All | Slow first load; long AI page | Partly | Entry chunk 947 KB (307 KB gzip); the AI page loads answers once, it has many panels | H | **Post-launch** plan |
| L5 | T | "Entered top 50" for a top-10 entry | Bug | Hard-coded label | A | `rankMoveOf` names the band. 2c38f0cf |
| L6 | Both | +139.8% vs +140.0% | Bug | One page printed the engine's whole number | A | `changePct`. 2c38f0cf |
| L7 | Both | "New" query count differs | Bug | Two rules, and the engine stored previous impressions 0 | A | `newQuery`; engine fix. 8b30964a, 8acb2480 |
| L8 | Both | Audit Done before it finished | Bug | The job closes at hand-off | H | "Started"; one monthly-run sentence. e34742d7 |
| L9 | D | Archived "until you resume it"; 6 vs 5 engines | Bug | Archived treated as paused; static summary | H + E | e34742d7 |
| L10 | Both | Generic Why / How on wrong cards | Bug | 8 card kinds fell to a generic rule | H | Own text. e34742d7, 5d0c2064 |
| L11 | D | Central Bank rulebook as link target | Fixed before | CR26-R | G | Verified |
| L12 | Both | Legend missing "Not in top 50" | Bug | | H | e34742d7 |
| L13 | Both | Directories at 0 of 20; arxiv.org as Platform | Bug / Partly | Rows from earlier readings; arxiv grouping is the engine's own | E | Latest reading only. 9413f9b2 |
| L14 | Both | Bad suggestions | Partly | Own name "tech and ai" as a buyer search | K | Fit gate reads the name across "and"; badge. 362e2240, bfc99b77. Junk topics / page mapping: plan |
| L15 | Both | Missing downloads; mixed dates | Partly | Three late-October finals were stored before finals had files | H | The cell says so; dates one format. e34742d7 |
| L16 | Both | Chart category missing from filter | Bug | | F | 0540d3b0 |
| L17 | T | Two audits on one date | Bug | | F | 0540d3b0 |
| L18 | Both | Circular "link it from home page" | Bug | One wording whatever the link depth | F | 418e6bb4, 5c88f84f |
| L19 | T | Duplicate URL counted as a win | Bug | A -2 copy listed as resolved | F | 5c88f84f |
| L20 | Both | Local-card count; axes; names cut | Bug | Count and cut names fixed; the axes part is real too (reviewer): two side-by-side trend charts each scale to their own maximum | E | cc5ddb03 (count, names); **axes open**: one shared y-axis, post-launch |
| L21 | Both | Numbers run together | Bug | No text separator | G | 2df7c56c |
| L22 | T | Duplicate contacts; menu as quote | Bug | 38 pitch rows with one address 2-3 times | G | 24ffe7b9, 2df7c56c |
| L23 | T | Alert never closes | Bug | Rows of the same condition written before a rule | F | One condition closes all its rows. 418e6bb4; repair_f |
| L24 | Both | Report numbers differ from pages | UX | A report is its run's snapshot | A | Reports say the day of their figures. 6bd5367b |
| L25 | Both | "15 lists" shows 17; Bingbot dated 2024 | Bug (count) / Not a bug (date) | The date is the publisher's | F | 0540d3b0 |
| L26 | T | "Company not available" has no way back | Bug | | H | a9957892 |

## 2. Cluster summaries (systemic root causes)
- **A, metrics.** Confirmed: the counts existed in shared code, but each page built its own row list, filter, window and rounding. Now one
  function per metric (section 3), computed once on the server and read by every page, report and alert.
- **B, planner.** The shared page decision (CR23 / CR26 / LR28-E) holds on today's rows. The remaining faults were entry points reading raw
  ladder rows (Rankings), stale report cards, and the KI pool ignoring the research's page action (H20).
- **C, credits.** No double charge, no failed run charged, nothing above its quote on any company. One real gap: a page run ending with no
  page kept its page quote (H2). Forecasts now come from one measured function.
- **D, settings and facts.** No data loss. Facts were keyed by question wording, so one question became six; page text was offered as
  answers; the profile accepted two countries.
- **E, AI visibility.** One identity problem (the client's own entity by name, not by domain) and one definition problem ("named" vs
  "linked", brand question in rates). Competitor extraction took answer headings as businesses.
- **F, indexing and redirects.** Redirect advice came from three sources that never checked each other (H17). Fixed with one redirect plan
  per site. "Pages in Google" had one number but several percentages; Google's lagging inspection overrode live results.
- **G, links.** Scraped text entered without decoding (H15); counts mixed populations (the ledger, the index, automatic pages).
- **K, keyword research.** One measure shown under another's label (H7); a Trial run's plan unreachable for clients (M19).
- **H, wording.** One plural / casing / relative-time / key-label helper (`format.ts`) used everywhere strings are built.

## 3. Metric definitions (one function each, `@seo/shared`)
| Metric | Definition | Rounding | Used by |
|---|---|---|---|
| Tracked keywords | `trackedKeywordsOf`: ladder rungs not set aside / stopped / merged / archived + own list, fit gate, one search once | integer | Overview, Rankings, Pipeline, Search & traffic |
| Position / rank board | `rankBoardOf`: per tracked search the newest successful check (desktop), counted within 35 days | as read | same |
| Ranking mover | `rankMoveOf`: only when the newest reading is in the latest weekly cycle; label names the band reached | "up N places" | Overview, Rankings |
| Close to page one | `closeToPageOne`: Search Console average position 4-20, 30+ impressions, not own brand, fit gate | count | Overview, Search & traffic, Recommendations, weekly report |
| New query | `newQuery`: no impressions in the previous 28 days, 20+ now, same gate | count | Search & traffic, What changed |
| Percent change | `changePct(cur, prev)` from the two totals | one decimal, once | Overview, Search & traffic, reports |
| Trends change | `trendChangeOf`: none when the data is sparse | whole percent | Search & traffic, weekly report |
| Recommendations | To do list length; order `queueOrder` (blocking, then High, then value, unranked last) | integer | Overview, Recommendations, Pipeline |
| Pages in Google | in search / should be in Google (`pagesInGoogle`, `indexReportFigures`); in search = Google's inspection, or impressions in 28 days with no newer contrary reading, or seen in Google's results in 10 days after its last read | `Math.round` of the figure shown | Overview, Technical health, Indexing, reports |
| Redirect plan | `redirect-plan.ts`: merge step > broken-page steps > Index coverage; refuses self, conflict, loop; chains to their end | - | Site steps, Indexing, Recommendations |
| AI: names you / named rate / cited rate | `aiAnswerNamesYou` (engine `named`); rates over buyer questions only | one decimal | AI visibility, Overview, Pipeline |
| AI: share of voice | `aiSovBars`, the client once (`aiIsSelfBrand`) | totals 100% | AI visibility, Competitors |
| AI: questions / engines | `aiPanelQuestions`, `aiEnginesSummary` | - | AI visibility, Pipeline |
| Backlinks | `backlinkFigures`: referring sites that count (automatic / farm pages apart), lost, new, sources (`sourcesFromLedger`), open prospects (`openProspectCount`), anchors | integer / % | Backlinks, Pipeline, reports |
| Credits forecast | `siteCreditForecast`, page price `typicalPageCredits` (price list only as fallback) | credits | Pipeline, Credits, ladder cards |
| Keyword topics | `kiIsTopic` (engine `KI_Research_Result` the same) | count | Keyword research, report |

## 4. Dry-run repair scripts (never applied)
Scripts in `~/seo-agent-secrets/tester-report-2026-11-28/tools/`, outputs in the agent folders. Each prints rows and rollback values.
| Script | What it would change | Output |
|---|---|---|
| `repair_c_credit_refunds.py` | Refund list for every company. New: techand 6.27 (run 8f0a4bc3). Still unapplied from LR28: techand 148.60, devaicon 124.89. Owner goodwill: techand 121.79, devaicon 48.48. 0 refunds applied so far | `C/repair_c_dryrun.txt` |
| `repair_d.py` | techand "What do you sell" cleanup; devaicon newest years answer; delete 7 heading / button answers (2 D, 5 T); devaicon profile office (client confirms) | `D/repair_d_dryrun.txt` |
| `repair_e.py` | 23 heading labels stored as competitors (21 D, 2 T) in 2 AI visibility rows + 1 cache row | `E/repair_e_dryrun.txt` |
| `repair_f.py` | Clear index row 112's stale "improved at -2" (the next daily run clears it too); close techand alert row 9 | `F/repair_f_dryrun.txt` |
| `repair_g.py` | 63 fields on 57 rows: entity-laden link texts, junk prospects, broken addresses, duplicate contacts. Run after the engine deploy. `G/repair_g_patch.json` holds contact addresses: keep private | `G/repair_g_dryrun.txt` |
| `repair_b.py` | Nothing to change in our tables (client 301 notes only) | `B/repair_b_dryrun.txt` |

## 5. Items where the testers were wrong (evidence in the handoffs)
- H1: "4 pages to one URL" is one page improved four times; the rung "at an existing URL" improves the page that holds its search.
- H5: one count was already shared; the badge was another set's share (wording fixed).
- H8: no competitor or brand name was lost.
- H15: no e-mail was ever sent.
- H16: no "no Open edX" fact exists; the list was cut.
- H20 (head first), L1 (no rung 1): Direct and Short plans by design.
- M4, M5, M7, M8, M20, M28, M33, M36, L24: the numbers were right, the labels were missing; labels fixed.
- M10: sign-in pages should stay in Google.
- M35: "Links won 0" is correct.
- L25 date: the Bingbot list date is the publisher's own.

## 6. Independent review
One reviewer read `git diff 2758eb0c..HEAD` read-only and challenged the triage (full report: `review/REVIEW.md` in the private folder).
Verdict: **no High finding; no change breaks behaviour for all clients.** The only change ordinary clients notice is the one-office
profile rule (a mixed profile, like devaicon's, gets a field error on its next save).

| Finding | Verdict | What was done |
|---|---|---|
| M1 The redirect plan could hide the Pipeline's own merge step when a (current or stale) reading said the site serves the reverse redirect | Agreed | Fixed 9d363f6e: the step stays, with "First remove the redirect from /x to /x-2" listed first; test fails before |
| M2 Pipeline and Indexing read served redirects from different rows (cause = redirect, cap 300, vs every row) | Agreed | Fixed 9d363f6e: one loader (`indexPageRows`). No dedicated test: the site-tasks suite needs Postgres |
| M3 A newer answer could replace a different question's answer (same figures, or a 2-word key topic, across categories) | Agreed | Fixed 0ea7fa44: figures need 2 shared content words, cross-category topics 3 words; 2 tests fail before |
| M4 H20 half fixed: the ladder's own fallback research could plan the "get listed" searches again; existing ladders keep them | Agreed | Fixed for new plans b6b751dc (`listed` in every kiPool answer, Ladder Pool drops them). Existing rows: decision 3 |
| M5 A charge written before the run's callback is not lowered by the "no page" quote | Agreed, latent | Checked on production: 3 of 36 charges in 30 days came before their callback (up to 226 s), all 3 ladder-plan runs, none a page run; H2's own charge came 6 s after its callback. Post-launch: a correction entry for a charge above a quote lowered later |
| Low: `mailText` decodes 2-3 times, so stored `&amp;lt;` reaches a recipient as `<` | Agreed | Post-launch (plain-text mail; no such text in production drafts) |
| Low: Recommendations use "close to page one" without the brand gate | Not agreed | The queries are filtered by the same `searchAdviceGate` before `closeToPageOne` (recommendations.ts, `fits`) |
| Low: app topic count and engine `clusters` still use different rules | Agreed | Post-launch: one shared predicate |
| Low: the "copy address" rule differs between engine and app | Agreed | Post-launch |
| Low: Search Console variants of a tracked keyword are marked tracked | Noted | No count over query rows uses it today |
| Low: Pipeline and Recommendations load more data per request | Noted | Watch response times after deploy (L4) |
| Low: a page run that ends with no page and no warning is now free, the check included | Policy | Decision 8 |
| Low: clients see the plan from a Trial report | Noted | Intended by K (M19): the plan of the run whose searches are shown |

Triage challenges: **M14** is a confirmed defect, not "partly" (reclassified, open); **L20 axes** is real (reclassified, open); **H20** was
half fixed (now fixed for new plans). Residuals the reviewer asked to list: H9 (techand's cut "What do you sell" entries stay until the
client confirms `repair_d`), H16 (the false "wrong claim" alert stays until the next weekly AI run; Open edX prospects set to not_fit are
not re-qualified by themselves), M10 (check once whether devaicon's /dashboard is an indexed app screen). Every other dismissal holds: H1,
H2 (devaicon part), H5, H8, H10, H15, M4, M5, M7, M8, M17, M27, M28, M33, M35, M36, L11, L24, L25 date.

## 7. Changes needed in files owned by the other session
None. The launch-readiness session (LR28) had finished, merged (PR #76) and deployed before this work started; no file was held by an active
session. Its worktrees (and merged agent worktrees older than 7 days) were removed to free disk space; their branches are kept.

## 8. Merge plan
- This branch is based on origin/main 2758eb0c, which has not moved; a PR to `main` merges without conflicts.
- A parallel UX-review session pushed `fix/ux-review-2026-11-28` (also from 2758eb0c, not merged). A trial merge of it into this branch
  (`git merge-tree`, 2026-11-28 ~16:40 UTC) is **clean**. That session kept 8 patches for files this branch edits apart (its session
  notes, commit d284a28e): merge this branch first, then the UX branch, then apply its deferred patches on top and re-run the web suite.
- Deploy together (engine + API + web), not on a cycle day, after a backup and a node diff of production against `main`
  (`feedback-engine-deploy-check-prod-first`). Engine workflows changed: main (+12.5 KB, 15,386,043 B of the 15.5 MB guard), Index
  Coverage, AI Visibility, AI Pulse, AI Pilot, Link Builder, AI Growth, Backlink Monitor, Site Tracker, Rank Tracker, Keyword
  Intelligence, Page Watch, Page Finalize, Publish Check, Prerelease. No Data Table column, no app migration.
- API before or with the web is safe: an older web sends no "competitors shown" list, so it demotes nothing (H8).
- Repairs after the deploy, backup first: repair_f, repair_e, repair_g (after the engine), repair_d (after the client confirms).

## 9. Launch blockers and decisions needed from you
**Blocker:** deploy this branch before launch for H17 (loop advice live on devaicon). Everything else is safe to launch without it, but the
H10 (101% share of voice) and H4 (five tracked-keyword counts) inconsistencies are visible to both clients today.

**Decisions:**
1. Refunds (admin panel): techand 6.27 (new); LR28's list 148.60 + 124.89 (still unapplied); goodwill 121.79 (T) + 48.48 (D)?
2. Re-run "Find my competitors" and keyword research once per site after deploy (readings from 10 / 12 Nov, nothing refreshes them), or
   build the monthly refresh later.
3. devaicon ladder rows 56 / 57 (searches research answers by getting listed): set aside through Ways forward?
4. H18 rule: show a page as in Google from the live results page while Google's inspection lags (10 days, after Google's last read)?
5. "Close to page one" now needs 30+ impressions (the weekly report's rule): one techand recommendation with 29 drops.
6. Link building resource rule will likely leave out two techand product-page pitches (267, 269).
8. A page run that ends with no page and no warning is now free, the check included (C's `noPageQuote`): confirm this policy.
9. Client notes: techand two 301s (`/crm-service-provider-uae` to `/insights/dynamics-365-crm-uae`, `/dynamics-365-crm-uae-2` to
   `/dynamics-365-crm-uae`); devaicon keep `/services/ai-app-development-companies` and 301 its -2 copy to it; devaicon confirm its
   profile office and years answer.

## 10. Post-launch recommendations (by impact)
1. M14 (open defect): one "needs a link" population for the audit's orphan list and the Pipeline's link step; never tick a step from a
   half-written run. Plus L20: one shared y-axis for the side-by-side AI trend charts.
2. Charges written before a run's callback (review M5): one correction entry when a charge ends above a quote lowered later.
3. `mailText` decodes once at the boundary only (review Low).
4. Workflow size headroom: main workflow 15.39 MB of the 15.5 MB guard; move inlined kits out before the next feature.
5. Competitors and keyword research refresh on a schedule (E M17, K).
6. L4 first load: move the generated engine kits out of the entry chunk (~150-200 KB of 947 KB).
7. The same results-page evidence in the engine's Index coverage counts (F), and read an address twice before "not found".
8. Decode `seo_pages` titles where the page list is written (G); rename "won" to "new links" inside the Link Builder report (G).
9. Coming up page estimate vs the forecast's typical page (C); autopilot work as rows in Runs (C).
10. L14 junk topics and mapping a search to the site's own page (K); engine e-mail subject percent rounding (A).
11. Remaining local `plural` copies onto the shared helper (H); one topic-count predicate and one copy-address rule for engine and app
    (review Lows).

## 11. Final checks (on the branch head, after every fix)
| Check | Result |
|---|---|
| Engine build (`build_v4.py`) | exit 0, every section assert passes (216-221 included); main workflow 15,388,440 B (+14.9 KB over 2758eb0c, 112 KB under the 15.5 MB guard) |
| Engine harness, full | **21,455 passed, 0 failed** (LR28's last full run: 21,376) |
| Typecheck (shared, server, web) | 0 errors |
| App tests | shared 2,050 / 2,050; server 2,457 passed + 46 skipped (suites that need a real Postgres); web 530 / 530 |
| Web build | exit 0 |
| Engine lints (retry, gate, lineage, state, url, IF-branch) | pass (run by the build) |
| Secrets scan of the branch diff | clean (no key shapes, no .env / .pyc, no client e-mail addresses) |

Earlier full runs on the merged branch found 9 app tests and 1 harness check that still expected the old wording or order of deliberate
changes (fixed in 6d370260), plus 3 known timing checks under load (`linear-text`, AD10, appCopy), which pass when run alone and in the
final run above.
