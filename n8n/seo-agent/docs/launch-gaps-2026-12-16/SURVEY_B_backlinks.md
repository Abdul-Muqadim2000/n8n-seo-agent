# Survey B: backlinks, link building and AI citation (launch gaps 2026-12-16)

Surveyor, read only. Code read on `/Users/abdul.muqadim/alaventra-launch` at origin/main 4214eff6 (includes PR #85, backlinks rounds 1-3,
deployed 2026-12-11). Production was NOT read in this survey: anything about production state is marked UNVERIFIED.
Inputs: `INPUT_backlinks_spec.md` (8 features + Information + Rules), `INPUT_gap_analysis.md` sections 10, 11 and the backlink bullets of 14 / 15.
Context read: `BACKLINK_AUDIT/README.md`, `BACKLINK_AUDIT/08_spec_rnd.md`, `BACKLINK_AUDIT/decisions.md`, `BACKLINKS_SPEC.md` (skim),
`/Users/abdul.muqadim/alaventra/GAPS.md` (read only).

Paths below are short: `eng/` = `n8n/seo-agent/v5/code/`, `app/` = `app/`.

Headline: the spec is mostly a re-send of the round-3 "Best Version Plan" with new names. About half of what it asks for is already on main
and live (deployed 2026-12-11). The biggest "missing" claims that are wrong: Sign in with Microsoft (built 2026-10-13 as L4, only switched
off because `MS_OAUTH_*` is not configured), AI reply draft (Reply Reader), contact finder, disavow file, spam marking, multi-mailbox,
listing statuses with a live re-check, lost-link actions, impact tracking and the AI "Named" scorecard.

---

## 1. Quick-win link agent (mentions, lost links, link insertion, broken links)

| Sub-point | On main? | Evidence | Spec right / wrong | Smallest finish | Size | Where |
|---|---|---|---|---|---|---|
| Run every week | partly | Link Builder weekly (Mon 11:00 + per-site day); mentions and competitor new links are pulled on FULL (monthly) Backlink Monitor runs only: `eng/BL_Requests.js:18-28` (`if (p.mode !== 'full') continue` before `mentions`, `comp_new`, `broken`) | Right that it should be weekly for mentions; the cost is why it is monthly | Move `mentions` (content_analysis/search, about $0.02 a brand name) to light runs too; keep the rest monthly | S | engine |
| 1a Mentions without a link | yes | Owner name searched besides brand and domain, job boards / spam / farms removed, the page that mentions us named, Approve / Make a pitch (`BACKLINK_AUDIT/README.md` round 3 row 3; `eng/Parse_Backlinks.js:237-239` mentions checked on the page) | Already built | Nothing for launch | - | - |
| 1b Lost links with reason and fix | yes | Reason (page gone, link removed, moved, site down, our target gone) and one action per row (Ask back, Ask where it moved, Add a redirect, Dismiss): `eng/_lb_lost.js:9-56`, app `shared/src/lost-links.ts`, `shared/src/redirect-plan.ts`, `useLostLinkAction` in `web/src/pages/site/BacklinksPage.tsx:10` | Already built | Nothing | - | - |
| 1c Articles on our topic that do not link to us, one suggested sentence + our link | partly | Resource pages and "gap / comp_new" articles that link to similar resources are prospects; the writer offers "our page as a useful addition" in one sentence (`eng/../prompts/link_outreach.txt:18-19`). No discovery of topical articles that link to nobody like us; no separate "sentence to insert" field shown on the row | Partly right. Risk: "link insertion" is the trade name for PAID niche edits; ours must stay an unpaid editorial suggestion, branded or page-title anchor, never exact keyword | Add `suggested_sentence` to the writer's JSON output and `seo_link_outreach` (ladder_common.py) and show it on the draft card; discovery reuses Gap Page Requests (already finds the competitor page that links) | S-M | engine + app |
| 1d Broken links: real 404 / dead domain only, follow redirects, skip 5xx, recheck before sending, best matching page | mostly | Dead = 404 / 410 / no DNS / expired cert; 5xx not dead: `eng/LB_Assemble.js:168-169`. Topic match 35% to one of our inner pages, never the homepage: `eng/_lb_lost.js:1-20` (`BROKEN_MIN = 0.35`). Competitors' broken backlinks via DataForSEO `is_broken`: `eng/LB_DFS_Requests.js:8-9`, own `eng/BL_Requests.js:19`. NO re-check right before sending: `app/server/src/services/linkBuilder.ts:432-450` (approve) and `outreachJobs.ts:91-136` (sender) do not re-fetch the dead link. Redirect following on `Fetch LB Second` (`build_monitors.py:1066`) is the n8n default: UNVERIFIED | Right; one real gap (recheck) | At approve time, one safe fetch (`app/server/src/lib/safeFetch.ts`) of the dead URL; if it now answers 2xx, refuse with "their link works again" and mark the row not_fit | S | app |
| Rank by authority and relevance, drop spam, show contact | yes | Score = value x likelihood (`eng/Parse_Backlinks.js:45` LIKELY table), contacts on the prospect's own domain (`eng/_outreach_kit.js:15-35`), spam / farms refused | Built | - | - | - |
| Done when: page, sentence, contact, draft, Approve; won link in "What your new links did" | yes | Draft card with evidence, contact, review dialog + Approve: `web/src/pages/site/_components/links/drafts.tsx:2,98,131`; impact section `_components/links/listings.tsx:351`; impact engine `eng/_lb_impact.js` | Built | - | - | - |

