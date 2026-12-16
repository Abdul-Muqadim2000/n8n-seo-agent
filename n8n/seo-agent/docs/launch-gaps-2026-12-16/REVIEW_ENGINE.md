# Independent review: E1, B3, B1 (launch gaps 2026-12-16)

Reviewer: independent session, read-only. Branch `launch/gaps-2026-12-16`; each package diffed against its merge's first parent:
E1 = `40ba998b` (Merge lg/e1), B3 = `1683f659` (Merge lg/b3), B1 = `9559d24c` (Merge lg/b1). Line numbers are on the branch head.
Every finding below was traced end to end in the sources and, where a kit could be run, executed on the generated node code
(`harness/code_v4/Comp_Links.js`) in `node:22-bookworm-slim`. Nothing was deployed or changed.

No High finding. Three Medium, five Low.

## Findings

### M1 (Medium) B3: social-bookmark sites pass every junk gate and reach the alert lines, the table and "Make a pitch"
- Where: `n8n/seo-agent/v5/code/_comp_links.js:78-92` (`CPL.junk`), `:18` (`SPAM_MAX = 30`), `:133-135` (alerts).
- Evidence: the live probe (LIVE_CHECKS.md section 1) returned socialbookmarkssite.com (spam 20) and video-bookmark.com (spam 25) for
  carmatec.com. Ran `CPL.junk`, `CPL.method` and `CPL.build` from the generated Comp Links code on rows shaped like the probe's: both
  hosts give `junk: ""`, both are kept as rows, and with a light-week read both become alert lines
  ("carmatec.com got a new link from socialbookmarkssite.com (resource page)"). Method is "resource" when the page shows 30+ outbound
  links (a bookmark story page usually does), "other" with few. None of the other gates catches them either: `OK.badHost` and
  `LK.junkLink` both answer `""` for both hosts. The spam filter cannot: 20 and 25 are under 30. The app adds no filter
  (`app/shared/src/competitor-links.ts` `competitorLinksOf`, `compLinksSnapshotOf`), so the rows show on the Backlinks page under
  "Resource page" with the hint "Ask to be added where you fit", the alert reaches the Alerts page and the e-mailed report, and
  "Make a pitch" (`competitor-links.tsx:194`, type `comp_new`, which is also in `AUTO_SEND_TYPES`) sends a self-submitted link-dump site to
  the Link Builder.
- Failure scenario: a client on a light week reads "your competitor got a new link from video-bookmark.com (resource page)", presses Make a
  pitch, and the product steers them toward the kind of self-placed link Google's spam policy names.
- Fix: put one named rule in the link kit, used by `CPL.junk`, `LK.junkLink` and `OK.badHost` (so the ledger and the Link Builder agree):
  hosts whose label contains `bookmark`, `bookmarking`, `linkdir`, `submit(url|link|site)`, `addurl`, `pligg`, `social-?news`, and paths
  like `/story\d+`, `/bookmarks?/\d+`, `/story\.php\?title=`, `/user/[^/]+/bookmarks`. Lowering `SPAM_MAX` alone does not work (20 would
  still pass a cap of 25, and real directories sit in the 10-20 band); if a spam cap is wanted, apply a stricter one to the alert lines
  only (for example alert only below 15) after checking it against the probe's 10 rows. Add both probe hosts to the B3 harness fixture.

### M2 (Medium) B3: the week of the monthly full run has no new-link watch, so about one week in four is never alerted
- Where: `_comp_links.js:33-39` (`requests`: a full run sends only `comp_links`, no `comp_watch`), `:27-28` (`monthlyBody` orders by
  `domain_from_rank` over ALL live links, no `first_seen` filter), `:114` (`isNew` needs `first_seen > p.since` and no stored row);
  `BL_Plan.js:35` (`since` = the last check, so the next light week starts at the full run).
- Failure scenario: competitor X gets a new link from a rank-180 site three days before the monthly run. The full run reads X's strongest
  100 linking sites of all time; the new site is not among them, so it is never read; the next light week asks for `first_seen > (full
  run date)`, so it is never read again. No alert line, no row. The harness asserts the opposite intent ("full run: no weekly watch
  request (the monthly list carries the new ones)"), but the monthly list is sorted by rank, not by date. The existing full-run
  `comp_new` request (`BL_Requests.js:33`, `first_seen > since_full`, dofollow, 30 rows) does fetch new competitor links, but its answer is
  not passed to `CPL.build`.
- Fix: also send `comp_watch` on full runs (`requests`: return both lists when `p.mode === 'full'` and `p.since` is set; +$0.073 a month
  per site at most), or feed the `comp_new` answers into Comp Links' `reads` as `comp_watch` (no extra cost, but dofollow only and a
  different window). Update the B3-1 harness assertion.

