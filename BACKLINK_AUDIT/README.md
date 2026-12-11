# Backlinks upgrade, 2026-12-10: read this first

Branch **`backlinks-upgrade`** (pushed, not merged, not deployed). Nothing was sent, submitted, posted, paid for, deleted or written to
production. Production was only read. The AEO / SEO / GEO engine was not changed (section 4 says how that was checked).

| File | What it is |
|---|---|
| [01_current_system.md](01_current_system.md) | Phase 1: what we have, what it produced, where it breaks (5 audit parts in [parts/](parts/)) |
| [02_world_class_playbook.md](02_world_class_playbook.md) | Phase 2: how the best link builders work, tactics ranked for our clients, links and AI search |
| [03_gap_analysis.md](03_gap_analysis.md) | Phase 3: the gap table and the ranked root causes |
| [05_test_run.md](05_test_run.md) | Phase 5: the upgraded pipeline replayed on real production rows, sending in dry-run mode; test results |
| [parts/6_review.md](parts/6_review.md) | Phase 5: the independent review of the code, and what was fixed from it |
| [parts/7_review_round2.md](parts/7_review_round2.md) | Round 2: the second independent review (13 findings, all fixed) |
| [review_queue/](review_queue/) | 86 opportunities to approve or reject (46 devaicon.com, 40 techand.ai; the last 12 added in round 2) |
| [assets/](assets/) | Round 2: build briefs for the pages these clients could earn links with, and the real pages that link to such pages today |
| [disavow_candidates.txt](disavow_candidates.txt) | For reference only; every line commented out; recommendation: submit nothing |
| [08_spec_rnd.md](08_spec_rnd.md) | Round 3: your 11-item "Best Version Plan", what we had and what was missing, before the build |
| [parts/9_review_round3.md](parts/9_review_round3.md) | Round 3: the third independent review (18 findings) |
| [decisions.md](decisions.md) | Choices made while you were away (12-17 round 2, 18-23 round 3) |

## Deployed 2026-12-11 (owner merged PR #85, main cb1d87f9)
- 22:31 UTC backup `gs://alaventra-prod-backups/pg/2026-12-11/{app,n8n}-2026-12-11T223140Z.dump`.
- Production == the previous `main` (6271fa7f) before the deploy (fingerprints, 0 differences).
- sync_tables added 19 columns (seo_link_impact 8, seo_listings 6, seo_profiles 2, seo_backlink_snapshots 2, seo_backlinks.checked_at).
- API on the VM at cb1d87f9 (git bundle), healthy, migration 0029 applied; rollback image `alaventra-app:rollback-52f61c5c`.
- Engine `deploy_engine.py --no-build --create-missing --apply`, run twice (the first refused the Link Builder until the new Link Assets
  workflow was published): SEOagentLinkAst1 imported and active, 30 published; production == build after (0 differences).
- Web: Vercel built the merge; the live bundle carries release 4.28.

## Round 3 (2026-12-12): the "Best Version Plan", item by item

You sent an 11-item spec and asked which parts we already had. The research is in [08_spec_rnd.md](08_spec_rnd.md): before this round,
1 item was mostly there (broken-link replacement), 8 were partly there and 2 were missing (internal links to backlinked pages, the data
report). This round built the gaps on the same branch, under the same limits: nothing sent, posted, published, paid for or deleted, and
the AEO / SEO / GEO engine's own logic unchanged.

