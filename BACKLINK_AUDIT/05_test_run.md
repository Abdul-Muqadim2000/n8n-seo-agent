# 05. Test run: the upgraded pipeline on real production data, sending in dry-run mode

Phase 5, 2026-12-10, branch `backlinks-upgrade`. **Nothing was sent, submitted, fetched from a client's prospect, written to production or
paid for.** The production link rows were exported read-only (243 outreach rows, 195 prospects, 1,392 ledger rows, 36 listings; private
folder, not in the repo) and replayed offline through the new code.

## How it was run

| Check | What it exercises | Command |
|---|---|---|
| App dry run | The review queue's new send-time rules: the sender name filled from a mailbox, the draft gate with the false-hold fix, holds no edit can clear | `docker run --rm -v "$PWD/app":/app -v <exports>:/data:ro -w /app node:22-bookworm-slim npx tsx scripts/dryrun/link_dryrun.ts /data` |
| Engine dry run | The Link Builder's to-do routing, the ledger's real linking sites and unverified rows, the funnel per tactic | `docker run --rm -v "$PWD/n8n/seo-agent":/sa:ro -v <exports>:/data:ro node:22-bookworm-slim node /sa/dryrun/link_engine_dryrun.js /data` |
| Engine harness | Every Code node against fixtures, including the new scenarios BLB1-BLB7 (Link Builder) and BLC1-BLC8 (Backlink Monitor) built on anonymised production cases | see "Test results" below |
| App unit tests | shared / server / web, including the new review-queue, funnel and backlinks tests | see "Test results" below |

The dry-run mailbox signs as "Sam Example". The production sites table could not be read during the run (Google's API host was
unreachable from this machine), so the app dry run used each site's services and rivals as the audit recorded them (part 2C).

## 1. The review queue: pitches a client can approve (app dry run)

The engine has written 19 pitches in production; 18 of them are offered to the client (status drafted or held for an edit; one was later
refused as not a fit). Replayed through the new send-time rules, against the verdicts production holds today:

| | Production today | After the upgrade |
|---|---|---|
| Pitches a client can approve as they stand | **1** (theadroit.in) | **6** (theadroit.in, akii.com, ziwo.io, pixxicrm.com, digitalz.ae, phantomcore.io) |
| Held only for the sender's name | 4 | 0 (signed with the mailbox name); one of the four, dubaitop10.ae, is now refused before drafting because it charges to be listed |
| Held for a false "AI jargon" match (techand's own "Copilot Studio"; a quoted page title "AI Visibility Score") | 2 (akii.com, ziwo.io) | 0 |
| Held for a fact only the owner has ("[Owner: confirm: a client example]") or a missing quote of their page | 11 | 11, now editable, saveable and then approvable in the app |

The 11 that remain held are correct: the writer asked for a real proof point (a client example, an office detail) that is not in the
business facts on file. The client can now type it in, save, and approve; before the upgrade the app refused with no reason.

Sample, anonymised to public facts (techand.ai, prospect pixxicrm.com, an AI-cited page): stored status `needs_edit`, hold
`needs you: [Your name]`; after the upgrade the signature reads "Sam Example, Techand" and every check passes, so it appears as ready for
approval. Nothing is sent until a person approves it (or the site is in automatic mode, which no production site is).

One finding from this run fed back into the code: **dubaitop10.ae** (a "top 10" list in an AI answer) passed every check, but it charges
companies to be listed. The Link Builder now refuses lists that charge for inclusion as selling links (scenario BLB7).

## 2. Directories become to-dos, the ledger tells the truth (engine dry run)

| | techand.ai | devaicon.com |
|---|---|---|
| Opportunities checked | 115 | 128 |
| Directory / gap opportunities that become "do it yourself" to-dos (were "not a fit") | 2: partnerbase.com (links to intwo.cloud and visionet.com, not to us), softwaresuggest.com | 11: hiredeveloper.ae (links to 2 rivals, not to us), clutch.co, designrush.com, themanifest.com, techreviewer.co, topdevelopers.co, sortlist.com, selecthub.com, openedx.org, sap.com, brandmentions.pk |
| Funnel: found / worth a pitch / in the review queue | 115 / 31 / 11 before; 115 / 33 / 13 after | 128 / 28 / 7 before; 128 / 39 / 18 after |
| Sent / replied / won / live | 0 / 0 / 0 / 0 (nothing sent in a dry run) | 0 / 0 / 0 / 0 |
| Ledger rows shown as live before | 50 | 1,328 |
| Real linking sites (not spam, scraper or auto-report) | **5**: peppol.org, aocr.org, snnews.net, tracxn.com, vercel.com | **4**: crunchbase.com, zynbox.cloud (a sister site), five.co.in, github.com |
| Rows with no source page, now "unverified" (never "live") | 4 | 773 |

topsoftwarecompanies.co and appdevelopmentcompanies.co (each links to 3 rivals, not to us) are NOT to-dos after the review fixes: the
shared competitor classifier, part of the AEO engine and left unchanged, labels them "a competing provider". They stay in the manual
[review_queue/](review_queue/devaicon.com.md). Two of devaicon's to-dos look doubtful to a person: **sap.com** (a partner directory devaicon is unlikely to belong to) and
**brandmentions.pk**. Both come from rows the old engine had already labelled "a directory, add yourself to it instead". A to-do is only
ever shown to the client to decide; the review queue in [review_queue/](review_queue/) is the better-qualified list for the first month.

The funnel's "why nothing went out" line on the stored data reads: "Every pitch written waits for your edit (7 held; most often: fill in
[Your name]). Open Link building to fix and approve them." On the next weekly run the engine migrates those holds to the sender slot and
re-checks them, so that line moves on to the owner-fact holds.