## 2. Data report and stat-update outreach

| Sub-point | On main? | Evidence | Spec right / wrong | Smallest finish | Size | Where |
|---|---|---|---|---|---|---|
| Monthly report from own data (GSC, AI visibility, competitors) | yes | Workflow `SEOagentLinkAst1`, kit `eng/_link_assets.js:1-14`; datasets with sample sizes `_link_assets.js:59-105`; table `seo_data_reports` (`app/shared/src/link-assets.ts:18-19`) | Already built (deployed 2026-12-11) | - | - | - |
| Page draft, 5 charts, press summary | yes | Five datasets each with `chart` (bar / share / line): `_link_assets.js:59,73,85,93,105`; press summary required `:162` | Built | - | - | - |
| Published | partly | Statuses draft / needs_edit / approved / published, CMS draft push after approval: `app/server/src/routes/linkAssets.ts:14-39`, `link-assets.ts:22-25`. Publishing is the client's | Right that nobody has published one yet (UNVERIFIED on prod) | Owner / client item, not code | - | - |
| Find pages that cite OLDER figures, pitch the new figure (row: page, old figure, new figure, draft) | missing | Report pitches go to prospects Link building already knows (`_link_assets.js:196-207` pitchProspects), no search for pages quoting an older figure | Spec risky: our datasets are a small site's own AI answer panel (about 20 questions) and its Search Console; few pages on the web quote that measure, so "old figure vs new figure" matching will mostly find nothing or pair unlike measures (a wrong claim in a pitch) | Defer. If built: one SERP query per dataset title (`serp/google/organic`, about $0.002), read the top 10, flag a page only when it names the same measure and a year; row held for a person | L | engine |
| Helps devaicon claim | partly wrong | "Owns data journalists do not have": true but the samples are small (Wilson intervals shown); not press-grade | - | - | - | - |

## 3. AI citation seeding and "best of" list inclusion

