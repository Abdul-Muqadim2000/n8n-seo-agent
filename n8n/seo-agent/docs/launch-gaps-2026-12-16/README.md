# Launch gaps overnight run (2026-12-16): report

Written for: the owner, the morning after. Branch `launch/gaps-2026-12-16` (worktree `/Users/abdul.muqadim/alaventra-launch`),
not pushed, not deployed. Files in this folder: PLAN.md (verdicts + packages), SURVEY_A_gap_doc.md, SURVEY_B_backlinks.md, RESEARCH.md
(market facts with URLs), LIVE_CHECKS.md, REVIEW_*.md, PROGRESS.md (timeline). The production read is private:
`~/seo-agent-secrets/launch-gaps-2026-12-16/SURVEY_C_production.md`.

## 1. Do these first (owner, not code)
1. **One live client runs out of credits this week** (details in the private production read). Its weekly schedule pauses at 0.
   Grant or sell credits before its next cycle. Automatic top-up is "armed" for every company but no pack is chosen, so it never asks.
2. **Microsoft 365 mailboxes**: register a multitenant Entra app (Mail.Send, Mail.Read, offline_access, User.Read; redirect
   `${APP_URL}/api/mailbox-oauth/callback`), do publisher verification, set `MS_OAUTH_CLIENT_ID` / `_SECRET` / `_TENANT` on production.
   The code is already built (since 2026-10-13); only the settings are missing. Microsoft turns SMTP AUTH Basic off by default for
   existing tenants at the end of December 2026, so every M365 customer will need this.
