# 01. Our current backlink system: what it is, what it does, what it produced

Phase 1 of the backlinks upgrade, 2026-12-10. Five read-only audit agents worked against the code on `main` (6271fa7f) and
production (read-only SQL on the app and n8n databases, the n8n API on the VM, free page fetches). No money was spent and nothing was
sent. The detail, with every query and execution id, is in `parts/`:

| Part | Question | File |
|---|---|---|
| 1 | Inventory: every component, does it run, what did it produce | [parts/1_inventory.md](parts/1_inventory.md) |
| 2 | Pipeline health: one attempt traced end to end, where it breaks | [parts/2_pipeline_health.md](parts/2_pipeline_health.md) |
| 3 | Link reality check: claimed vs real vs dofollow vs indexable | [parts/3_link_reality.md](parts/3_link_reality.md), [parts/3_link_checks.csv](parts/3_link_checks.csv) |
| 4 | Quality and risk: link types, spam, anchors, disavow candidates | [parts/4_quality_risk.md](parts/4_quality_risk.md), [disavow_candidates.txt](disavow_candidates.txt) |
| 5 | Our sites' link readiness: target pages, reclamation, linkable assets | [parts/5_site_readiness.md](parts/5_site_readiness.md) |

Sites in production: **devaicon.com** and **techand.ai** (set up in the engine since October), **aragtibile.com** (added 2026-11-24, not
verified in the app, so the engine has never run anything for it). See decision 1 in [decisions.md](decisions.md) for why "our site"
means these client sites.

## The one-paragraph answer

The machinery is real and it runs: every weekly Backlink Monitor and Link Builder job since 2026-10-25 finished (15 of 15 each), and the
app's sender and inbox jobs poll every few minutes. But **not one e-mail has ever been sent and not one link has been won**. The pipeline
breaks at the last step before a human: since 2026-10-30 every pitch the writer produced was held by our own quality check because it was
signed "[Your name]" (the business profiles name a company, not a person), the app offered no way to fix and approve a held pitch (a
client tried twice on 2026-12-08 and got two unexplained refusals), and held pitches were never rewritten. Around that break, the system
spends most of its effort on the wrong things: 63% of the opportunities it checks are competitors or off-topic, directory listings are
thrown away as "not a fit" instead of becoming a to-do, 33 of 36 listings sit at "unknown" for ever, and the link ledger it reports is
about 98% automated spam (1,338 "backlinks" for devaicon.com, of which about 5 are real).

## What we already have (and it works)

- **A weekly link watch per site** (Backlink Monitor, n8n `SEOagentBacklnk1`): DataForSEO backlinks, GA4 referral visits, Google's link
  sample (CSV upload), Bing Webmaster, Ahrefs DR, merged into one ledger with spam / scraper labels, new / lost / at-risk, a monthly full
  report with a competitor link gap. Runs every week, cheap (about $0.10 a light run, $0.30-0.44 a full one).
- **Our own link check** on the linking page (`_link_kit.js`): link present, rel, placement, noindex, canonical, bot walls, "lost" only
  after two misses with a reason. Correct where it runs (it caught that DataForSEO called a live peppol.org link lost).
- **A strict qualification filter** (Link Builder `SEOagentLinkBld1`): refuses competitors, government sites, link sellers, job boards,
  off-topic pages; finds contacts only on the prospect's own domain; picks the right page of ours and a safe (branded) link text.
- **A pitch writer with a real quality gate** (`_draft_qa.js` and its app twin `draft-qa.ts`): no invented claims, nothing left in
  brackets, a real quote from their page, one link to the chosen page, no hype words.
- **Sending done right, in the app**: the client's own mailbox (2 connected on 2026-12-03), sending windows, warm-up, daily caps, footer
  and opt-out, consent gate by country, threaded follow-ups after 4 and 8 working days, an inbox reader for replies, bounces,
  out-of-office and opt-outs, a reply reader that suggests an answer, approval per pitch by default. Tested end to end against a local
  mail server (31 of 31 checks, 2026-10-11).
- **Opportunity sources**: competitor gap, competitors' new links, competitors' broken links, web mentions, resource pages, pages AI
  answers cite (195 prospects stored), journalist requests (Bluesky), podcasts, Wayback redirects, a listings checklist.
- **Impact readings** against a control group ("likely helped / can't tell", never "caused").

## What is broken or weak (evidence)

