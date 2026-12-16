# Review of C1 and B45 (launch gaps 2026-12-16)

Independent read-only review of two finished branches against base `0bc4c0ae`:

- **C1** (`/Users/abdul.muqadim/lg-c1`, 3 commits, head `16da54fc`): Cloudflare GraphQL pull, server-side snippets, verified-bot label, AI fetches next to AI citations, migration 0030.
- **B45** (`/Users/abdul.muqadim/lg-b45`, 3 commits, head `85ebb7e8`): weekly brand mentions in the light watch, Reddit / Quora threads in AI Growth, directory finder (`v5/data/listings.json` + `_listings.js`).

Each finding was traced end to end in the code; external facts were checked on the vendors' pages (sources below). Nothing was run against production. No High finding: neither branch leaks a secret, breaks tenant isolation or crashes a run on the normal path.

## Summary (most severe first)

| # | Sev | Branch | Finding |
|---|---|---|---|
| C1-1 | Medium | C1 | Counted twice: a site that sends Logpush or the Worker and also connects the token |
| C1-2 | Medium | C1 | Visitors can fake their address in the WordPress and Next.js snippets, so impostors are counted as verified crawlers |
| C1-3 | Medium | C1 | Migration number 0030 is also used by A1's WIP (`0030_launch_gaps_a1.sql`) |
| B-1 | Medium | B45 | The directory finder suggests Tripadvisor / Foursquare / Brownbook to every business, and Shopify / BigCommerce / Woo partner directories to every software firm |
| B-2 | Medium | B45 | City chambers are suggested to every firm in the country (Abu Dhabi + Sharjah for any UAE site, Karachi + Lahore for any PK site) |
| B-3 | Medium | B45 | Wrong rows in `listings.json`: a pay-to-list-only directory marked free, a paid registration marked free, a media site listed as a directory, US-only sites used for other countries |
| C1-4 | Low | C1 | Only the first 50 zones of a token are read |
| C1-5 | Low | C1 | A revoked token keeps being pulled every day, and on the GraphQL path the message can blame a missing permission |
| C1-6 | Low | C1 | "Pull now" runs the whole read inside the HTTP request; a busy zone's first read can exceed Cloudflare's 300 queries / 5 min |
| B-4 | Low | B45 | The "markets" input of the directory finder never matches (always empty) |
| B-5 | Low | B45 | "Asks for a recommendation" is printed for any topic thread whose title has a question mark |
| B-6 | Low | B45 | Community threads are deduplicated on the raw URL |
| B-7 | Low | B45 | A directory row is marked listed / linked by any link from that host |
| B-8 | Low | B45 | Web reads `g.community.length` without a guard (crash if the web ships before the API) |
| B-9 | Low | B45 | Deploy note: `seo_ai_growth.community_json` needs `sync_tables.py` before the first AI Growth run |

