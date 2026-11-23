# Steps on your website (site tasks)

2026-10-28. Asked for by the owner after the techand.ai review: "where in the platform, during the pipeline, have we told the client to do
this, let them mark it done, then check whether it is done and set it as done or not?" The answer was: nowhere as one flow.

## 1. Survey (what existed on 2026-10-28)

Steps the client must do **on their own website** (outside the app), and what the app did with each:

| Step | Where it was asked | Checked? | Saved? | In Pipeline "Needs you"? |
|---|---|---|---|---|
| IndexNow key file | Recommendations `ai:indexnow`; a callout on the AI visibility page | "Check the file" on the AI page only (`POST …/ai/indexnow/check`) | **No**: the answer was returned and forgotten; the step stayed open until the engine's next weekly AI Growth run fetched the file itself | **No** |
| Let AI search crawlers read the site (robots.txt) | AI visibility page, crawler access panel (`AccessPanel`) | Weekly, by the engine only | n/a | **No** (and no recommendation) |
| Redirect a broken page that other sites link to | Recommendations `bl:reclaim:<url>` | Monthly, by the backlink report only | n/a | **No** |
| Publish a written page | Needs you `publish` | Yes: "I published it" runs the live publish check | Yes (content log) | Yes |
| Search Console / GA4 access | Needs you `connection:*`, Verification & Google | Yes ("Check now") | Yes | Yes |

So the first three were the gap: the client was told in one place (or not at all), could not say "done", and was never told it was done
until a weekly or monthly engine run happened to read it again. On production (techand.ai) the IndexNow file was still missing on
2026-10-28 (`https://www.techand.ai/<key>.txt` answered 404) and nothing in the Pipeline said so.

## 2. Design

One model for every step on the client's own website: **a site task**.

- **Kinds** (v1): `indexnow` (the key file), `ai_crawlers` (robots.txt blocks an AI answer crawler: ChatGPT search, Perplexity, Claude
  search, Googlebot, Bingbot …; training crawlers stay the owner's choice and are never a task), `redirect:<url>` (a broken page other
  sites link to, from the latest backlink report).
- **Each task has one check** the app runs itself, on the client's own host only (https, public addresses, size cap, the existing SSRF
  guard):
  - `indexnow`: the key file answers 200 and contains only the key.
  - `ai_crawlers`: robots.txt read with **the engine's own matcher** (`_ai_access_kit.js` ported to `shared/src/robots.ts`, same cases
    tested on both sides): every answer crawler the engine found blocked may read `/` and the key pages it was blocked from. No robots.txt
    (404) = allowed; a 5xx robots.txt = not done (crawlers treat it as "do not crawl").
  - `redirect`: the old address answers a **permanent** redirect (301 / 308) to a page on the site that answers 200, or answers 200 itself
    (the page is back). A temporary 302 / 307 is "almost": it says so and stays to do.
- **Done or to do is decided by the newest observation**: the engine's weekly / monthly reading, or the app's own check (the client's
  "I've done it, check now", or the daily background check). A step that was done and is found missing again is **reopened** and shown
  as such ("Done on 28 Oct; the check on 4 Nov found it missing again").
