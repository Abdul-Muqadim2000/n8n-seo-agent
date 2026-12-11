# Part 5: our sites' link readiness (2026-12-10)

Method: production n8n tables read-only (`seo_link_outreach`, `seo_backlinks`, `seo_link_imports`, `seo_index_pages`, `seo_pages`), app `site_tasks`, free GETs (1 request/second, AlaventraLinkCheck UA) of every target page, robots.txt and sitemap, Wayback CDX. Private dumps: `~/seo-agent-secrets/backlinks-2026-12-10/5/`. Not checked: Wayback CDX for techand.ai (503/timeouts twice; the one devaicon row is only the old http homepage 301), Common Crawl (graph table empty), Google's own index state for aragtibile (not in the engine), paid data.

## 0. Headline

1. **The pages links are pointed at are mostly fine; the targeting is the problem, not page health.** All 33 distinct target URLs in `seo_link_outreach` answer 200 and are indexable (no noindex, no X-Robots-Tag, self canonical, robots.txt allows). 3 of the 33 redirect (see 1.3), and 8 of 13 pitches aimed at techand's "-2" duplicate page.
2. **There is almost nothing to reclaim.** Inner-page backlinks barely exist (devaicon: 14 rows to one page, all link-network spam; techand: none). The 13 old devaicon URLs were already 301'd one hop into `/services/*`. Nothing the system flagged was a real 404 with links (no `bl:reclaim` site task, no redirect-type outreach rows exist: 0 rows of type `redirect`/`reclaim` in 243).
3. **Data bug: 775 of devaicon's 1,086 live ledger rows (and 5 of techand's 32) have an empty `to_url`**, so nobody can tell which page they point at. Reclaim and target-page value analysis cannot work on them.
4. **None of the three client sites has a linkable asset** (no calculator, dataset, template, glossary or original research). Everything is service pages and 1,200-4,400 word explainers. That, not outreach volume, is why pitches have nothing to offer an editor.
5. **aragtibile.com is not an SEO-engine site at all**: a Blogger affiliate review blog, no engine rows, `tracking_status = not_started`, so the Link Builder cannot run for it. Its link readiness is the weakest (section 4).

## 1. Target pages (what `pickTarget` points links at)

`pickTarget` (`n8n/seo-agent/v5/code/_outreach_kit.js:83`): lost links go back to the old page; editorial "top / best X" lists get the best money/service page with topic match >= 40% (same market); homepage-type prospects (mentions, listings, press, podcasts) get the homepage; the rest score `topic fit x position band x links-needed x page type (guide 1, service 0.6) x market`, paced by pitches already aimed at a page; nothing fits -> `no_matching_page` hold, homepage only if the homepage itself fits >= 40%. The inventory it reads is `seo_pages` (devaicon 66 rows, techand 57; none for aragtibile).

Production, `seo_link_outreach` (243 rows; 195 not_fit/held/etc. are mostly refused): devaicon target mix: homepage 29, `/services/ai-development-companies` 13, `/services/ai-app-development-companies` 7, agentic-AI UAE 6, `/insights` 5, then 1-3 each. techand: homepage 23, `dynamics-365-finance-and-operations-uae` 10, `evergreen-erp-in-dynamics-365-cloud` 9, `dynamics-365-crm-uae-2` 8, `power-platform-analytics-uae` 4. Only 25 devaicon and 31 techand rows are still alive (needs_contact / needs_edit / recheck / held / drafted); 1 drafted in total, 0 ever sent (app `outreach_sequences` 0 rows).

### 1.1 Health of the 33 targets (live, 2026-12-10)

| Check | devaicon (16) | techand (17) |
|---|---|---|
| HTTP 200 final | 16 | 17 |
| noindex / X-Robots-Tag | none | none |
| canonical = self | 14 (2 redirect first) | 16 (1 redirects first) |
| robots.txt allows | yes (`/api/ /dashboard /login /legacy /insights/preview/` blocked) | yes (`/api/ /admin/ /private/`) |
| in sitemap | 14 of 16 | 16 of 17 (home is not listed; fine) |
| words | 668-4,023 | 1,145-4,379 |

