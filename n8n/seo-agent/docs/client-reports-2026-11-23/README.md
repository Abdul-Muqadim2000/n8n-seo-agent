# Client report 2026-11-23 (techand.ai): "the CRM ladder is stuck" - one search, one page, on every path

Private working files (investigations, plan with addenda, handoffs, reviews, integration log, repair scripts, client note drafts):
`~/seo-agent-secrets/client-reports-2026-11-23/` (BRIEF, INV_1_prod_scan, INV_2_app, INV_3_engine, PLAN, HANDOFF_E1/E2/A1/A2/L/F/R1/R2,
REVIEW_A1/ENGINE/APP, INTEGRATION, BASELINE, CLIENT_NOTES, tools/).

## What the client saw, and what we found (verified on production first)
- The CRM ladder (`lad_mw0goinsniv1`) had nothing left to write: 2 of 5 pages live, 1 stopped (our check advised against it), 2 set aside
  by our 11-10 repair with a note promising a re-plan no code did. The app said "every page is written".
- We wrote the same CRM guide twice: run 13215 (11-12, AI question "crm service provider in uae", meant to improve /dynamics-365-crm-uae,
  published by the client at /insights/dynamics-365-crm-uae) and the ladder's main page (11-16, started by the client's Write now, which sent
  no page to improve; published at /crm-service-provider-uae).
- The production scan found the family on both sites and all four ladders, and a worse sibling: on 11-19 a striking refresh rewrote techand's
  ERP main page (/insights/is-microsoft-dynamics-365-an-erp-system, 3,414 impressions in 28 days) for "evergreen erp cloud dynamics 365".
  devaicon: three rungs for one search, one published at a -2 copy; dead cadence runs left "started" rows and a question "writing".

## Root causes
RC1 app Write now sent no existing page (climb.tsx); RC2 the engine assumed a ladder target is always new; RC3 our own published pages were
invisible to duplicate checks until the weekly sitemap read; RC4 the content log stored the caller's page, not the run's, so no consolidation
step fired, and the publish path overwrote the ladder's address; RC5 a ladder with no pages left had no state and no way forward; G1 refreshes
could rewrite a page another search owns; G2 a rung could be mapped onto a sibling rung's page; G6 dead runs never closed.

## What changed (build sections 202-206)
- One page-action rule (`v5/code/_site_pages.js` SP, app copy generated): which page a run writes or improves, decided by the engine whatever
  the caller sent; our published pages count as site pages at once; market-aware same search (`LRU.sameSearch`, "emirates" alone is not the
  country); same search also by stored results (3 of top 7).
- One ownership check (`SP.mayRefresh`): no refresh, adoption, AI-ranking step or manual run rewrites a page for another search.
- One kept-page rule (`SP.consolidation`, K0-K4): never the home page, a copy goes into its original, the page Google shows is kept, a client's
  move is followed unless it lands on a duplicate, done pairs stay done; one direction, recomputed, no flip.
- App page plan (`shared/src/page-plan.ts`, server guarantee in `runs.ts`): every path carries the page; a separate page needs an audited
  acknowledgement (`page.new_instead`); `page.owned` warning.
- Publish path records improves_url / moved_from / consolidate_json, writes the page row at publish, reads the owner's search on the live page.
- "Two pages for one search" step (`index_merge`), checked daily.
- Ladders: status `no_pages_left` with the reasons and Ways forward (add pages, improve the main page, plan it again: the old ladder is
  archived only once the new plan is saved and the new one takes its place; idempotent); archived ladders stay archived.
- Dead page runs close every 5 minutes (12 h rule) with a plain note; holds name their real holder; dropped plan items keep a line.

## Checks
Engine harness 20901 / 0 (baseline 20573 / 1); app typecheck 0, shared 1851, server 2365, web 453 (baseline 1756 / 2315 / 441). Three
independent reviews (A1: 0 High; engine: 5 High; app: 3 High), all fixed in rounds R1 / R2 and re-tested.

## Deployed 2026-11-24
- Backup `gs://alaventra-prod-backups/pg/2026-11-24/{app,n8n}-2026-11-24T082830Z.dump`. Production == last deploy (fix/cr17-ki-size) before
  (fingerprints computed on the VM: 0 workflows differ).
- Engine `deploy_engine.py --no-build --apply` from fix/cr23-integration 511e215e: 6 columns (seo_content_log existing_page_source,
  published_title, published_h1; seo_ladders improves_url, moved_from, consolidate_json), 20 updated, 29 published; production == build (0) after.
- API on the VM at 511e215e (git bundle over SSH: the VM has no GitHub credentials), healthy; rollback image `alaventra-app:rollback-a029c875`
  (two oldest rollback images removed for disk, 77% after).
- Web: PR #75 (owner merges).
- Live, $0: the new dispatcher closed techand content log 61-63 and requeued AI question 23 by itself at 08:38; the merge steps:
  techand /crm-service-provider-uae -> /insights/dynamics-365-crm-uae and /dynamics-365-crm-uae-2 -> /dynamics-365-crm-uae; devaicon
  /services/ai-app-development-companies-2 -> /services/ai-app-development-companies (needed again), its four earlier moves stay done.
- Repairs: repair_f `--only=seo_ai_targets:20` (ERP question off the CRM guide), repair_l (rows 48/49 notes; devaicon ladder settings 12
  re-archived). NOT run: repair_e1.py (encodes the old direction; R1 finding), repair_e2.py (not needed).

## Owner
- Send the client notes (CLIENT_NOTES.md): techand restores the ERP guide's previous text; both sites add the listed 301s.
- Merge PR #75. Rotate the SEO API key (its header appeared in an investigation tool output, never in a file).