### M3 (Medium) B1: the approve-time re-check and the engine disagree on what "dead" is, so some broken-link pitches can never be approved, and automatic mode re-reads them every 10 minutes for ever
- Where: `app/server/src/services/deadLinkCheck.ts:79-89` (`readDeadLink`: dead only on 404 / 410 / ENOTFOUND / ENODATA; 5xx, 401 / 403 /
  429, TLS errors and timeouts are `unsure`), `services/linkBuilder.ts:458` and `:484-498` (`unsure` throws 409 and leaves the row
  `drafted`), `services/outreachJobs.ts:293-319` with `index.ts:91` (automatic approval every 10 minutes, the same row picked again).
- Engine side: type `broken` comes from DataForSEO's `is_broken` filter (`LB_DFS_Requests.js:9`: any 4xx / 5xx answer of the competitor's
  page), and the dead-link angle counts an expired certificate as dead (`LB_Assemble.js:168`, `certificate has expired`). The app turns
  an expired certificate into `it could not be reached (CERT_HAS_EXPIRED)` = `unsure`, and a persistent 500 or a Cloudflare 403 into
  `unsure` as well.
- Failure scenarios: (a) a pitch whose dead page sits behind a bot wall or keeps answering 500 says "approve it again later" on every
  click, for ever; (b) with the site in automatic mode the pitch stays first in the sorted list and each tick reads the dead page and,
  after a confirmed dead page, their page (up to 6 hops each, 10 s idle timeout per hop) again, 144 times a day per pitch, against a third
  party's site, while holding the single `approving` flag that serialises automatic approval for every site.
- Fix: count `CERT_HAS_EXPIRED` / `ERR_TLS_CERT_ALTNAME_INVALID` / `DEPTH_ZERO_SELF_SIGNED_CERT` as dead, as the engine does; write the
  `unsure` reading to the row (`checks_json.approve_check = { code: 'dead_link_unconfirmed', at, why }`) and have `autoApproveTick` skip a
  pitch whose last unconfirmed check is under 24 hours old; after N unconfirmed checks over several days, set the pitch aside (or mark it
  `recheck`) with the reason, so a person sees why it never goes out.

