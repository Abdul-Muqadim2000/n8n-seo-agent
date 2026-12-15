# Launch gaps: plan (2026-12-16)

Inputs: SURVEY_A_gap_doc.md (code, gap doc), SURVEY_B_backlinks.md (code, backlinks spec), the production read (private: ~/seo-agent-secrets/launch-gaps-2026-12-16/SURVEY_C_production.md),
RESEARCH.md (market + fact check, URLs). Branch `launch/gaps-2026-12-16`, stacked on the owner's pre-launch audit (commit 42f8bde5).

## 1. Verdict on the two documents (short)

Already built (the documents think it is missing): Sign in with Microsoft (Graph; only the Azure app + 3 env vars are missing on
production), IndexNow for every new / changed page (needs the client's key file), the profile consistency check (the one-click fix is
missing), low-credit warnings + forecast, AI reply draft (Reply Reader), contact finder on the prospect's own domain, disavow list from
spam labels, several mailboxes per company, directory statuses + live check, competitor traffic and referring-domain counts, lost-link
reasons and actions, data report, "What your new links did".

Wrong or risky (we will not build as written, RESEARCH.md has the sources): toxicity score (Google has no notion of toxic links; disavow only
after a manual action or bought links), automatic directory submission (spam policy), a JavaScript tracking snippet for AI crawlers (bots
do not run JS: server-side only), a pasted Ahrefs API key (Ahrefs Connect terms forbid shadow databases; CSV upload of the customer's own
site is fine), full guest articles written before the editor says yes (cost + article-marketing risk: pitch topics first), "link insertion"
with anything offered in return, counting guest-post links as followed wins, refresh of every page after 4-8 weeks (new pages that never
ranked and old pages that decay need different rules; and it must use rank-protect's states), the Ahrefs price list as API access.

Section 4 (Rankings) and the stalled-page refresh belong to the rank-protect branch (another session, in progress).

## 2. Owner items found (not code)
- **One live client runs out of credits this week** (details in the private production read); the schedule pauses at 0. Grant / sell
  credits before its next cycle. (Automatic top-up is "armed" for every company but no pack is chosen, so it never asks.)
- Microsoft 365 mailboxes: register a multitenant Entra app (Mail.Send, Mail.Read, offline_access, User.Read), publisher verification,
  set MS_OAUTH_CLIENT_ID / _SECRET / _TENANT on production. SMTP AUTH Basic is disabled by default for existing tenants end of Dec 2026.
- devaicon profile: country PK with a Sharjah address and +971 phone (the new "Fix it" button will offer the one consistent set).
- 16 pitches wait for an edit, 0 outreach e-mails ever sent; techand removed its mailbox on 2026-12-14.
- devaicon: critical alert open since 2026-11-30 (redirect to a broken page /capabilities/intelligent-systems-data).
- Production disk 87% (2.5 GB free).
- Both live sites use the Asia/Karachi time zone while both businesses target the UAE.
- KI is "on" for both sites since 2026-11-13 but has never run since (no refresh job; see A3).

## 3. Packages

Wave 1 (parallel, each in its own worktree off this branch):
- **A1 app, launch fixes**: profile "Fix it" (one consistent office); 535 5.7.139 plain message + Microsoft button in the error state;
  credit check "available < the next 7 days of scheduled charges" naming the run; report delivery default weekly e-mail for NEW
  companies; first-cycle delivery check (expected stages vs received, admin view + ops alert).
- **A2 app, alerts and apply**: a fix line (+ guide id) per alert condition on the Alerts page and in Slack / Teams / webhook lines;
  Search Console mail alerts get a lifecycle hint; "Send to your CMS" on content publish recommendations (reuse annotatePublishNeeds).
- **A3 app, research refresh**: monthly KI + competitors refresh job from `ki_refresh` (credit guard applies; platform switch
  KI_AUTO_REFRESH default off until the owner prices it), "what changed" card (new / gone topics, verdict and volume moves).
- **B1 app, link import + approve**: UTF-16 / BOM decoding, Ahrefs (and Semrush / Moz / Majestic) columns by header name incl. DR and
  nofollow / ugc / sponsored, source label, merged / new / duplicate counts, a monthly "upload a fresh export" reminder; re-check the
  dead link at Approve for broken-link pitches (real 404 / 410 / dead domain only, redirects followed, 5xx = hold).
- **E1 engine, competitor homepages**: find why every competitor run read 0 homepages on prod; fix; fallback reader for the rest.

Wave 2:
- **B3 engine + app, competitor link intelligence**: per chosen competitor (max 5) referring domains with source / target / anchor /
  authority / spam / method group, domains shared by 2+ competitors, CSV export, "Make a pitch", weekly new-link alert; cost capped.
- **C1 app, AI crawler data without uploads**: Cloudflare GraphQL Analytics connector (scoped token, free plan), server-side snippets
  (Cloudflare Worker, Next.js middleware, WordPress PHP) to the existing push endpoint, guide update (Logpush on self-serve plans since
  2026-10-02), AI fetches next to AI citations per URL.
- **R1 app, monthly client summary**: one shareable page per site per month, "what we did" and "what it won" (evidence only).
- **B4 engine, weekly mentions + community**: brand mentions weekly in the light watch; Reddit / community threads through results pages
  (site:reddit.com), never the Reddit API.
- **B5 engine, directory finder for any country / niche**: data file per country + category, curated, follow / nofollow labelled.
- **M1 marketing + changelog + tutorials backlog** for every shipped, customer-facing change.

Later (owner decisions or dependencies): Stripe auto top-up (G-1), GitHub PR "Apply" (owner GitHub App), stalled-page refresh and
competitor-moved alert (after rank-protect merges), weekly mini-audit on changed pages, per-automation credit budgets, guest article agent.

## 4. Rules for every package
- Worktree off `launch/gaps-2026-12-16`; copy n8n/.env + app/.env from /Users/abdul.muqadim/alaventra-launch (build refuses without).
- Engine: edit v5/ sources + build_*.py only; build exit code checked; harness in the agent's own container; new Data Table columns
  through ladder_common.py. App: shared / server / web tests + typecheck in node:22-bookworm-slim. No AI tells in copy, no em dashes.
- Commit per functionality; no deploys, no prod writes; I merge, rebuild and test once per batch.
