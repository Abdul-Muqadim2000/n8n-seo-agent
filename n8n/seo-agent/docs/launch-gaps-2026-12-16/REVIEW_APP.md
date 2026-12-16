# Independent review: launch gaps A1, A2, A3 and R1 (app side)

Reviewer: independent, read-only. Branch `launch/gaps-2026-12-16` at `bab77a4e`. Merges reviewed against their first parent:
`c3e34d2b` (A1), `027f4b1d` (A2), `eb8f0419` (A3), `bab77a4e` (R1). Each finding was traced end to end in the code; nothing was run
against a database or the engine. Line numbers are at HEAD.

Summary: 1 High, 6 Medium, 7 Low. Questions with no finding are listed at the end with what was checked.

---

## High

### H1. A1 default delivery e-mails every report as it arrives, not a weekly summary (pre-existing gate missing, now on for every new company)

- Where: `app/server/src/services/runs.ts:1232` (callback path calls `deliverReport(org.id, reportId, deliveryLog)`),
  `app/server/src/services/reportDelivery.ts:328-353` (`deliverReport`, default `kind = 'each'`),
  `app/shared/src/report-delivery.ts:327-332` (`deliveryDecisionFor` only refuses `frequency === 'off'`); new default in
  `app/server/src/services/reportDelivery.ts:79-82` (`newCompanyDeliveryFields`) used by `routes/orgs.ts:83` and `services/admin/users.ts`.
- Failure: `frequency: 'weekly'` is documented as "collect them into one message" (`report-delivery.ts:32`), and the digest job skips
  `each` companies (`reportDelivery.ts:422`). But the callback path never checks that the company chose `each`: `deliverReport` sends
  every finished report of a company whose frequency is anything but `off`. Before A1 almost nobody had delivery on, so this sat unseen.
  A1 now turns on `weekly` + e-mail for every new company. A new website's first cycle delivers about six reports on day one (site
  report, AI visibility, backlinks, audit, ...), then each weekly report, each page run, each pulse-type report, each as its own
  e-mail, and then the Monday digest repeats them. The owner was promised "a weekly summary on Monday".
- Fix: in `deliverReport`, when the call is the callback's automatic push (no `force`, `kind === 'each'`), return early unless
  `s.frequency === 'each'`. Add a server test: a weekly company receives nothing at callback time and one digest on its day. Ship the gate
  before (or with) the A1 default.

---

## Medium

### M1. Credit week check counts the full monthly audit every week (false "credits do not cover the next 7 days")

- Where: `app/server/src/services/billing.ts:941` (`cycleIntentOf(x, null)`), `app/shared/src/cycle-clock.ts:204-208`
  (`upcomingCycles`: `monthly = zero || pk !== lmk`), `app/shared/src/credit-forecast.ts` `upcomingCharges` (`audit` row charged in full on
  every cycle flagged `monthly`).
- Failure: the intent is built without the engine's cycle row, so `lastMonthlyKey` is `''`. In `upcomingCycles` the first upcoming cycle
  then always compares its period key with `''` and is flagged `monthly`. Every pass, the 7-day window therefore carries the whole
  monthly audit charge, three weeks out of four when it is not due. A company that can pay the week but not the week plus an audit gets
  "The first run your credits do not cover: Monthly technical audit for x on Monday" although the audit is weeks away. The
  same intent also anchors the chain on `trackingStartedAt` instead of the engine's last cycle, so a moved cycle is not followed.
- Fix: build the intent from the website's engine cycle row (`cycleIntentOf(site, row)` with `anchor_at` / `last_cycle_at` /
  `last_monthly_key` / `next_due_at`), as the Pipeline does; when the row cannot be read, skip the audit row rather than charge it. Add a
  test with a mid-month `lastMonthlyKey`.

### M2. First-cycle check raises a false "Index coverage did not arrive" for most new websites

- Where: `app/server/src/services/firstCycle.ts:47` (`indexWatch: m?.indexWatch ?? true`), `app/shared/src/first-cycle.ts:47`
  (expects `index_coverage`); engine `n8n/seo-agent/v5/code/IX_Report.js:22` (`send = d.on_demand || d.monday || dropped || newsToday`).