3. **No outreach e-mail has ever been sent**; 16 pitches wait for an edit; one client removed its mailbox on 2026-12-14.
4. **Keyword research and competitors have not run since they were switched on (2026-11-13)**: there was no refresh job. Run them once
   by hand per site, or price and switch on the new monthly refresh (`KI_AUTO_REFRESH`, about 100 credits a site a month at today's prices).
5. devaicon's profile mixes PK with a Sharjah address and +971 phone: the new "Fix it" box offers the one consistent office.
6. A critical alert has been open since 2026-11-30 on one client (redirect to a broken page).
7. Production disk 87% (2.5 GB free).
8. The uncommitted pre-launch audit of 2026-12-12 in the main checkout is now **commit 42f8bde5 on this branch** (as-is, minus its notes
   files; AUDIT.md lists tokens to rotate and stays out of git). Rotating those tokens is still yours.

## 2. What the two documents got right and wrong
See PLAN.md section 1 and RESEARCH.md. In short: about a third of the "gaps" were already built (Microsoft sign-in, IndexNow on every
new or changed page, the profile check, credit warnings, AI reply drafts, contact finder, disavow list, several mailboxes, directory
statuses, competitor traffic counts). Wrong or risky as written: a toxicity score (Google has no notion of toxic links), automatic
directory submission, a JavaScript snippet for AI crawlers (bots do not run JavaScript), a pasted Ahrefs API key (against Ahrefs'
terms; CSV upload is fine), writing full guest articles before the editor says yes, link insertions with anything offered in return,
refreshing every page after 4-8 weeks. Section 4 (rankings) belongs to the rank-protect branch another session is building.

## 3. What was built (branch launch/gaps-2026-12-16)
Each package was built in its own worktree, reviewed independently, fixed, and merged with `--no-ff`. Commit ids are in `git log`.

**Launch fixes (A1)**
- Business profile "Fix it": a profile that mixes countries (devaicon: PK + Sharjah + +971) gets one consistent office to confirm. Nothing is saved without the click.
- Microsoft 365 mailboxes: when Microsoft refuses password sign-in, the error says so in plain words and offers "Sign in with Microsoft" (shown only when it is configured).
- Credits: a warning when the balance does not cover the next 7 days of scheduled work, naming the run that will not happen (`organizations.credit_shortfall`).
- Report delivery: new companies get a weekly e-mail summary to the owner by default, only when mail is configured.
- First-cycle check (`FIRST_CYCLE_CHECK`): 24 hours after a new website is set up, the expected reports are compared with what arrived. Admin card plus ops alert.

**Alerts (A2)**
- Every alert carries a "what to do" line (page, Slack, Teams, webhook) and a guide.
- "Mark as fixed" on alerts the client closes; open alerts show their age.
- Search Console mail alerts (manual action, security issue) get their own guides.
- "Send to your CMS as a draft" on "Publish the page" recommendations.

**Research refresh (A3)**
- Monthly keyword research and competitors refresh (`KI_AUTO_REFRESH`, default off until priced).
- "What changed since the last research" cards.

**Backlink file import (B1)**
- Reads UTF-16 / BOM / tab files and Ahrefs, Semrush, Moz and Majestic columns by header.
- Keeps DR and link type, shows counts by source, and reminds the client monthly to upload a fresh export.
- Broken-link pitches re-check the dead page at Approve.

**Competitor homepages (E1)**
- Why production read 0 competitor profiles: nothing was chosen at run time, and a bug dropped the profile of a kept chosen competitor.
- Fixed both. Homepages the plain read cannot open go once through the page reader (max 8 a run, about $0.001 a page).

**Competitor link intelligence (B3)**
- Per chosen competitor (max 5): referring sites with anchor, authority, spam and method group; sites shared by 2+ competitors; CSV; "Make a pitch".
- Weekly new-link alerts for the first 3 competitors.
- DataForSEO filters checked live on 2026-12-16. Cost ceiling about $0.38 a site a month.
- New table `seo_competitor_links`.

**AI crawler data without uploads (C1)**
- Cloudflare GraphQL connector: scoped token, works on the free plan, one pull per hour per source, paced.
- Server snippets for Cloudflare Worker, Next.js and WordPress (server side: bots do not run JavaScript).
- AI fetches shown next to AI citations per page. Migration 0030.

**Mentions, communities, directories (B4 + B5)**
- Brand mentions every week in the light watch (free search).
- Reddit / Quora threads from results pages, shown as "Join the conversation" (never the Reddit API).
- A curated directory finder for any country and niche (`v5/data/listings.json`), follow / nofollow labelled, never auto-submitted.

**Monthly client summary (R1)**
- One page per website per month: what we did and what it won, evidence only.
- Shareable link, PDF, delivered like a report (`MONTHLY_SUMMARY_JOBS`).

**Marketing (M1)**
- Changelog 4.29 and capability lines.
- A tutorials backlog row (video-skills repo, pushed).

**Not built (decisions or dependencies)**
- Stripe auto top-up.
- GitHub PR "Apply".
- Stalled-page refresh and competitor-moved alert (after rank-protect).
- Weekly mini-audit on changed pages.
- Per-automation credit budgets.
- Guest article agent (pitch topics first).

## 4. Tests and reviews
- **Reviews:** three independent reviews, all findings fixed and merged. Each fix table is in its file.
  - REVIEW_C1_B45.md: AI crawlers, mentions, directories.
  - REVIEW_ENGINE.md: 0 High, 3 Medium, 5 Low.
  - REVIEW_APP.md: 1 High, 6 Medium, 7 Low, plus one bug the fixer found.
  - The High: report e-mails went out for every report even on the weekly digest. Combined with the new weekly default, every new owner would have got about six e-mails on setup day. Now a report is e-mailed on arrival only when the company chose "As each report arrives".
  - The fixer's bug: the per-report delivery log write failed after each e-mail had already gone (Postgres 42P10), so "Send it now" errored after sending.
- **Engine harness:** 22,617 passed, 5 failed on the final branch.
  - The 5 (S12 level-3 cadence x2, R90 x3) also fail on the starting commit. Their stored results pages from 2026-10-14 are now past the 60-day window: aged test data, not a product defect.
- **Build:** exit 0, and a rebuild gives the committed files byte for byte. Main workflow 15,305,669 bytes (guard 15.5 MB).
- **App tests:**
  - Typecheck clean.
  - Shared 2,387 / 2,387, server 2,733 passed (50 skipped), web 675 / 675.
  - One web test only timed out under load; its limit is raised.
  - Migrations 0030-0032: `drizzle-kit generate` reports no pending change.
- **Paid checks (LIVE_CHECKS.md, $0.08 in all):**
  - DataForSEO's combined new-link + spam filter is accepted live.
  - The monthly and weekly competitor reads on real competitors: costs $0.0276 / $0.0244, as budgeted. Their answers are now a harness fixture that pins the link-dump rule.
  - Page reader fallback: clutch.co is read, and g2.com's challenge page is refused.
- **Not run:**
  - A whole weekly cycle on an isolated copy of production: it needs about 15 GB free and this Mac had under 10 GB with load 40-100 all night. Every new paid call was checked one by one instead. The first real weekly run after deploy is the end-to-end check.
  - The Cloudflare connector against a real Cloudflare account: no token.

## 5. Deploy (not done)
Order: backup, API, engine, web. Never on a Monday morning (weekly runs).
**Rank protection:** the rank-protect branch also changes the engine. Whoever deploys second must merge the other into their branch, rebuild, and node-diff production first.
1. **Merge:** `origin/main` into this branch (it already contains 4214eff6), push, PR into main. Merging main deploys the web on Vercel.
2. **Backup:** the production database (as in earlier deploys, `pg/<date>/*.dump`) and both env files.
3. **API:**
   - Migrations 0030 (log_sources Cloudflare columns), 0031 (organizations.credit_shortfall, first-cycle state) and 0032 (sites.ki_refresh_hold) run at server start. All additive.
   - Settings:
     - `KI_AUTO_REFRESH`: default off. Switch it on only after pricing the refresh, about 100 credits a site a month at today's prices.
     - `MONTHLY_SUMMARY_JOBS`: default on, free.
     - `MS_OAUTH_CLIENT_ID` / `_SECRET` / `_TENANT`: once the Entra app exists.
   - The first-cycle check has no switch; it alerts `PLATFORM_ADMIN_EMAILS`.
4. **Engine:**
   - `deploy_engine.py` (dry run, node diff against production, then `--apply`). It runs sync_tables, which adds:
     - the new table `seo_competitor_links`;
     - `seo_link_imports.dr` / `rel`;
     - `seo_ai_growth.community_json`.
   - Changed workflows: main, Backlink Monitor, Keyword Intelligence, AI Growth, Link Builder, Site Admin, and the ones that carry the shared kits (Site Tracker, Rank Tracker, Content Cadence, AI Visibility / Pulse, Keyword Check, Page Finalize, Reply Reader, Link Assets).
5. **After deploy:**
   - The next Backlink Monitor run reads competitors' links: about $0.45 a site a month with 5 competitors.
   - On the light week, check the "new competitor link" alerts.
   - Re-run Competitors once per site so the fixed homepage reads fill the profiles.
6. **Customer-facing:**
   - Changelog 4.29 is in the web build.
   - Tutorials backlog rows were added (video-skills repo) for the new screens; no filming, per the revamp rule.