- **Stored** in a new app table `site_tasks` (one row per website × task key: the values, the last check, when it was last done, a skip).
  Nothing else is written; no existing row changes. A website with no stored row still shows its tasks (derived at read time from the
  engine's data), so every production website gets the feature the moment it is deployed.
- **Daily background check** (`SITE_TASK_JOBS`, default on): every 6 hours, each website's tasks whose last check is older than 24 hours
  are checked again, so a client on autopilot who never clicks anything still sees "Done" once they make the change, and a removed file
  is reopened within a day instead of a week.
- **Skip**: a member can skip a task ("Not for us", e.g. a redirect they do not want); it leaves the to-do list, stays visible as skipped,
  and can be restored. Every check, skip and restore by a person is written to the company's audit log.

### `index_merge` (2026-11-05, production evidence on devaicon.com)

One step, key `indexing:merge`: the old pages whose improved version the client confirmed at ANOTHER address (the publish check warned
"planned as an update of A, but you sent B" and they confirmed). Built from the content log (`existing_page_url` = A, `published_url` = B,
status published; `indexMergePairs`, newest per A, at most 10), never from the engine. Done (`indexMergeVerdict`, our own fetch) when A
answers a permanent redirect (301 / 308) ending on B and B opens, or when A opens and B is gone (404 / 410) or redirects permanently back to
A; a 302 / 307 is "almost". A redirect of A that only moves to another form of the same page (www, trailing slash) is followed first. Guide
`index-merge-improved`; recommendation `ix:merge`. The Indexing page shows each A as "Improved version published at another address"
(`improveStateOf` = 'moved', the engine's IX.improveState), never "Improve this page".

### Rules added by the review (2026-10-28, before the first deploy)

- **Redirects read only full backlink reports.** The weekly light watch does not look for broken pages, so its silence would have marked
  every redirect step done each Monday and reopened it a day later. A page that falls below the five shown is still broken, not fixed.
- **Our own fetch of a redirect beats the backlink index**, which lags by weeks: an index "still broken" decides only when it is more than
  a week newer than our last reading.
- **A click that gets no answer records nothing** (503 "try again in a minute"); only the daily check's two-miss rule may reopen a step.
- **The safe fetcher reads hosts the way Node does**: an address with a user name or password, or an IP literal, is refused before any
  request (a regex read `good.com` in `https://good.com:x@10.0.0.5/`). This also hardens the existing ownership and IndexNow checks.
- **The robots.txt matcher has no backtracking regex** (a client's `/*a*a*a*b` must not stall the server); 4,000 random cases answer as
  the engine's regex does. The engine's own kit still uses the regex: a follow-up for the engine.
- One check is cut at 45 s, a daily tick never overlaps the previous one, websites are read longest-ago first, paused websites are not
  checked, reading the steps writes nothing unless a value changed, and the readings come from three small reads (the latest AI growth
  run, the newest AI visibility run with crawler access, the latest full backlink report), not the whole dashboard.

## 3. Where the client sees it

- **Pipeline → Needs you**: every task still to do (reopened ones marked Important); the button scrolls to the task.
- **Pipeline → "Steps on your website"** (new panel): every task, to do ones highlighted, done ones ticked with when and how they were
  confirmed, skipped ones muted; per task the values to copy, "Show me how" (the existing guide), "I've done it, check now", Skip / Restore.
- **Recommendations**: `ai:indexnow` and `bl:reclaim` disappear once their task is done; open ones carry the same check button; a new
  `ai:crawlers` recommendation for a blocked answer crawler.
- **AI visibility page**: the IndexNow callout uses the same task (its check is saved now).
- Viewers see the state; members and above check and skip.

## 4. Safety for production data

- One additive migration (`0024_site_tasks`): a new table only, foreign keys `ON DELETE CASCADE` to the company and the website. No
  backfill, no change to any existing table or engine table, no engine (n8n) change.
- The old `POST …/ai/indexnow/check` keeps its answer shape (old browser tabs keep working) and now also saves the result.
- Fetches go only to the website's own host (and `www.`), https, through `lib/netGuard`; 10 s timeout, 64 KB cap; one website at a time
  in the background job, at most 60 tasks per tick.
- `SITE_TASK_JOBS=false` stops the background check without a deploy of code.

## 5. Out of scope (v1), noted

Listings on directories (bot walls make a reliable check impossible; the Link Builder's own weekly checklist stays the source), outreach
e-mails (their proof is the link, found by the backlink monitor), audit fix-pack items (robots.txt / llms.txt / schema / redirects of the
audit: the next audit re-checks them; a later version can turn each into a task with the same machinery), e-mail notices when a task
flips.

## 6. Kind `indexing` (Index coverage, 2026-10-29)

Added with the Index coverage feature (`n8n/seo-agent/docs/indexing-2026-10-29/DESIGN.md` §6.2, `shared/src/indexing.ts`). One step per cause
only the client can fix, key `indexing:<cause>` (noindex, robots.txt block, server error, login / 403, not found, empty page, a copy listed in
the sitemap, a redirecting address in the sitemap, a page missing from the sitemap), listing up to 25 of its pages (most impressions first)
and how many there are. Every rule above holds:

- **Newest reading decides.** The engine's reading (`by: 'index'`, "Daily index check on ...") is the newest time its daily index run read
  any listed page with that cause; a run after the step was stored that lists none of its pages any more reads it as done.
- **Our own check** opens at most 10 of the listed pages on the website's own host through the safe fetcher (its opt-in header return reads
  `X-Robots-Tag`; no existing caller changed), reads the sitemap once (robots.txt `Sitemap:` lines, else `/sitemap.xml`, an index followed
  for 5 children) and robots.txt for a block with the shared matcher. Done only when every page it opened is fixed.
- **Unreachable never records**: one listed page with no answer is "the website did not answer" (503 on a click, nothing stored daily).
- 45 s cap (pages four at a time, the sitemap in parallel), one website at a time, paused websites skipped, two misses an hour apart reopen,
  skip / restore audited, a guide per cause (`index-*` in `shared/src/guides.ts`).
- **One page, one ask**: a broken page that is already a `redirect:` step (from the backlink report) is left out of the `not_found` list.
- **Budget**: see fix wave 1 below (a third of each tick is reserved for indexing steps).
- The fall-through that read any unknown key or kind as a redirect is gone: `siteTaskKindOfKey`, `siteTaskPayload`, `present`, `doneDetail`
  and `runSiteTaskCheck` are exhaustive switches (a kind added without its check does not compile; a stored row of an unknown kind reads
  nothing and records nothing).

### Fix wave 1 (2026-10-29, `n8n/seo-agent/docs/indexing-2026-10-29/FIX_CONTRACT.md`), binding for this kind

- **The exact positive signal per cause** (FIX_CONTRACT decision 3): noindex = a 200 HTML page with no noindex in the header or the page;
  server error / login = 200; not found = 200, or a 301 / 308 to a page of the same website that answers 200; canonical = the page names
  itself, or a COMPLETE sitemap read no longer lists it; robots = a real robots.txt (a text file, or a 404) that allows the pages. Anything
  else from our side (a 401 / 403 / 429 / 503 wall, a challenge page, a redirect to another website, a robots.txt that is a web page) is
  **"could not tell"**: nothing recorded daily, 409 `site_unsure` on a click.
- **A sitemap's silence counts only from a complete read** (every listed sitemap an XML list, read in full, children followed up to 12, none
  on another host, none compressed); otherwise "not listed" is "could not tell". One download per website per check round.
- **Google's reading is dated by Google's inspection**, never by the engine's weekly re-fetch, so a step our check found fixed is not
  reopened by a stale reading. Pages the engine's own fetch saw fixed after Google's reading (`fix_seen_at`) make a step **done, waiting for
  Google**, never reopened by the older reading.
- **No conclusion from a capped read**: each cause is read on its own (200 rows, sorted by impressions); a capped cause never reads as done.
- **One page, one ask**: a cause whose pages are all `redirect:` steps has no indexing step at all (never a "done").
- **`indexing:sitemap`**: Search Console lists no sitemap, or reports errors (`seo_index_runs.sitemaps_json`); only the daily index check can
  tick it off (Search Console's list is Google's), so its "check now" answers 409 `engine_reads_it` and the daily check records nothing.
- **Done says what we checked** (per cause), never "Google can now read and choose these pages".
- **Budget**: a third of each tick's checks is reserved for indexing steps; the other kinds take the rest.
- **Rollback**: before reverting the API, delete or skip the `site_tasks` rows with `kind = 'indexing'` (an older build reads them as
  redirect steps).

### Fix wave 2 (2026-10-29, `n8n/seo-agent/docs/indexing-2026-10-29/REVIEW_2.md`)

- **`fix_seen_at` set = fixed on your site, waiting for Google**, whatever the order of `inspect_at` and `fix_seen_at` (the rule shared with
  the engine; only the engine sets and clears it). The app never reopens a step from such rows, and a done step says only what the reading
  shows ("The daily index check lists no page with this problem left to fix on your website"), never "Google's newest reading lists none".
- **A cause's read takes only its `site_fix` and `wait` rows** (sorted by impressions, 200 each); pages of that cause left out on purpose can
  no longer fill the read, and a cause whose read hit the cap is an incomplete reading, never a done.
- **The engine's reading is kept on the row** (`last_check` with `by: 'index'`), so a late, failed or missing index read leaves an
  engine-only step (`indexing:sitemap`, a step done by the engine) in its last known state; `last_check_at` still schedules the own check.
- **The own check closes a step only when it opened every listed page**; with more than 10 it says "the first 10 of N are fixed", records
  nothing daily and answers 409 `site_partial` on a click; the engine's reading decides the rest.
- **Sitemap read**: complete only when robots.txt was read as rules or is not there (404 / 410); a guessed /sitemap.xml that answers a web
  page is no sitemap (not a partial read); a robots.txt or sitemap that ended on another host is not trusted.
- **X-Robots-Tag**: `max-snippet:-1, noindex` and the like are directives for every crawler; `otherbot: noindex` alone is not a noindex.
  Relative and protocol-relative canonicals are resolved against the page address.

### Fix wave 3 (2026-10-30, `n8n/seo-agent/docs/indexing-2026-10-29/REVIEW_3.md`)

- **Google still sees it after the client's fix** (engine `fix_failed_at`: Google crawled after a fix we saw and still reads the cause, so
  the row is `site_fix` again): the step's payload carries `googleStillSees` (how many of its pages), the step is to do (warning) and says
  in plain words that the website may show Google something different from what a browser sees, with the cause's guide (its new
  "Our check finds it fixed, but Google still sees the problem" answer: URL Inspection, Test live URL). While it holds no reading that calls
  the step done decides it (our own check, or an older engine reading kept on the row): the own check that finds it fixed records nothing
  daily and answers 409 `google_still_sees` on a click; one that still finds the problem is recorded as usual. Only Google's next reading
  (the engine clears `fix_failed_at`) closes it. A `fix_seen_at` newer than `fix_failed_at` is a later fix, waiting for Google again.