Thinnest targets: devaicon `/insights/autonomous-ai-customer-service` (668 words), techand service pages at ~1,150-1,550 words. Substantive: devaicon `ai-automation-services-pakistan` (4,023), `ai-automation-cost-uae` (3,463, 2 tables, 9 JSON-LD blocks); techand `is-microsoft-dynamics-365-an-erp-system` (4,379), `evergreen-erp...` (3,688, 4 tables), `dynamics-erp-cost-uae`. None contains original data (all "what is / cost drivers / FAQ" explainers).

### 1.2 Stale inventory

`seo_index_pages` still holds http_status 404 for URLs that are live 200 now (techand `dynamics-365-cloud-migration-uae`, `business-central-implementation-uae`, `dynamics-365-crm-uae`, `dynamics-365-project-operations-uae`, several `/insights/*`; 15+ rows) and `http_status 0` for 40 pages; devaicon's pre-restructure `/capabilities/*`, `/industries/*` rows say 404/"excluded". Anything that trusts that table to say "this page is dead" is wrong (live re-fetch of all 70 non-200 rows: 68 are 200 or one-hop 301 to 200; only `techand.ai/insights/dynamics-crm-uae` is a true 404 and has 0 referring URLs).

### 1.3 Targets that redirect or duplicate (defects)

- `devaicon.com/capabilities/open-edx-services` (2 pitches) and `/ai-automation-services-pakistan` (1) 301 to `/services/capabilities-open-edx-services` and `/services/ai-automation-services-pakistan`. The kit should resolve the final URL (the redirecting URL is not in the sitemap).
- `techand.ai/dynamics-365-business-central-uae` (2 pitches) 308 to `/business-central-implementation-uae`, yet it is still listed in techand's sitemap.
- **`/dynamics-365-crm-uae-2` got 8 pitches** (4 comp_new, 2 resource, 1 gap, 1 ai_source; 2 are still `needs_contact`, 2 `needs_edit`) although a stronger twin `/dynamics-365-crm-uae` (2,081 words) and `/insights/dynamics-365-crm-uae` (3,239) exist and are both in the sitemap. This is the "one search, one page" duplicate the 2026-11-23 report already fixed for content; link pitching ignores it. Links earned would split between two near-identical pages.
- Pitches to the homepage: devaicon 29 (of 125 target rows incl. not_fit), techand 23; CR17-E rule limits this but 13 of 56 live (non-refused) rows still point at the home page (devaicon recheck/needs_edit: 4; techand 9).

## 2. Reclamation

- **Real links to inner pages**: `seo_backlinks` devaicon: 545 to `/`, 14 to `/services/ai-development-companies` (all 14 are `spam` link-cartel domains, seo_value 0), 775 empty target, 2 with UTM variants (scamadviser, akii brand-leaderboard). techand: 45 to `https://techand.ai/` (non-www, one 301 hop to www: OK), 5 empty, 1 `www`, 1 bare. GSC import (`seo_link_imports`): 11 devaicon + 6 techand rows, **all with empty `to_url`** (the "Latest links" export has no target column, so imports cannot attribute links to pages either).
- **Moved pages (devaicon, 13 URLs)**: `/capabilities/{application-software-development, consulting-transformation, infrastructure-enterprise-systems, intelligent-systems-data, open-edx-services, open-edx-services/open-edx-development, open-edx-services/open-edx-hosting}`, `/industries/{bfsi, education, hospitality, manufacturing, nonprofit, professional-services, public-sector, retail}`, `/engagement-models`, `/ai-automation-services-pakistan`, `/services/ai-app-development-companies-2`: each 301 one hop to the matching `/services/*` URL (live-tested), no chains, none to the home page. Google's referring-URL counts in `seo_index_pages` for these old URLs are 0-3 (mostly internal). **No link equity is being lost today; the risk is only that nobody can prove it, because the ledger has no target URL for 775 rows.** Suggested action (cheap): keep the 301s permanently; if an external reference to an old URL turns up, ask for the update only when the linking page is editorial.
- **True 404 with history**: techand `/insights/dynamics-crm-uae` (404, 0 referrers); devaicon `/services/capabilities-intelligent-systems-data` was 404 in the stored inventory but is live 200 now. Suggested 301 for the former: `/insights/dynamics-365-crm-uae`.
- **Lost links (14 rows)**: 10 are cartel/scraper sites (ggmap.us.com, filmizleten, theminee, otorented, gameeffect, dapoxetine.cyou, etc.), correctly never to be reclaimed. Worth a human look: `gulfleads.ae/company/devaicon-818275` (directory listing page gone: relist), `anchorurl.cloud`, `akii.com/brands/devaicon.com` (tool leaderboard, link removed), `bebee.com` job page (job board, ignore).
- Alerted by the system? **No.** App `site_tasks` has no `bl:reclaim`, no redirect or `indexing:merge` row; Link Builder has produced 0 `redirect`/`reclaim` outreach rows. The Wayback path found nothing to feed it: CDX for devaicon.com holds one record (the http homepage 301), for aragtibile.com 35 URLs all still present in the sitemap or Blogger label pages; techand CDX unavailable (503).
- Worth flagging as a reclaim-class gap: **the competitors' broken backlinks (`broken` type, 10 per site) are the only "reclaim-like" rows drafted**; there is no "your old URLs that people linked" feed beyond Wayback, and Wayback has nothing for these young sites.

