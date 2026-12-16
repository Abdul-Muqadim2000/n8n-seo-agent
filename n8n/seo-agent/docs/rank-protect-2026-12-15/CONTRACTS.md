# Rank protection: contracts (draft 2, 2026-12-15)

Companion to DESIGN.md. Draft 2 absorbs the SEO review (V1: 24 findings), the architecture review (V2: 26 findings + simpler designs
S1-S7) and the second code survey (S2: anchors). Private evidence: `~/seo-agent-secrets/rank-protect-2026-12-15/` (R1-R5, V1, V2, S2;
read V2 and S2 for file:line anchors). Only the orchestrator changes this file. "RP" = rank protection. Values marked (R5) are set from
the production data set / paid probes and are constants in one CONFIG block of the kit.

## Ground rules (from the reviews; every package keeps them)
- G1. **The main workflow `SEO_Agent_v4.json` does not change** (build asserts it is byte-identical to the base build). So: no new column
  in `seo_monitors`, `seo_ladder_settings`, `seo_content_log`; no new ladder settings status; no new page-run brief field.
- G2. **Off = today, byte for byte**, except the measurement fixes of C1 that apply to every site. Shadow writes only RP tables: no alert
  row, no callback field, no report line, no client-visible change (harness proves the shadow Site Tracker callback equals the off one).
- G3. **One writer per table.** Engine-only: `seo_rank_readings`, `seo_keyword_state`. App-only: `seo_rank_decisions`. `seo_rank_protect`:
  Site Admin action (engine) and the app admin route, both through the same Site Admin action.
- G4. **Nothing that ranked is rewritten without the client's yes** (owner rule), at every autopilot level. The only standing yes is
  "Look after this ladder" (C7), off by default.
- G5. Kill (`seo_cache rp:kill`) = no paid RP reads, no new cards, no Look-after action; holds stay (fail safe); a choice the client
  already made is honoured. Unreadable kill row = killed (copy `KI_Gate.js:13-15`, NOT `AIRF.killed`).
- G6. Lints: gate_lint (every Code node reading `Load Ladders` calls `FITR.rungs(` / `fitStored(`; ratchet may not grow), state_lint (no
  terminal state from an unread reading), lineage_lint (every figure carries its basis), retry_lint (paid multi-item: no node retry;
  ledger on the main path), purge registry (every new site table in SITE_PURGE + regenerated `engine-purge.generated.ts`), url_lint, size.
- G7. Client text: no em dashes, curly quotes, "..." or stock AI phrases; no causal claims ("likely", "around the same time"); we never
  claim we can restore what we did not store.

## Two steps
**Step 1 (build now, ships with every site off):** C1 measurement fixes, C2 switch, C3 clean readings, C4 Search Console figures, C5 kit
and states, C6 tables, C8 cadence hold, C9 decisions (leave / refresh / plan again / stop / snooze / remind), C10 app surfaces, C11 page
snapshot before any refresh we run, C7 Look after (refresh only, strict limits), marketing + tutorials backlog row.
**Step 2 (after 2-4 shadow weeks):** small fix (internal links site task `rank_links`), restore choice (from C11 snapshots), verdict
against a pooled control, AI Overview code D-AIO, D6 intent / D8 links / D3-client diagnosis, annotations on charts, value-weighted card
order. Step 1 keeps these as `unknown` / absent, never guessed.

## C1. Fixes for every site (no switch)
1. `Tracker_Plan.js`: skip rungs whose status is in the four untracked statuses `set_aside | stopped | merged | archived` (one list, same
   as `UNTRACKED_RUNG_STATUSES`, `Site_Plan.js:94`, `Tracker_Report.js:188`); the skip is a list `retired_pages` carried on the check items
   (items pair with Parse Positions by index; never an item), included in the `nothing_to_do` return. Refuse a rung without a usable
   `location_code` the way watch keywords already do (`:194-199`): listed in `no_market_pages`, report line, one ops alert per ladder
   (key `rank-nomarket|<ladder_id>`, read open alerts before saving so it is not re-armed).