| Sub-point | On main? | Evidence | Spec right / wrong | Smallest finish | Size | Where |
|---|---|---|---|---|---|---|
| Per AI question, the sources AI cites where competitors appear and we do not | yes | AI Growth earned media (exact pages AI cites without naming you), `ai_source` prospects (`app/web/src/pages/site/BacklinksPage.tsx:1167` "Cited by AI"); AIR source graph per question (`app/shared/src/ai-rank.ts:147-183`) | Built | - | - | - |
| Find "best X in the UAE" lists, pitch inclusion with blurb + facts | yes | `list` prospects from the Backlink Monitor (`eng/Parse_Backlinks.js:541` `lists`), writer rule for lists offers "a logo or a 50-word description" (`prompts/link_outreach.txt:17`); brand tagline / description to copy (`eng/_lb_brand.js`, `seo_profiles.tagline/description`); paid lists refused (`eng/_outreach_kit.js:39-45`) | Built | - | - | - |
| A plan per source (listing, review, mention, article), status, blurb | mostly | AIR levers per source L08 list, L09 directory, L10 registry, L11 mention, L12 LinkedIn article, L13 community answer (`app/shared/src/ai-rank.ts:87-105`), each action has `executor` (auto / approve / human) and `status` (proposed .. verified, `ai-rank.ts:126-127`). Only on sites with AIR on (both clients on since 2026-11-06) | Mostly built; the plan lives on the AI visibility page, the pitch on Link building | One "source plan" list joining AIR actions and Link Builder rows by domain (read-only view) | S-M | app |
| "Named" count tracked | yes | Scorecard tile `namedRate` (`app/shared/src/backlink-scorecard.ts:15`), listing "Named" before / after (`seo_listings.named_before/after`, README round 3) | Built | - | - | - |

## 4. Guest article agent

| Sub-point | On main? | Evidence | Spec right / wrong | Smallest finish | Size | Where |
|---|---|---|---|---|---|---|
| Find sites that accept contributors | missing | Only the negative side exists: paid "write for us" / guest-post pages are refused as selling links (`eng/_outreach_kit.js:39,45,417`); `write-for-us` URLs are recognised as contact forms (`:35`) | Partly right. Risk: Google's link-spam policy names "large-scale article marketing or guest posting campaigns with keyword-rich anchor text links" | Discovery: SERP queries `"<topic>" "write for us"` / "contribute" (about $0.002 each, a few a month), then the existing qualification (sells links, off-topic, competitor) | M | engine |
| Write a full article in the site's style, attach it to the pitch | missing | - | Wrong order and costly: editors want a topic pitch first; a full article per prospect costs a content run (about $0.80-1.40 Claude, `app/shared/src/cost.ts`) for mostly unanswered pitches, and mass pre-written articles look like article marketing | Pitch 2-3 topic ideas first (writer change, $0.01); write the article with the content engine only after the editor says yes (a "Write the article" button on a replied sequence) | M | engine + app |
| Owner edits and approves; won link tracked | partly | Approval and impact tracking exist for every pitch type (`linkBuilder.ts:432`, `_lb_impact.js`) | - | Reuse | - | - |

## 5. Competitor link intelligence ("Ahrefs-style")