### L1 (Low) B1: no total time limit on a read; a slow page can hold an approval, and the automatic-approval loop, for a long time
- Where: `app/server/src/lib/safeFetch.ts:53` (`timeout` is Node's socket idle timeout, reset by every chunk), `deadLinkCheck.ts:50`
  (no `signal` passed), up to 2 MB per page read and 6 hops.
- Failure scenario: their page trickles a few bytes every few seconds (a slow or hostile server; prospect pages are third-party pages):
  the read never idles 10 s, so the approve request hangs, and in automatic mode `approving` stays true and no site gets an automatic
  approval until it ends.
- Fix: pass `signal: AbortSignal.timeout(20_000)` per read in `readFollowing` (and a total budget across hops); keep the idle timeout.

### L2 (Low) B1: an older upload stored as `csv` is never replaced, and the new monthly reminder for it can never be cleared
- Where: `app/server/src/routes/sites.ts:547-550` (delete by `site_id` + the new per-tool `source`), `app/shared/src/link-import.ts:69`
  (`importGroup('csv')` is its own group), `:447-457` (`staleImports`), `services/recommendations.ts:816-820`.
- Failure scenario: a company uploaded an Ahrefs file before 2026-12-16 (stored as `csv`). It uploads a fresh Ahrefs export now (stored
  as `ahrefs`); the `csv` rows stay, keep feeding Link Merge (its newest `csv` upload is still "latest" for that source), and after 30
  days the recommendation "Upload a fresh export from Backlink file ... it replaces the old file" appears and never goes away, because
  no upload of a named tool ever touches the `csv` slot.
- Fix: on an upload of a named tool, also delete `csv` rows imported before the B1 release date (or let the client remove one slot from
  the Backlinks page), and leave a pre-B1 `csv` slot out of `staleImports` once a named-tool slot is newer.

### L3 (Low) E1: `KIW.homeRead` refuses a short real homepage that mentions "captcha" or "access denied"
- Where: `n8n/seo-agent/v5/code/_ki_io.js:65-71` (`WALL` includes bare `captcha` and `access denied`; refused when such a word is in the
  first 3,000 characters of a page under 3,000 characters). The rule now applies to the plain GET too (`KI_Comp_Result.js`, via
  `homeRead`), not only to the reader's answer.
- Failure scenario: a small competitor homepage with a contact form whose visible text includes "This site is protected by reCAPTCHA" and
  under 3,000 characters of text: before E1 it was read; now the plain read is refused, the page reader reads the same words and is
  refused too, and the business is placed by its results-page titles only (one wasted reader call).
- Fix: match challenge pages by their markers (titles "Just a moment", "Attention Required", "Access denied" as the page title or first
  line, `cf-chl`, `challenge-platform`, "verify you are human") instead of the bare word `captcha` anywhere in the text.

### L4 (Low) E1: a chosen competitor SEEN this run still loses its stored profile when this run did not buy one
- Where: `KI_Comp_Result.js:133` (`profile_json: status === 'chosen' ? profile(d) : null`) vs the E1 fix at `:145-147` (kept rows keep the
  stored profile when `profile(d)` is null). `profile(d)` is null when the purchase failed or was held by `profile_cap`
  (`KI_Comp_Profile_Requests.js:13`) and the `rk:` cache entry is no longer fresh; `KIW.shape` writes `null`, so the upsert clears the
  stored `profile_json`.
- Failure scenario: DataForSEO fails the ranked-keywords call for one chosen competitor in a run that sees it on a results page: its
  Competitors card loses the profile it had until the next successful run. E1 fixed the same loss only for competitors not seen.
- Fix: the same rule on both paths: `profile_json: status === 'chosen' ? (profile(d) || (st && st.profile_json) || null) : null`.

### L5 (Low) B3: the table has no retention, and the app reads at most 3,000 rows unsorted
- Where: `ladder_common.py` `COMP_LINKS_COLS` (upsert by site + competitor + linking site, nothing ever removes a row except the site
  purge), `app/server/src/services/data.ts:2111` (`siteRows(..., { max: 3000 })`, no `sortBy`).
- Failure scenario: each month adds new keys (top-100 changes, up to 30 weekly new sites, rows of competitors the client later drops);
  after roughly a year a site passes 3,000 rows and the read returns the oldest 3,000, so the newest weekly finds (the ones the page marks
  "new") are the ones cut. The Backlink Monitor also loads the whole table for every site each run (`Load Competitor Links`, `returnAll`).
- Fix: `sortBy: 'read_at:desc'` on the app read; in the engine, delete rows not read for 90 days (or for a competitor no longer tracked)
  in the same run that saves.

## Answers to the six questions

1. Social-bookmark rows: they get through. Not dropped by `CPL.junk` (spam 20 / 25 < 30; no host, path or platform rule names them), nor by
   `LK.junkLink` or `OK.badHost`; they become table rows and, when among the 5 strongest new ones, weekly alert lines, and "Make a pitch"
   offers them. Filter with a named link-dump rule in the link kit, shared by `CPL.junk`, `LK.junkLink` and `OK.badHost` (M1); a lower
   `SPAM_MAX` alone is not enough.
2. B3 cost: counted once. Comp Links adds no money. The comp requests go through `BL Requests` -> `Run BL Requests` (in-200 gate, each
   task counted once by id in `__dfs_cost_usd`), Parse Backlinks sums every BL request into the site's `cost_usd`
   (`Parse_Backlinks.js:53-54`), and the settle reads only `MEASURED = 'Parse Backlinks'`. The retry gate does not re-send a quiet week:
   an empty backlinks answer still carries `result[0]` (`_dfs_retry.js:55`). Not a ledger double count, but note that a full run pays for
   overlapping data twice (the existing `comp_new`, 30 new dofollow links per competitor, and B3's `comp_links`, 100 strongest); see M2
   for reusing `comp_new`.
3. E1 settle order: no double settle with different amounts. The alert chain reaches `DFS Balance End (KI)` only after a refusal whose
   webhook was posted; its nodes sit at y = 3300, below `Comp Profile Requests` (y = 660), and there is no Merge on the competitors path
   before `KI Report`, so in n8n's v1 order the main path settles first. The second pass is a no-op: `Settle Run Ledger (KI)` updates only
   where `status = reserved` (the first pass set `done`), and `Callback Ledger (KI)` returns nothing for a settle-only arrival, so no
   second callback. Side effect only: the alert-retry tail after the settle runs twice (same as the Backlink Monitor and AI Visibility,
   which have used this wiring since W07-A). The reader estimate (`extra_est_usd`, at most 8 x $0.001) joins `estimated_usd` and the
   basis only, never `dfs_usd` or the callback's money.
4. B1:
   - `ensureColumns`: two uploads racing both see a missing column and both POST it; the loser gets a 409 (handled) or another error, in
     which case that one upload saves its rows without `dr` / `rel` and says so (`detailsSaved: false`). Any n8n failure returns null and
     the rows are still saved without the two fields. The import stays correct in every case.
   - `safeFetch`: no SSRF regression. Credentials in the URL are now refused for every caller; plain http only with `allowHttp`, which
     only `deadLinkCheck.ts` passes (the SSO path is unchanged); IP literals are still checked and DNS answers are checked at connect time
     (rebinding covered); `SSO_ALLOW_PRIVATE_HOSTS` is forced off when `NODE_ENV=production` (`config.ts:271`). Truncation resolves once
     and ignores the later destroy error.
   - Dead-link re-check: redirects are followed by hand and every hop goes back through `guardedFetch`, so a prospect page (or its
     redirect) cannot make the server reach a private, loopback, link-local or metadata address, nor a non-http scheme. It can make the
     server connect to any public host on any port; restricting to ports 80 / 443 would be cheap hardening. The real risks are M3 and L1.
5. Purge: yes. `SITE_PURGE` lists `(COMP_LINKS_TABLE, _PD)` (domain), the generated Site Admin workflow carries `seo_competitor_links`,
   and the app's `ENGINE_SITE_PURGE` (generated) has it with the `domain` key; every row the engine writes carries `domain`.
6. Fields: no mismatch found. `CompetitorLinkRow` equals `COMP_LINKS_COLS` (names and types; `dofollow` and `links_to_us` boolean,
   `rank` / `page_rank` / `spam_score` / `shared_n` number), and `Comp Link Rows` writes exactly those columns. The snapshot block
   `values_json.comp_links` carries every field `compLinksSnapshotOf` reads (`alerts[].competitor / ref_domain / source_url / method / rank
   / rel / first_seen / text`, `summary.competitors / read / new_count`). B1: the engine reads `dr` / `rel` from `seo_link_imports`, which
   the app writes when the columns exist and `ladder_common.py` declares for `sync_tables.py`. E1: `profile_json.home_read_at` /
   `home_via` and the new summary counts are additive; nothing in the app requires them.

## Checked, no finding
- E1 reader alignment: Reader Plan and Comp Result index homepages the same way (`url` and `domain` are always set together by Comp Home
  Requests); the wrapped reader is fed from output 0 of `Any Comp Home Reader?`, as `reader_fallback.wrap` asserts; only hosts this run
  asked (public, same host) are sent to the reader.
- E1 ledger: adding `Comp Home Reader Plan` to the measured list does not change a measured figure (its items carry no `cost_usd`), and a
  run where no paid call ran still settles $0.
- B3 alignment and error paths: Comp Links pairs `BL Requests` with `Run BL Requests` the same way Parse Backlinks does; a failed read is
  reported per competitor, never as zero rows; Save Competitor Links continues on error; a free-sources-only run sends no competitor
  request and writes no `comp_links` block.
- B1 dead-link page check: the app's link match is a superset of the engine's (scheme-less, case-insensitive, slash and `&amp;` forms),
  and both read the raw HTML, so a pitch the engine found on the page is not set aside by a stricter app match.

## Fixes (fixer session, branch `lg/fx-eng`, 2026-12-16)

Every finding was read at its cited place first; all eight held and are fixed. Live data: the coordinator's DataForSEO answers to the exact
B3 bodies (complyance.io monthly, cleartax.com watch, fetched 2026-12-16) are a harness fixture, trimmed (`harness/fixtures_b3_live.json.gz`).

- **M1** one named rule in the link kit, `LK.linkDump(host, url, text)` (`v5/code/_link_kit.js` ~185-208): social-bookmark / link-submission
  host names (bare "bookmark" is not enough: bookmark.com, bookmarkcontent.com stay), Pligg story paths (`/story123/`, `/story.php?title=`,
  per-user bookmark lists), planted or link-selling slugs and anchors (mass-backlinking, black-seo, seo-linkk, buy-backlinks,
  link-building-services, backlink packages: about 15 hacked sites in the live answer carried
  "telegram-seo-linkk-mass-backlinking-black-seo-4-N" at spam 0-25), and test copies of a site (certtest.bart.gov). Used by the three gates:
  `CPL.junk` (`_comp_links.js:101`), `LK.junkLink` (`_link_kit.js:379`), `OK.badHost` (`_outreach_kit.js:160`, host only). Also, from the
  live answer: `LK.jobPage` (`_link_kit.js:214`; job words in the host with an employer / job path, or a hiring / internship path with a job
  title) in all three gates, as "a job listing", not as spam (bossjob.my, jobspipe.dev, prupro.com, jobs.weekday.works, fintechjobsuae.com,
  jobassist.com, remoteok.com); a search-results page in `CPL.junk` (askai.glarity.app/search/...); the competitor's own brand on another
  address (`_comp_links.js:84` `sameBrand`: the same name of 6+ letters, or a shorter / longer form only for a header / footer link:
  cleartax.in, clear.in for cleartax.com; clear.ae vs clear.com is NOT merged). Kept, pinned: mof.gov.ae, peppolstatus.com, nazm.ae,
  compareinvoicing.ae, uae-asp.ae, businesstoday.com.my, mabbaz.com, elitemindz.co, g2.com, github.com, vatupdate.com, fastlanecareer.com.
  Pinned by harness **B3-7** (`scenarios_b3_complinks.js`). Cost: the rule is inlined into the main workflow's 17 link-kit copies, +40 KB
  (15,305,669 bytes, 194 KB under the 15.5 MB guard); the R3-P3 size ratchet moved by 45 KB with a comment (`scenarios_r3_p3.js`).
- **M2** the full run sends the weekly watch too (`_comp_links.js:39`, at most 3 x $0.024 + rows a month); a site read by both calls is one
  row (`_comp_links.js:126`: the monthly list first, one set per competitor), alerted once; `monthCost` and the Backlink Monitor note say
  ~$0.45 a month at most. Pinned by B3-1 (full run carries 3 watches, new ceilings) and B3-7 (one row, one alert).
- **M3** `deadLinkCheck.ts:28` a broken certificate (CERT_HAS_EXPIRED, ERR_TLS_CERT_ALTNAME_INVALID, DEPTH_ZERO_SELF_SIGNED_CERT, "certificate
  has expired") is dead, as for the engine; `linkBuilder.ts` ~480-540 records every unconfirmed check on the row (`checks_json.approve_check`:
  code, at, first_at, n, why), `unconfirmedRecently` makes `autoApproveTick` (`outreachJobs.ts:313`) skip it for 24 h, and after 4 checks over
  3+ days the pitch is set aside with "the dead link could not be confirmed as still dead: N checks over D days, the last one: ...". Pinned by
  `app/server/test/brokenApproveB1.test.ts` (TLS dead; record, 24 h skip, set aside only after several checks over days).
- **L1** `safeFetch.ts` `totalTimeoutMs` (whole-read limit that destroys the request and the answer); `deadLinkCheck.ts` passes 20 s a read
  and 30 s for all hops of one address. Pinned by `app/server/test/safeFetchTotal.test.ts` (a page trickling a byte every 100 ms is cut at
  the limit) and a brokenApproveB1 case (every hop carries a limit).
- **L2** `app/shared/src/link-import.ts:75` `LEGACY_CSV_BEFORE` + `isNamedToolSource`: a named tool's upload also deletes `csv` rows stored
  before the per-tool slots (`routes/sites.ts:554`), and `staleImports` (`link-import.ts:461`) never reminds about a `csv` slot older than a
  named tool's newest upload. Pinned by `link-import.test.ts` (staleImports cases) and `linkImportB1.test.ts` (legacy csv removed, a later
  generic file kept).
- **L3** `_ki_io.js:67-68` the wall words are challenge signatures only (Cloudflare markers, "solve / complete the captcha", "requiring
  captcha", "verify you are human"; "Access denied" only as the page's first words). Pinned by harness **LGFX-E1** (a short homepage with
  "protected by reCAPTCHA" is read; Access denied, Cloudflare, "solve the captcha" and the g2.com reader answer still refused).
- **L4** `KI_Comp_Result.js:133` a chosen competitor seen this run keeps its stored profile when this run bought none (same rule as a kept
  row). Pinned by LGFX-E1 (source assertion on the generated node; the replay fixture has no path where a seen chosen row gets no profile).
- **L5** app read newest first (`data.ts:2111`, `sortBy: 'read_at:desc'`); engine node `Prune Competitor Links` after the save
  (`build_monitors.py:820`, rows not read for 90 days, one delete for all sites, never fails the run). Pinned by B3-6 and R3P3-5 wiring.