- Failure: Index coverage is a daily engine workflow whose callback (the only thing that creates an `index_coverage` report) goes out on
  Mondays, on a drop-out day or on Google news, or to an on-demand caller. Nothing in "Track my site" starts it on demand. The check runs
  24 hours after `trackingStartedAt`, so a website set up Tuesday to Saturday has no `index_coverage` report yet and every platform
  admin gets "First cycle incomplete: ... Index coverage did not arrive". About 6 setups in 7 raise a false ops alert, and the admin card
  lists them as incomplete, which trains people to ignore it.
- Fix: do not expect `index_coverage` from cycle 0 (or expect it only when a Monday 05:15 UTC run fell inside the 24 hours), or read
  `seo_index_runs` for the website instead of a report row.

### M3. Microsoft 365 "blocks this sign-in method" is also shown for a mistyped password (and on-premises Exchange)

- Where: `app/shared/src/outreach.ts:438` (`MS_BLOCKED_SMTP` includes `\b535\b[^\n]*\b5\.7\.3\b` and `5.7.57`), used by
  `routes/linkBuilder.ts` (`mailboxFailed`, mailbox test) and `services/outreachJobs.ts` (send step).
- Failure: Exchange Online and on-premises Exchange answer a wrong password with `535 5.7.3 Authentication unsuccessful` too. The
  person who typed the password wrong is told "Your Microsoft 365 organisation blocks this sign-in method. Use Sign in with Microsoft
  instead" with no "wrong password" hint, and an on-premises Exchange customer is sent to an OAuth button that cannot work for their
  server. The raw answer is no longer shown in the create / update dialog, so nothing points at the password.
- Fix: treat only `5.7.139` and the explicit "SmtpClientAuthentication is disabled" / "basic authentication is disabled" texts as
  blocked. For `535 5.7.3` / `5.7.57` say "Microsoft refused the login: check the password, or your organisation may have switched
  password sign-in off" and keep the raw answer visible. Apply the Microsoft wording only when `smtpHost` is Microsoft's.

### M4. KI monthly refresh is refused by the credits kept for it (it is checked as on-demand work)

- Where: `app/server/src/services/kiRefresh.ts:106` (`createRun(..., { startedBy: 'auto' })`), `app/server/src/services/runs.ts:441`
  (`assertCredits` for every run), `app/server/src/services/billing.ts` `creditCheck` (refuses `reserve` when
  `needed > available - reserved`, and applies `onDemandMonthly`).
- Failure: the refresh is autopilot work (its charge is booked `schedule` / autopilot, and its cost is in the `ki_refresh` forecast row,
  so it is part of `reserved`), but its start is checked like an on-demand analysis. With `reserveForAutopilot` (default true), a company
  whose balance is near the month's autopilot need gets a 402 `reserve` for the very run the reserve was kept for; a company with an
  on-demand monthly limit gets refused by a limit that should not apply. The job holds the site a day, logs a warning and retries daily
  for ever; nobody is told. (Automatic ladder starts share the same path, which predates A3.)
- Fix: for `startedBy: 'auto'` runs, check against `available` (and the autopilot monthly limit) instead of `onDemandAvailable` /
  `onDemandMonthly`. Add a test: enforced company, reserve on, balance equal to the reserve, the refresh starts.

### M5. Monthly summary of the whole month is made at 00:00 on the 1st and freezes a search figure that stops about a week early, and blames Google for it

- Where: `app/server/src/services/monthlySummary.ts` `monthlySummaryTick` (runs from the first hourly tick of the 1st) and the
  Search Console read (site_tracker reports only); `app/shared/src/monthly-summary.ts:377` (the note).
- Failure: the daily search series comes only from the weekly site reports already received, so on the 1st the newest day is that of
  the last weekly report minus Google's lag, often 5 to 9 days before the month ends. The snapshot is final and never re-made
  (`storedFinal` returns it), so every client's "whole month" search figure covers 22 to 26 days, and the page says "Google Search
  Console reports with a delay of about two days", which is not why. The figure goes out by delivery under the label "Clicks from Google
  search" for the month.
