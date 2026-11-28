# Launch readiness, 2026-11-28 (devaicon "Issues-4" + production audit)

Branch `fix/launch-readiness-2026-11-28`, pushed (base `fix/cr26-integration` 04686bb0). **Nothing deployed, nothing written to
production, no paid call; repair scripts run in dry-run mode only.** Private evidence (production ids, dumps, dry-run outputs, the six
handoffs, the independent review with its probe scripts): `~/seo-agent-secrets/launch-readiness-2026-11-28/` (kept out of this public repo).

## Read this first
`~/Downloads/Issues-4.docx` repeats the 2026-11-26 report byte for byte (same four screenshots and text, md5 checked) and adds one new
issue (Open edX). Issues 1-3 were verified on production on 2026-11-26 and fixed on `fix/cr26-integration`, **which was never deployed**.
The client is still on the old code, which is why they report them again. **The launch item that matters most is deploying CR26 + this
branch** (see "Launch blockers").

## Summary
| # | Issue | Status | Fix |
|---|---|---|---|
| 1 | Same links suggested for two pages of devaicon's second ladder | **Fixed** (both readings) | CR26 (two pages for one search) + LR28-L (internal links chosen per page) |
| 2 | Wrote "ai development companies", later said "improve this page" | **Fixed** (CR26 settle period), re-verified on today's production rows | CR26 section 207 |
| 3 | Everything at once; looks like the whole pipeline is running | **Fixed** | CR26 layout + LR28-U (true running / next state) |
| 4 | Open edX shown as a new page, blocked instead of offered as an improvement | **Fixed** | LR28-E (one page decision, improve path) + LR28-A (why the run started) |
| 5 | Production audit of all data | 11 engine + 7 app patterns: 8 fixed in code (+1 partly), 4 dry-run repairs, the rest owner decisions or plans; 5 security findings fixed | LR28-A, LR28-B |

How it was done: five agents in parallel (E decision engine, L internal links, U UX, A engine data audit, B app data + security), each in
its own worktree with fail-before / pass-after tests; then one independent reviewer read the whole diff, found 2 High + 2 Medium in the
first version, both agents fixed them, the reviewer re-checked (verdict: **ship for every area**) and 3 small items it found in the fixes
were fixed too. The CR26 investigation files served as the architecture recon (they map the decision flow, linking, pipeline and UI).

## Issue 1: identical link suggestions across pages
**Status: Fixed.**
- **What was happening.** Two readings, both real.
  - CR26 I1: an improve run of /services/ai-app-development-companies was delivered with a new slug, title and H1. The client published
    it at a `-2` address. Fixed on CR26: an improve run is a new version of the page, and a -2 address is refused.
  - Literal reading, verified on production by LR28-L:
    - The "I published a page" report told both rung-2 pages to add a link from the same two pages. One blog post was suggested on 17 of
      18 devaicon pages, and 8 page pairs got identical lists.
    - Inside the delivered pages, the two rung-2 pages shared 5 of 6 link targets, and /security was linked on 18 of 20 devaicon pages.
    - 14 links pointed at redirected or gone addresses. One improve run linked its own page, and one page linked a -2 copy.
- **Root cause.**
  - The publish check took the pages with the most Search Console impressions, which on devaicon are always the same few pages.
  - Collect Site URLs ranked the sitemap by URL words only: no titles, no word weighting, no exclusions, no idea of sibling pages.
  - Content QA allowed any sitemap address, including the page being improved.
- **Fix.** One shared rule, `v5/code/_link_pick.js` (LP, build section 213). It is used by Collect Site URLs, Parse Brief, Content QA
  (main and Page Finalize), the publish check's link list and the Strategy Brief prompt.
  - Pages are ranked for the page being written, using address and title words; rare words count more.
  - Never offered: the page itself, its copies (shared copy rule `LRU.copyOf`), gone pages, redirected pages whose new address is unknown,
    legal / account pages, and careers or job folders.
  - Each site page goes to the ladder page whose search it matches most, so sibling pages get different lists. A page keeps at most 2 of
    a sibling's pages. Ties break in a fixed order that differs per page.
  - Readings are merged per address, bare and www counted as one, newest reading first. A 404 stays gone unless a newer reading or sitemap
    date says the page is back; a redirect reading counts for 14 days.
  - A bare-to-www hop is treated as the same page. A real move links the new address; checked live, all 4 real moves on both sites map
    to the right page.
