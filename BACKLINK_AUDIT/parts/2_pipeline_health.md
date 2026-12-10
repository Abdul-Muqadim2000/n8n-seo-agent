# Part 2: Pipeline health (Phase 1, Agent 2)

Read-only audit of production on 2026-12-10 (app Postgres, n8n Postgres incl. stored execution data, app container logs, VM container
list, one free Bing Webmaster read). Private evidence: `~/seo-agent-secrets/backlinks-2026-12-10/2/` (SQL dumps, node outputs, log
excerpts; contact addresses, hook tokens and the ops webhook URL stay there).

## 0. The headline, corrected

"243 drafted outreach rows" is not what production holds. `seo_link_outreach` has 243 rows, but only **19 carry a written e-mail
sequence**, and **18 of those 19 are `needs_edit`** (held by the engine's draft gate). Exactly **one** row is `drafted` (approvable): a
techand pitch written 2026-10-25, before today's signer rule.

| status (both sites) | rows | what it means |
|---|---:|---|
| not_fit | 154 (63%) | left out (31 + 45 "competitor", 23 "competitor_list", 23 off_topic, 11 listing, 9 page_gone, ...) |
| needs_contact | 26 | no e-mail address found |
| recheck | 14 | waiting for a second read |
| held | 3 | no matching page of ours |
| **needs_edit** | **18** | sequence written, **held by the gate** |
| drafted | 1 | approvable (techand, theadroit.in, 2026-10-25) |

SQL: `select domain,type,status,count(*) ... from "data_table_user_SMcIb15chDy7wVgT" group by 1,2,3` (dump `outreach_summary.txt`).

## 1. One backlink attempt, end to end (techand.ai, timesofdubai.ae, run 2026-12-10)

| step | code | production evidence | result |
|---|---|---|---|
| 1. Prospect found | `LB_Source_Requests.js`, `LB_Page_Requests.js` | Link Builder exec **24354** (2026-12-10 01:34 UTC, `integrated`, started by the cycle dispatcher), `Fetch LB Sources` 4 answers, `Fetch LB Pages` 9, `Fetch LB Second` 18 | works |
| 2. Qualified | `LB_Assemble.js` | 49 outreach rows saved this run: 41 not_fit, 5 ready (`LB Report` summary) | works (quality is Agent 1/3's area: this "resource page" is a news item about a COO appointment, see P2-12) |
| 3. Contact | `LB_Assemble.js` (own-domain contacts) | `LB Writer Input` job 1 has an editorial address on timesofdubai.ae | works |
| 4. Our page + anchor | `_outreach_kit.js` `pickTarget` | target `/insights/evergreen-erp-in-dynamics-365-cloud`, anchor = page title | works |
| 5. Drafted sequence | `LB_Writer_Input.js:26-33`, prompt `v5/prompts/link_outreach.txt:6` | `signer: "[Your name], Tech&"` (the business profile's author is a team / company name on both sites, so no person is known) | every step signed `[Your name]` |
| **6. Draft gate** | `LB_Draft_QA.js` -> `_draft_qa.js` (twin of `app/shared/src/draft-qa.ts:122`) | `LB Draft QA` verdict: `HELD ["needs you: [Your name]", "needs you: [Owner: confirm quote]"]`; row saved `needs_edit` | **BREAK 1** |
| 7. App picks it up | `app/server/src/services/linkBuilder.ts:227-249` (`linkBuildingData` reads `seo_link_outreach` through the n8n API) | the app shows it as "Needs your edit" | works, but there is nothing approvable |
| **8. Approval** | `linkBuilder.ts:286-324` (`approve`): `draftGate` on the edited text, `409 draft_held` at :310 | devaicon: two `POST .../link-building/approve` on **2026-12-08 14:52 and 14:55 UTC, both 409** (app log req-1ey, req-1fn; 87-101 ms, before any MX lookup, no suppression row written, mailbox active with postal address) -> almost certainly `draft_held`. techand: nobody opened the Link building page in the log window (2026-12-06 to now) | **BREAK 2: 0 sequences ever** |
| 9. Sender | `outreachJobs.ts:79-135` `senderTick` (every minute, `LINK_BUILDER_JOBS` on: log "link-building sender and inbox jobs on" at every start) | `outreach_sequences` 0, `outreach_messages` 0, both mailboxes `last_send_at` null | never reached |
| 10. Inbox / Reply Reader | `outreachJobs.ts:237-268` `pollTick`; `SEOagentReplyRd1` | IMAP polling works: both mailboxes `last_poll_at` 2026-12-10 12:09, `last_uid` advancing, `last_error` empty. Reply Reader: 0 executions in the 14-day window (nothing to read) | idle, healthy |
| 11. Won check | Backlink Monitor `Verify_Requests.js` + `linkBuilder.ts:139` `settleWonSequences` | prospects: 0 contacted, 0 won on both sites | never reached |
| 12. Impact | `LB_Assemble.js` impact rows -> `seo_link_impact` | 13 rows saved in 24354; link readings only for links nobody pitched (peppol.org, tracxn.com) | runs, measures nothing we built |

The same holds in every Link Builder run still on record (n8n keeps 14 days, `EXECUTIONS_DATA_MAX_AGE=336`):

| exec | site | ready | written | gate verdict | `[Your name]` among the holds |
|---|---|---:|---:|---|---|
| 19164 (11-27) | devaicon | 2 | 2 | 2 held | 2 / 2 |
| 21574 (12-03) | techand | 5 | 2 | 2 held | 2 / 2 |
| 21986 (12-04) | devaicon | 6 | 5 | 5 held | 5 / 5 |
| 24354 (12-10) | techand | 5 | 3 | 3 held | 3 / 3 |

**12 sequences written by Claude in four weeks, 12 held, 12 of 12 for `[Your name]`.** 4 of the 18 `needs_edit` rows are held for
`[Your name]` alone (digitalz.ae, phantomcore.io, dubaitop10.ae, pixxicrm.com); the rest also carry `[Owner: confirm ...]` brackets the
writer adds because the business facts lack a proof point, or a false "AI tell" (P2-3).

### Why nothing can get past the hold today

1. The engine signs `[Your name]` whenever the profile's author is not a person (`LB_Writer_Input.js:26-33`). Both clients' profiles
   name a team / the company. But the app **already knows the sender**: every e-mail carries the mailbox's own name in the footer
   (`app/server/src/services/mail.ts:114`, `signatureName || fromName`). Nobody substitutes it.
2. The only place a held pitch can be fixed is the approve dialog (`app/web/src/pages/site/_components/links/drafts.tsx:321-356`): the
   person must find and rewrite `[Your name]` in all three steps and every `[Owner: ...]` bracket, then approve. There is no prefill.
3. An edit is never saved: no route writes an edited draft back (grep `needs_edit` in `app/server/src`: only the refusals).
4. "I sent it myself" refuses every `needs_edit` row outright (`linkBuilder.ts:390`) and gates the **stored** text, not the person's edit
   (`linkBuilder.ts:401-405`), so a client who sends a fixed pitch from their own mail cannot record it.
5. Automatic mode only takes `drafted` rows (`outreachJobs.ts:285`) and would hit the same gate inside `approve()`; neither site uses it
   (`sites.link_settings = {}` = approve mode).
6. Fixing the profile later does not heal the 18 rows: a row with a `sequence_json` is never re-drafted (`LB_Assemble.js:519,526`).

## 2. Other pipeline health findings

- **Bing Webmaster key on production is invalid.** `Fetch Bing Sites` answers `{"ErrorCode":3,"Message":"ERROR!!! InvalidApiKey"}` in
  Backlink Monitor 21973 (devaicon) and 24340 (techand) and in AI Growth 24347 (`Fetch Bing Sites (Growth)`, so URL submission to Bing
  is dead too). The key in the local `n8n/.env` is **valid** (free `GetUserSites` from the VM: devaicon.com and techand.ai, both
  verified), so production's credential `SEOcredBingWebm` holds an old key (the 2026-11-28 key rotation was applied locally, the prod
  push was left to the owner). Ledger effect: `seo_backlinks` rows with source `bing` = **0 of 1,392**, ever. No ops alert was raised
  (`seo_ops_alerts`: none for Bing).
- **The report blames the client for it.** `Link_Merge.js:15` re-parses `'{}'` when the HTTP node already returned the parsed body, so
  `Message` is lost and `error` is empty; `BL_Report.js:57` then checks `in_account === false` before `error` and tells the client "site
  not in the Bing account: add it ...". Both sites are in the account.
- **Common Crawl source is off on production by design** (`deploy/gcp/compose.prod.yml:7-8`, `deploy/gcp/load_secrets.sh:66` force
  `SEO_LINKGRAPH=off`; no `linkgraph` container on the VM: `docker ps` lists app, n8n, runners, postgres, caddy, gotenberg, searxng).
  `seo_link_graph` = 0 rows; the report still lists "Common Crawl web graph" as a data source (`BL_Report.js:113`).
- **Search Console link upload is stale**: `seo_link_imports` last rows 2026-10-26 (techand, 6) and 2026-11-05 (devaicon, 11).
- **Listings checklist cannot answer**: 33 of 36 `seo_listings` rows are `unknown` with an empty note (G2, Capterra, Clutch, Crunchbase
  for techand, ...). By design a blocked check is never "missing" (`_listings.js:2-5`), so `listings_missing` is 0 in every report and
  the client is never asked to list anywhere.
- **Schedules fire.** The cycle dispatcher starts each monitor once a week per site (techand Wednesday, devaicon Thursday, ~01:08 UTC
  backlinks, ~01:34 UTC Link Builder); all 8 runs in the window `success`, none failed or cancelled. aragtibile.com is unverified and has
  no `seo_sites` / `seo_monitors` row, so it is never scheduled (expected).
- **Silent node errors (`continueRegularOutput`)**: only page-fetch TLS errors (expired certificate, host mismatch) on 1 item in
  `Fetch Linking Pages` (21973), `Fetch LB Pages` (24354), `Fetch LB Second` (21986), plus 403 / 404 answers; handled as unreadable pages.
  No credential failure other than Bing.
- **Overlap**: at 2026-12-10 01:39 the main workflow (exec 24352) failed with "timeout exceeded when trying to connect" to n8n's own
  Postgres pool while the Link Builder (24354) and two other runs were in flight (error handler exec 24357, alert delivered).
- **App jobs** run: the container restarted 8 times since 2026-12-05 (deploys) and logs "link-building sender and inbox jobs on" each
  time; no `outreach` / `mailbox` warnings in the logs. Mailbox DNS: SPF pass, DKIM not found, DMARC none on both (the sender allows it:
  SPF alone passes `canSend`, `linkBuilder.ts:249`), a deliverability risk once sending starts.
- **Cost**: each Link Builder run spends ~$0.02 of Claude on pitches that cannot go out (24354 settled $0.0239).

## 3. Defects

| id | sev | where | evidence | proposed fix |
|---|---|---|---|---|
| P2-1 | **High** | `n8n/seo-agent/v5/code/LB_Writer_Input.js:26-33`; `app/server/src/services/linkBuilder.ts:286-310`; `app/web/src/pages/site/_components/links/drafts.tsx:321-330` | 12/12 sequences of the last 4 runs held for `[Your name]`; 0 `outreach_sequences` ever | The sender is the mailbox, not the profile: treat `[Your name]` (and the signer line) as a slot. Engine: write the signature as a token (e.g. `{{sender}}`) the gate does not count as a bracket. App: fill it from the chosen mailbox's `signatureName \|\| fromName` (+ real job title) in the dialog and in `approve()` / `autoApproveTick` before `draftGate`. Re-run the gate on the 18 stored rows so the 4 name-only rows become approvable at once |
| P2-2 | **High** | `app/server/src/services/linkBuilder.ts:390,401-405`; no save route | "I sent it myself" refuses every `needs_edit` row and gates the stored text; an edit in the dialog is never persisted | Add `PATCH .../link-building/drafts/:prospect/:type` that saves the edited steps back to `seo_link_outreach` (Site Admin action) after `draftGate`, flipping `needs_edit` -> `drafted`; let manual-sent use the edited text |
| P2-3 | **High** | `app/shared/src/draft-qa.ts:57` and its engine twin `n8n/seo-agent/v5/code/_draft_qa.js:13`; applied to the whole body at `draft-qa.ts:193` | ziwo.io (24354) held for "uses how we found them" because techand sells **Copilot Studio** (its own facts list it); akii.com (devaicon) held for quoting their page's "AI Visibility Score" | Skip words inside quotation marks and the site's own service / product names (facts) before testing the AI-tell rule; same for the "ranking" rule on quoted titles ("Top 10 ...") |
| P2-4 | **High** | prod credential `SEOcredBingWebm` (n8n on the VM) | `InvalidApiKey` in 21973, 24340, 24347; local key valid from the VM; 0 bing rows in the ledger; AI Growth Bing submission skipped | Owner: push the rotated key to production (`load_secrets.sh` / credential sync), then one free `GetUserSites` check |
| P2-5 | Med | `n8n/seo-agent/v5/code/Link_Merge.js:15`, `BL_Report.js:57` | the report tells the client to add a site that is already in the Bing account | Read the error from the parsed body (`r.Message` / `r.ErrorCode` when `r.d` is absent); in the report, show the API error before the `in_account` note; call `ErrorCode 3` "our Bing key is invalid (on us)" |
| P2-6 | Med | `Bing_Requests.js:4`, `Bing_Sites.js`, error handler | a dead source for weeks raised no ops alert | Emit one ops alert (`seo_ops_alerts`) when a configured free source answers an auth error (Bing InvalidApiKey, Ahrefs 401/403, Jina 401/402), as W07-A does for the page reader |
| P2-7 | Med | `LB_Assemble.js:519,526` (`ready` excludes rows with `sequence_json`; `stillOld`) | the 18 held rows will never be re-drafted after a profile fix | When the profile / facts change (or on a "Rewrite" action), re-queue `needs_edit` rows whose only holds are brackets |
| P2-8 | Med | `app/server/src/app.ts:143-145` (4xx answered without a log line) | the two devaicon approval refusals left no reason anywhere (no log, no `audit_events`) | Log `code` + `held[]` of every 409 on link-building routes and write an `outreach.refused` audit event |
| P2-9 | Med | `n8n/seo-agent/v5/code/_listings.js:2-5`, `LB_Assemble.js:345-373` | 33/36 listings `unknown`, empty note, `listings_missing` always 0 | Ask the client once ("are you on Clutch?") and store the answer; use free `site:` search results as evidence of a profile; never leave `note` empty |
| P2-10 | Low | `LB_Assemble.js:525-534` | report "to_draft 5" while the writer got 2 jobs (21574) | Count `to_draft` after the `stillOld` filter |
| P2-11 | Low | `deploy/gcp/compose.prod.yml:7-8`, `BL_Report.js:113` | Common Crawl off in prod, still named as a data source | Drop it from the report's data line and coverage table when no `seo_link_graph` rows exist |
| P2-12 | Low | `LB_Assemble.js:173` `OK.isResourcePage` | timesofdubai.ae "Electra Announces Key Leadership Appointments" and two BarTender software pages qualified as resource pages for "dynamics 365 erp system" (24354) | Hand to the prospect-quality agent: require outbound links to several third-party sites on topic |
| P2-13 | Low | n8n Postgres pool | main workflow 24352 failed with a pool timeout while 4 runs overlapped (01:39 UTC 12-10) | Stagger the dispatcher's 01:xx starts or raise the pool size |

## 4. What I could not check

- The exact 409 text of the two devaicon approvals (not logged; inferred `draft_held`, see P2-8).
- Anything before 2026-11-26 in n8n (executions pruned after 14 days) and before 2026-12-06 in the app log; the monthly full backlink
  run (2026-11-26) and so whether the Ahrefs key still works (DR values exist on 1,188 ledger rows, date unknown).
- The sender, Reply Reader and won check end to end: never exercised in production, and the limits forbid sending.
- The app's API answer for the Link building page as the clients see it (no client session used).
