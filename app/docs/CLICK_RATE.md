# Clicks to win: design and contracts (2026-12-27)

Branch `feature/ctr-loop`. Off for every website until a platform admin switches it on. No existing n8n workflow is changed.

## 1. What production data says (snapshot of mid-December, two sites)
- Clicks are not falling on these sites: one went 31 -> 44 clicks per 28 days in seven weeks while impressions went 5,758 -> 18,905. The click
  rate fell because the new impressions sit on page 3 and deeper (61-83% of the stored impressions at position 21+).
- The proposed rule (query row, 28% curve, at least 5 expected clicks) flags ten rows on that site: four searches for the client's own brand, one
  for another company's name, four or five that read like AI prompts, and one possible title problem. On the other site it flags nothing.
- So a click-rate loop alone would give small sites false alarms or silence. The first job is to say WHERE clicks can come from.

## 2. What is built
1. **Diagnosis**: why clicks moved (shown more or less, shown lower or higher, clicked more or less), and where the next clicks are.
2. **Click-rate check** per PAGE (one title serves all its searches), on cleaned searches, against this website's own level.
3. **Title and description options**, checked in code against the page and the confirmed facts, approved by an owner or admin.
4. **Publishing by hand with automatic detection**, and the earlier text kept for restoring.
5. **Proof**: before / after at the same positions, against the website's unchanged pages.

## 3. Contracts
### K. Pure kit `app/shared/src/click-rate.ts` (no I/O, no Date.now(): `now` is passed in). All thresholds in one exported `CLICK_RATE` object.
- K1 `classifyQuery(q, ctx)` -> `use | brand | other_brand | tool | prompt`. Brand / other-site / tool rules = the engine's GQ kit
  (`n8n/seo-agent/v5/code/_gsc_queries.js`), copied by a generator with a parity test, never re-written; a website's name counts only when it is written as an address or ends in a plain
  web ending ("furniture online" is a search). `prompt` = at least 10 words that ask for a recommendation or speak for a company. Read from its words only, never from its
  clicks: a rule that keeps the clicked ones and drops the rest would make every website look better than it is. An ordinary long question is a search.