- An empty canonical (`href=""`) is no canonical, never resolved to an address.

## 7. Kind `index_links`, key `indexing:links` (Index coverage wave 2, 2026-10-30)

`n8n/seo-agent/docs/indexing-2026-10-29/DESIGN_WAVE2.md` §3.2. The pages Google has not found that no other page of the website links to
(the engine's `links` rows), as ONE step listing up to 10 pairs: the page to link to and the page of the website to add the link on (the
engine's first suggestion: indexed, on topic, never a policy or utility page). Pages the website already links to are the engine's `wait`:
they are never in this step and get no suggestion (devaicon.com was told to add links that were already there). Every rule above holds:

- **Our own check decides.** "I've done it, check now" and the daily check open each page to add the link on (own host, the safe fetcher,
  https, at most 10, four at a time, inside the 45 s cap) and look for an `<a href>` to the target (resolved against the page, host without
  `www.`, no fragment; a query counts only when the target has one; comments skipped). Done when every pair has its link; otherwise "3 of 5
  links found" with the missing ones, recorded like any miss (two misses an hour apart reopen a done step).
- **Unreachable never records**: a page that does not answer is 503 on a click and nothing daily; a firewall, a challenge page or a page that
  went to another website is "could not tell" (409 `site_unsure`, nothing recorded).
- **The engine's reading only closes**: the engine reads the home page and parent pages, so it cannot see a link added on an article. Its
  reading closes the step when its complete list (made after the step was stored) holds no page that needs a link; a capped or missing read
  keeps the step as it is. A pair listed after the last own check makes the engine's reading "not checked yet" (to do, never "needed again").
- **The pairs stay as listed**: a stored pair keeps its page to add the link on while its target still needs a link; a target the engine no
  longer lists leaves the step; new targets join while the step is to do (or reopen it as "not checked yet").
- **Tick fairness**: `index_links` shares the indexing third of each daily tick with `indexing` (`INDEX_TASK_KINDS`).
- **Exhaustive switches**: `present`, `doneDetail`, `siteTaskPayload`, `siteTaskKindOfKey` and `runSiteTaskCheck` name the kind; the guide is
  `index-add-internal-links`; Needs-you `task:indexing:links` and the recommendation `ix:links` open it.
- **Rollback**: an API from before wave 2 reads a row of this kind as an unknown kind (it reads and records nothing).

Also in wave 2: `indexing:canonical_elsewhere` lists pages with a title of their own whose canonical names another page (not in the sitemap,
or the engine's note "This page tells Google it is a copy of"; payload `ownTitle`); for those the own check counts only a canonical tag that
names the page itself (their absence from the sitemap is never the fix). `indexing:sitemap` is not listed for a missing sitemap when the client switched on sitemap submission and Google
reports Full access for us (Alaventra submits it then).

## 8. Key `indexing:sitemap_dates` (Index coverage wave 3, 2026-11-12)

`n8n/seo-agent/docs/indexing-2026-10-29/DESIGN_WAVE3.md` §3.3. A site-level step of kind `indexing` (like `indexing:sitemap`) for a sitemap
whose pages carry no usable `<lastmod>` dates. Google uses the dates only when they are accurate, so the step asks for the date each page's
main content last changed, never the build time.

- **Raised by the engine's reading**: the newest run that read the website sent `sitemaps_json.dates` = `{ urls, with_lastmod, distinct }`
  and the engine's rule says no usable dates (at least 5 addresses and under half dated, or 10 or more sharing one day).
- **Our own check**: "I've done it, check now" and the daily check read the sitemap tree (`sitemapOf`, the same read and 30-minute cache as the
  other sitemap steps; each address counted once with its first non-empty date). Done when at least 90% of the addresses carry a date and
  (fewer than 10 addresses, or more than one distinct day); otherwise a miss with the counts in words (two misses an hour apart reopen a done
  step).
- **Unreachable never records**: no sitemap could be read is 503 on a click and nothing daily; a tree read only in part whose part looks done
  is 409 `site_unsure` (nothing recorded; the engine decides); a part that still lacks dates is a miss.
- **The engine's next reading decides when newer**: a newer run with usable dates closes it, a newer run without reopens it.
- Guide `index-sitemap-dates`; Needs-you `task:indexing:sitemap_dates` and the recommendation `ix:site_fix:sitemap_dates` open it. Severity
  info (it never keeps Google out of a page).

## 7. Two pages for one search (CR23, 2026-11-23, techand.ai and devaicon.com)

The `indexing:merge` step no longer depends on the content log's `existing_page_url` alone. `searchDuplicatesOf`
(`shared/src/search-duplicates.ts`) reads the content log, the ladder rows and the page inventory (`seo_pages`, read by `site_id`) and
returns every pair of live addresses of one search, each with its kind and the search: two of our published pages of one search (the
market's own country words dropped: "crm service provider" = "crm service provider in uae" for a UAE site; cities stay), an improvement
published at another address (content log, the ladder's `improves_url` / `moved_from`, "your page X already answers this search" on a row
that went live elsewhere, a planned slug that is a live page), the ladder's `consolidate_json`, and "-2" / "-copy" copies of those pages.

- **Direction (D12)**: never a redirect of a page Google shows, or of a live ladder page, into a copy or a page with no impressions; such a
  pair is turned round ("put the improved text on the page, then redirect the copy"). Between two of our pages the page kept is never a
  copy, then the one Google shows, then the ladder's page, then more impressions, then the older. A copy goes to the page it copies.
- **Never**: the home page, an address the inventory reads as a redirect or gone, the live page of a ladder row of another search.
- **Closing**: `indexMergeVerdict` as before, a 301 either way; a copy may also end on the page it copies (`also`).
- **A done step** that now lists a new old address is open again for it ("needed again", checked at once); pairs our check found done
  stay in the step, so the Content page keeps its "Moved" line.
- **Where it shows**: Needs you and Recommendations (the step's title, e.g. "Four of your pages answer "crm service provider""), the ladder
  climb panel and the Content page card (`TwoPagesNote`: the lines about that page, the guide `two-pages-one-search`, the check button).
- `indexImprovementsOf` drops an improvement published at a copy of the page it improves (Index coverage never says the live page moved
  into its copy).