- **Tests.** Harness LR28L1-L14. All of them fail on the code before each fix and pass after, on anonymised devaicon rung-2 and techand cases.
- **Remaining risk.** The page writer still chooses links from the allowed list itself; LP orders the list and enforces the exclusions and
  the sibling cap. Pages outside a ladder get per-page relevance but no share-out with other pages written the same week.

## Issue 2: create, then "improve it" days later
**Status: Fixed (CR26), re-verified.**
- **What was happening.** The rank tracker's `write_rung_2` became "Improve your page" 13 days after we published the page. There was no
  settle period.
- **Fix.** CR26 `SP.settle`: a page we changed waits 28 days and until Google has read the change, capped at 56 days (build section 207).
  It applies on every refresh path.
- **Re-check.** LR28-E replayed today's production rows on this branch. "ai development companies" is settling until 2026-12-03, and the
  reason is shown.
- **Remaining risk.** CR26's `repair_u1.py` must run at deploy. Without it, a "Write now" on rung 53 would plan a third page.

## Issue 3: messy UI
**Status: Fixed.**
- **What was there.** CR26 already groups the sidebar, Overview, Pipeline and Recommendations (not deployed). LR28-U judged it on rendered
  screens: 28 views at 1440 and 390 px, light and dark, no console errors, no overflow.
- **What still looked like "everything is running", now fixed at the source:**
  - The Pipeline hero called a running check the "next automatic run". It now says "Running now" and what runs next.
  - The running check's card said "On". It now says "Running now".
  - A website not tracking yet, or paused, showed "0 checks on, 8 off". It now says the checks start once weekly tracking starts, or that
    they are paused.
  - The AI pulse showed as running on a cycle day it skips.
  - The Overview showed five equal setup cards, three of them done by the autopilot. Those three now fold into one line.
  - Technical health asked the client to run an audit the autopilot runs.
- **Tests.** Web lr28u* (15 tests) and server lr28uRunning (4 tests).
- **Larger ideas (not built).** Listed under "Post-launch".

## Issue 4: Open edX
**Status: Fixed.**
- **What was happening.** Production content log 79, from the Friday cadence on 2026-11-27:
  - AI ranking picked a refresh of the folder page /capabilities/open-edx-services for a question the client had taken off the AI panel on
    2026-10-27.
  - The page run decided to improve the folder page and wrote it.
  - The final duplicate check, which matches on title words, then held it against the child page /open-edx-development. The child is not
    indexed and has 0 impressions; the folder page is indexed with 22.
  - The report read like a new page, and its only action was "Answer 5 questions".
  - The client was charged 48.48 credits.
  - The same family covers content logs 76 and 78 (techand). 3 such reports are open now.
- **Root cause.** The plan and the final check used two different rules for "which page holds this search": the plan used Google's
  evidence, the final check used title words. And AI ranking still picked page steps for a retired question.
- **Fix.**
  - LR28-E, `SP.searchHolder` (build section 212): one ordering used by both the plan and the final check.
  - "Stronger" means impressions, then clicks, then position, counted only on queries that are this search; one-word searches need the
    exact search.
  - On a tie, the page being improved wins.
  - The plan never moves a run off a page the client named or off the ladder's own page. Automatic runs move only off an unusable page
    (gone, redirected, a copy, the home page) or to a page strictly stronger for this search.
  - The final check holds only for a strictly stronger page; weaker pages become link advice. If the improved page is not a candidate, the
    old rule applies.
  - The content log records the page actually improved.
  - The report's main button is "Make it the new version of /path". The review card offers "Use it as the new version of ..." with no new
    run, plus a warning when another page holds the search more.
  - LR28-A: AI ranking never picks a step for a question taken off the panel; it still measures it.
- **Results on production rows.** Logs 79 and 76 keep their page; log 78 is not held. Of 74 page decisions on today's rows, 8 change, every
  one a move off an unusable page.
- **Tests.** Harness LR28E1-13 and LR28A6; app `lr28-e.test.ts`.

