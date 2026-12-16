# Rank protection and recovery (2026-12-15 / 16): DEPLOYED 2026-12-16 (every site off)

Owner ask (2026-12-15), after the techand.ai "ms 365 erp was #1, now not in top 50" report (`docs/rank-loss-2026-12-14/README.md`):
the best rank protection in the market. A ladder that ranked and then fell must not run again by itself; tell the client, ask before
changing anything, offer to "maintain" the ladder. Full R&D, survey, plan, review, survey again, then the full build.

Branch **`feature/rank-protect`** (worktree `../alaventra-rankprotect`). Private evidence (production snapshots, reviews, logs):
`~/seo-agent-secrets/rank-protect-2026-12-15/` (STATE.md is the minute-by-minute log).

## 1. What was built

Read `DESIGN.md` (the why), `CONTRACTS.md` (the exact rules, G1-G7 and C1-C12), `RND_2026-12-14.md` (the market research).

**For every site, no switch (CONTRACTS C1): the measurement fix.**
- Every live Google reading asks DataForSEO to resolve poisoned results (`resolve_poisoned_results`, `resolve_goto_urls`), and each
  stored row says how it was read (`seo_rank_history.read_method`, kit `v5/code/_read_method.js`).
- Readings taken in different ways are never compared: the first clean reading of a search says "not compared with earlier ones",
  never "dropped". This matters on **2026-12-21**, when DataForSEO turns that resolution on for everyone (see section 4).
- Rank Tracker and Site Tracker reports no longer call one unconfirmed reading a fall.

**Behind a switch (`seo_rank_protect` per site: off / shadow / on; only platform admins; kill switch `seo_cache rp:kill`, fails closed).**
- Clean readings bought through the DataForSEO queue (about a third of a live read), collected for up to 20 minutes; anything late is
  fetched free on the next run, never bought twice (`_rp_tracker.js`).
- Search Console figures by country per search, free (Site Tracker), with an honest "too few searches to confirm" below the thin line.
- One state per search (holding, slipping, fell, back, thin, settling, update freeze), kit `v5/code/_rank_state.js` (RST), table
  `seo_keyword_state`; the app's copy is generated from the kit (`rank_state_app.py`).
- A fall is confirmed only when two clean readings agree 3+ days apart, or one clean reading plus Search Console agrees.
  Thresholds calibrated on production data (R5): thin under 4 impressions in 14 days or under 3 days with impressions in 28;
  strong at 10+; moderate needs a 2-place margin; agreement within 12 places.
- Diagnosis stops at the first certain cause (D-codes: our measurement, page gone or changed, another of your pages, Google update,
  a competitor gained, and others).
- **Owner rule (G4): nothing that ranked is rewritten, re-run or re-planned without the client's yes.** The Content Cadence holds
  every pick on a page that earned a search (engine `Cadence_Plan.js` and app `cadence.ts` together, one shared fixture).
- On a confirmed fall the client gets one decision with priced choices (wait, refresh, restore the version that ranked, stop),
  at most three decisions and one e-mail per site a week.
- **"Look after this ladder"** (per ladder, off by default): a planned refresh announced 48 hours ahead with "Skip it", caps, paused
  after two misses, never during a Google update or a settle period, never over a client's own edit.
- The page is saved before any change we make, and the saved copy can be downloaded (migration 0030 `page_versions`).
- Did it work: measured against the site's untouched pages ("back up", "partly", "not back yet", "can't tell yet").

## 2. Checks

- Reviews: engine (0 High / 4 Medium / 5 Low), app (0 / 9 / 11), SEO with replays on production data (6 High / 10 / 6), then a
  verification pass (40 fixed, 7 partly, 4 not fixed, 0 new High). Three fix rounds closed everything that review found.
- **Paid end-to-end (phase 8)**, throwaway n8n with a production snapshot, real DataForSEO and Search Console (read only), no
  production write, no mail, no webhook: DataForSEO **$0.2174** measured. "ms 365 erp" read #8 on the right page from a clean reading
  and was never reported as a drop; shadow changed nothing a client sees; a late result was fetched free on the next run; the kill
  switch stopped every read and change and kept existing holds. Two Medium defects found there (empty addresses on legacy live reads,
  held pages in Coming up) were fixed afterwards.
- Replays of the final rules on production history: "ms 365 erp" no drop; real falls read as slipping after 10-15 places; a slow slide
  is caught; a steady #8 stays holding.