Checked and fine (no finding): token sealed with `seal()` and never in a response (`cloudflareSetupOf` drops it, no other reader of `log_sources`), logs carry zone names only; outbound Cloudflare calls go to the constant `api.cloudflare.com` (no customer host, no SSRF); zone ids are hex-validated or come from Cloudflare; connect is `admin` + `requireVerified` and only zones matching the verified domain are accepted; the pull is filtered by `hostIsSite` in the ingest, so other hosts of a shared zone are dropped; the daily claim (`for update skip locked`) keeps two servers apart; migration 0030 is additive (12 nullable / defaulted columns + one FK `on delete set null`); `log_ingests.source` is plain text, so `'cloudflare'` inserts; the Worker uses `CF-Connecting-IP` and `request.cf.verifiedBotCategory` (both set by Cloudflare, not the visitor), sends after the answer and keeps the key server-side; the Next.js middleware and the PHP plugin run server-side, nothing in browser JS; the guide tells the customer to set the Worker route to fail open (the Workers Free limit is 100,000 requests a day, past it a fail-closed route shows error 1027). The GraphQL query matches the documented dataset and filters: `httpRequestsAdaptiveGroups` is on Free / Pro / Business / Enterprise, at least 31 days kept, `requestSource: "eyeball"`, `userAgent_like`, `datetimeHour`, `clientRequestPath`, `clientRequestHTTPHost` are documented, per-plan limits come from the Settings node (the code reads them, it does not hard-code them), and the optional dimensions are only asked for when the zone lists them. Logpush is marked available on every plan in Cloudflare's docs, so the changed "On every Cloudflare plan" copy is supported. B45 engine code: no `URL` constructor, no `defineProperty` / `structuredClone`, hosts parsed by regex, no paid node added (SearXNG only), no posting anywhere, light-run mention queries capped at 3 per site, community at 3 per site, both on the stack's SearXNG at $0; the light watch skips mention pages already known (prospects + the last 6 snapshots' `mentions_found`); the fixed UAE / PK list in `_listings.js` is unchanged (the new rows are appended, and the `air` gate is passed exactly as before); `LB Source Requests` keeps only rows with `re`, so the new rows add no page fetch; listing rows are written with explicit columns. No em dashes or curly quotes in the new customer copy of either branch (`listings.json` included).

## C1

### C1-1 (Medium) Counted twice when two ways in are used

`app/server/src/services/crawlers/cloudflare.ts:255` builds `request_id: cfa:<zone>:<hour>:<group hash>:<i>`; Logpush lines carry `cf:<RayID>` (`parse.ts:279`) and the Worker sends `id:<cf-ray>` (`crawler-snippets.ts`, `request_id: request.headers.get('cf-ray')`). Dedupe is `on conflict (site_id, line_hash)` with `line_hash = sha16(requestId ?? raw)` (`ingest.ts:185`, `ingest.ts:296`), so the same crawler request arriving from two sources has two different hashes and is stored twice.

Scenario: a customer set up Logpush (or the Worker) earlier, then presses "Connect Cloudflare" (the page offers all of them side by side, `CrawlersPage.tsx` action cards; the guides even say "or add the Worker" / "connect with a read-only token instead"). From the next pull on, every Googlebot / GPTBot hit is counted twice in `crawler_daily`, `crawler_page_daily`, the per-bot table, the AI fetches and the citations join. Nothing warns.

Fix: at connect time (and in `pullSite`), if `last_push_at` is within the last 7 days, refuse or ask "Logpush / Worker already sends this site's requests: the token would count them twice"; or skip the pull for hours already covered by push ingests of this site (store the push's first / last time per ingest, which `IngestStats.firstAt/lastAt` already has). At minimum state it in the guide and the connect dialog.

### C1-2 (Medium) Snippets let a visitor fake the address, so impostors become "verified"

- WordPress (`app/shared/src/crawler-snippets.ts`, `WORDPRESS_SNIPPET`): `$forwarded = HTTP_CF_CONNECTING_IP ?? HTTP_X_FORWARDED_FOR`. `CF-Connecting-IP` is trustworthy only when the request really came through Cloudflare. On a WordPress host behind its own nginx / load balancer (REMOTE_ADDR private, no Cloudflare), the visitor's own `CF-Connecting-IP` header passes through untouched and is preferred over the load balancer's `X-Forwarded-For`. Server side, `clientAddress` (`parse.ts:88-97`) sees a private `client_ip`, takes the forwarded value, and the verifier accepts it.
- Next.js (`NEXTJS_SNIPPET`): `client_ip: request.headers.get('x-real-ip')`. Vercel overwrites that header; a self-hosted Next.js (node server, Docker, another host) passes the visitor's own `X-Real-IP` through. A public address there is taken as-is (`parse.ts:91`).

Scenario: a scraper sends `User-Agent: Googlebot/2.1`, `CF-Connecting-IP: 66.249.66.1` (or `X-Real-IP: 66.249.66.1`). It is stored as verified Googlebot, kept out of "impostors" and counted in the page / AI tables. The snippet comment ("so a visitor cannot pass a forged one") and `LOG_ANALYTICS.md` claim the opposite.

Fix: WordPress: send `HTTP_CF_CONNECTING_IP` in its own field (`cf_connecting_ip`) and let the server use it only when `REMOTE_ADDR` is a Cloudflare address (it already has `isCloudflareIp`); keep `X-Forwarded-For` as the forwarded chain. Next.js: send `x-real-ip` only when `process.env.VERCEL` is set, otherwise send no address (the line then shows as unchecked, which is honest).

### C1-3 (Medium) Migration 0030 collides with A1

C1 adds `app/server/drizzle/0030_c1_cloudflare_crawlers.sql`, journal `idx 30`, `meta/0030_snapshot.json`. The A1 worktree (`/Users/abdul.muqadim/lg-a1`) has an untracked `app/server/drizzle/0030_launch_gaps_a1.sql`. Whichever merges second gets a journal conflict and a snapshot whose `prevId` points at the wrong parent; resolving it by hand without regenerating can make drizzle skip or mis-order one of the two migrations at server start.

Fix: merge C1 first (or A1), then regenerate the other branch's migration on top (`npm run db:generate` in `server/` after the merge), so the second one becomes 0031 with a correct snapshot chain.

### C1-4 (Low) Only the first 50 zones are read

`cloudflare.ts:121` `listZones`: `GET /zones?per_page=50`, no pagination. A token that sees more than 50 zones (an agency or account-wide token) whose zone for this website is not on page 1 gets "This token cannot see the zone of this website" (`connectCloudflare`), a false message.

Fix: ask `GET /zones?name=<apex>` (and for a subdomain site, each parent name), or page through `result_info.total_pages`.

### C1-5 (Low) A revoked token is pulled forever; the message may be wrong

`pullDue` (`cloudflare.ts:509-520`) keeps every row with `cf_token is not null`; a deleted or expired token fails every day and only `cf_error` changes; no alert, no "reconnect" state, no stop. On the GraphQL path (`datasetLimits` is the first call of a pull), a non-401/403 answer with an authentication message goes through `classifyGqlError`, whose third regex (`authentication|not authorized|permission`) returns kind `scope`, so the customer reads "the token needs the Analytics Read permission" instead of "the token was deleted or expired".

Fix: check `extensions.code` / "authentication" first and map it to `auth`; after N consecutive `auth` failures stop pulling and raise a Needs-you item or a site task ("Connect Cloudflare again").

### C1-6 (Low) "Pull now" runs inside the request; first backfill can hit the rate limit

`routes/crawlers.ts` `POST .../cloudflare/pull` awaits `pullNow` -> `pullSite`, which reads up to 7 days in 24-hour chunks and splits a full page down to one hour (`readWindow`, `cloudflare.ts:282-305`): up to about 47 queries a day, 7 days, each with a 30 s timeout. On a busy zone the request outlives the proxy / browser timeout (the user sees a failure while the pull goes on and succeeds), and a single backfill can pass Cloudflare's 300 GraphQL queries per 5 minutes per user, especially when several sites share one Cloudflare user. The error path is safe (the pull stops at `through` and resumes the next day), so this is UX and slowness, not data loss.

Fix: have the route start the pull in the background and return 202 with the current setup (the page already polls the setup), and pace queries (for example at most 100 per pull, carrying on in the next sweep).

## B45

### B-1 (Medium) Irrelevant directories for every business

`_listings.js` `directoryListings`: an entry with `countries: ['*']` and `categories: ['*']` passes both filters for every site (`where = 1`, `anyCat`), and the global software entries pass for any `software_it` match. Simulated with the branch's own scoring and data:

- UAE software site (techand.ai-like): Abu Dhabi chamber, Zawya, Sharjah chamber, Gartner Peer Insights, Kompass, **Shopify Experts**, **BigCommerce partners**, SourceForge, TechBehemoths, **WooCommerce marketplace**, FinancesOnline, Slashdot, SoftwareSuggest, **Tripadvisor**.
- Pakistan software site (devaicon-like): PSEB, KCCI, LCCI, then the same global list ending in Tripadvisor.
- UAE site with no category match: the three UAE rows plus Tripadvisor, Foursquare, Brownbook.

Tripadvisor only takes hotels, restaurants, attractions (its own row's `why` says so); the Shopify / BigCommerce / Woo partner directories need a partner account and are for e-commerce agencies or extension vendors, not an ERP or AI consultancy. `DIR_CATS.software_it` matches "erp", "crm", "ai", "automation", so almost every B2B tech site gets them. These rows land on both production clients' listings checklists as "to check and claim" on the next Link Builder run.

Fix: give Tripadvisor / OpenTable / TheFork `categories: ['hospitality']` (no `'*'`); drop `'*' x '*'` entries or require a category hit for them; put the Shopify / BigCommerce / Woo partner rows under `ecommerce` only (or behind the existing `integ` test on the site's own pages, like the marketplace rows in the fixed list).

### B-2 (Medium) City chambers for every firm in the country

`listings.json` rows `dir_abudhabi_chamber`, `dir_sharjah_chamber` (AE), `dir_kcci`, `dir_lcci` (PK), `dir_riyadh_chamber` (SA) have the whole country in `countries`; `directoryListings` has no city / emirate input. A Dubai firm is told to join the Abu Dhabi and Sharjah chambers, a Karachi firm the Lahore chamber. Membership of these chambers follows the trade licence's emirate / city, so the advice is wrong for most clients, and the row says "Join the chamber" with no eligibility line.

Fix: add a `cities` / `region` field and match it against the business profile's `city` / `region` (already in `p.profile`), or leave city chambers out of the country-wide pick; at least add "only for businesses licensed in <city>" to `why`.

### B-3 (Medium) Wrong rows in the data file

The data note says "Pay-to-list-only directories are left out". Spot check of 18 entries (fetched 2026-12-16; 7 sites answered 403 or empty and could not be judged: techbehemoths, cylex.us.com, brownbook, yellosa, businesslist.co.ke, saudiyellowpages; their rows are unverified, not wrong):

- `dir_businesslist_ng` (`free: "free"`): the site sells listing plans only, "Basic at 36,000 NGN (one-time), Premium at 120,000 NGN (annual), Lifetime at 180,000 NGN", no free option shown. Pay-to-list, labelled free, so the row prints "Free listing." `dir_businesslist_ke` is the same network (403 here) and needs the same check.
- `dir_pseb` (`free: "free"`, host `pseb.org.pk`, url `techdestination.com`): PSEB company registration has a fee (Rs 5,000 startups / Rs 10,000 established firms per several secondary sources; the portal itself gives no price). It also gets `why` + "Free listing." Use `membership` (or a new `fee`) and keep host and url on one site (the ledger match in `LB_Assemble.js:444` uses `l.host`, the check link uses `url`).
- `dir_bestinsingapore`: bestinsingapore.com is a media / review site (articles, "Work with Us" by e-mail), not a directory with a listing process; "Check and claim" does not apply.
- `dir_cylex` (`cylex.us.com`) and `dir_hotfrog` (`hotfrog.com`) are the US sites, used for GB, DE, FR, NL, AU, ZA, SG...; Hotfrog's own page links separate country sites. A UK business is sent to the US directory.
- `dir_sourceforge`: the page sells placement ("Your exact position is determined by the price of your plan"); a free basic listing is plausible but not stated. `dir_financesonline`, `dir_zawya`, `dir_edarabia`: real, but no free self-listing could be confirmed (Zawya shows no company-profile submission at all). Mark `link`/`free` as unconfirmed or drop until checked.
- Fine on the check: softwaresuggest (free vendor registration), wordofmouth.com.au (free), telefoonboek.nl ("Gratis vermelding"), startlocal.com.au (a real directory), hotfrog (a real directory).

Fix: remove or relabel the rows above, and add a build assertion that every `free: "free"` row has a `checked.how` of `fetched` with a source line for the free claim.

### B-4 (Low) The "markets" input never matches

`LB_Plan.js:171` builds `markets_iso` from `s.settings.markets` by comparing `String(m).toLowerCase()` with a country name or ISO code. Those values are stored as `CC-lang` (`Monitor_Row_Admin.js:16` `mkt()` always writes e.g. `SA-en`; the app schema requires `SA-en`), so `"sa-en"` never equals `"sa"` and `markets_iso` is always `[]`. The `where = 2` branch of `directoryListings` is dead in production (harmless, but the commit says the finder uses the markets).

Fix: take the part before `-` (`String(m).split('-')[0]`) before the lookup.

### B-5 (Low) "Asks for a recommendation" on any question

`Community_Threads.js` `ASKS` ends in `|\?` and includes `which`, `reviews?`, `vs`. A topic thread titled "What is e-invoicing in the UAE?" or "Is Peppol mandatory?" is kept and shown with "asks for a recommendation" and the "Join the conversation" action. The label overstates what the thread is.

Fix: drop the bare `\?` (or require a recommendation word with it), or word the reason "a question on <topic>".

### B-6 (Low) Thread dedupe on the raw URL

`Community_Threads.js`: `url = x.url.replace(/#.*$/, '')`, kept / known by that exact string. The same Reddit thread can come back as `www.reddit.com/.../comments/<id>/<slug>/`, without the slug, with `old.` or with a query string; each form is a new thread, `is_new: true`, and two rows for one thread.

Fix: key Reddit threads on `comments/<id>` and Quora on the path without query, lower-cased.

### B-7 (Low) A directory row is "listed" by any link from that host

`LB_Assemble.js:444`: for a row with neither `list` nor `re` the ledger test is `true` for any live link whose `ref_domain` is the host. The new rows have neither, and several hosts are large platforms (shopify.com, woocommerce.com, gartner.com, zillow.com, yelp.com). A link from any page there (an app listing, a blog post) marks the directory "listed / linked" and drops the to-do.

Fix: give the new rows a profile-path pattern (`re`), or treat a host-only match as "a link from this site" rather than "listed".

### B-8 (Low) Web assumes `community` exists

`app/web/src/pages/site/_components/ai-growth.tsx`: `{g.community.length > 0 && ...}`. `AiGrowth.community` is new; an API without B45 returns no field, so if the web (Vercel, on merge to main) goes live before the API, the AI visibility page throws on `undefined.length`. C1 handles the same case with optional fields ("absent on older servers").

Fix: `g.community?.length` and make the field optional in `AiGrowth`, or deploy the API first.

### B-9 (Low, deploy note) New Data Table column

`ladder_common.py` adds `community_json` to `seo_ai_growth`. "Ensure" nodes never add a column to an existing table, so `sync_tables.py` (run by `apply_env.py` / `deploy_engine.py`) must run before the first AI Growth run on production, or the growth row save fails on the unknown column. Put it in the deploy checklist.

## Sources

- Cloudflare GraphQL limits: https://developers.cloudflare.com/analytics/graphql-api/limits/ (dataset on every plan, 31 days, 300 queries / 5 min, per-zone limits from the Settings node)
- Cloudflare AI Crawl Control GraphQL: https://developers.cloudflare.com/ai-crawl-control/reference/graphql-api/ (dataset, filters on all plans)
- Workers limits: https://developers.cloudflare.com/workers/platform/limits/ (100,000 requests a day, error 1027, fail open / closed)
- Logpush availability: https://developers.cloudflare.com/logs/logpush/
- Directory checks: businesslist.com.ng, techdestination.com, bestinsingapore.com, hotfrog.com, sourceforge.net/software/vendors/, softwaresuggest.com, financesonline.com, zawya.com, edarabia.com, wordofmouth.com.au, telefoonboek.nl, startlocal.com.au (all fetched 2026-12-16); PSEB fee: waystax.com/pseb-registration/, digitalpakistan.pk (secondary sources, no official schedule found)