- Fix: make the whole-month summary after the first weekly site report of the new month (or read Search Console directly for the
  missing days), or at least on day 3 to 5 inside the catch-up window; word the note from the real cause ("our last weekly reading was on
  ...").

### M6. Mark as fixed can close a page watch alert the watch owns, when its code is not in the app's table

- Where: `app/shared/src/alert-fix.ts:151` (`alertClosesItself = alertFix(a).closes === 'watch' && ...`), `alertFix` returns
  `closes: 'you'` for any unrecognised code; `app/server/src/services/alerts.ts:82-99`.
- Failure: a page watch row whose label is not in `LABEL_TO_CODE` and whose message id code is not in `ALERT_FIXES` (any new engine code,
  or a relabelled one) falls to the generic line with `closes: 'you'`. `alertClosesItself` is then false, so "Mark as fixed" writes
  `status: resolved` on a row the daily watch owns. The watch stops following it while the problem may still be there.
- Fix: in `alertClosesItself`, any row whose source / kind / message id is the page watch's closes by the watch unless its code is one
  of the explicit `closes: 'you'` codes (`robots_changed`, `title_changed`, `move_undone`).

---

## Low

### L1. Profile "Fix it" proposes the wrong country for a city name the gazetteer maps to one other country

- Where: `app/shared/src/profile.ts:178` (`if (cityIsos.length === 1) iso = cityIsos[0]`), gazetteer `fit-gate.generated.js` (`dublin`
  IE, `london` / `birmingham` / `manchester` GB, `alexandria` EG, `paris` FR, `valencia` ES, `hamburg` DE ...).
- Failure: Dublin, Ohio with country United States: the city wins over the country, so the box says "From your city, the office is in
  Ireland" and offers "Country: United States becomes Ireland". With a local phone (no +1) `remaining` is empty and the button is "Fix it
  and save", one click from saving the wrong country. With a +1 phone it fills Ireland and asks the person to change the phone. The save
  rule itself already refuses such a profile (pre-existing), but the fix turns a refusal into an easy wrong save. It never saves without
  the click, and the save path is role-checked (run start needs `member`; Link building shows the box to admins only).
- Fix: when the stored country and the phone agree with each other and disagree with the city, propose nothing (the city name is
  ambiguous); only let the city decide when the country is empty or agrees with neither.

### L2. Credit week check and the level notice can both e-mail in the same pass

- Where: `app/server/src/services/billing.ts:1031` (`shortfallStep`) before the level-change notice in `guardPass`.
- Failure: a company that crosses into `low` / `critical` and is short for the week gets two e-mails from one pass. Once per episode is
  respected (the flag is written before sending, so no storm every 10 minutes); only the pairing is noisy. Also, the check-then-write is
  not conditional, so two API servers would each send one (production runs one).
- Fix: skip the shortfall notice when the level notice goes out in the same pass, or merge the two lines into one mail.

### L3. Monthly summaries are made and e-mailed for disabled companies and stopped websites

- Where: `app/server/src/services/monthlySummary.ts:294` (tick selects every verified site joined to its company, no `disabled` or
  `trackingStatus` filter), `deliverReport` (no `disabled` check).
- Failure: a suspended company with delivery on keeps receiving a monthly e-mail; a website whose tracking was stopped months ago gets a
  "Nothing to report for November yet" summary stored and delivered every month.
- Fix: filter `organizations.disabled = false`, and skip websites with no tracking and nothing in the month (or do not deliver a summary
  whose `did` and `won` are empty).

### L4. Monthly summary has no uniqueness on its request id (duplicate whole-month summaries)

- Where: `app/server/src/services/monthlySummary.ts:205-232` (`storedFinal` then `store`), reports table has no unique index on
  `request_id` (`db/schema.ts` reports indexes).
- Failure: the in-process `ticking` flag covers one server only. The tick and a person's "last month" request for the same website at
  the same moment, or two servers, both pass `storedFinal` and both insert and deliver; the digest then carries two summaries of one
  month. Production runs one server, so the window is small.
- Fix: a partial unique index on `(site_id, request_id)` where `stage = 'monthly_summary'` and `ON CONFLICT DO NOTHING`, delivering only
  when the insert returned a row.

### L5. "What changed" compares with our team's Trial readings

- Where: `app/server/src/services/kiRefresh.ts:178-196` (`kiChangesFor` reads `ki_research` / `ki_competitors` reports "whatever their
  Trial mark").
- Failure: both client sites ran Trial before On. The first On reading is paired with the last Trial reading, so the card lists topics
  and competitors "removed since the last research" that the client never saw (Trial reports are hidden from clients by
  `kiReportVisible`), measured by an older gate. A Trial run an admin starts on an On site does the same later.
- Fix: leave out reports whose payload `mode` is `trial` or whose run carries `kiTrial`, as the delivery and the report list do.

### L6. KI refresh holds are per process

- Where: `app/server/src/services/kiRefresh.ts` (`held` map).
- Failure: after a restart, a website refused for credits is tried again at the first tick instead of a day later; with two servers both
  could start (the "never two at once" rule reads runs, then creates, with no lock). Bounded by `maxAutoTries` per month, so no loop.
- Fix: store the hold on the site row, or take the company's advisory lock around the step.

### L7. Migration chain: committed state is consistent, the working tree is not

- Committed (HEAD): `0031_launch_gaps_a1.sql` is additive (two nullable `jsonb` columns), journal idx 31 follows 30, snapshot 0031
  `prevId` = 0030 `id`, and 0031 differs from 0030 only by the two columns. Good. The schema comments say "(A1, 0030)" while the
  migration is 0031 (cosmetic).
- Working tree at review time (staged, not committed, another session): `drizzle/0030_c1_cloudflare_crawlers.sql`,
  `meta/0030_snapshot.json` and `src/db/schema.ts` add `log_sources.cf_auth_failures` to the already-generated 0030, while the 0031
  snapshot does not carry that column. If committed like this, the next `drizzle-kit generate` emits `ADD COLUMN cf_auth_failures` again
  (duplicate column on any database that ran the edited 0030), and a database that ran the old 0030 never gets the column.
- Fix: put `cf_auth_failures` in a new migration (0032) instead of editing 0030, or regenerate 0031 after the 0030 change so its
  snapshot carries the column.

---

## Questions settled with no finding

1. Profile fix: never saves without the click (`applyOfficeFix` / `go` only on the button); a phone of another country is never
   rewritten; service areas are not read or written; an ambiguous city (Hyderabad: IN PK) falls to the phone only when the phone is one
   of the city's countries; a missing phone and an unknown city propose nothing. Save path: run start `member` on the server, form hidden
   for read-only users, Link building box for admins. Wrong-country case in L1.
2. MS365: the plain text replaces the raw answer in the dialog and on the card; no credential is in any message (nodemailer / IMAP
   answers carry codes and hosts only); the stored `lastError` keeps the raw text as before. The "Sign in with Microsoft" button renders
   only when `/mail-providers` reports `ms_graph` enabled; the text without it promises support will switch it on, which is true only
   once the owner registers the Microsoft app (owner check, not a code defect). Wrong-password case in M3.
3. Credit check: units are credits throughout (`available`, forecast rows in credits a month, weekly share / 4.33, pulse / 30); dates in
   the site's time zone for the notice; only active sites; non-enforced, empty and paused companies are skipped; once per episode, cleared
   when covered, flag written before the mail (no storm on the 10-minute pass); `ki_refresh` rows appear in the forecast only when
   `kiAutoRefreshOn` (platform switch + On + site setting) and are not charged in the week check. The `billing.ts` merge kept both A1
   (`shortfallStep`, imports) and A3 (`kiRefresh` in both `autopilotRows` calls). Audit charge in M1.
4. Report delivery default: only the two company-create paths (`routes/orgs.ts`, admin `createUser`); agency client workspaces are created
   in `services/agency.ts`, untouched; off when SMTP is not configured; `deliveryLastRunAt = now` so no empty first digest. Not-ready
   reports are held by `deliveryDecision` on both paths. Per-report e-mails in H1.
5. First cycle: off monitors are read from the engine row (default on only when the row is missing); sites older than 7 days are
   skipped; not checked before 24 hours; one check per site (stored, then never again), so no hourly storm; recipients
   `config.platformAdmins` = `PLATFORM_ADMIN_EMAILS`; admin routes behind `guard`. Index coverage in M2.
6. Mark as fixed: the row is read and written by this website's domain + the message id, after `siteAccess` checked the site belongs to
   the company; `member` and up (client roles rank below `member`); written to the audit log (`alerts.fixed`, registered); a
   watch-owned alert is refused with 409 `closes_itself`. Gap in M6.
7. CMS button: client roles get no `cmsSend` (server) and viewers see no button (web); the publish route needs `member`; the button always
   sends `mode: 'draft'`; blockers, placeholders and the "never replace a live page" rule are the publish route's own; a page already
   live gets nothing.
8. KI refresh: switch default off (`KI_AUTO_REFRESH`, timer not started when off); Off and Trial sites never start (`kiRefreshStep`);
   paused, credit-paused, unverified and disabled excluded; never two KI runs while one is going; a failed run waits 24 hours; at most 2
   automatic tries per kind in 30 days (no endless retry); refused starts held a day; `startedBy: 'auto'` books the charge as autopilot.
   Credits check in M4; holds in L6.
9. Copy: no em dashes, curly quotes or ellipses in the new customer strings of A1, A2, A3 or R1 (only `app/API.md`, developer docs,
   uses "…" path prefixes as before); no stock AI phrases found; no vendor, table or credit names on the monthly summary page.
10. Migration 0031: see L7.

R1 (monthly summary), questions from the coordinator:
- "After", never "because": the composer says results are shown beside the work; links won are "after we asked"; no causal wording
  found. The "after we asked" pairing does not check that the link was first seen after the pitch (it matches any won domain), minor.
- Same-day-count comparison: both months over the same first n days, not compared when a day is missing on either side; so-far
  summaries compare to the same days of the previous month. Google's delay is mentioned, but see M5 for the real cause and the frozen
  figure.
- Rank moves: a move counts only when two readings in a row agree and the second falls inside the month; failed checks (-1) are left
  out; desktop only.
- Tenant isolation: the POST route uses `siteAccess(..., 'member')` + `requireVerified`; every read is filtered by the site's id, the
  company's id, or the site's own domain in the engine. The share page passes `readMonthlySummary(payload)` (field by field) and nothing
  else of the row.
- Duplicates: in-process guard and a 10-minute reuse window for "so far"; whole-month uniqueness gap in L4.
- "So far" never delivered: `deliveryDecision` holds `month_so_far` on every path, including the manual "Send it now" (`force` keeps the
  readiness rule); only the whole month calls `deliverReport`.
- Nothing internal on the client page: sources are named in client words ("Our weekly Google results checks", "Google Search
  Console"); no credits, costs or vendor names.

---

## Fixes (2026-12-16, branch `lg/fx-app`)

Every finding was read at its cited place first; all 14 were confirmed and fixed (L7 was a stale working tree: the chain is consistent).
Paths are under `app/`.

| Finding | Change (file:line) | Pinned by |
|---|---|---|
| **H1** per-report e-mails for summary companies | `server/src/services/reportDelivery.ts:349` returns before any send or log row unless the company chose `each` (`deliversOnArrival`, `shared/src/report-delivery.ts:330`); `force` ("Send it now") is unchanged. `:498` a failed per-report retry of a company that moved to a summary (or off) stops being picked up. **Also found and fixed:** the per-report log upsert (`:304`) named a partial unique index without its predicate, so every per-report row (each, "Send it now", retries, holds) threw 42P10 in Postgres after the mail had gone; it now passes `targetWhere`. | `server/test/deliveryOnArrival.test.ts` (weekly: nothing at callback, one digest; daily / monthly held; `each` sends; force sends and logs one row, a second force updates it; retry stops) |
| **M1** audit counted every week | `server/src/services/billing.ts:954` `companyUpcomingCharges` takes each website's engine cycle row; `:1009` the week check reads it with `loadCycleRows`; no row / unreadable = the audit is left out, never guessed. | `server/test/credits.test.ts` "the 7-day credit check follows each website's own cycle row" (mid-month key: no audit; new month: audit; no row: no audit) |
| **M2** false "Index coverage did not arrive" | `shared/src/first-cycle.ts:54` Index coverage is owed only when `indexMonday`; `:64` `indexRunBetween` (a Monday 05:15 run on the engine's clock, America/New_York, with 2 h for its report, inside the window); `server/src/services/firstCycle.ts` passes it. The engine's own calendar is used, not the site's zone, because the engine decides `monday` in its zone (`IX_Diagnose.js:32`). | `shared/src/first-cycle.test.ts` "Index coverage is owed only after a Monday run" |
| **M3** 535 5.7.3 called "blocked" | `shared/src/outreach.ts:442` 5.7.57 and a bare 535 5.7.3 leave the blocked set; `:461` `ms365AuthRefusal` = blocked / refused / null (refused only on Microsoft's SMTP host when known, so on-premises Exchange keeps the raw answer); `:469` `ms365RefusedText` (password or app password first, then the organisation's rule, Sign in with Microsoft only when enabled, the server's answer kept). Used in `server/src/routes/linkBuilder.ts:79` (create / update), `:143` (Test) and `server/src/services/outreachJobs.ts:82` (send). | `shared/src/ms365-blocked.test.ts` (updated: 5.7.57 / 5.7.3 not blocked; new `ms365AuthRefusal (M3)` block) |
| **M4** automatic refresh refused by the reserve | `server/src/services/billing.ts:422` `creditCheck(..., { autopilot })`: checked against the whole available balance and the automatic-work limit (new reason `autopilot_limit`, message `:446`, web title `CreditRefusal.tsx`); `server/src/services/runs.ts:441` passes `startedBy: 'auto'` (KI refresh, level-3 ladder and research starts). `server/src/services/kiRefresh.ts:89` a refusal for credits is e-mailed to the billing contacts once a month per website, the daily retries stay. | `server/test/credits.test.ts` (reserve case: the automatic start passes and is quoted; on-demand limit not applied; `autopilot_limit`), `server/test/kiRefresh.test.ts` "M4: ... told once a month" |
| **M5** whole month made on the 1st with ~24 days of search | `server/src/services/monthlySummary.ts:303` `searchCoversMonth` (a site report received after the month carries its last day); `:357` the job waits for it until the 10th (`MONTHLY_SUMMARY_SEARCH_WAIT_DAYS`), catch-up to the 12th; websites without Search Console on the 1st; made once, sent once. `shared/src/monthly-summary.ts:377` the note names our weekly reading and the days covered in both months. Copy "made on the 1st" changed to "early next month, once the search figures for the whole month are in" (report page, card, delivery hold, marketing feature + changelog line). | `server/test/reviewAppFixes.test.ts` M5 block; `shared/src/monthly-summary.test.ts` (note wording) |
| **M6** Mark as fixed on unknown page watch codes | `shared/src/alert-fix.ts:152` a page watch row closes by the watch unless its code is known and not `watch` (the person-closed and good-news codes keep their rule). | `shared/src/alert-fix.test.ts` "an unknown page watch code is closed by the watch" |
| **L1** profile fix proposes a contradicting country | `shared/src/profile.ts:183` a stored country is replaced only when the phone's calling code points to the new one too; otherwise nothing is proposed (the save's message still asks a person). The older test "the city wins over the phone" (Multan / UAE / +971) now expects no proposal, by this rule. | `shared/src/profile-office-fix.test.ts` (Dublin with +1 and local phone, Multan, no phone) |
| **L2** two credit e-mails in one pass | `server/src/services/billing.ts:995` `shortfallStep(..., { send })`; `:1085` when the level notice goes out, the week's lines ride in it; the episode is still recorded. | `server/test/credits.test.ts` "the level notice and the week check in one pass" |
| **L3** summaries for disabled companies / stopped websites | `server/src/services/monthlySummary.ts:345` the job skips disabled companies and websites never tracked; `:359` a non-active website gets one only when it has something done or won; `:297` a summary with nothing done or won and any summary of a disabled company is stored but not delivered. | `server/test/reviewAppFixes.test.ts` L3 block |
| **L4** duplicate whole-month summaries | `server/src/services/monthlySummary.ts:206` `storeOnce`: transaction-scoped advisory lock on the request id, existence check, insert; only the call that inserted delivers. No index (a unique index could fail on rows already stored); no migration needed for it. | `server/test/reviewAppFixes.test.ts` L4 (two makers at once: one row, one delivery) |
| **L5** "What changed" against Trial readings | `server/src/services/kiRefresh.ts:235` the read leaves out `summary.trial` reports and reports whose callback `mode` is `trial` (older rows without the mark). | `server/test/reviewAppFixes.test.ts` L5 block |
| **L6** holds per process | Persisted: `sites.ki_refresh_hold` (`{ until, noticeMonth }`, migration `0032_launch_gaps_review.sql`, additive nullable `jsonb`), written by `kiRefresh.ts:84`, read with the in-memory hold. Two servers can still both start in the same instant (no lock); production runs one server and `maxAutoTries` bounds it (known limit). | `server/test/kiRefresh.test.ts` "L6: after a restart ..." |
| **L7** migration chain | Verified on this head: `drizzle-kit generate` said "No schema changes" before L6; 0030 SQL and both 0030 / 0031 snapshots carry `cf_auth_failures`. Comments "(A1, 0030)" corrected to 0031. After L6: one new migration 0032 (`ALTER TABLE "sites" ADD COLUMN "ki_refresh_hold" jsonb`), journal idx 32. | drizzle-kit |