- Main workflow `SEO_Agent_v4.json` is byte-identical to main (G1). Workflows changed: Rank Tracker, Site Tracker, Content Cadence,
  Site Admin, Admin API.
- Test counts on the final head: see section 6.

## 3. Deploy (owner's go-ahead first; engine and API together)

1. Merge `origin/main` into the branch, rebuild (`python3 build_v4.py`, exit 0), full harness and app suites.
2. Backup (production Postgres), then node-diff production against `origin/main` (rule: never overwrite another session's deploy).
3. API: migrations **0030** (page_versions, rank_fall_notices) and **0031** (rank_refreshes) run at server start.
4. Engine: `deploy/gcp/deploy_engine.py --apply` (its `sync_tables` adds `seo_rank_history.read_method`, `seo_rank_readings.top20_json`
   / `aio`, and the new tables `seo_rank_protect`, `seo_rank_readings`, `seo_keyword_state`, `seo_rank_decisions`).
5. Web through the PR to main (Vercel).
6. Every site starts **off** (today's behaviour plus the measurement fix). Then shadow on techand.ai and devaicon.com for about four
   weekly cycles, compare, then on.

## 4. Before Monday 2026-12-21

DataForSEO starts resolving poisoned results by default on 2026-12-21. Without this branch, that Monday's weekly reads become correct
overnight and every report shows large false climbs (techand from "not found" to around #6-#28). The read-method stamp in this branch
stops readings taken in different ways from being compared (rows without a stamp from that date on count as clean). It protects the
21 December run **only if deployed before it**.

## 5. Owner decisions

- Deploy before 2026-12-21 (section 4).
- Name: "Look after this ladder" (built) or "Maintain".
- Whether a cap of 0 refreshes a month is offered; the pricing row and changelog version number are placeholders.
- Shadow mode sends no ops alert; the run callback's cost excludes rank-protection money (it is on its own ledger row).
- Found, not part of this work: Page Watch keeps no body fingerprint; the Site Tracker re-buys one live check every run.
- Client notes for techand "ms 365 erp" (the drop was our measurement); production data defects from R5 (an empty location code,
  an unread rung, a duplicate Search Console row, a Pakistan URL mismatch).

## 6. Deploy record (2026-12-16, owner: "make sure all our things move to prod now")

- Before: production n8n == origin/main b44feb69 (pre-launch audit 42f8bde5 + launch gaps, deployed by the launch-gaps session; node
  diff 0). feature/rank-protect merged origin/main (82528c3e): rank protection's migrations regenerated as `0033_rank_protect`
  after main's 0030-0032; changelog 4.31 (rank protection) / 4.30 (confirmed drops) / 4.29 (launch gaps); the off / shadow parity
  fingerprint regenerated from b44feb69 (the merged build matches it byte for byte).
- Checks on 46c6dac9: harness 23468 passed / 5 failed, all five already failing on main (S24 x2, S111 R90 x3); RPT 665 / 0; tsc
  clean; shared 2576 / 2576; server 2838 passed (mailHostGuard failed under load, 4 / 4 alone); web 722 / 722. GitHub CI: app and
  Postgres suites pass; the engine job has the same 18 failures as main's own CI on b44feb69.
- Backup `gs://alaventra-prod-backups/pg/2026-12-16/{app,n8n}-2026-12-16T152555Z.dump`.
- API: VM repo detached at 46c6dac9, `up -d --build app`, health ok, 34 migrations (page_versions, rank_fall_notices,
  rank_refreshes created). Rollback image `alaventra-app:rollback-b44feb69`.
- Engine: `deploy_engine.py --no-build --apply`: sync_tables added `seo_rank_history.read_method`; 14 updated (5 changed in content:
  Rank Tracker, Site Tracker, Content Cadence, Site Admin, Admin API; 9 differ only in n8n-assigned ids), 30 published. After:
  production == build, node diff 0. The new Data Tables (seo_rank_protect, seo_rank_readings, seo_keyword_state,
  seo_rank_decisions) are created by their Ensure nodes on first use.
- Web: PR #91 merged (main ce29476b), Vercel live (changelog 4.31 and Look after this ladder in the served bundle).
- Every site is OFF: today's behaviour plus the measurement fix (resolve_poisoned_results + read_method), which protects the
  2026-12-21 weekly run. Next (owner): switch techand.ai and devaicon.com to shadow (admin panel / Site Admin `rank_protect`), watch
  four weekly cycles, then on. Section 5 still lists the owner decisions.