| Sub-point | On main? | Evidence | Spec right / wrong | Smallest finish | Size | Where |
|---|---|---|---|---|---|---|
| Owner adds up to 5 competitors | yes | `app/shared/src/schemas.ts:670` (`max(5)`), the gap reads all 5: `eng/Gap_Requests.js:9-15` | Built | - | - | - |
| Referring domains, source and target URLs, anchors, authority, spam, per competitor | missing | Only the GAP (sites linking to 2+ competitors and not to us, `backlinks/domain_intersection`, quarterly, `eng/Gap_Requests.js:15`, `Gap_Page_Requests.js`) and competitors' NEW dofollow links since the last full run (`BL_Requests.js:28`, max 10 kept, `Parse_Backlinks.js:288,528`) and their broken backlinks (`LB_DFS_Requests.js:8`). No per-competitor referring-domains report | Wrong label: we cannot be "Ahrefs-style" (our index is DataForSEO's, smaller; GAPS.md G-9 says do not build our own). Also: Ahrefs DR from the free endpoint is licensed for the site's own referrers and prospects only, not a competitor dataset (`eng/DR_Requests.js:1-4`): do not show DR on competitors' links | Per competitor monthly: `backlinks/referring_domains/live` limit 200 (about $0.02 + rows each; 5 competitors about $0.15-0.25 a site a month, UNVERIFIED row price) stored in a new table `seo_competitor_links` (ladder_common.py) and one Competitors > Links tab | M-L | engine + app |
| Domains shared by several competitors | yes | The gap keeps only 2+ competitors and names the competitor page (round 3 item 5) | Built | - | - | - |
| Group by method (guest post, resource, directory, editorial) | partly | Our own prospects are typed (resource, list, gap, directory to-do via `eng/_lb_directory.js`, press) but competitor links are not grouped | Right | Label each competitor referring page with the existing tests (resource test, `_lb_directory.js`, listing hosts, "write for us") | S once the report exists | engine |
| E-mail alert when a competitor gets a new link | missing (data yes, alert no) | `comp_new` pulled monthly, shown in the backlinks report (`app/web/src/components/reports/backlinks.tsx:330`); no alert | Right | Move `comp_new` to the weekly light run (5 x about $0.02 = $0.10 a site a week) and raise one alert through the existing alert path when a new dofollow non-spam domain appears | S-M | engine |
| Export CSV or PDF | partly | `prospects.csv` and the PDF report exist (`BacklinksPage.tsx:64`, `BL_Report.js:168`); no competitor-links export | - | Add with the report | S | app |
| "Make a pitch" per row | yes (gap rows) | Route `POST .../link-building/pitch` (`app/server/src/routes/linkBuilder.ts:395`), 10 a site a day | Built for gap rows | Reuse for the new rows | S | app |

## 6. Ahrefs data import

| Sub-point | On main? | Evidence | Spec right / wrong | Smallest finish | Size | Where |
|---|---|---|---|---|---|---|
| Upload a CSV on the Backlinks page | yes | Route `POST .../backlinks/import` (`app/server/src/routes/sites.ts:520-546`), dialog in `BacklinksPage.tsx:462,509` (hint already names Ahrefs Webmaster Tools) | Already built since v4.10 | - | - | - |
| Accepts Ahrefs export columns | partly | Columns found by content + names: `referring page` / `target` / `anchor` / `first seen` match (`app/shared/src/link-import.ts:137-148`). BUT the file is read with `f.text()` (`BacklinksPage.tsx:476`), UTF-8 only: an Ahrefs export saved as UTF-16 (the "for Excel" option) will not parse (UNVERIFIED which encoding Ahrefs uses by default); `accept=".csv,text/csv"` only | Spec right to ask | Read `arrayBuffer`, decode UTF-16 LE / BE by BOM, else UTF-8; accept `.tsv` too | S | app (web + shared test) |
| Label the source "Ahrefs" | missing | Every tool export becomes `source: 'csv'`, label "a backlink export" (`link-import.ts:148-150`); the ledger shows "Upload" (`BacklinksPage.tsx:34`); one `csv` slot: a Semrush upload replaces the Ahrefs one (`sites.ts:536-539` deletes by source) | Right | Detect the tool from headers (Ahrefs: "Referring page URL" + "Domain rating"; Semrush: "Source url" + "Page ascore") into `tool` column; keep the latest upload per tool | S | app + `seo_link_imports.tool` column (ladder_common.py + `app/shared/src/tables.ts:291`) |
| Keep Ahrefs authority and link type (nofollow, UGC, sponsored) | missing | DR / Nofollow / UGC / Sponsored columns are read only to detect "a tool" and then dropped (`link-import.ts:148`); our own page check sets rel later | Right, with care: our own on-page rel read should win over Ahrefs' (BL-C rule) | Add `dr`, `rel` to the import rows and table; Link Merge uses them only when our check has not read the page (`eng/Link_Merge.js:92-96`) | S-M | app + engine |
| Merge with GSC, Bing, DataForSEO; remove duplicates | yes | Latest upload per kind merged by referring domain in `eng/Link_Merge.js:92-96`; duplicates inside a file removed (`link-import.ts:186`) | Built | - | - | - |
| Upload shows merged / new / duplicate counts | partly | Summary returns rows, linking sites, lines read, skipped (`sites.ts:545`); no comparison with the ledger | Right | On upload, read the site's ledger domains (`seo_backlinks`) and return `new` (not in ledger), `known`, `duplicate` (dropped in file) | S | app |
| Spam marking, kept out of the real count, disavow export | yes | Imported rows enter the ledger and get the same spam / farm labels; the real count leaves farms out (`app/shared/src/backlinks.ts:86-93`); disavow candidates include every ledger row with `link_type === 'spam'` (`eng/Parse_Backlinks.js:506-509`), downloadable (`BacklinksPage.tsx:67-70`) | Already built (after the next Backlink Monitor run, not at upload) | Optional: say in the upload summary "spam is labelled on the next check" | S | app |
| Optional per-customer "Ahrefs API key", weekly pull | missing | Only one installation key for the FREE DR endpoint (`eng/DR_Requests.js:1-15`) | Risky / likely wrong facts: the spec's "Lite $129 / Standard $249 / Advanced $449" are Ahrefs' web subscription prices, not API plans; Ahrefs API v3 access for third-party apps has been Enterprise-level (UNVERIFIED today; the spec itself says confirm in writing). Storing customers' keys also needs encryption and per-call cost limits | Do not build for launch | L | - |
| Weekly reminder for a fresh export | missing | No import-age reminder in recommendations (`app/server/src/services/recommendations.ts`, grep found none) | Weekly is too often for a manual export | Monthly recommendation when the newest upload is older than 30 days | S | app |
| Never scrape Ahrefs pages | n/a | We do not | Right | - | - | - |