## 3. Linkable assets per site

What exists today (all three): no calculators, no downloadable data, no glossary, no template, no case study with numbers on the site pages checked. Closest: devaicon `ai-automation-cost-uae` (two cost tables), techand `dynamics-erp-cost-uae` (1 table), `evergreen-erp...` (4 tables), `your-current-pdf-invoices-will-be-illegal...` (3 tables), `top-peppol...software-features` (3 tables). The engine's own sources (rank, AI-answer, GSC, DataForSEO market data) are the cheap original data the sites do not publish.

### devaicon.com (AI / software development, Open edX, Pakistan / UAE / GCC)
1. **"AI automation cost in the UAE and Pakistan: 2026 price benchmarks" (a data page with a downloadable CSV and a calculator)**, built from the cost tables already on `/insights/ai-automation-cost-uae` plus real quotes/engagement-model ranges from `/services/engagement-models`. Journalists and "AI cost" bloggers cite a number, not an opinion. Needs the owner's anonymised project ranges (no invented data).
2. **Open edX hosting cost and sizing calculator** (learners x courses x concurrency -> single server vs Kubernetes, monthly range), expanding the one table on `/services/open-edx-hosting`. Open edX community forums, edX/Axim blog readers and Moodle-migration bloggers link to tools like this; the topic has almost no polished calculators.
3. **"State of Open edX deployments in Pakistan and the GCC": a short original survey/report** (10-20 operators, release adoption, hosting choices), with named release-support dates. Publishable to the Open edX discourse, local ed-tech press (Tribune/Dawn tech pages, Gulf ed-tech sites).
4. **"AI governance checklist for UAE enterprises" (downloadable PDF + page)** tied to the existing `governed-vs-autonomous-ai-agents` article and UAE/Saudi data-residency rules; consultants and law-firm blogs link to checklists.
5. **Open edX plugin / theme starter repo** (public GitHub) with documentation: GitHub, Open edX docs and `awesome-openedx` lists give earned links and are on-topic.

### techand.ai (ERP / CRM / MS Dynamics / e-invoicing, UAE)
1. **"UAE e-invoicing readiness checker" (interactive: turnover, ERP, Peppol access point -> go-live date + steps)**, grounded in the 2027 mandate content they already have (`your-current-pdf-invoices...`, `upgrading-your-erp-for-uae-peppol-pint-ae-compliance...`). Accountancy, CFO and ERP-vendor blogs link to deadline tools; the Ministry's own material is not interactive. Source: Ministry of Finance e-invoicing decisions and the Peppol PINT AE spec; the page must cite them.
2. **Dynamics 365 Business Central vs Finance & Supply Chain: UAE total-cost-of-ownership calculator**, built on the tables in `dynamics-erp-cost-uae` (licence list prices, implementation drivers); pricing is the most-linked Dynamics topic. Use Microsoft's published list prices and label implementation ranges as estimates.
3. **UAE VAT / e-invoicing penalty and deadline reference table (kept current)**, extending `the-cost-of-non-compliance-...`: one authoritative table, updated and dated, with a small "last verified" log. Reference pages with a visible update date attract citations from AI answers and blogs.
4. **Dynamics 365 release-wave tracker for UAE users** (wave dates, what changes for VAT/localisation, evergreen impact), growing the `evergreen-erp...` article; Dynamics community blogs and partners link to trackers.
5. **Case studies with numbers** (go-live weeks, cost, users) once the owner confirms a client may be named. The audit sampled no case study page with metrics.