2. `Tracker_Report.js`: emit `confirmed_drops` next to `drops`: a desktop search whose last two readings on different days are both worse
   than the fall line (C5.5) of the reading before them, excluding `move_kind` `with_page` / `within_noise` and unread / poisoned rows.
   Tracker_Report emits no write action (improve_top, fix_top_page, fix_rung, refill, write_*) for a search whose RP state (C6.2,
   loaded when the site is RP on) is watch / slipping / lost / recovering / parked.
3. App, one helper `app/shared/src/rank-move.ts`: `confirmedDropOf(rows)` = two readings rule + "the whole results page changed"
   (top-10 overlap of the two stored snapshots < 50%, same rule as `RS.churn`, with a parity fixture) is never a drop; a single not-found
   reading reads "Not found in this week's check (one reading)". Used by `rankBoardOf` (`tracked-keywords.ts:187`), `rank:drop`
   (`recommendations.ts:855-858`), ladder `headChange` (`ladders.ts:715`) and timeline drops (`:789-792`), web `positions.tsx:55 moveOf`.
   Callback consumers: `rank.changed` (`integrations.ts:210-217`) and summaries (`summaries.ts:87`) use `confirmed_drops` when present,
   else `own_drops`. API.md + changelog line: `rank.changed` now fires on confirmed moves.
   **Round 3 (fix-kit2, 2026-12-16, REVIEW_VERIFY M-1 / L-1 / L-2).** Engine (`_rp_tracker.js` dropOf / confirmedDrops) and app
   (`rank-move.ts` confirmedDropOf) take the same inputs, pinned by `harness/rank_drop_cases.json` (engine RPT-14, app
   `rank-drop.parity.test.ts`): (a) Search Console's figure comes from the same rows: `seo_query_history` filtered by the website's
   `domain`, the newest 4000 rows by `period_end` (`RPT.DROP.g_rows_per_site` = `DROP_RULE.googleRowsPerSite`; the Rank Tracker's
   `Query Scope (Tracker)` -> `Load Query History (Tracker)` reads once per website of the run); (b) the figure is judged AS OF the
   latest reading (`asOf` / `googleAsOf`): only rows already written when that reading was taken (`checked_at`, else `period_end`), the
   newest period among them. **One-week lag, documented:** the Rank Tracker runs Monday 08:00, the Site Tracker (which writes the week's
   query rows) Monday 09:00, so on a Monday the tracker's newest row is the previous week's; judging as of the reading makes the app give
   the same answer later in the week instead of a newer figure; (c) readings taken before the page was first published
   (`before_publish`: the engine marks them from the earliest content-log `published_at` for the search, the app from the page's first
   publish date) never form a baseline on either side; (d) the "whole page changed" check looks back over the same readings on both sides
   (the app's look-back is 8 counted readings, which covers the engine's baseline window); (e) a fall right after the read-method switch
   (`RM.SWITCH_DATE`) with no Search Console figure and too few same-method readings is `few_since_switch` ("Not enough checks since we
   changed how we read Google's results"), never "within normal movement".
4. Won text (`shared/src/ladders.ts` ladderStatus): "checked every 4 weeks" (engine `won_every_days` 28). Won ladder whose head is not
   in the top 3 in the last two readings: note "Not in the top 3 in the last two checks" (display only).
5. `se_domain`: not in step 1 unless R5 proves it helps; if adopted, it joins the `_serp_cache.js` key and a `data_break` mark is recorded.

## C2. Switch: table `seo_rank_protect` (RANK_PROTECT_COLS, new, SITE_PURGE)
- Row `key = site_id|_site`: site_id, domain, ladder_id '', mode (''|off|shadow|on), read_cap (number, default 40), updated_at,
  updated_by. Row `key = site_id|<ladder_id>`: look_after (bool), look_after_cap (number, refreshes a month, default 1), look_after_since,
  look_after_by, updated_at, updated_by.
- Written only by the Site Admin workflow action `rank_protect` (`Admin_Action.js` literal block like KI :126-144, whitelist :19; Site
  Admin section of `build_site_tracker.py`), which the app calls. App: `PATCH /api/orgs/:orgId/sites/:siteId/rank/mode` (platform admin
  only, audited; copy `routes/ki.ts:195-207` + `kiData.ts:517 setKiMode`), constant `RANK_PROTECT_OPEN_TO_CLIENTS = false`
  (`shared/src/rank-protect.ts`). Look after: `PATCH /api/orgs/:orgId/sites/:siteId/ladders/:ladderId/look-after` (owner/admin, RP on).
- Readers: Rank Tracker, Site Tracker, Cadence (each a `Load Rank Protect` node, filtered by site where possible) and the app.
- Kit helpers (`_rank_state.js`): `RST.mode(row)`, `RST.killed(killRows)` (fail closed), `RST.mayPay(mode, killed)` = shadow|on and not
  killed (shadow pays on purpose, unlike AIR: the readings are the shadow's point), `RST.clientVisible(mode)` = on.

## C3. Clean readings (Rank Tracker, RP shadow/on)
1. After the existing chain (the weekly live reading is unchanged), a fenced sub-chain: `RP Read Plan` -> `Any RP Reads?` -> `RP Read
   Tasks` (DataForSEO `serp/google/organic/task_post`, priority 1 = normal, one task per item, `dfs_gate.splice(..., retry_empty=False)`,
   no node retry) -> rounds n = 1..5 `RP Wait (n)` 60 s / `RP Get (n)` (fixed `/task_get/` URL, free, retry allowed, `in200_baseline` entries)
   / `RP Check (n)` / `RP Pending? (n)` (copy `build_ki.py:271-302` and `KIW.collectRound`; do not inline `_ki_io.js`) -> `RP Read Parse`
   -> `Save RP Readings`. The rank tracker ledger's measured list gains `RP Read Tasks Answers`; the reservation adds `read_cap x price`
   for RP sites; the run row names the paid answers.
2. Who is read: for each RP site, the live rungs (published / rung 4 / page_exists) of its ladders and its watch keywords, ordered by
   previous state `earned` first, then best recent position; at most `read_cap`; desktop only; one per search per 6 days.
3. Request: keyword, location_code, language_code, depth (R5, default 50), `resolve_poisoned_results` (R5, default true), no AI Overview
   in step 1, tag `rp:<site_id>`. Never through `_serp_cache.js`, never written to it.
4. Row (READINGS_COLS, table `seo_rank_readings`, new, SITE_PURGE): key (site_id|kw|location_code|YYYY-MM-DD), site_id, domain,
   ladder_id, keyword, location_code, checked_at, site_position (best of ours, 0 = not found in `n` results), site_url, target_url,
   target_position, own_json (every own URL with its position), n (organic results read), clean (bool, C5.4), top10_json (domain + kind
   per result), src ('queue'), failed ('' or reason). A task not ready after round 5: a row with `failed: not_ready` and no position
   (never a reading).
5. `seo_rank_history` is untouched by RP (no confirm rows there: every existing reader stays as it is).

## C4. Search Console figures (Site Tracker, RP shadow/on, free)
1. New request kinds in `GSC_Requests.js`, built only for RP sites, own cap `rp_gsc_max` 25 searches:
   - `rp_q:<kw>`: dimensions `['date','page']`, filters query equals kw AND country equals alpha-3 of the row's location_code
     (table `RST.ALPHA3` keyed by location_code: 2784 are, 2586 pak, 2682 sau, 2634 qat, 2414 kwt, 2512 omn, 2048 bhr, 2840 usa,
     2826 gbr, 2356 ind, 2124 can, 2036 aus, ...), range = 73 days ending 3 days ago (final data only).
   - `rp_p:<url>`: dimensions `['date']`, filters page equals target_url AND country, same range (page level, no query filter: keeps
     anonymised queries).
   - `rp_site`: dimensions `['date']`, country filter only, same range (site market impressions, for the share test).
2. Parsed only into the RP chain (`RP Parse GSC`), never into Site Metrics or `seo_query_history`; the existing `kw_*` requests are
   unchanged (no country filter added there: it would change every site's numbers).

## C5. Kit `v5/code/_rank_state.js` (RST) and states
App copy `app/shared/src/rank-state.generated.js` (+ `.d.ts`) written by `rank_state_app.py` (copy `site_pages_app.py`), re-exported by
`app/shared/src/rank-state.ts`, parity test `rank-state.parity.test.ts`. Pure; no `URL`, no `Object.defineProperty`, no structuredClone.
RS stays outside: the engine node passes per-reading flags (`unread`, `poisoned`, `src`, `move_kind`). Inlined only in the Rank Tracker,
Site Tracker and Cadence.
1. CONFIG (one block): bands {top3 1-3, p1 4-10, p2 11-20, p3 21-30, deep 31-50}, honeymoon_days 56, settle via SP (C5.8), thin {min_impr
   20 over cur+base, min_days 5 per window}, windows {cur 14, base 28, baseline 4 x 14}, binomial alpha 0.05 n >= 20, share_fall 0.5,
   lost lambda rule 4.6, sitewide {n 3, share 0.3, days 14}, top3_grace_days 28, read_gap_days 6.
2. Units (V1 F7): states use the **site position** (best page of ours); `target_position` is shown and drives `displaced`.
3. Google figure per search: from `rp_q` daily rows: per window the impression-weighted position of the site's best page, impressions,
   clicks, days with impressions, the top page; `thin` per C5.1. Page figure from `rp_p`; share = page impressions / `rp_site` impressions.
4. `RST.clean(reading, lastClean)`: a clean reading has `n >= 20`, at most 2 social / forum hosts in its top 10 (list in CONFIG:
   facebook, linkedin, medium, reddit, quora, x, twitter, instagram, youtube, pinterest, tiktok, rfp.wiki ...), and either our site found
   or top-10 overlap with the last clean reading >= 40%. Live weekly readings never count as clean; they are shown, not used for states.
5. Fall line by baseline position B (V1 F3): B 1-3 -> worse than max(B+3, 6); B 4-10 -> worse than max(B+5, 11); B 11-20 -> worse than
   max(B+8, 21); B > 20 -> never slipping (a line only).
6. `earned` (V1 F4, F20), ignoring the first `honeymoon_days` after first publish of the site position page: Google figure with >= 5 days
   with impressions in a 28-day window and median position <= 20; or 3 clean readings <= 20 within 120 days.
7. `baseline` + `baseline_src`: Google (median of the 4 x 14-day windows before cur) when not thin, else the best position held in 2 of
   3 consecutive clean readings in 120 days; honeymoon excluded.
8. Settle: `RST.settle` takes `SP.settle`'s answer for the target (input) and blocks actions, never detection. Freeze: copy `IX.freeze`
   (`_index_kit.js:1261-1268`) reading `seo_google_events` (core / spam, `rolling_out`, max 30 days), plus the static
   `v5/data/seo_events.json` marks for history; actions held from start to end + 7, verdict cards to end + 14; a preannounced update
   whose start is within 7 days holds refreshes.
9. States (`RST.next(prev, input)`), hysteresis: leaving watch needs one clean reading or a Google window back at or better than the
   line; leaving slipping / lost needs 2.
   - new: within honeymoon. climbing: Google position (not thin) improved >= 3 places window over window, or clean readings improve
     past the next band. holding: default. won: 3 of the last 4 clean readings in the top 3, or Google median <= 3 with >= 5 days.
   - watch: one signal past the line (a clean reading, or the Google cur window) not yet confirmed; or Google thin.
   - slipping (earned only): Google not thin: cur-window site position worse than the line AND the last 7 final days also worse; or
     Google thin: 2 clean readings >= 7 days apart worse than the line AND the page share falls (binomial p < alpha, n >= 20); else watch
     with hold_reason `thin`. B 1-3: a line (tier 1) for top3_grace_days, card only after that or when worse than 10.
   - lost (earned only): not found in 3 clean readings over >= 14 days AND zero page impressions in the market for >= max(14, 4.6 /
     lambda) days (lambda = baseline page impressions a day); never when lambda < 1/7 (at most slipping, unsure).
   - volatile (Unsettled): both sources thin and clean readings disagree by 2+ bands, or Google itself moves past its noise in both
     directions within 4 weeks. Tracker vs Google disagreement is ours: hold_reason `our_check_disagrees`, D0 ops alert, chip follows
     Google.
   - demand_down (V1 F8): impressions fall with position within the line and the page share not falling: no state change, tier 1 line.
   - recovering: from a decision row (C9) whose run published (content log row of its `request_id` with `published_at`), until
     `outcome_at`. parked: decision `stop`. A -1 / failed / not-clean reading never moves a state.
10. `RST.displaced`: Google's top page for the search in the market is another of ours in both windows, or 2 of the last 3 clean
    readings show another of ours. Displaced + site holding = holding + displaced (D4 line), never a fall.
11. `RST.diagnose(input)` (V1 F9 order), first certain: D0 measurement -> D1 page broken (Page Watch: 4xx / 5xx / noindex / redirect /
    canonical elsewhere; bypasses freeze and settle) -> D1b manual action / security (`seo_console_alerts` Console mail kinds) -> D2 not
    indexed (Index pages) -> D4 another page of ours -> D3o our publish 3-28 days before the first bad signal (sure) -> D5 Google update
    (sure only when the fall started inside the window AND the site-wide rule holds or the site's market clicks fell >= 20%; else
    likely and continue) -> D7 competitor gain (entrants seen in >= 2 clean readings, social / forum hosts excluded) -> D9 unknown.
    Step 2 adds D-AIO, D3c, D6, D8 (D8 never sure). Output `{code, sure: sure|likely|unsure, reason_args, evidence[]}`.
12. Site-wide (V1 F17): when >= 3 or >= 30% of a site's earned searches confirm a fall within 14 days, every such row gets
    `incident: <site_id>:<date>` and the app shows one site card instead of per-search cards.
13. `RST.choices(row, lookAfter)`: ordered choices with `suggested` only when diagnosis is sure: D1 / D1b / D2 -> the existing page fix /
    site step, no rewrite choices; D4 -> holder / keep target (step 1: both open "Plan it again" with the holder named); D5 -> wait (no
    card, a line with the date); D3o -> leave (restore in step 2); D7 / D9 -> leave, refresh (suggested only for a large lasting fall:
    from top 10 to worse than 20 for >= 28 days, or lost), plan again, stop.
14. Every figure carries `basis: {clean_n, google_days, google_impr, checked_of}`.

## C6. State table `seo_keyword_state` (KEYWORD_STATE_COLS, engine-only writer, SITE_PURGE)
1. Written by `RP State` in the Site Tracker, a fenced sub-chain spliced between {Save Query Rows, Any Query Rows? output 1} and Trend
   Rows (head node `executeOnce`; runs on every path; before Brief Input). It reads already-loaded nodes (`Load Rank History`, `Load
   Ladders` through `FITR.rungs(`, `Load Content Log`, `Load Page Watch (Site)`, `Load Index Pages (Site)`) plus new filtered loads:
   `seo_rank_protect`, `seo_rank_readings` (site, 120 days), `seo_keyword_state`, `seo_rank_decisions` (site), `seo_google_events`,
   `rp:kill`. Upserts changed rows only.
2. One row per site x normalised keyword x location_code. Columns: key, site_id, domain, keyword, location_code, ladder_id, rung,
   target_url, holder_url, site_url, displaced, earned, state, state_since, prev_state, hold_reason, episode, episode_at, band,
   baseline, baseline_src, site_position, target_position, g_position, g_impressions, g_days, g_prev_position, g_prev_impressions,
   share, share_prev, diagnosis, diagnosis_sure, diagnosis_json, choices_json, incident, tier, action, action_at, action_ref, outcome,
   outcome_at, attempts, events_json (last 20, newest first), basis_json, mode, updated_at.
3. `episode`: opened (new id) when a row enters watch from holding / climbing / won; closed when it returns or is parked.
4. Shadow and on write the same row (mode recorded). Off: nothing.
5. Site Tracker callback: RP on only, a field `rank_protect: {changed: n, open_decisions: n, incident}`; shadow / off: absent.

## C7. Look after this ladder (step 1: refresh only)
1. Setting: `seo_rank_protect` ladder row (C2), off by default; offered on a ladder whose head is confirmed in the top 10 (2 clean
   readings or Google not thin), and on its decision cards.
2. Performed by the app (job after the `site_tracker` callback, RP on, not killed): a refresh run (C9.2) of the ladder's own target at its
   own address, autopilot billing, only when: diagnosis D7 sure, Google not thin, a large lasting fall (C5.13), not frozen / settling / due
   update, at most `look_after_cap` a month per ladder and 2 automatic actions per page per 6 months (`cant_tell` counts). After 2 actions
   with outcome not_back or cant_tell the ladder's Look after pauses and a card asks. Never a new page, retarget, re-plan or stop.
3. Every action: a decision row with `by: look_after`, an entry in the ladder's "What we did", shown in Coming up as skippable.

## C8. Cadence hold (engine `Cadence_Plan.js` + app `cadence.ts`, together, shared fixture)
1. One choke point: `pageHeld` (`Cadence_Plan.js:765-775`, used for picks and aiPick) gains hold kind `rank`, and is applied to the AIR
   loop (`:790-799`) too. Mirror: `cadence.ts:1312-1371` (pageHeld, aiPick, airPick).
2. RP on: a pick is held when its `existing_page_url` / ladder `target_url` (host-agnostic) is the `target_url`, `holder_url` or
   `site_url` of any `earned` row, in any state; or its keyword is `LRU.sameSearch(kw, row.keyword, market)` of such a row (name
   `LRU.sameSearch`, not the cadence's local `sameQuestion`). Exempt: the client's own approval of that item this cycle, and C7 actions.
3. Ladder hold (owner rule: a ranked ladder that drops does not run by itself): RP on, a ladder whose head row is slipping / lost with no
   decision in its episode: every pick of that ladder (including new rungs, source `ladder`) is held with reason `rank fell`, until the
   client decides. Won ladders stay non-writable as today (sticky `won` is the safe behaviour; display handles C1.4).
4. Shadow: the engine marks `rp_would_block` on the item and holds nothing; off: unchanged. Killed: holds stay.

## C9. Decisions (app, RP on)
1. Table `seo_rank_decisions` (RANK_DECISIONS_COLS, app-only writer through the n8n API, SITE_PURGE): key (state key|episode), site_id,
   state_key, episode, choice, until, by (user id or `look_after`), at, request_id, credits, note. Route
   `POST /api/orgs/:orgId/sites/:siteId/rank/decision` `{state_key, episode, choice: leave|refresh|replan|stop|snooze|remind, until?}`,
   role member; 409 when `episode` is not the row's current episode or the choice is not offered.
2. `refresh` = the existing on-demand page run that improves an existing page (`mode: keyword`, `existing_page_url` = target, the shape
   the `rank:drop` card opens, `recommendations.ts:247-274`), credit quote shown before the click, on_demand billing, through the writing
   slots; the run's `request_id` stored on the decision row. Before it starts: C11 snapshot.
3. `replan` opens Ways forward (`ladder-ways.ts`); `routes/ladders.ts:109` allows re-plan for a won ladder whose display status is fell.
   `stop` = parked. `snooze` 2 weeks; `remind` = until the update ends. `leave`: no card for this episode; a further fall past the next
   line reopens it once; 8 weeks later a single tier 2 line if still slipping / lost.
4. NeedsYou kind `rank_fall` (`data.ts:1760` union; assembled in `pipeline.ts:1122`): one per row with tier 2 and no decision in its
   episode, max 3 per site per week (most impressions lost first); one per incident instead when C5.12 applies.
5. Suppression (RP on), for a key in watch / slipping / lost / recovering / parked: `rank:drop`, `search:drop`, `search:striking`, the
   rank tracker next-step cards (`rankNextsOf`, `recommendations.ts:187`) for that keyword / URL; Site Metrics position alerts for those
   keys (`Site_Metrics.js:166-175`); Brief Input gets the states and the prompt is told not to advise rewriting those pages.
6. Webhook `rank.decision_needed` (`WEBHOOK_EVENTS`, `integrations.ts:24`, label), fired by the app when a card opens. Weekly delivery: one
   "Needs your decision" block. No new e-mail.

## C10. App surfaces (RP on unless said)
1. `GET /api/orgs/:orgId/sites/:siteId/data/rank-states` (on: everyone with read access; shadow: platform admin only, copy
   `/data/ai/rank-shadow` `data.ts:79-88`); ladder detail payload `rank_states[]` for its rungs.
2. Display status `fell` (display only; `LadderStatus` gains it in `data.ts:1560`; derived in `ladderStatus` before the won branch).
3. Chips (V1 F18 wording): New page, Climbing, Holding, Top 3, Unsettled, Slipping, No longer found, Waiting for your choice, Refresh
   written, not live yet, Being watched after a change, Back up, Not back yet, Resting. "How we know" line: clean readings n, Google
   position / impressions in the market (or "Google has too few searches for this to confirm"), freeze / settle dates.
4. Decision card, ladder "What we did" log (events_json + decisions), Look after toggle (C7), admin switch in site settings (platform admin).
5. Marketing: features.ts entry under keyword ladders + site tracking, changelog line, plain words, no "first product" claim; tutorials:
   TUTORIALS_BACKLOG.md row (video-skills repo), no filming.

## C11. Page snapshot before a refresh we run (app)
Before the C9.2 / C7 run starts: fetch the live target (safeFetch), store `page_versions` (app Postgres, migration): org_id, site_id,
url, fetched_at, status, title, h1, meta_description, main_text, html (bounded 1 MB), gsc_json (C4 figures), reason (decision key),
request_id. Kept 12 months. Step 1 stores only; step 2 offers "Put back the earlier version" from it. Account / site delete purges it.

## C12. Tests
- Harness `scenarios_rank_protect.js` (copy `scenarios_r3_p6.js`): kit CONFIG cases (fall lines: #5 -> #15 slips, #2 -> #6 line only,
  #30 -> #32 no event; honeymoon; thin; lost lambda; hysteresis; -1 never moves; displaced flicker; demand_down; site-wide), the techand
  "ms 365 erp" production series (must never reach slipping / lost), a real fall series from R5, Rank Tracker RP chain wiring (rounds,
  no cache, no node retry on the paid node, measured list), Tracker_Plan retired / no_market, Site Tracker RP chain on every path and
  the shadow callback == off callback, Cadence hold on / shadow / off both sides, main workflow byte-identical.
- App: parity tests (rank-state, rank-move vs RS.churn fixture), decision route roles / 409 / episode, NeedsYou cap + incident, display
  fell, suppression, Look after limits, snapshot, cadence mirror parity. Updated pins: CR17B4 purge list, accountDeletion test.