- K2 `priorRate(position, device)`: section 4 table, interpolated in log space between positions, never a rounded slot. Brand has its own handling: excluded.
- K3 Site level = indirect standardisation. For a set of rows: O = clicks, E = sum(impressions x priorRate). `siteLevel = (O + a) / (E + a)` with
  `a = CLICK_RATE.priorClicks` EXPECTED CLICKS (not impressions: 500 impressions mean 25 expected clicks at #1 and fewer than 2 at #10). The page under test is left out.
- K4 `judgePage(rows, level)`: expected = level x E over the page's `use` rows at position <= 10.5. States: `low`, `ok`, `too_little` (expected < 10), `ranking`
  (the page's impressions are mostly below position 10), `ai_answers` (over half of the judged impressions are inside Google's AI answers, so the title cannot be judged; such a page also teaches the site level nothing, and
  no expectation is discounted for AI answers: the default rates already hold them). `low` needs: at least 20 expected clicks on the website's OTHER pages (else "usual" is a published average, not this website) AND expected >= 10 AND one-sided test with over-dispersion significant after
  Benjamini-Hochberg across the site's tested pages AND observed <= 0.7 x expected. Zero clicks alone is never proof.
- K5 `clicksToWin = expected - shrunk observed`, floored at 0, per 28 days, always labelled `modelled`.
- K6 `explainChange(prev, cur)`: clicks = I x R x T exactly, with I impressions, R = E / I (how high we are shown), T = O / E (how often we are clicked).
  Log-mean (LMDI) split over the searches Google names, parts add up to the change; the searches it does not name are a part of their own. I and R are first weighed
  together against T (deep showings make both huge and opposite), then the larger of the two is named. Zero clicks in a period: say so, do not split.
  Report the share of clicks Google hides.
- K7 `nextClicks(pages)`: levers `snippet` (K5), `ranking` (impressions at 8-30: modelled clicks at position 5 minus now), `ai_prompts` (count only, never as lost
  clicks), `other_brand` (count only). Sorted by modelled clicks.
- K8 `checkSnippet(option, ctx)`: errors: a number (with what it counts: 3 documents do not prove 3 days), price, year, award or superlative that the page text or the
  confirmed facts do not say about the same thing ("free zone", "certified copy", "not guaranteed", "leading banks" prove nothing); the company's own name claims nothing; duplicate title on the site; the
  main search's words lost; brand twice; bait words; empty; other language / script than the page. Warnings: likely cut off on phone / desktop. Never fails on length.
- K9 `judgeTest({before, after, controlBefore, controlAfter})`: ratio of T after / before, divided by the same ratio of the unchanged pages; over-dispersed
  standard error; verdicts `up | down | no_clear_change | not_enough_data`, plus `clean: false` with reasons. "No real change" is said only when the range is
  narrow enough to exclude +-20%; otherwise `not_enough_data`. Never says the title CAUSED it.
  The earlier clicks are pulled towards the website's usual rate first (a page picked for being low rises by itself), with the weight of 6 expected clicks. `not_tested`: Google never showed the new title.
  `judgeTogether`: all clean changes of a website as one question, for websites too small to judge one page; each page once, never a return to the earlier text.

### S. Server
- S1 Migration 0034, additive: `sites.click_rate_mode` (`off` default | `shadow` | `on`), `click_readings` (site, period_end unique, summary jsonb),
  `click_pages` (site, url_key unique, url, state, cause, figures jsonb, evidence jsonb, first / last seen, closed_at),
  `snippet_changes` (one per proposal: before {title, description, h1}, options, chosen, status, approved_by / at, live_at, crawled_at, test jsonb, verdict, clean,
  run_id, restores_id). Every table: org_id + site_id, cascade. Partial unique index: ONE live change per site + url_key.
  Status: `proposed -> approved -> live -> testing -> done`, or `dismissed | expired`. `live` only from a read of the page (never from the approve click).
- S2 `services/google.ts` gains `searchAnalytics(property, body)` (POST, retry on 429 / 5xx, paging, cap). The property is ALWAYS resolved from the website's own
  verified domain (the account sees every customer).
- S3 Weekly reading per website: job switch `CLICK_RATE_JOBS`, advisory lock, final data only, both 28-day periods, dimensions query + page + device + country, plus page
  totals, plus `scope: "generativeAi"` by page (AI answers, both periods; a refusal = null, never 0). Never a day before 2026-04-28. A failed or late read keeps the last good reading, shows its date, opens nothing. Never on page load. A website Google knows for less than
  both periods has no comparison. When what holds a page cannot be read, nothing is stored and it is tried again. 403 / 429 / 5xx on a page = not read, never "solved". Excluded: redirects, noindex, 4xx / 5xx,
  login pages (from `seo_index_pages` / `seo_pages`), pages rank protection holds, pages settling (`SP.settle`).
- S4 Causes in order, evidence stored: two of our pages for the search; other brand; crowded results page (stored reading only, with its date); Google shows another
  title; missing / duplicate / vague title or description; no clear cause. Unread = "not read", never "no".
- S5 Options: a priced run (the final-version pattern: quote under the company lock, charge capped at the quote, failure free), engine webhook
  `POST /webhook/seo-snippet`. The server runs K8 on every option again; fewer than one passing option = failed, not charged, at most three such
  (paid by us) runs a page and day, and they count in the platform's daily ceiling. Options and approval answer 503 while we cannot tell whether the page is held; restoring is never held.
- S6 Approve: owner / admin only; edited text passes K8 again; the page is read first and a page that changed since the proposal is refused with the difference.
  Live detection: "check now" and daily; restore = a new change carrying the earlier text.
- S7 Test starts when Google crawled the page after `live_at` (`seo_index_pages.last_crawl`), else 7 days after live and `crawl_unknown`. 28 final days against the 28 before; extended
  once to 56 (decided in advance, never because the result looks close). Controls = the website's other pages with no change in either window. When a stored results
  page read after `crawled_at` at least 14 days later still shows another title for our page, `shown: false`; never read, or read sooner = null, not false. Not clean: content-log change on the page, another title change or any other Page Watch change
  on it, address change, noindex. A Google update in the window is a NOTE, not a reason: the compared pages went through it too, and in 2026 there was no 57-day window without one,
  so the document's rule would have left no clean test at all.
- S8 Off = nothing is read, stored or shown, and every existing response is byte-identical; the Search page asks for the mode once (`{ mode: 'off' }`). Shadow = readings only, visible to
  platform admins, and not in the company's audit log.
- S9 Recommendations (mode on): one card per page `click:<urlKey>`; `search:ctr:*` and `engine:site_tracker:ctr:*` are left out for that website. Needs you: `click_approve`,
  `click_publish`. Page Watch's "title changed" alert for our approved text is shown as expected.

### E. Engine: ONE new workflow, nothing else changes
- `SEO Agent - Snippet Writer`, `POST /webhook/seo-snippet`, Reply Reader pattern (`build_monitors.py`). Page and results-page text are untrusted data in the prompt.
  Every other `workflows/*.json` must stay byte-identical.

#### E1. Request and answer (app <-> engine)
Request: `{ request_id, domain, site_id, page: { url, title, description, h1, headings: [..20], text: "<= 12,000 characters of main text", language },
searches: [{ query, clicks, impressions, position }] (<= 12), site_titles: [{ url, title }] (<= 60), brand_names: [], business_facts: "", results_page:
{ read_at, results: [{ position, host, title, description }], ai_overview: true|false|null, ads: true|false|null } | null, cause: "", max_options: 3 }`
Answer 200: `{ ok: true, request_id, options: [{ title, description, h1, reason, based_on: ["page"|"fact"|"search"], recommended }], intent_match:
"match"|"mismatch"|"unsure", intent_note, notes: [], run_ledger: { ai_usd, dataforseo_usd: 0, ai_cost_estimated } }`; 400 `{ ok: false, error }`.
The engine buys no results page: the app passes a stored reading, or null (= not read). The prompt says when there is none.
Deterministic checks in the result node: drop an option with a number, price, year or superlative found neither in page text nor facts, or a title equal to a
`site_titles` entry of another address; report every drop in `notes`. No option left = `ok: false, error: "no_safe_option"` with status 200 and the real cost.

### W. Web
- "Clicks to win" tab on Search & traffic (hidden unless on, or shadow for platform admins). No new sidebar page, no Overview tile. `together` is one sentence above the finished changes.
- Order: rows that wait for a person first (`undo`, `approve`, `publish`), then by clicks to win. A card in Recommendations / Needs you links to its own row
  (`&page=<id>`): the list opens, the row opens, scrolls into view and takes the focus.
- `clickStage` is the one rule for what a page asks: `undo` after a clean Down (put the earlier text back, free, offered before new options), `publish` also
  when the title is live but another approved part is missing and Google has not read the page yet. A hold stops new texts, never the way back.
- After a step the row's heading takes the focus when nothing else has it, and one permanent region per row says the news.
- Lost access to Search Console (`accessLost`) is said with the way to connect it again, also while an older reading is shown.

## 4. Default click rates
Clicks per impression, no brand searches, ordinary mixed results pages. Modelled, a starting value with five clicks of weight.

| Position | 1 | 2 | 3 | 4-5 | 6-10 | 11-20 |
|---|---|---|---|---|---|---|
| Desktop | 5.0% | 3.0% | 1.9% | 1.0% | 0.45% | about 0.2% |
| Mobile | 9.0% | 3.6% | 2.5% | 1.0% | 0.47% | about 0.2% |

Our own synthesis (geometric mean) of SE Ranking (30 Nov 2026, 33,553 sites), First Page Sage (22 Sep 2026, 1,184 domains), seoClarity (2021) and Anicca
(Nov-Dec 2026, 6 UK sites). Published rates at #1 run from 2% to 36%, so the website's own clicks take over quickly. The engine's old curve (28% at #1, `Parse_GSC.js`)
makes almost every small site look broken; it is left as it is for websites without this feature.

Traps the design answers: Google misreported impressions, click rate and position from 2025-05-13 to 2026-04-27 (nothing before 2026-04-28 is read); AI Overview links
all count at the block's one position; long AI prompts count as searches; a page picked for being low rises by itself (simulated in the tests: more than 20%
with no change at all).