## 7. Mailboxes (multi-mailbox and Sign in with Microsoft)

| Sub-point | On main? | Evidence | Spec right / wrong | Smallest finish | Size | Where |
|---|---|---|---|---|---|---|
| Sign in with Microsoft (OAuth, no SMTP AUTH, no app password) | built, switched off | L4 (2026-10-13): Graph `Mail.Send` + `Mail.Read` + offline_access, PKCE (`app/server/src/services/mailOauth.ts:43,62-63,126-168,241,251`), routes `mailbox-oauth/start` + callback (`app/server/src/routes/linkBuilder.ts:162-215`), Graph send in the sender (`outreachJobs.ts:8,48`), Graph inbox read (`outreachJobs.ts:226-238`), UI button "Connect Microsoft 365" (`web/src/pages/settings/_components/MailboxesTab.tsx:33-35,109,116`). The button is SHOWN ONLY when `MS_OAUTH_CLIENT_ID/SECRET` are set (`config.ts:74-76,265`). Local `app/.env`: both EMPTY (checked, values not printed); production: UNVERIFIED (likely empty, since prod's app/.env comes from the same file) | Spec WRONG that it is missing. Graph sendMail does not need SMTP AUTH, so it fixes 535 5.7.139 | Owner: register an Azure app (multi-tenant, redirect `https://api.alaventra.com/api/mailbox-oauth/callback`, delegated Mail.Send, Mail.Read, offline_access), put the id / secret in the prod `app/.env` (Secret Manager), restart the API. Risk: techand's tenant may block user consent to an unverified publisher app (admin consent or Microsoft publisher verification needed, UNVERIFIED). Then a free live connect + test send | S (config) | owner + app config |
| Several mailboxes per company | yes | Company-level list, add / test / pause / delete (`linkBuilder.ts:77-160`) | Built | - | - | - |
| Choose the sender per campaign | yes | Per-site default (`linkSettingsSchema.mailboxId`, `app/shared/src/schemas.ts:888`; `links/settings.tsx:30-56`) and per pitch at approval (`drafts.tsx:358-419`, `services/linkBuilder.ts:434-435`) | Built | - | - | - |
| Spread pitches across mailboxes (rotation) | missing | Each sequence is bound to one mailbox at approval; the sender sends one e-mail per mailbox per minute run (`outreachJobs.ts:91-136`) | Risky: "inbox rotation" across lookalike domains is a cold-email spam tactic; a reply must come back to the mailbox that sent the first e-mail (threading is per sequence) | Only if wanted: at approval with "Any mailbox", pick the active mailbox with the most spare first-e-mail capacity today (`sentCounts`, `warmupCap`); the whole sequence stays on it. Same company, real people only | S | app |
| Status, daily limit, disconnect | yes | Status, warm-up and limits shown (`MailboxesTab.tsx:149,188,230-232`), disconnect revokes tokens (`linkBuilder.ts:141-156`) | Built | - | - | - |
| A Mailboxes section ON the Backlinks page | partly | Lives in Company settings > Mailboxes; the Link building page links there (`LinkBuildingPage.tsx:124-162`) | Moving it would duplicate a company-level setting | A small "Sending from" card on Link building (mailbox, status, today's sends / limit) linking to settings | S | app |
| Gmail OAuth | built, reads not | Gmail sends only (inbox scope restricted, `mailOauth.ts:278`); `gmail.send` is a sensitive scope: Google app verification needed beyond test users (UNVERIFIED status of the app) | - | Owner check of Google verification | - | owner |

Note: `BACKLINK_AUDIT/README.md` round 2 says both clients already had an active mailbox with a sender name on production (2026-12-03),
while the spec says techand cannot connect (535). Which mailbox techand has is UNVERIFIED (prod not read).

## 8. Directory and profile finder

| Sub-point | On main? | Evidence | Spec right / wrong | Smallest finish | Size | Where |
|---|---|---|---|---|---|---|
| Curated list per category and country | partly | Fixed list of 38 platforms with kinds saas / agency / local, countries (only AE and PK entries are country-specific: `mof_asp`, `yellowpages_uae`, `dubai_chambers`, `pasha`), topics and integrations: `eng/_listings.js:12-89`, selection `listingsFor` `:93-97`, kind `siteKind` `:110-125`. Plus directories found from competitors' links become free-listing to-dos only with page evidence (`eng/_lb_directory.js`) | Spec right that it does not cover every country / niche. "16-entry list" is out of date (38) | Move the list to a data file with a per-country block (start: AE, SA, PK, GB, US, IN, a dozen vetted entries each: chamber, national business directory, Google / Bing / Apple maps, top review sites) and per-niche blocks; keep `_lb_directory.js` discovery as the "any niche" path | M | engine (+ app copy of ids in `brand-links.ts` if new brand ids) |
| URL, steps, follow / nofollow, quality | mostly | Each entry has `submit` URL, `why`, `link` (followed / nofollow / ugc / none / unknown), `ai`, `prio` (`_listings.js` fields comment `:8-11`) | No numeric "quality score"; prio + AI weight + link kind is the honest version | Show prio / AI weight as "Worth it: high / medium / low" | S | app |
| Owner marks pending / done / rejected | yes | `submitted` / `listed` / `ignored` / `missing` (`app/shared/src/schemas.ts:914-916`, route `linkBuilder.ts:367-378`) | Built | - | - | - |
| Weekly check confirms the link is live | yes | "I'm listed" + profile URL is read on the next Link Builder run and marked linked when the link is found (`linkBuilder.ts:371-377`, `_listings.js:99-108` listingClaim) | Built | - | - | - |
| Drop spam and duplicates | yes | Paid lists and farms refused (`_outreach_kit.js:39-45`, round 2 directory rule) | Built | - | - | - |
| Submit automatically where the platform allows it | no, on purpose | `_listings.js:7`: "Nothing is submitted for the customer (the platforms' terms forbid bots; Google names automated link creation as link spam)"; decisions.md #6 | Spec WRONG / risky: automated submission is named in Google's link-spam policy and breaks most platforms' terms. Keep "the client does it, we check it" | Do not build | - | - |

---

## Gap analysis section 10 / 11 / 14 / 15 bullets

| Gap bullet | On main? | Evidence | Verdict | Smallest finish | Size |
|---|---|---|---|---|---|
| 11 Toxicity score | partly (different, on purpose) | DataForSEO per-link spam score + our farm / footprint labels (`app/shared/src/backlinks.ts:86-93,130-142`, `eng/_link_kit.js:251`) | A "toxic score" invites needless disavows; Google says it ignores most spam links. Keep the spam label and the plain reading | None for launch; at most a per-domain "spam" badge in the ledger | S |
| 11 Removal e-mail | missing | No pitch type for removal (`app/shared/src/pitch-types.ts:9`) | Only useful after a manual action (Google then asks for removal attempts) | Defer; if built, only behind "I have a manual action" | S-M |
| 11 Disavow file | yes | `eng/Parse_Backlinks.js:506-509`, download `BacklinksPage.tsx:67-70`, report block `components/reports/backlinks.tsx:421-423` (review only) | Gap doc WRONG: exists | - | - |
| 11 Own large link index | no | GAPS.md G-9 "not advisable"; Common Crawl job exists (`n8n/seo-agent/linkgraph/`, off in prod per README) | Correctly not built | - | - |
| 11 AI reply draft | yes | Reply Reader prompt (`prompts/reply_reader.txt:29,38`), `eng/Reply_Result.js:1-17` (claims checked), stored `suggestedReply` (`outreachJobs.ts:217`), shown and editable then sent in thread (`web/.../links/sequences.tsx:360,420`, route `linkBuilder.ts:343`) | Gap doc WRONG: exists | - | - |
| 11 Contact finder | yes | Own-domain contacts, author page, contact form, role ranking (`eng/_outreach_kit.js:15-35`); data brokers refused (`:151`) | Gap doc WRONG: exists. No paid finder (Hunter etc.), on purpose | - | - |
| 11 Competitor backlinks | partly | See feature 5 | Right | Feature 5 | M-L |
| 10 AI-cited source -> task with owner and status | mostly | AIR actions: executor auto / approve / human + 9 statuses (`app/shared/src/ai-rank.ts:126-127,147-160`); Link Builder `ai_source` rows with status; site tasks. No named team member as owner | Mostly built | Optional `assignee` (a company member) on AIR actions / link rows | S-M |
| 10 Reddit / community monitoring | missing | Reddit rejected as a source (`BACKLINKS_SPEC.md:58`: unauthenticated JSON blocked since May 2026, OAuth needs approval + commercial agreement); AIR proposes L13 "disclosed community answer" only where AI cites community threads (`eng/_ai_rank_learn.js:102,117`), R06 refuses astroturfing (`:135`) | Right that it is missing; Reddit API terms make direct monitoring hard | Read Google's index instead: weekly `serp/google/organic` for `site:reddit.com "<brand>"` and `site:reddit.com <top topic>` (about $0.002 a query, 2-4 a site), list threads, never post | M |
| 10 Real-time brand mention feed | missing | Mentions monthly (`BL_Requests.js:26`); Google News RSS rejected (non-commercial, `BACKLINKS_SPEC.md:58`); GDELT rate-limited | "Real-time" is not realistic at our price | Weekly mentions (feature 1 row 1) + a "new mentions" alert; call it weekly, not real-time | S |
| 15 Business profile mixes city / country / phone: one-click check | mostly | Save refuses inconsistent profiles (`app/server/src/services/consistency.ts:246,281`, shared `consistency.ts:577`); pitches quoting address / phone wait (`services/linkBuilder.ts:255`) | Data fix (devaicon profile) is the client's | A "Fix your profile" button on the hold message deep-linking to the field | S |
| 15 Microsoft 365 535 5.7.139 | built, not configured | Feature 7 row 1 | Config, not code | Owner: Azure app + env | S |
| 14 Approval-first link agent | yes | Approval required for every new pitch type, also in automatic mode (`app/shared/src/pitch-types.ts:16-19`, review R3-1) | Built | - | - |

---

## Risks and spec errors

1. **Already built, spec says missing**: Sign in with Microsoft (L4, needs only `MS_OAUTH_*`; the button is hidden without them, which is
   why it looks missing), AI reply draft, contact finder, disavow file, spam marking of imported rows, multi-mailbox with per-campaign and
   per-pitch sender, daily limits and warm-up, listing statuses with a live re-check, lost-link reasons and actions, the data report with
   five charts, AI "Named" tracking, "What your new links did". The "16-entry list" is 38 entries.
2. **Automatic directory submission** (feature 8): against Google's link-spam policy ("automated programs or services to create links")
   and the platforms' terms. Keep it manual with our check.
3. **"Ahrefs-style" competitor intelligence**: our data is DataForSEO's index; we cannot match Ahrefs coverage, and the free Ahrefs DR
   endpoint's licence forbids using it to build a competitor dataset (`eng/DR_Requests.js:2-4`). Call it "competitor links" and show
   DataForSEO rank, not DR, on competitor rows.
4. **Ahrefs API facts**: the listed prices are Ahrefs' subscription plans; API access for third-party apps is a separate, higher tier
   (UNVERIFIED as of today). Do not promise an "Ahrefs API key" field at launch. Ahrefs Free (Webmaster Tools) export limits and encoding
   are UNVERIFIED; our importer decodes UTF-8 only.
5. **Guest articles written up front**: costly (a content run per prospect) and close to "large-scale article marketing". Pitch topics
   first, write after a yes, branded or page-title anchors only, `rel` as the host decides.
6. **Link insertion**: the industry term means paid niche edits. Ours must be an unpaid editorial suggestion; keep the paid-placement
   refusal (`_outreach_kit.js:39-45`).
7. **Mailbox rotation**: acceptable only across real mailboxes of the same company with each sequence pinned to one mailbox; rotating
   across throwaway domains is a spam pattern and would hurt deliverability.
8. **Toxicity score / removal e-mails**: Google ignores most spam links; a score drives needless disavows. Disavow and removal only after a
   manual action (current copy already says this).
9. **Stat-update outreach**: our datasets are small and specific; matching "old figure vs new figure" risks pairing different measures,
   i.e. a false claim in a pitch. Hold every row for a person if ever built.
10. **Microsoft consent**: even with the env set, a tenant can require admin consent or a verified publisher. Test with techand before
    promising it; Gmail `gmail.send` also needs Google app verification for general use (UNVERIFIED).
11. **Spec rules check**: approval first, no paid links, business profile first, dofollow / nofollow labels, the weekly scorecard and
    weekly re-check of won links are all already on main (README round 3 "The rules").

## Launch-worth, truly missing (smallest first)
1. Configure Microsoft OAuth (owner, env only) and test techand's mailbox. S.
2. Import: UTF-16 decode, `tool` label "Ahrefs", keep DR / rel, new / known / duplicate counts, monthly re-upload reminder. S-M, app + 2-3 columns.
3. Re-check a dead link at approval. S, app.
4. Weekly mentions and weekly competitor new links with an alert. S-M, engine, about $0.10-0.20 a site a week.
5. Per-competitor referring domains report + CSV + Make a pitch. M-L, engine + app + new table, about $0.20 a site a month.
6. Country / niche data file for listings. M, engine.
7. Reddit threads via Google's index. M, engine, about $0.01 a site a week.
Not for launch: Ahrefs API key field, guest article writer (topic pitch first is M), stat-update outreach, rotation, toxicity score.