## Issue 5: production data findings
Engine side (agent A): n8n Data Tables plus 14 days of executions. App side (agent B): Postgres, 27 route files, secrets. Example ids are
production row ids.

| Pattern | Count | Clients | Examples | Root cause | Code fix | Data repair (dry run) |
|---|---|---|---|---|---|---|
| Page step chosen for a question taken off the AI panel (started Issue 4) | 2 runs | both | ai target 45 -> log 79; techand action 33 -> log 72 | AI_Rank_Plan.js | Fixed (A) | none needed |
| Improve run held against a weaker "same search" page | 3 logs, 3 open reports | both | logs 76, 78, 79; reports 8e482c34, db29a5d2, a0cb2c1c | plan and hold rules differ | Fixed (E) | 0 rows; heals by the client's choice (`E/repair_e_dryrun.txt`) |
| AI question parked on the home page | 2 queued, 6 written | both | ai targets 16, 35; 20, 34, 38-41 | Growth_Plan.js pageFor / target row | Fixed (A) | `repair_a_ai_targets.py`: 6 rows (`A/repair_a_ai_targets_dryrun.txt`) |
| Moved address stored as a live page | 1 (+1) | devaicon | seo_pages 249 (+173) | a watched redirect counted 8 days only | Fixed for 249 (A); 173 plan | `repair_a_pages.py` (`A/repair_a_pages_dryrun.txt`) |
| AI questions on moved / gone addresses | candidates | both | /ai-automation-services-pakistan; techand 308 page | Growth_Plan.js | Fixed (A) | none |
| One address stored twice (bare + www), stale 404s | 8 rows | techand | seo_pages 156, 159, 162-169 | legacy rows of 10-22 | GONE.latest + LP newest-first (A, L) | `repair_a_pages.py`: delete 8 (rollback rows printed) |
| Same internal links on every page; self / copy / redirected links | 17 of 18 pages; 14 bad links | both | reports faea793b, 5dac080c | publish check + Collect Site URLs | Fixed (L) | client note (`L/repair_l_dryrun.txt`) |
| Our pages orphaned / 4 clicks deep | 3 | both | audits aud_mwwx855ksqy, aud_mwybwxrvxxr | no inbound link plan | Partly (L: link-from list per page) | client step |
| Two of our pages for one search | 1 pair | techand | logs 64 / 68 | before CR23 | CR23 (deployed) | owner: client 301 |
| Rung and head on one page | 1 ladder | techand | ladder rows 34 / 37 | before CR23 | none needed | owner decision |
| Brand twice in delivered titles | 2 pages | devaicon | /services/ai-development-companies | site template appends the brand | Not fixed (plan) | client edit |
| Credits for our own KI trial runs, never refunded | 14 entries, 261.63 cr | both | ledger 115ccf5a, ca2f9cb3 | costSync.ts (fixed 11-12 for new rows) | n/a | `repair_b_credit_refunds.py` (apply in the admin panel) |
| Final version charged twice before 11-12 | 10 entries, 11.86 cr | both | ledger 19f71f4f | costSync.ts S2-02 | n/a | same script, section 2 |
| Several reviews grade one address / a -2 copy | 4 | both | page_reviews b934bb81, 86d9e00e | history + client 301 missing | CR23 / CR26 / E | client 301s |
| "Get featured on" a regulator / Microsoft still open | 3 | both | ai_visibility pr:* states | production = main | Fixed in CR26 (not deployed) | expires after deploy |
| Duplicate "Be listed on" (host order) | 1 pair | techand | official:* states | engineRecId keeps the text | Not fixed (cosmetic) | none |
| Keyword proposal pending 25 days | 1 | techand | keyword_proposals 8175646c | no expiry | Not fixed (decision) | none |
| Checked healthy: stuck runs, failed-run charges, runs without report, company/site id mismatches (9 tables), credit ledger vs lots (5 companies), executions (272 in 14 days, all success, no retry loops), run ledger, ops alerts, cycle jobs (118), orphan rows, app log (no 5xx in 3 days) | 0 | both | | | | |

**Security** (agent B; every fix has a test that fails before it):