False alarms, simulated (6,000 websites a case, 25 judged pages each, limit 5%): 1.4% of websites a reading when every page earns the usual rate, 4.0% when pages
differ by up to 25%, 26% when they differ by up to 50% (there a page at half the usual rate really is lower, but its title need not be the reason). A page earning
35% of 40 expected clicks is found 95 / 88 / 70% of the time. Real small websites have 0-3 judged pages, not 25, so alarms are rarer.

The proof, simulated (pages picked because they were low, 30 judged pages, about 40 expected clicks, `ownWeight: 6`): with no real change one page reads Up in at most
1.9% and Down in at most 0.1% of tests, all pages together 2.5% / 1.0%. A real lift of 30% is found on one page in 21% / 2% of tests (pages differing by up to 25% /
50%) and on all pages together in 43-48% / 12-13%; with 150 expected clicks a page it is 16% / 72%. When the unchanged pages themselves drift by 20% between the periods,
the joint answer is wrong in about 4 of 10 cases, which is why every result says that it does not prove a cause. A page that was picked by chance and never was low reads
Up more often (27-32%): the known price of a weight that can still find real gains.

## 5. Not built, and why
- Changing a live page's title through the CMS: connectors push whole pages; a partial write cannot be proven without a customer's CMS. By hand first.
- Section 3.9 (pages for uncovered searches), 3.11 (index gaps), 3.12 (link targets): exist already (Keyword research, Indexing, Link building). A second version would
  compete with them. The `ranking` lever sends the client there. One new page per uncovered search, in bulk, is what Google calls scaled content abuse.
- "Ask Google to read the page now": no API does this for an ordinary page (the Indexing API is for jobs and livestreams, IndexNow is not read by Google). The
  approved card explains the manual request in Search Console instead.
- FAQ markup, review stars about ourselves, a new date for a title edit: against Google's rules or without effect. Never suggested.
- Google's own brand split (`brandedClassification`): only for larger top-level properties, cannot be combined with the search itself. Our rule is used for everyone.