| # | Item | What it does now | Where |
|---|---|---|---|
| 1 | Internal links to backlinked pages | A Recommendations card lists the pages other sites link to (the home page counts as a source) and suggests a link from each to a page that sells. It is ticked off by itself once our check finds the link in the page content (a menu or footer link does not count). In the content engine only the publish check's "add a link from" list changed: it now puts pages with backlinks first | engine `_bl_internal.js`, `BL_Internal_Links.js`, `build_v4.py` section 225; app site task `bl_internal` |
| 2 | Lost links | Each lost link says why (page gone, link removed, moved, site down, or our own target page gone) and offers one action: Ask for it back, Ask where it moved, Add a redirect, Dismiss. Lost rows and their target pages are re-read every run (capped) so a link that comes back is found. Old addresses of ours that held links appear in "Redirects to add", also from the Wayback record | engine `_lb_lost.js`, `Verify_Requests.js`; app `shared/lost-links.ts`, `redirect-plan.ts` |
| 3 | Unlinked mentions | The owner's name is searched besides the brand and domain; job boards, spam and link farms are removed; the pitch names the exact page that mentions us. Each row has Approve or Make a pitch | engine `Parse_Backlinks.js`; app pitch route |
| 4 | Broken-link replacement | A pitch needs a real topic match (35%) between the dead link and our page, never falls back to the home page, and the draft must name both pages or it is held | engine `_lb_lost.js`, `_draft_qa.js` (twins in the app) |
| 5 | Backlink gap | Only sites linking to 2 or more competitors (up to 5 competitors read), with the competitor page they link from; "Make a pitch" on each row | engine Gap Page Requests; app pitch route |
| 6 | Data report | Once a month, a draft report from the site's own data (Search Console, AI answers, competitors) with method and sample sizes, five charts, a press summary and pitch lines that each quote one number. A draft only: it can be pushed to the CMS as a draft after approval | new workflow `SEOagentLinkAst1`, kit `_link_assets.js`, table `seo_data_reports`; app `linkAssets.ts` |
| 7 | Expert quote alerts | Journalist requests carry a real deadline date and a countdown; expired ones are dropped; a new one raises an alert; a Bluesky request with no e-mail gets a reply draft in the owner's name to copy by hand. Topics to watch are settable | engine `_lb_brand.js`; app link settings `pressTopics` |
| 8 | Free tool plan | One plan a month: the search, its monthly searches, an outline, a single-file code draft with its assumptions in brackets, the pages that rank and the sites likely to link. Never built or published by us | same workflow as item 6 |
| 9 | Link to impressions | Each won link compares the linked page's Search Console impressions in the 28 days before and after. "Likely helped" only when impressions rose, nothing else changed on the page and the site's other pages rose less | engine `_lb_impact.js`, `LB_Impact_Requests.js` |
| 10 | Anchor mix | Brand / address / page title / generic / exact keyword, with a warning when one keyword passes a set share (default 10%, in link settings) | engine `_bl_anchor.js` |
| 11 | Brand profiles | One "Brand links" group: GitHub, Chrome Web Store (off unless relevant), Medium, Hashnode, Substack, Linktree added to Crunchbase, G2, Capterra, Product Hunt, LinkedIn and the rest; tagline, description and bio to copy; dofollow / nofollow on each; "I'm listed" makes us check the link; AI "Named" share before listing and 4+ weeks after the link is found | engine `_listings.js`, `_lb_brand.js`; app `brand-links.ts`, `brandLinks.ts` |