| Severity | Finding | Status |
|---|---|---|
| High | An invitation link counted as proof of the e-mail address, but the inviter holds the link. A company admin could mint a confirmed account for any unregistered address, such as a platform admin's | Fixed. Invitees confirm by our mail; production has account mail on |
| Medium | API keys kept working after the creator was switched off (SCIM); reads never checked the creator | Fixed |
| Medium | Report-delivery webhooks used a raw fetch: no connect-time private-address check, redirects followed | Fixed (SSRF guard; answers over 64 KB are cut, the status is still recorded) |
| Low | An unverified copy of a domain could read the verified owner's engine cycle | Fixed |
| Low | A first password on a Google / SSO account needed no fresh sign-in | Fixed |
| Low | A disabled company can still do everything except start runs | Plan (owner decision) |
| Low | Raw provider / engine error text shown to company admins | Plan |
| Low | A Python `env/` folder (862 files, no secrets) tracked since the first commit | Plan: `git rm -r --cached env` |
| Info | Secrets in git | None: test dummies only; no production hook token in any commit of any branch |

## Independent review
Full report and probes in the private folder (`REVIEW.md`, `review_probes/`).

**First pass, on the first version of section 212:**
- H1 (High): the page being improved got no credit for its own title.
- H2 (High): the plan could move an improve run off the page the client named, judged by total impressions rather than impressions for
  this search.
- M1 (Medium): the final check dropped every duplicate when the improved page was not a candidate.
- M2 (Medium): the link list read stale bare-host 404 rows first.
- 4 Low items.

All of these were fixed and verified by the reviewer's re-run of its own probes.

**Re-review:**
- New items found in the fixes: N1 (one-word searches over-counted), N2 (old 404s counted as live after 14 days), N3 (job posts let
  through). Fixed and merged.
- Verdict: **ship** for section 212 (plan and final check), section 213 (internal links), section 214 (AI questions, growth plan,
  inventory), the app review path, security and the UI.
- Moved-page targets are still guessed by word match, because page runs do not load `seo_page_watch`. The guess was right on all 4 real
  moves; this is post-launch item 3.

## Launch blockers
**Resolved 2026-11-28: engine and API deployed, web on PR #76 (see "Deployed 2026-11-28").**

1. **CR26 + LR28 are not deployed.** The client sees Issues 1-4 until they are. Deploy order, from the CR26 notes, adjusted:
   1. Backup.
   2. Merge origin/main, then node-diff production first (rule: never overwrite another session's deploy).
   3. Engine `deploy_engine.py --no-build --apply` over the tunnel. It adds the CR26 column `seo_content_log.kept_separate_from` through
      sync_tables; LR28 adds no column.
   4. API via git bundle.
   5. Web PR to `main`.
   6. Repairs (below).
   7. Do not deploy the engine while a Friday / Monday cycle is running.
2. **No other blocker found.** The production mechanics checked healthy. The disk on this Mac is 96% full, which affects building here,
   not the launch.

## Deployed 2026-11-28 (owner's go-ahead)
- 07:41 UTC backup `gs://alaventra-prod-backups/pg/2026-11-28/{app,n8n}-2026-11-28T074103Z.dump`.
- Production == `main` (823c7f93) before the deploy (fingerprints, 0 differences): no other session's deploy was overwritten.
- Engine `deploy_engine.py --no-build --apply` from 1be0e6bc: guard ok, column `seo_content_log.kept_separate_from` added, 21 workflows
  updated, 29 published; production == build after (0 differences).
- API on the VM at 1be0e6bc (git bundle), healthy; rollback image `alaventra-app:rollback-511e215e`.
- Web: PR #76 to `main` (merging it deploys Vercel; the owner triggers it, the git author has no Vercel access).
- Repairs applied (dry runs first, identical to the recorded ones): CR26 `repair_u1` (2 ladder rows), `repair_r` (10 recommendations
  expired, 3 Link Builder rows closed; rixdigi.com was already closed), LR28 `repair_a_pages` (9 changes), `repair_a_ai_targets` (6 changes);
  `repair_e` had nothing to write. Outputs in `~/seo-agent-secrets/launch-readiness-2026-11-28/applied/`.
- Not done (owner): credit refunds through the admin panel (261.63 + 11.86, and the 48.48 question); the decisions below.

## Decisions needed from you
1. **Deploy** CR26 + LR28 before launch (engine, API, web PR).
2. **Repairs after the engine deploy, backup first:**
   - `repair_a_pages.py` and `repair_a_ai_targets.py`.
   - CR26 `repair_u1.py` and `repair_r.py` (u1 is required, see Issue 2).
   - Credit refunds of 261.63 + 11.86 credits through the admin panel.
   - Refund 48.48 credits for the Open edX run?
3. **AI panel:** keep "no automatic page steps for questions taken off the panel"? This also covers questions retired to make room.
   Un-retire devaicon's Open edX question, since the client now wants that page improved?
4. **Disabled companies:** block everything, or only run starts (today)?
5. **Client notes:**
   - devaicon: 301 `-2` -> /services/ai-app-development-companies.
   - Both sites: update links to moved pages (devaicon /engagement-models -> /services/engagement-models; techand
     /dynamics-365-business-central-uae -> /business-central-implementation-uae).
   - Press "Make it the new version" on the held reports.
   - Link the Open edX child page from the home page or main menu.
6. **techand:** mark ladder row 34 merged into 37? Confirm the per-client monitor differences are intended (questions 12 vs 10, pulse
   scope, sitemap submit).
7. **After deploy:** try the invite flow once (invitees now confirm their e-mail by our mail).

## Post-launch recommendations (by impact)
1. **Workflow size headroom.** The main workflow is 15.37 MB against the build's 15.5 MB guard (n8n's hard limit is 16 MiB). The next
   feature will hit it. Move inlined kits to a shared sub-workflow, or trim duplicated kit copies.