### aragtibile.com (found out: a Blogger affiliate review / how-to blog, "technology and AI website")
Site facts: Blogger (blogspot-style URLs `/2026/10/slug.html`), 38 sitemap URLs (33 posts, 5 pages), home 200 and indexable (post pages send `X-Robots-Tag: all,noodp`), posts 1,300-1,800 words, topics: product reviews (Roomba, AirPods Pro 3, Anker, TP-Link, Owala), digital-product affiliate reviews (PLR courses, funnel tools), generic "how AI is changing everyday life" posts. Homepage source carries an ad/redirect link (`araplhn.org/4/...`, a push/popunder network) injected in the theme: remove it, it is an unvetted outbound link on every page. **`robots.txt` Sitemap line is malformed (`https://https://www.aragtibile.com//atom.xml...`)**: Blogger setting issue; `sitemap.xml` itself works. No author/entity pages, thin About. Link readiness: low. These pages are review/affiliate content with no originality; links to them are unlikely unless it publishes things only it has. Assets that fit: (1) **hands-on tested comparison pages with own photos, measurements and a visible test method** (e.g. real file-transfer speeds for the phone-to-PC guide; battery/charge tests for power banks), (2) **a small "AI tools I actually tested" log with prompts, outputs and dates**, (3) a **"refurbished/renewed phone buyer's checklist"** (printable), (4) a **Wi-Fi 7 router real-world speed table**. Do not outreach before the content is original and disclosed (FTC/affiliate disclosure on posts; `disclaimer.html` exists). Not an engine-tracked site, so none of the app's link features apply until tracking starts.

## 4. alaventra.com (light check)

Live: 126 sitemap URLs (89 `/tutorials/*`, 20 `/platform/*`, 6 `/solutions/*`, pricing, changelog, how-it-works, security, subprocessors...). Home, /platform, /pricing, /changelog, /how-it-works, /tutorials all 200, canonical = self, no robots meta, no X-Robots-Tag, robots.txt allows them (app / admin / share / invite / api blocked, sitemap named). Good link targets: `/tutorials/*` (89 how-to pages) and `/changelog` (13.6k words) are the substantive ones; `/pricing` and `/platform` are sales pages. Alaventra is not an engine site (no ledger rows), so its backlinks are unmeasured. Assets that fit the product: **an open "AI answer visibility benchmark" (aggregate, anonymised data from the product's own AI panel: share of ChatGPT/Gemini/AI-Mode answers naming a brand by industry/market)** and **a "weekly SEO + AEO checklist" template**; both are original data only the product has. Marketing pages are client-rendered (prerender added 2026-11-17 for sites; verify for alaventra.com before pitching).

## 5. Recommendations for the build (fed to the fix plan)

1. Resolve target URLs to their final destination (follow 301/308) and drop sitemap-listed redirecting pages; use the page the site's own "one search, one page" logic names (so `-2` duplicates are never pitched).
2. Fix the ledger's missing `to_url` (DFS `backlinks` rows keep `url_to`?: check `Parse_Backlinks.js`), and add the target page column to the GSC import (or accept no target and mark "unknown").
3. Stop trusting `seo_index_pages.http_status` for "dead" decisions (stale 404/0); re-fetch before acting.
4. Add a feed for "pages that moved with a 301 and had a referring domain" (reclaim), using the ledger target + the index table's `final_url`, and raise a `bl:reclaim` site task; today none is ever raised.
5. Linkable assets: add a "link asset ideas" output per site that proposes from the above list only with the owner's real data; do not auto-generate pages (spam policy).
6. aragtibile: either connect tracking so the engine knows the site, or exclude it from link features; fix the broken robots Sitemap line and the injected ad link first.