## 3. Test results

| Suite | Baseline (`main` 6271fa7f) | After (`backlinks-upgrade`) |
|---|---|---|
| Engine harness | 21,543 passed, 2 failed (S56 G12 weekly-report date window; AD10 speed on a loaded machine) | **21,702 passed, 2 failed**: exactly the two that fail on `main` (S56 G12 date window, AD10 speed); after the review fixes |
| New engine scenarios | - | BLB1-BLB7 (Link Builder) and BLC1-BLC8 (Backlink Monitor): fail on `main`, pass on the branch (22 BLC assertions failed on the base) |
| App typecheck (shared, server, web) | clean | clean |
| App shared | 2,050 passed | **2,156 passed** (an earlier run had one timing failure in `linear-text`; alone it passes 18 of 18 on both `main` and the branch) |
| App server | `pagePlanRunDb` reported failing on the base code by two agents (not independently confirmed) | **2,514 passed**, 46 skipped, 1 failed (`pagePlanRunDb`, page-plan "Write now" run, not touched by this work) |
| App web | 648 passed | **650 passed** |

Not run: `app/scripts/outreach_e2e.py` (needs the local GreenMail mail stack, which is not running on this machine); the 2026-10-11 run of
it passed 31 of 31 and the send path itself did not change, only what reaches it.

## 4. Round 2 (2026-12-11)

| Suite | After round 1 | After round 2 (full runs on the merged branch) |
|---|---|---|
| Engine harness | 21,702 passed, 2 failed | **21,850 passed, 1 failed** (S56 G12 date window, fails on `main` too; AD10 speed passed this time) |
| New engine scenarios | - | R2E1-1..4 (Link Builder: junk per host, directory rule, unproven ideas, review fixes) and R2M-1..5 (main-workflow headroom, rolling checks, page lookup, mentions, readable rows only): each failed on the code before it |
| App typecheck | clean | clean |
| App shared | 2,156 passed | **2,161 passed**, 1 failed in the full run (`appCopy` Monday scan, a timing failure under load; passes alone) |
| App server | 2,514 passed, 1 failed | **2,506 passed**, 2 failed (`pagePlanRunDb`, failing before this work; `consistencyMore` D4 under load, 16 of 16 alone) |
| App web | 650 passed | **650 passed** |

Dry run on the production exports (same commands as section 1-2): the same numbers as round 1. Round 2 changes which refused sites can
become free-listing steps (appdevelopmentcompanies.co for devaicon; the dry-run script mirrors round 1's routing, the new rule is proven
on the real pages in harness R2E1-2) and how often our own check reads each link, not the pitches.

