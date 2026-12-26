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
  (`n8n/seo-agent/v5/code/_gsc_queries.js`), copied by a generator with a parity test, never re-written. `prompt` = reads like a request to an AI
  assistant; only searches with ZERO clicks can be called prompt (a clicked search was a person).
- K2 `priorRate(position, device)`: section 4 table, interpolated in log space between positions, never a rounded slot. Brand has its own handling: excluded.
- K3 Site level = indirect standardisation. For a set of rows: O = clicks, E = sum(impressions x priorRate). `siteLevel = (O + a) / (E + a)` with
  `a = CLICK_RATE.priorClicks` EXPECTED CLICKS (not impressions: 500 impressions mean 140 expected clicks at #1 and 12 at #10). The page under test is left out.
- K4 `judgePage(rows, level)`: expected = level x E over the page's `use` rows at position <= 10.5. States: `low`, `ok`, `too_little` (expected < 5), `ranking`
  (the page's impressions are mostly below position 10). `low` needs: expected >= 5 AND one-sided test with over-dispersion significant after
  Benjamini-Hochberg across the site's tested pages AND observed <= 0.7 x expected. Zero clicks alone is never proof.
- K5 `clicksToWin = expected - shrunk observed`, floored at 0, per 28 days, always labelled `modelled`.
- K6 `explainChange(prev, cur)`: clicks = I x R x T exactly, with I impressions, R = E / I (how high we are shown), T = O / E (how often we are clicked).
  Log-mean (LMDI) split, parts add up to the change. Zero clicks in a period: say so, do not split. Report the share of clicks Google hides.
- K7 `nextClicks(pages)`: levers `snippet` (K5), `ranking` (impressions at 8-30: modelled clicks at position 5 minus now), `ai_prompts` (count only, never as lost
  clicks), `other_brand` (count only). Sorted by modelled clicks.
- K8 `checkSnippet(option, ctx)`: errors: a number, price, year, award or superlative not in the page text or confirmed facts; duplicate title on the site; the
  main search's words lost; brand twice; bait words; empty; other language / script than the page. Warnings: likely cut off on phone / desktop. Never fails on length.
- K9 `judgeTest({before, after, controlBefore, controlAfter})`: ratio of T after / before, divided by the same ratio of the unchanged pages; over-dispersed
  standard error; verdicts `up | down | no_clear_change | not_enough_data`, plus `clean: false` with reasons. "No real change" is said only when the range is
  narrow enough to exclude +-20%; otherwise `not_enough_data`. Never says the title CAUSED it.

### S. Server
- S1 Migration 0034, additive: `sites.click_rate_mode` (`off` default | `shadow` | `on`), `click_readings` (site, period_end unique, summary jsonb),
  `click_pages` (site, url_key unique, url, state, cause, figures jsonb, evidence jsonb, first / last seen, closed_at),
  `snippet_changes` (one per proposal: before {title, description, h1}, options, chosen, status, approved_by / at, live_at, crawled_at, test jsonb, verdict, clean,
  run_id, restores_id). Every table: org_id + site_id, cascade. Partial unique index: ONE live change per site + url_key.
  Status: `proposed -> approved -> live -> testing -> done`, or `dismissed | expired`. `live` only from a read of the page (never from the approve click).
- S2 `services/google.ts` gains `searchAnalytics(property, body)` (POST, retry on 429 / 5xx, paging, cap). The property is ALWAYS resolved from the website's own
  verified domain (the account sees every customer).
- S3 Weekly reading per website: job switch `CLICK_RATE_JOBS`, advisory lock, final data only, both 28-day periods, dimensions query + page + device + country, plus page
  totals. A failed or late read keeps the last good reading, shows its date, opens nothing. Never on page load. Excluded: redirects, noindex, 4xx / 5xx,
  login pages (from `seo_index_pages` / `seo_pages`), pages rank protection holds, pages settling (`SP.settle`).
- S4 Causes in order, evidence stored: two of our pages for the search; other brand; crowded results page (stored reading only, with its date); Google shows another
  title; missing / duplicate / vague title or description; no clear cause. Unread = "not read", never "no".
- S5 Options: a priced run (the final-version pattern: quote under the company lock, charge capped at the quote, failure free), engine webhook
  `POST /webhook/seo-snippet`. The server runs K8 on every option again; fewer than one passing option = failed, not charged.
- S6 Approve: owner / admin only; edited text passes K8 again; the page is read first and a page that changed since the proposal is refused with the difference.
  Live detection: "check now" and daily; restore = a new change carrying the earlier text.
- S7 Test starts when Google crawled the page after `live_at` (`seo_index_pages.last_crawl`), else 7 days after live and `crawl_unknown`. 28 final days against the 28 before; extended
  once to 56. Not clean: content-log change on the page, address change, noindex, Google update in the window.
- S8 Off = no request, no row, no card; every existing response byte-identical. Shadow = readings only, visible to platform admins.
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
- "Clicks to win" tab on Search & traffic (hidden unless on, or shadow for platform admins). No new sidebar page, no Overview tile.

## 4. Default click rates
See `CLICK_RATE.prior` and the table filled from the research below.

## 5. Not built, and why
- Changing a live page's title through the CMS: connectors push whole pages; a partial write cannot be proven without a customer's CMS. By hand first.
- Section 3.9 (pages for uncovered searches), 3.11 (index gaps), 3.12 (link targets): exist already (Keyword research, Indexing, Link building). A second version would
  compete with them. The `ranking` lever sends the client there.