2. **Store where redirects lead.** Store the redirect location in `seo_pages`, or load `seo_page_watch` in page runs and the publish
   check, so link targets and page decisions use the real target instead of a word match. Also fix `SM.isMoved` reading every 3xx
   (twin-host hops included) as a move.
3. **One source for page measures.** Pass `seo_index_pages` and per-query Search Console rows to both the engine and the app page plan,
   so the app shows exactly the page the engine will improve on automatic runs too.
4. **AI ranking L06** still points some targets at the home page; the page run corrects this at write time. Fix it at the source, and
   write page_url for AI-ranking-owned targets (40, 41, 45) in the settle nodes.
5. **Inbound anchors.** In "pages that should link to this one", 27 of 103 anchors are section headings. Also apply the copy and
   redirect exclusions to `INB.candidates`.
6. **Doubled brand in titles.** Have the publish check detect a brand the site template appends, and drop ours.
7. **UI (from U):**
   - a "waiting" state for jobs not started yet in the current weekly run;
   - switched-off checks as one compact row;
   - the client's own reports first in Latest reports;
   - fold repeated technical-fix rows on Recommendations;
   - feed the Overview's list from the Pipeline's "Needs you".
8. **App hygiene.**
   - Plain error text instead of raw provider errors.
   - Decide and enforce the disabled-company behaviour.
   - Untrack `env/`.
   - Expire old keyword proposals.
   - Fold "Be listed on" duplicates by host set.
9. **seo_pages 173.** It has no watch reading: take Index coverage's final_url as a redirect reading.

## Final checks (on the branch head)
| Check | Result |
|---|---|
| Engine build (`build_v4.py`) | exit 0, all section asserts pass (212-214 included); main workflow 15,373,581 B, KI 14.26 MB |
| Engine harness, full | **21376 passed, 0 failed** at 03:06 UTC on a5f53687 (baseline before any change: 21223 / 0). An earlier run at 01:34 UTC had 1 failure, S51 P34-5, the documented 00:00-03:00 UTC time-of-day check; it passes outside that window |
| Typecheck (shared, server, web) | 0 errors |
| App tests | shared 1935 / 1935, web 506 / 506, server 2424 passed + 46 skipped (suites that need a real Postgres) |
| Web build | exit 0 |
| Secrets scan of the branch diff | clean (no key shapes, no .env / .pyc, only test e-mail addresses) |
| Lint | the build runs the engine lints (retry, gate, lineage, state, url, execute_once, IF-branch); all pass |