The rules: approval first and no paid or spam links were already in place. **Dofollow / nofollow** now shows on every link (one shared
label, plus "brand" for profile links). **The weekly scorecard** (referring sites, impressions of linked pages, links won, AI "Named")
is written by every weekly run, on each site's own day (devaicon's is Friday; there is no global Friday), and shown as an 8-week strip.
**The business profile first:** while a profile disagrees with itself (devaicon's: Sharjah, country Pakistan, a UAE phone), brand texts,
address listings and any pitch that quotes the address or phone wait, with the one step to fix it. Everything else keeps working.

### What the deploy needs (round 3 on top of round 2)

- Data Table columns (`sync_tables.py` adds them): `seo_link_impact` 8 (base_impressions, impressions, window_days, other_changes,
  page_lift, control_lift, basis, rel), `seo_listings` 6 (listed_at, linked_at, named_before, named_before_at, named_after,
  named_after_at), `seo_profiles` 2 (tagline, description), plus round 2's `seo_backlinks.checked_at`.
- New tables: `seo_backlink_scorecard`, `seo_data_reports` (created on first use and by `sync_tables.py`).
- New workflow **`SEOagentLinkAst1`** (Link Assets, started by the Link Builder): `deploy_engine.py --apply --create-missing`, then publish.
- One app migration, `0029_r3_link_pitch_requests` (adds the table `link_pitch_requests`, changes nothing else; it runs at server
  start). Link settings stay a JSON field. Main workflow 15.25 MB, about 250 KB under the guard.

### New running costs

| What | Cost |
|---|---|
| Data report + tool plan (item 6, 8) | about $0.23 a website a month (two Claude Sonnet calls, up to three paid backlink reads), counted in the ledger as `link_assets` |
| Gap pages (item 5) | about $0.04 a website a month |
| Make a pitch on demand (items 3, 5) | about $0.01 to $0.03 each, only when a person clicks it (at most 10 a website a day, one at a time) |
| Items 1, 2, 4, 7, 9, 10, 11 | $0 (our own reading and Search Console) |

### Owner items from round 3

1. **devaicon's business profile**: city Sharjah with country Pakistan and a UAE phone. Until the client fixes it, brand texts and
   pitches that quote the address wait (the app shows the step).
2. **First live run checks**: the gap-page request fields (`one_per_domain` and the `in` filter) were built from the documentation and
   are not proven live; the first Link Builder run after deploy shows whether gap rows carry the competitor page.
3. **Internal links card** appears only after links are re-read by the first run (the home page is now a source, so both clients
   should get it).
4. Not built: a separate "URL changed" label in report renderers, and creating a site-task step straight from a Wayback address
   (they appear in "Redirects to add").

The third independent review ([parts/9_review_round3.md](parts/9_review_round3.md)) found no High, 7 Medium and 11 Low problems, all
fixed with tests. The biggest: automatic mode could have sent the new pitch types and pitches made with "Make a pitch" without anyone
pressing Approve (now never); "Make a pitch" is now limited to 10 a website a day, one at a time; a data report sent to the CMS updates
only our own draft, never a client page with the same address; a profile address cannot point inside our network.

Round 3 test results (full runs on the merged branch after the review fixes, details in [05_test_run.md](05_test_run.md) section 5):
engine harness **22,353 passed, 1 failed** (S56 G12, also failing on `main`); app typecheck clean; shared **2,244**, server **2,551**,
web **656** passed. The only other failures are `pagePlanRunDb` (failing before this work) and two timing checks that fail only while
the engine harness loads the machine and pass alone.

## Round 2 (2026-12-11): the second pass

You asked whether this was the best it could be and for workarounds. Round 1 fixed why nothing was sent. Round 2 went after what was
still weak or blocked, without new accounts or money:

| Weakness after round 1 | Round 2 answer | Where |
|---|---|---|
| The main workflow was 15.49 MB against the 15.5 MB build guard, so the next engine change by anyone would fail the build | The two link kits are inlined into the main workflow without their comment lines: **15.25 MB, 253 KB under the guard**. Behaviour is unchanged (same syntax tree for every code file; the strip refuses anything it cannot read for sure, at build time) | `n8n/seo-agent/kit_inline.py`, `build_v4.py` section 224 |
| Two real directories were labelled competitors by the shared classifier, which belongs to the AEO engine | A rule inside the Link Builder turns a refused site into a free-listing step only with page evidence: 5+ profiles of other companies, a real get-listed link, no price. **appdevelopmentcompanies.co is now a step for devaicon.** topsoftwarecompanies.co stays refused: it links to a paid sponsorship page and never says listing is free | `v5/code/_lb_directory.js`, `LB_Assemble.js` |
| No linkable assets, and the idea step found nothing (competitors' pages earn almost no links) | Two build briefs per site with the data the client must supply, and real pages that link to comparable pages today (the launch-day targets). The Link Builder may now suggest up to two ideas from the client's own services, always marked "Not yet proven in your market". It never writes a page | [assets/](assets/), `LB_Assemble.js` 4b |
| Our own link check reached about 20% of real links | Every real link with a known page is read at least every 4 weeks; won and best links still weekly; pages that refuse us wait 8 weeks and never take the slot of a readable one | `Verify_Requests.js`, new column `seo_backlinks.checked_at` |
| 773 devaicon rows had no page to check | A free lookup through our own search finds the page for real rows. Finding: all 773 are scraper rows, so there is nothing real to look up there; the ledger's real links are the 4 already known | `Locate_Requests.js` |
| Mentions were invisible | The backlinks report (engine and app) counts brand mentions of the last 30 days, linked and not linked | `Parse_Backlinks.js`, `BL_Report.js`, app `components/reports/backlinks.tsx` |
| Five Low review items left open in round 1 (R-12 to R-15, R-18) | All fixed: own names in the draft gate are the services and the brand, not free text; quotes are exempt only when they are on their page; to-dos are their own state; the to-do link comes from the engine; the page reads only the ledger rows it needs | app `draft-qa.ts`, `link-status.ts`, `link-funnel.ts`, `linkFunnelView.ts`, `linkBuilder.ts`, engine `_draft_qa.js` |

Checked and not needed: both clients already have an active mailbox with a sender name on production (connected 2026-12-03, never
used), so the 6 ready pitches can go out right after deploy. The journalist source (Bluesky) works; it finds nothing because these
topics are narrow. Mastodon's journalist tag is close to dead, so it was not added.

The second independent review ([parts/7_review_round2.md](parts/7_review_round2.md)) found 13 problems (2 High, 5 Medium, 6 Low), all
fixed and covered by tests. The two High ones were in the new directory rule: an agency page with a company menu could pass as a
directory, and the sponsorship exception let a paid list through. Both now refuse.

Round 2 test results (full runs on the merged branch after every fix): engine harness **21,850 passed, 1 failed** (S56 G12, the
weekly-report date window that also fails on `main`; round 1 ended at 21,702); app typecheck clean; shared **2,161 passed**, server
**2,506 passed**, web **650 passed**. Three app tests failed in the full run: `pagePlanRunDb` (failing before this work) and two timing
checks (`appCopy` Monday scan, `consistencyMore` D4) that ran while the engine harness loaded the machine and pass when run alone. The
offline dry run on the production exports gives the same numbers as round 1: round 2 changes which refused sites can become steps and
how often links are checked, not the pitches.

## 1. What we already had that works (keep)

- A weekly link watch per site that runs reliably (15 of 15 weekly jobs each for the Backlink Monitor and the Link Builder since
  2026-10-25) and costs little (about $0.10 a light run, $0.30-0.44 a full one, $0.28 in all for the Link Builder).
- Our own check of a link on the linking page (present, rel, placement, noindex, canonical; lost only after two misses). It is right where
  it runs: it caught DataForSEO calling a live peppol.org link lost.
- A strict prospect filter (competitors, government sites, link sellers, job boards and off-topic pages refused, with a reason recorded),
  contacts only on the prospect's own domain, a safe branded link text, and a pitch writer with a real quality gate.
- Sending done properly in the app: the client's own mailbox, warm-up, daily caps, sending windows, opt-out and footer, consent rules by
  country, two follow-ups then stop, an inbox reader for replies, bounces and out-of-office, approval per pitch by default.
- Impact readings against a control group ("likely helped", never "caused").

## 2. What was broken or weak, and why (evidence in 01 and parts/)

1. **Nothing was ever sent, so nothing was ever won.** 0 outreach sequences, 0 messages, 0 links won, ever. Every pitch written since
   2026-10-30 was held by our own check for "[Your name]": the writer signs with the business profile's person, and both profiles name a
   company, not a person (12 of 12 sequences in executions 19164, 21574, 21986, 24354). The client already had a connected mailbox with a
   sender name, but nothing used it.
2. **The client could not push a held pitch through.** devaicon.com pressed approve twice on 2026-12-08 (14:52, 14:55 UTC) and got two
   refusals with no reason shown or logged. Edits were never saved; "I sent it myself" refused held rows; held rows were never rewritten.
3. **False holds.** A techand pitch was held as "AI jargon" for naming techand's own Copilot Studio service; a quoted page title
   ("AI Visibility Score") was held too.
4. **The best tactic for these clients was thrown away.** Their rivals get most links from directories, partner pages and "top companies in
   Dubai" lists. Our system marked such rows "not a fit" (directory) and left 33 of 36 listings at "unknown" with no ask, so the clients
   were never asked to claim a single profile.
5. **The numbers misled everyone.** The ledger showed 1,338 "backlinks" for devaicon.com; about 4-5 are real. 98% is automated scraper and
   link-farm noise Google ignores. 80% of rows had never been checked on the page; rows with no source page and pages that redirect to a
   link-farm doorway were shown as live. Only 2 real dofollow indexable links exist across both sites (peppol.org to techand.ai,
   zynbox.cloud to devaicon.com, the latter a sister site).
6. **Nothing raised an alarm.** The Bing key on production has been invalid for weeks (rotated locally on 2026-11-28, never pushed), GDELT
   answers its rate-limit text on every call, Common Crawl is switched off in production, and 13 weeks of zero approvable pitches: no ops
   alert, and the report told the client to add a site to Bing that was already there.
7. **Prospect quality.** 63% of checked opportunities were competitors or off-topic; the resource-page test let news items and vendor
   product pages through; pages AI answers already cite were not ranked first.
8. **Nothing to link to.** No client site has a data page, calculator or checker.

## 3. What the best in the world do that we were not doing

- **A person approves every pitch, and the tool makes that one click**, with the sender filled in and the reason for any hold shown.
- **Directory, partner and marketplace profiles first** for small B2B service firms (Microsoft partner finder / AppSource, Open edX
  marketplace, Clutch, GoodFirms, the UAE accredited e-invoicing provider list), then **inclusion in category lists** that name rivals,
  which are also the pages AI answers cite.
- **The funnel per tactic** (found, worth a pitch, ready, sent, replied, won, live), with their own reply and link rates rather than vendor
  averages (published reply rates range from 0.85% to 8.5%).
- **Honest link counts**: real referring domains apart from junk, verified on the page every week, alerts when a won link is lost or turns
  nofollow.
- **Journalist requests answered within the hour** (Qwoted reports about 9% success under 1 hour, 0.2% after 48 hours).
- **Linkable assets** (benchmarks, calculators, checkers) that give outreach something worth linking to.
- **Mentions count, not only links**: branded web mentions correlate 0.66-0.71 with AI visibility, backlinks about 0.22 (Ahrefs, 75k
  brands; correlational).

## 4. What I fixed, upgraded and added

Four packages, each in its own worktree, then merged and rebuilt (sources: 62 files, +2,261 / -168 lines, generated workflow JSON excluded).

| Package | What changed | Commits |
|---|---|---|
| **BL-A: the review queue works** (app) | The pitch is signed with the connected mailbox's name (`{{sender}}` or the old "[Your name]"), with a plain refusal when the mailbox has no name; an unfilled slot can never be sent. "Save changes" writes an edited pitch back and re-runs the check (ready when it passes). "I sent it myself" takes the edited text. A hold about the recipient (competitor, directory, government) survives any edit. Quoted words and the client's own service names are no longer "AI jargon" (app and engine twin). Every refusal is logged with its reason and an `outreach.refused` audit event. | 93ec57cb, e858c619, f58b0ad6, ef77437e |
| **BL-B: the Link Builder** (engine) | Signs with `{{sender}}`; old held drafts are migrated and re-checked each run, and re-queued when the facts change. Directory rows and gap sites that link to 2+ rivals but not to us become **"do it yourself" to-dos** (free profile claim or list inclusion, with the address and steps); "unknown" listings become "check and claim". **Lists that charge to be included are refused as selling links.** Resource pages must link out to 3+ sites and cannot be news or product pages; farms never become prospects; pages AI already cites go first (up to 1.5x). Funnel per tactic and a plain "why nothing went out" line in the report and callback; one ops alert when 3 weekly runs in a row produce no approvable pitch. | e71695ed, 5694cead |
| **BL-C: the ledger tells the truth** (engine + Backlinks page) | A linking page that redirects to another site is "redirected away" (a miss toward lost); a row with no source page is "unverified", never live; the rel read on the page wins over the index; sold-link adverts are labelled spam. **Real linking sites** next to the raw count in the snapshot, callback, report and app. Page checks by priority every run (won, pitched, best, then the oldest unread real rows; light-run budget 60 to 120 free page reads). Alerts when a won or best link is lost, turns nofollow / sponsored / ugc, gets noindex or redirects away. GDELT reads "unavailable this run" instead of zero; a refused Bing key reads "our Bing access failed" and raises one ops alert a day; Common Crawl is left out of the report while it has no data. | 77434013, cbee4c5a, 08600471 |
| **BL-D: funnel reporting** (app) | One funnel rule (`app/shared/src/link-funnel.ts`) per tactic, shown on the Link building page with the one reason it stops ("12 pitches wait for your edit"); the "Do it yourself" list; two recommendations (`links:edit`, `links:todo`); marketing capability text and changelog 4.25; a tutorials backlog row (video-skills repo, committed locally, not pushed). | 92fa51b4, 8b25387b |
| Audit, research, review queue, dry runs | `BACKLINK_AUDIT/`, `app/scripts/dryrun/link_dryrun.ts`, `n8n/seo-agent/dryrun/link_engine_dryrun.js` | d397efe4 ... 8527c6ff |

**The AEO / SEO / GEO engine was not changed.** The outreach and link kits are inlined into the AI Growth, AI ranking and main workflows,
so those generated files changed size. I checked the kit functions those nodes call (`accredited`, `badHost`, `homepageOnly`, `isGov`,
`sellsSame`, `placementVet`): none changed. The packages changed only `sellSignals` and the resource-page test, which only Link Builder
nodes call, and added new functions. The full harness (every engine scenario) passes as on `main`.

**Results** (details in [05_test_run.md](05_test_run.md)): of the 18 pitches production offers the clients, the ones they can approve
go from **1 to 6**; one more (dubaitop10.ae) is now refused because it charges to be listed; the other 11 wait for a real fact only the
client has, which they can now type in and save. devaicon.com gets 11 new "do it yourself" to-dos, techand.ai 2. The ledger now reports **4** real linking sites for devaicon.com (was 1,328 "live") and **5** for
techand.ai (was 50). Engine harness **21,702 passed, 2 failed**: the same two that fail on `main` (baseline 21,543 / 2).
App: typecheck clean; shared **2,156 passed**; web **650 passed**; server **2,514 passed**, 46 skipped, 1 failed (`pagePlanRunDb`, the page-plan "Write now" run, which this work does not touch; two agents saw it fail on the base code; my own check on `main` could not load the suite in isolation, so that is not independently confirmed).

**Independent review** ([parts/6_review.md](parts/6_review.md)): a reviewer that wrote none of the code found **no High** issues, 8
Medium and 10 Low. It confirmed that nothing can be sent without a person's approval (outside automatic mode, which no production site
uses), that no unfilled `{{sender}}`, "[Your name]" or "[Owner: confirm ...]" can reach a recipient, and that the save route cannot write
another site's row or extra fields. **All 8 Medium and 7 of the Low findings are fixed** (merges e0808958 and d5fd84cc):

| Finding | Fix |
|---|---|
| R-1 A won link behind a bot check or sign-in redirect would turn "lost" | Redirects to bot-check, sign-in, consent and infrastructure hosts are "could not read", never a miss |
| R-2 / R-10 Alerts repeating every week | Alerts fire on the change only (redirected away; a refused data source) |
| R-3 / R-4 A competitor or a link farm could become a "free profile" to-do | Refused codes and our own junk labels are checked before any to-do |
| R-5 "We check every week" was not true for to-dos | "Done" and "Not for us" buttons; the copy no longer promises a check; the engine keeps both answers |
| R-6 In automatic mode, a saved edit could go out with no Approve click | A pitch a person edited goes out only after that person presses Approve; the gate gets the business facts |
| R-7 Other template tokens ("{{first_name}}") could reach a recipient | Any `{{...}}` other than `{{sender}}` is held, in both gates and at send time |
| R-8 The first run after deploy would rewrite drafts the client had edited | Edited drafts and drafts from before the change are kept |
| R-9, R-11, R-16, R-17 | The listing note stays the person's; switching mailbox re-signs; AI ranking order unchanged; approve refuses rows that are not pitches |

Left as Low and not fixed: R-12 (the own-name exemption is generous), R-13 (engine and app read "live" from slightly different checks),
R-14 (the app builds a to-do's steps itself), R-15 (one spam label on a shared host like a blogspot subdomain marks the whole domain),
R-18 (the Link building page reads up to 3,000 ledger rows to count live won links).

## 5. What needs your approval

1. **Merge and deploy** `backlinks-upgrade` (PR to `main`). Deploy order as usual: backup, API, web (Vercel via `main`), then the engine
   with `deploy/gcp/deploy_engine.py --apply` after merging `origin/main` and a node diff against production. The engine deploy adds three
   Data Table columns (`seo_backlink_snapshots.real_domains`, `seo_backlink_snapshots.link_alerts_json`, `seo_backlinks.checked_at`)
   through `sync_tables.py`, before the import. After round 2 the main workflow is 15.25 MB, 253 KB under the 15.5 MB build guard.
2. **Push the rotated Bing Webmaster key to production** (it was rotated locally on 2026-11-28; production still answers `InvalidApiKey`).
   Free. Then one free `GetUserSites` check.
3. **The review queue** ([review_queue/](review_queue/)): 74 opportunities, every one "to review". Approve, reject or hand to the clients.
   Two costs are flagged there for you: P@SHA and Dubai Chamber memberships. techand's Microsoft partner status and its UAE e-invoicing
   accreditation (a 90-working-day process) need the client first.
4. **After deploy, in the app:** both clients already have a mailbox with a sender name (checked on production 2026-12-11), so they can
   approve the 6 ready pitches straight away and fill the 11 owner facts. The first real send is your call (techand.ai or devaicon.com, a handful of pitches).
5. **The shared competitor classifier labels two real directories as competitors** (topsoftwarecompanies.co and
   appdevelopmentcompanies.co). It is part of the AEO engine, so it is unchanged. Round 2 works around it inside the Link Builder:
   appdevelopmentcompanies.co becomes a free-listing step from its own page; topsoftwarecompanies.co stays refused because it links to a
   paid sponsorship page and never says listing is free. A person can still choose to list there by hand.
6. **Two doubtful to-dos** the new routing produces for devaicon.com: sap.com and brandmentions.pk. A person decides every to-do, but you
   may want them rejected once.
7. **Disavow: submit nothing.** No manual action is known; 563 domains would only matter if one appeared. The list is commented out.
8. **Optional paid or account items**, none needed for the fixes above:
   - Journalist platforms: Qwoted, Featured, Help a B2B Writer (free tiers exist; accounts in the client's name; then forward their
     daily digest to the connected mailbox, which the Link Builder already reads as "digest").
   - Common Crawl graph on the VM: free data, but it streams about 11 GB a month and needs CPU / disk on the e2-medium; decide whether to
     turn `SEO_LINKGRAPH` on.
   - A paid backlink index with better coverage than DataForSEO (for example an Ahrefs API plan; price not checked in this work). Not
     recommended yet: the problem was never coverage.
9. **Tutorials backlog rows** (round 1 and round 2) in the video-skills repo are committed locally, not pushed.
10. **The asset briefs** ([assets/](assets/)) need the clients: devaicon's real project cost and hosting figures, techand's own
    Dynamics 365 steps. **techand's e-invoicing dates and fines must be read from the Ministry of Finance's October 2026 files first**:
    secondary sources disagree after the 2026 changes and none could be confirmed from a Ministry text. The briefs say what must never be
    invented.
11. **The round-2 queue additions** (12) and the asset briefs' launch-day targets include two Open edX forum threads. Answering there is
    for a person who answers the question first, under the forum's rules; nothing is posted for you.

## 6. Next steps and the metrics for 30 / 60 / 90 days

The funnel the app now shows is the scoreboard. Per site:

| By | Target | How to read it |
|---|---|---|
| **Day 30** | Every pitch in the review queue decided; 15-30 pitches sent; 5-10 directory / partner profiles claimed (Open edX marketplace, Microsoft partner finder, Clutch, GoodFirms, Crunchbase); 2-4 of them live; the Link building funnel shows no stage stuck for a week; zero "why nothing went out" lines caused by us | Sent > 0 is the first real proof the pipeline works |
| **Day 60** | 40-60 pitches sent; reply rate measured (expect 3-10%); 2-5 links won from outreach and list inclusions; 1 linkable asset per site live (techand: an e-invoicing readiness checker or penalty table; devaicon: an Open edX hosting cost calculator); journalist answers sent within the hour on 2+ requests | Calibrate: drop tactics with 0 replies after 20 sends |
| **Day 90** | 6-12 real linking sites added per site (from 4-5 today), all verified live and dofollow on the page; cost per won link known (target under $50 in tool cost); first impact readings against the control group ("likely helped" or "can't tell"); AI answers naming the client on at least one list we joined | Real linking sites, not raw counts, is the headline number |

Next build steps, in order: (1) feed outcomes back into scoring once 50+ pitches are sent (reply and win rate by tactic and angle);
(2) brand mentions per month next to links in the report (the strongest correlate of AI visibility); (3) read journalist-platform digests
from the mailbox automatically, with a one-hour alert; (4) cost per won link in the report.