| # | Finding | Evidence | Severity |
|---|---|---|---|
| B1 | Every pitch is held for "[Your name]": the writer signs with the profile's person, the profiles name none | 12 of 12 sequences in the last four runs (executions 19164, 21574, 21986, 24354) held; `LB_Writer_Input.js:33` | High |
| B2 | A held pitch cannot get through the app: approve answers 409, an edit is never saved, "I sent it myself" refuses held rows, held rows are never rewritten | devaicon approve 409 twice on 2026-12-08 14:52 / 14:55 UTC, reason not logged; `linkBuilder.ts:286-310, 390`; `LB_Assemble.js:519,526` | High |
| B3 | The draft check holds good pitches for false "AI jargon" | techand pitch held for naming its own "Copilot Studio" service; a quoted page title "AI Visibility Score" held; `draft-qa.ts:57`, `_draft_qa.js:13` | High |
| B4 | Result: zero outreach ever | `outreach_sequences` 0 rows, `outreach_messages` 0, `suppressions` 0; 195 prospects all `new`; the Reply Reader never ran | High |
| B5 | Bing key invalid on production (rotated locally on 2026-11-28, never pushed); the report then tells the client to add a site that is already in Bing | `InvalidApiKey` in executions 21973, 24340, 24347; 0 Bing rows in the ledger; `Link_Merge.js:15`, `BL_Report.js:57` | High (owner) |
| B6 | The ledger reports junk as backlinks: devaicon 1,338 rows = 775 scraper / auto-report pages + 553 link-farm, about 5 real; techand 54 rows, about 7 real | parts 3 and 4; only 2 real dofollow indexable links found in all checked rows (peppol.org to techand.ai, zynbox.cloud to devaicon.com) | High (misleading) |
| B7 | Our own check covers 20% of rows, and a cross-domain redirect counts as live | 1,109 of 1,392 rows never checked; 46 of techand's 50 URL rows redirect to a link-farm doorway yet show live / at risk; 777 rows have no source URL but show live | Medium |
| B8 | About 540 sold-link advert anchors are labelled as plain URL anchors | part 4 | Low |
| B9 | Directory and listing opportunities are thrown away: rows refused as `listing` (11), gap directories never acted on; 33 of 36 listings stay `unknown` with an empty note, so the client is never asked to list anywhere | `_listings.js:2-5`, `LB_Assemble.js:345-373`; `listings_missing` 0 in all 17 reports | High (lost yield) |
| B10 | 63% of checked opportunities are not a fit (competitors 76, competitor lists 23, off-topic 23), and resource-page detection lets news announcements and vendor product pages through | 154 of 243 `not_fit`; timesofdubai.ae "Key Leadership Appointments" qualified as a resource page (24354) | Medium |
| B11 | Free sources return nothing: GDELT is rate-limited on every call, Common Crawl is switched off in production (no container), journalist requests yielded 0 in 17 reports, Wikipedia 0, HN matched another company | parts 1 and 2 | Medium |
| B12 | Nothing raises an alarm: a dead Bing key for weeks, 13 weeks of zero approvable pitches, rate-limited sources: no ops alert, no "why nothing went out" line | part 2 P2-6, P2-8 | Medium |
| B13 | Impact readings measure links we did not win (spam links, scamadviser.com) | 11 `link` impact rows, none from outreach | Low |
| B14 | Targeting: 3 target pages redirect, 8 pitches aimed at techand's duplicate `/dynamics-365-crm-uae-2`, the home page is a frequent target | part 5 | Low |
| B15 | No site has a linkable asset (data, calculator, template), so most tactics have nothing to offer | part 5 | Medium (content, owner) |

## Claimed vs real (part 3)

| | techand.ai | devaicon.com | aragtibile.com |
|---|---|---|---|
| Ledger rows the system reports | 54 | 1,338 | 0 |
| Rows with a source URL we could check | 50 | 565 (155 sampled) | 0 |
| Page reachable and still links to the site | 4 | 10 of 61 sampled "live" rows | 0 |
| Of those, dofollow and indexable | 1 (peppol.org) | 1 (zynbox.cloud, a sister site) | 0 |
| Links won through our outreach | 0 | 0 | 0 |

"Indexed" cannot be checked for third-party pages without paid tools or scraping Google; part 3 records indexability instead (no
noindex, robots.txt allows, canonical to itself).

## Risk (part 4)

There is no sign of over-optimisation or links bought by the clients: the junk is the usual automated scraper and link-farm noise that
Google ignores (Penguin 4 devalues it in real time). The anchor mix is 58% empty / image, 40% advert-style URL anchors, 1.3% money
anchors (all on seller pages), one branded anchor. **Recommendation: submit no disavow file.** 563 domains would only be worth disavowing
if Search Console ever shows a manual action; 10 are worth a look; the list is in [disavow_candidates.txt](disavow_candidates.txt), every
line commented out.

## Our sites' readiness (part 5)

Target pages are healthy (33 of 33 answer 200, indexable, self-canonical). There is almost nothing to reclaim (devaicon's old URLs
already 301 in one hop; one techand 404 with no referrers). No site has a linkable asset; part 5 proposes five concrete ones for devaicon
(AI project cost benchmarks, an Open edX hosting calculator, a GCC Open edX survey) and techand (an e-invoicing readiness checker, a
Dynamics 365 total-cost calculator, a UAE penalty and deadline table). aragtibile.com is a Blogger affiliate review blog with an injected
third-party ad link in its theme; it needs verifying in the app before anything can run for it.
