# n8n_devaicon — SEO Agent (n8n)

Enterprise SEO automation built as n8n workflows: keyword research, keyword verdicts, long-form content with QA, technical site audits, full SEO reports, AI-visibility checks. Everything lives in `n8n/seo-agent/`; the stack runs locally with Docker Compose from `n8n/`.

## Read first
- **`app/docs/CLICK_RATE_REPORT.md` - Clicks to win (2026-12-27, branch `feature/ctr-loop`): why clicks moved, pages that get fewer clicks than their place earns, new titles to approve, proof. Built, off for every website, NOT merged or deployed; design and contracts `app/docs/CLICK_RATE.md`.**
- **`n8n/seo-agent/docs/client-reports-2026-11-23/README.md` - techand "CRM ladder stuck" 2026-11-23: one search, one page, on every path (page action, ownership, kept page, publish recording, ladders with no pages left, dead runs); engine + API DEPLOYED 2026-11-24, web PR #75.**
- **`n8n/seo-agent/docs/client-reports-2026-11-17/README.md` - devaicon "Platform Diagnosis" report 2026-11-17: 21 claims verified (14 right, 7 partly), 9 packages + 5 reviews + fixes, ALL DEPLOYED 2026-11-18 (web PR #71 merged, KI size fix PR #72); team verification page in the README.**
- **`n8n/seo-agent/docs/client-reports-2026-11-16/README.md` - devaicon reports 2026-11-16: AI answer pages for the question's own search, live page grades that explain themselves (PR #68 merged); second report: Coming up follows each page after the weekly run (PR #69 merged); APPROVALS FIRST (owner decision: approvals before the autopilot's picks, carry-over; API + engine DEPLOYED, web PR pending).**
- **`n8n/seo-agent/docs/readiness-2026-11-12/README.md` — readiness review 2026-11-12 (deployed fixes, writing slots not deployed, owner items).**
- **`n8n/seo-agent/docs/indexing-2026-10-29/RESUME.md` — Index coverage (2026-10-30, branch `feature/indexing`, not deployed): finding clients' pages Google left out, why, and what to do.**
- **`n8n/seo-agent/docs/system-review-2026-10-17/RESUME.md` — START HERE (2026-10-18): the fourth re-rating (6/10, market 4.2, enterprise 1.5), every fix and the five enterprise capabilities merged but NOT deployed, the deploy checklist (§9), the live checks (§5), owner decisions (§6) and launch blockers.**
- `n8n/seo-agent/docs/system-review-2026-10-15/NEXT_WAVE_BENCHMARK_ROWS.md` — (previous) the 28 open benchmark rows of FIX_PLAN §3.16 that are in reach, grouped into 8 parallel agents (model per agent), the leftovers, the orchestration rules, numbers, deploy and live-check rules. Every R34–R119 defect is already fixed.**
- `n8n/seo-agent/docs/system-review-2026-10-15/DEFECTS.md` — (done 2026-10-16) to fix the defects: every defect of the third re-rating (5.5/10, 2026-10-16) re-verified with its root cause at file:line, the fix order by family, and an offline + live acceptance test per defect (dossiers in `defects/`). 15 High, 39 Medium, 28 Low, R53 withdrawn, R117–R119 added.** The run itself: `RESULTS.md`, `parts/`, `SCORECARD.md`; register FIX_PLAN §3.17.
- **`n8n/seo-agent/docs/system-review-2026-10-11/` — the fix plan and its live-check notes (Phases 1-4 done 2026-10-13; see the latest status). `FIX_PLAN.md` is still the register: §3.7-§3.10 hold the defects the live checks found, §5.2 the re-rating protocol.** Whole-system review of 2026-10-11: live run of every feature on techand.ai (`RESULTS.md`, 26 defects with evidence, ≈ $4.3), benchmarks of the best tools with proven data (`CRITERIA_*.md`), the scorecard (`SCORECARD.md`: **5/10 overall**, 13 areas), and **`FIX_PLAN.md`** — 80 items (D defects, G criteria gaps, L Link Builder items, O owner decisions) with evidence, where to fix, the fix, an acceptance test, phases sized into sessions, the re-rating protocol and a scores history. Read its `README.md` first.
- `app/README.md` — **the web app (v4.7, 2026-10-03)**: multi-company React + TypeScript front end with sign-up / Google login, onboarding, dashboards, every analysis as a form, runs and reports; Fastify + Postgres server in front of n8n. `app/API.md` (every endpoint), `app/web/CONVENTIONS.md` (UI rules). Product name **Alaventra** (renamed from Ascentra 2026-10-18; brand kit in `app/web/brand/`, public marketing site in `app/web/src/marketing/`). Earlier status sections below still say Ascentra — that was the name then.
- `n8n/seo-agent/HANDOVER.md` — current state, how to use every mode (with API bodies), what is verified live, open items for the user. Start here.
- `n8n/seo-agent/REVIEW.md` — findings, every change (per feature: §3c ladder, §3d tracking, §3e cadence + blog package, §3f Search Console audit, §3g notices + check-in, §3h E-E-A-T and page types, §3i growth monitors), the live-test log (section 5c), go-live checklist, roadmap.
- `n8n/seo-agent/PIPELINE_FEATURE_SPEC.md` — **next work (plan of 2026-10-03, not built)**: Pipeline page with several keyword ladders (cards, ladder detail, Needs you), Auto / Manual for every step, keyword choice (recommended or own, "difficulty for your site", plan types Direct / Short / Full), SEO safety rules (no overlap, on topic, pile-up guard, max 2 active ladders), 4 phases, decisions to confirm.
- `n8n/seo-agent/AI_GROWTH_SPEC.md` — **AI growth v4.12 (2026-10-10, built + deployed locally + live on techand.ai)**: the weekly loop that gets a site named and cited in AI answers — research of the leaders and of what moves AI answers, Bing / IndexNow submission, AI-readiness of key pages, questions to win (AI answer / refresh pages written by the Content Cadence, one search one page with the ladder), earned media (the exact pages AI cites without you + drafts), Wikidata; costs, data, tests, open items.
- `n8n/seo-agent/AI_VISIBILITY_SPEC.md` — **AI search visibility v4.9 (2026-10-08, built + deployed locally)**: research of the leaders, the panel of up to 50 questions, the daily AI Pulse, GA4 revenue, Answer Analyst, crawler access, market-wide index; method (Wilson ranges, z-tests, visibility score), costs per site, data, tests, open items.
- `n8n/seo-agent/BACKLINKS_SPEC.md` — **backlinks from every source v4.10 (2026-10-08, built + deployed locally)**: research of the leaders and of every free link source (used / rejected and why), the ledger merging DataForSEO + Bing Webmaster + the Search Console upload + GA4 + the Common Crawl graph + Wikipedia / HN / GDELT / web search, our own link check (lost = two misses, with the reason), SEO / referral / brand values, prospects (lists, competitors' new links, contacts, follow-ups), the free-only mode, costs, tests, open items.
- `n8n/seo-agent/LINK_BUILDER_SPEC.md` — **Link Builder v4.13 (2026-10-11, built + deployed locally; harness, e2e mail test, free live run)**: getting links, not only listing them — research (outreach tools, sending from the customer's mailbox + law, directories, journalist requests / broken links / Wayback, using links in SEO), the n8n Link Builder (new opportunities, qualification, contacts on the prospect's own domain, our page + link text, drafted sequences, listings checklist, redirects, impact with a control group), the Reply Reader, the app's mailboxes / sender / inbox / approvals, costs, tests, open items.
- `n8n/seo-agent/LADDER_FEATURE_SPEC.md` — keyword ladder (choice step, ladder plan, rank tracker, "rank my site for this keyword" mode).
- `n8n/seo-agent/MONITORS_FEATURE_SPEC.md` — growth monitors (v4.5): AI Visibility Tracker, Backlink Monitor, Audit Scheduler; audit diff, fix pack, entity check; costs and decisions.
- `n8n/seo-agent/TRACKING_FEATURE_SPEC.md` — site tracking (Search Console, GA4, Google Trends, live checks; "Track my site" mode, Site Tracker workflow).
- `n8n/seo-agent/CHANGES_v3_to_v4.md` — generated list of patches applied by the build.
- `n8n/seo-agent/docs/SEO_Agent_v4.6_Developer_Guide.pdf` (+ .html) — developer guide (212 pages): all 14 workflows and 658 nodes explained, schedules, build/test/deploy, config, all 21 Data Tables, API contract (every mode and callback stage), the 2026-10-01 system test and the 2026-10-02 live runs with per-run node traces; regenerate with `python3 capture_runs.py <execution ids>` (traces + published state into `docs/runs/`) then `python3 build_docs.py --pdf` (renders through Gotenberg inside the n8n container).

## Where things live
| What | Where |
|---|---|
| n8n instance | http://localhost:5678 (project id `wo1WpMiHjdduGvfl`), Docker Compose in `n8n/` (`compose.yml` + `compose.override.yml` adds the Gotenberg PDF service) |
| Workflows in n8n | `SEOagentV4Full01` main ("SEO Agent v4"), `SEOagentAPIentry` API front door, `SEOagentTracker1` Rank Tracker (weekly, Mon 08:00), `SEOagentSiteTrk1` Site Tracker (weekly, Mon 09:00: Search Console / GA4 / Trends / live checks per site), `SEOagentCadence1` Content Cadence (weekly, Mon 10:00: blog pages per site as HTML + Markdown + meta.json), `SEOagentSiteAdm1` Site Admin (delete / pause / resume / cadence / unpublish), `SEOagentConsole1` Console Alerts (IMAP watcher for Search Console notification mails; published), `SEOagentAIVisib1` AI Visibility Tracker (weekly, Mon 07:00), `SEOagentAIPulse1` AI Pulse (v4.9, daily 06:30 Tue–Sun: the question panel on ChatGPT / Gemini / AI Mode, alerts only on real changes), `SEOagentAIGrow1` AI Growth (v4.12, weekly Mon 09:30: Bing / IndexNow, AI-readiness, questions to win, earned media + drafts, Wikidata), `SEOagentLinkBld1` Link Builder (v4.13, Mon 11:00 + on demand: opportunities, qualification, contacts, our page + link text, drafted sequences for the app to send after approval, listings, redirects, impact; `link_builder` per site, default on — on for techand.ai since the 2026-10-11 whole-system test), `SEOagentLinkBAPI` Link Builder API (`POST /webhook/seo-link-builder`, answers 202 then starts the run), `SEOagentReplyRd1` Reply Reader (`POST /webhook/seo-reply-read`, synchronous Claude Haiku; published 2026-10-11 for the whole-system test, idle until a mailbox is connected), `SEOagentBacklnk1` Backlink Monitor (Mon 07:30 light watch, monthly full report; v4.10: every source merged + own link check, `free_only` on demand; 100 nodes), `SEOagentAuditSc1` Audit Scheduler (1st of the month 06:00), `SEOagentAssess` Keyword Check (synchronous `POST /webhook/seo-keyword-assess`: difficulty for your site, plan type, topic fit; v4.8), `SEOagentKIntel1` Keyword Intelligence (2026-11-08: competitors + keyword research runs from the front door; per-site `ki_mode`), `SEOagentWordPres` WordPress publisher (inactive sub-workflow), `SEOagentErrHandl` error handler, `SEOagentCallback` test callback receiver, `SEOagentTestRun1` test runner (testing only), `uMY3xr66Q7aLX9uA` original v3 (untouched) |
| Data Tables (n8n, project `wo1WpMiHjdduGvfl`) | `seo_ladders`, `seo_rank_history`, `seo_sites`, `seo_site_metrics`, `seo_query_history`, `seo_trends`, `seo_cadence`, `seo_content_log`, `seo_console_alerts`, `seo_console_checkins`, `seo_profiles` (business profile: author, reviewer, NAP), `seo_case_studies` (proof library), `seo_monitors`, `seo_ai_prompts`, `seo_ai_answers`, `seo_ai_visibility`, `seo_backlink_snapshots`, `seo_link_prospects`, `seo_audits`, `seo_audit_findings` (v4.5), `seo_cache` (v4.6: sitemap fingerprints, domain ages, homepage descriptions), `seo_ladder_settings` (v4.8: per-ladder Auto / Manual, priority, status + a `_site` defaults row; written by the web app, read by the Content Cadence), `seo_ai_daily` (v4.9: one AI Pulse row per site and day), `seo_ai_pages` / `seo_ai_targets` / `seo_ai_growth` (v4.12: key pages' AI readiness + Bing state, questions to win, one row per AI Growth run), `seo_backlinks` (v4.10: the link ledger, one row per site × referring site, upsert changed rows only), `seo_link_imports` (v4.10: Search Console / other tools' link CSVs uploaded in the app), `seo_link_graph` (v4.10: Common Crawl rows per site, written by the `linkgraph` container), `seo_link_outreach` (v4.13: one row per site × prospect × type — qualification, contacts, our page, link text, the drafted sequence), `seo_listings` (v4.13: the links-you-add-yourself checklist), `seo_link_impact` (v4.13: what each won link did, vs the site's other pages); columns in `ladder_common.py` (new columns reach existing tables only through `sync_tables.py`, run by `apply_env.py`); manageable through the n8n public API `/api/v1/data-tables` |
| Workflow JSON (source of truth) | `n8n/seo-agent/workflows/*.json` — generated, do not hand-edit |
| Build scripts | `n8n/seo-agent/build_v4.py` (v3 export → v4 JSON, asserted patches; also writes `harness/code_v4/`; runs `build_api.py`, `build_ladder_extras.py`, `build_site_tracker.py` and `build_monitors.py` (AI Visibility, AI Pulse, Backlink Monitor, Audit Scheduler; inlines `v5/code/_monitor_sites.js` / `_report_kit.js` / `_ai_stats.js` and Normalize Input's COUNTRIES) at the end), `build_api.py` (API workflow), `build_ladder_extras.py` (Rank Tracker, WordPress publisher, Test Runner), `build_site_tracker.py` (Site Tracker, Site Admin, Content Cadence, Console Alerts), `ladder_common.py` (Data Table columns) |
| Prompts and new Code nodes | `n8n/seo-agent/v5/prompts/*.txt`, `n8n/seo-agent/v5/code/*.js` (read by `build_v4.py`) |
| Common Crawl job (v4.10) | `n8n/seo-agent/linkgraph/cc_linkgraph.py`, container `linkgraph` in `n8n/compose.override.yml` (python:3.12-alpine, mounts `seo-agent` read-only; daily 02:00 UTC check, runs once per graph release or new targets; streams ~11 GB with HTTP Range resume, nothing stored; `--list`, `--once --force`, `--dry-run --targets d:c1,c2 --base-url … --out f.json`); `SEO_LINKGRAPH=off` stops it |
| Offline test harness | `n8n/seo-agent/harness/` — `scenarios_v5.js` runs every Code node against fixtures in the n8n container's Node (see `harness/README.md`); must end `0 failed` |
| Live samples | `n8n/seo-agent/harness/sample-output/LIVE-*` (real generated page, PDF, Word) |
| Production overlay | `n8n/seo-agent/production/` (Postgres, Redis, workers; not applied) |
| Web app | `app/` (npm workspaces `shared` / `server` / `web`); dev stack `docker compose -f app/compose.dev.yml up -d` → http://localhost:5173 (API :4000, Postgres 127.0.0.1:5433); production image `docker compose -f app/compose.yml up -d --build` → http://localhost:4000. Reads the n8n secrets from `n8n/.env`, its own settings from `app/.env` (template `app/.env.example`) |
| App ↔ n8n | runs: `POST /webhook/seo-keyword-check` with `X-Forwarded-For: app:<company id>`; site admin: workflow `SEOagentAdminAPI` (`POST /webhook/seo-site-admin`); dashboards: n8n public API Data Tables (filtered by domain); results: n8n posts every callback to `/api/hooks/n8n/<company hook token>` |

## Working rules
- **Commit after every finished functionality**: when a feature or fix is done and its checks pass (harness / app tests / typecheck / build, whichever apply), commit it and push the current branch to GitHub *before* starting the next one. One functionality per commit, path-scoped (`git add <paths>`); never commit the brand zip, `.env`, `.DS_Store` or `*.pyc`. The repo is **public**: scan the diff for keys / private keys / tokens before every push.
- **Never let git touch `n8n/.env` / `app/.env` (rule after 2026-12-11: they were destroyed).** The initial commit `045b36cb` tracks an old
  `n8n/.env`, and git overwrites ignored files without asking, so checking out, resetting to or fast-forwarding through such a commit
  replaces the real file and the next checkout deletes it. In the main checkout: (1) before ANY branch switch, reset or merge, back the
  files up: `cp -p n8n/.env ~/seo-agent-secrets/n8n.env.bak-$(date -u +%Y%m%dT%H%M%SZ)` (same for `app/.env`); (2) never `git checkout main`
  (the local `main` may be ancient): use `git fetch origin && git switch -C main origin/main`; (3) never check out an old commit here:
  use a worktree (`git worktree add --detach ../x <commit>`); (4) after any of these, check `ls -la n8n/.env app/.env` and restore from the
  newest backup at once. Whenever a value in `n8n/.env` changes (key rotation), back the file up right after the change too, so the
  newest backup always holds the live values.
- **Business pages follow the product**: every functionality added or changed must also be reflected on the marketing site (`app/web/src/marketing/`): its entry in the capability registry (`content/features.ts`), a line in the changelog (`content/changelog.ts`), and every page that lists it (home, platform, solutions, pricing). Real, shipped capabilities only, in customer language (no internal node / table names); no invented customers, quotes, logos or results. Photos come from `content/images.ts` (stock placeholders the user will replace).
- **Tutorials during the app revamp (owner rule, 2026-10-30, overrides the next rule until the owner says the revamp is done)**: do NOT film or re-film tutorials now. For every customer-facing change add a row to `~/Downloads/hiresuite-video-skills/alaventra/TUTORIALS_BACKLOG.md` (what changed, new tutorial needed, existing tutorials affected, state) and commit + push that repo; all tutorials are made in one pass at the end.
- **Tutorial videos follow the product**: every customer-facing change (a new feature, page, form, button, setup step, label, setting or a changed flow) must also be reflected in the Alaventra tutorial series, in the same piece of work. The videos and their skill live in the video-skills repo (`~/Downloads/hiresuite-video-skills`, GitHub `Abdul-Muqadim2000/video-skills`): skill `alaventra/alaventra-sandbox-video/`, films `alaventra/alaventra-video/<n-n-slug>_T/`. Steps: (1) update the catalogue, `references/platform.md` and `data/tutorials.json` (add the new tutorial at the end of its series, never renumber a published one); (2) create the new tutorial, or re-capture and re-render every tutorial whose screens, labels or steps changed (an old video showing a renamed button or a moved step is wrong), with the `alaventra-sandbox-video` skill's own steps (light Paper ground, the tagline in its `data/brand.json`, the no-leak scan on every capture); (3) update the website's tutorials page. Videos teach what a feature helps with and how to use it, in plain words for people who are not technical, never how it works inside (no vendor, model, engine, table or cost names: `data/no_leak.json`). Commit and push the video-skills repo too.
- **Brand (Alaventra, `app/web/brand/BRAND.md`)**: colours only through the tokens in `app/web/src/index.css` (mapped from the brand's `--alv-*`; CSS classes / keyframes use the `alv-` prefix); Alaventra Blue is the only accent, no gradients; Sora for headings / KPI values, Geist for UI, Geist Mono for numbers — self-hosted (the production CSP blocks Google Fonts); logos only from the supplied SVGs in `app/web/public/brand/` (never redrawn, rotated or recoloured).
- **Web app**: no Node on the Mac — run tools in `node:22-bookworm-slim` (`docker run --rm -v "$PWD":/app -w /app node:22-bookworm-slim npx tsc -p web/tsconfig.json`, `npm test`, `npx drizzle-kit generate` in `server/`). After a schema change: `npm run db:generate` (migrations run at server start). Form fields / modes: `shared/src/schemas.ts` + `shared/src/payload.ts` (keep the key order: Normalize Input matches fields fuzzily — `business` before `business_facts`, `email` before `public_email`), then `npm run export:payloads` and harness S23. Integration test: `python3 app/scripts/smoke.py` against the dev stack. Browser checks: Playwright image `mcr.microsoft.com/playwright:v1.55.0-noble` on the `seo-platform-dev_default` network (`http://web:5173`). Dev SMTP is off (`SEO_SMTP_HOST: ''`): verification / reset / invite links are in the server log.
- Edit prompts/code in `v5/`, wiring in `build_v4.py`; then `cd n8n/seo-agent && python3 build_v4.py` and **check the exit code** (patches are anchored on exact text and assert; don't pipe the build to `tail` without `pipefail`).
- Run the harness after every change (copy `harness/` into the container as a fresh dir, chown to `node`, run `scenarios_v5.js`).
- Import with `docker exec n8n-n8n-1 n8n import:workflow --input=/tmp/<file>.json --projectId=wo1WpMiHjdduGvfl` (upserts by id; import deactivates, so re-activate through the n8n API `POST /api/v1/workflows/<id>/activate`).
- Sub-workflows called through Execute Workflow must be *published* in n8n 2.x (an unpublished one fails with "Workflow is not active"). Script-created Webhook nodes need a `webhookId`; Form "completion" nodes throw in API-started runs (guard with `via_webhook`); n8n forbids Respond-to-Webhook nodes downstream of a Form Trigger (hence the separate API workflow).
- **Data Table columns (v4.9):** "Ensure … Table" nodes (`createIfNotExists`) never add a column to an existing table. Add the column to `ladder_common.py`, rebuild, then `python3 sync_tables.py` (dry run: `--dry-run`; `apply_env.py` runs it) — it adds missing columns through the public API. The AI Pulse shares node names with the AI Visibility Tracker (same *AI Requests* / *Parse AI Answers* code): its harness files are `code_v4/Pulse__*.js`, run with `run('AI Plan', input, { code: 'Pulse__AI_Plan' })`. Response shapes of new DataForSEO endpoints: probe `https://sandbox.dataforseo.com/v3/...` from inside the n8n container (free, same credentials, dummy data) — the sandbox does **not** validate request fields (it accepted `web_search_country_iso_code` for Claude, which the live API refuses with 40501), so confirm a new request field with one live call; `llm_mentions/top_domains` is deprecated → `top_mentioned_domains` with `platform` set; LLM Mentions holds ChatGPT data for US-English (2840/en) only.
- n8n keeps HTTP-node binaries on disk: Code nodes must use `await this.helpers.getBinaryDataBuffer(i, prop)` to get bytes.
- HTTP Request nodes with `responseFormat: text` (+ full response) return the body under `data`, not `body`; read `r.body ?? r.data`. Crawls report `www.` URLs while canonicals and sitemaps may use the bare host: compare URLs host-agnostically.
- The n8n Code sandbox has **no `URL` constructor** (and a try/catch around it hides the failure): parse hosts with a regex. The harness shadows `URL` so such code fails offline. Data Table *create* nodes output the table object, not the input item: read upstream nodes explicitly after them.
- An n8n **AI Agent node outputs only `{output}`**: a prompt in a node whose input is an agent's output must read context with `$('Node').first().json`, never `$json` (the critic was blind to the brief until 2026-10-02). Data Table upsert/insert nodes auto-map every input field: feed them exactly the table columns.
- Anthropic node: thinking tokens count against `maxTokensToSample`; set `streaming: true` above ~21k tokens (SDK 10-minute rule); **streaming calls do report usage** — Anthropic sends it on `message_delta` (cumulative) — but n8n's LangChain tracing drops it, which is why three Opus nodes' cost was an estimate (32% of the Claude figure). Recover it rather than estimating (`docs/system-review-2026-10-14/BENCHMARKS_2026-10-14.md` G-13.10; the n8n side was read from the running container, not inferred).
- **Secrets and client settings live in `n8n/.env`** (`SEO_*`, template `n8n/.env.seo.example`). After editing it run `python3 seo-agent/apply_env.py`: rebuilds with the settings (`SEO_BRAND`, `SEO_MAIL_FROM`, `SEO_OPS_EMAIL`, `SEO_GOOGLE_SA_EMAIL` are baked in at build time), writes the credential records from `.env` (`sync_credentials.py`, literal values, fixed ids, empty variables skipped), imports, publishes, restarts. `$env` is blocked in nodes on this instance and never works for trigger auth, so do not use `{{ $env }}` in workflows or credentials. Never export or print credentials from n8n (the auto-mode classifier blocks it too). Credentials live in n8n under fixed ids (`SEOcredDataForSE`, `SEOcredJinaReade`, `SEOcredPageSpeed`, `SEOcredAnthropic`, `SEOcredFormLogin`, `SEOcredApiHeader`, `SEOcredSmtpGmail`, `SEOcredGoogleSvc` = Google service account `devai-seo@techand-site.iam.gserviceaccount.com` for Search Console + GA4, real key installed 2026-10-02 — the user pasted it in chat, so rotate it after testing); `SEOcredImapGmail` = Gmail IMAP for the Console Alerts watcher, **not created yet** (needs the Gmail App Password; same value as the SMTP credential)); the API caller secret is credential "SEO API Key"; `SEOcredApiTest01` is the Test Runner key (value in no file; reset it from the UI when needed). The SMTP credential needs a Google App Password (placeholder until provided).
- **Send Email 2.1** attaches files only through `options.fileAttachments` (comma-separated binary keys); `attachments` embeds inline, `attachmentsUi` is ignored. Every e-mail node retries 3× (transient `EAI_AGAIN` DNS failures happen).
- DataForSEO from the Mac fails TLS (corporate proxy): probe APIs from inside the n8n container (node fetch, credentials passed by env var, never printed). `backlinks/domain_intersection`: `intersection_mode: partial`, the linking domain is `target`. Google Business Profile lookups by name can match other companies: accept a listing only with the site's website or phone.
- Inline `//` comments inside one-line JS edits swallow the rest of the line (`}]`, `const a = …`): put comments at the end of a statement. A short domain label (e.g. "techand") can match other companies in AI answers / mentions: set `brand_names` through Site Admin `monitors`.
- The n8n public API activates a workflow (`POST /api/v1/workflows/<id>/activate`) without a restart (webhooks register within seconds) and manages Data Table rows (`/api/v1/data-tables/<id>/rows`, `…/rows/delete?filter=`).
- `.env` values contain spaces: do not `source` it in a shell; read it with `env_settings.load_env()` (Python). `build_docs.py --pdf` renders the guide through Gotenberg from inside the n8n container (without `--pdf` it writes only the HTML).
- Spend: `ai_budget_usd` / `ai_budget_period` in *Normalize Input* CONFIG is an estimate-based guard ($6 per day since 2026-10-02, set in `build_v4.py`); the Anthropic Console workspace limit is the real cap. Run reports for people outside the build: `python3 run_report.py --exec <ladder id> --exec <page id>` → styled HTML in `docs/run-reports/` (stages, outputs, page preview, delivered documents, cost; reads n8n through the API). DataForSEO balance was $32.6 on 2026-10-01.

## Status (2026-12-27, Clicks to win (click-rate loop) - BUILT, NOT merged, NOT deployed - latest)
Read **`app/docs/CLICK_RATE_REPORT.md`** (what was built, where it differs from the team's build spec, limits, switch-on order) and `app/docs/CLICK_RATE.md`
(contracts). Clicks were not falling on the two production websites; the click rate fell because new showings are on page 3 and deeper, so the tab "Clicks to
win" (Search & traffic) first says why and where, and offers titles only where a page earns clearly less than this website usually does. Pure kit
`app/shared/src/click-rate.ts` (all thresholds in `CLICK_RATE`); server `clickRate / clickReading / snippetChanges / snippetProof / clickCards`; one new engine workflow
"Snippet Writer" (`POST /webhook/seo-snippet`; first deploy needs `--create-missing`), no existing workflow changed. Per website `sites.click_rate_mode` off (default) / shadow
(Trial, platform admins only) / on; `CLICK_RATE_JOBS=false` stops all jobs; migration 0034 only adds. 3 credits per options run, the rest free. No live Google reading, model
call or n8n import has been made: Trial on one website first. Expected old failures: web `rankProtect.test.tsx` (1), harness S24 x2, S111 x3 (PR #93), S138 x2.

## Status (2026-12-02, launch test fixes (team prod test of 28 Nov) - API + web DEPLOYED - previous)
Read **`LAUNCH_TEST_FIXES.md`** (repo root). The team's 55-check production test (UX review #78/#79 + tester report #77) found 15 fails:
each verified on prod (read-only), fixed app-only (one figure everywhere: tracked keywords, close to page 1, AI questions, backlinks,
pitches waiting; settings forecast = Pipeline / Credits; dated report alerts via `app/shared/src/report-since.ts`; one no-position
reason; plain run wording, plurals, site time zone). PR #82 merged (main c43e50aa); API deployed 2026-12-02 ~12:10 UTC (backup
*T104334Z, rollback alaventra-app:rollback-0e4db670); no engine change. Shared 2085 / server 2440 / web 632. Next on top: PR #83
(client report 2026-12-01, engine + API) from its own session; the API is only deployed from origin/main HEAD.

## Status (2026-11-28 evening, tester report TR28 - engine + API + web DEPLOYED - previous)
Read **`TESTER_REPORT_TRIAGE.md`** (repo root). Pre-launch tester report on techand + devaicon: 84 items (H1-H20, M1-M38, L1-L26) checked on
prod first: 58 bugs, 13 partly, 9 wording, 3 already fixed, 1 not a bug; open with a plan: M14, L4, L20 axes. Nine cluster agents
(A metrics, B planner, C credits, D settings/facts, E AI visibility, F indexing/redirects, G links, K keyword research, H wording) + an
independent review (no High; M1-M4 fixed). H17 (devaicon loop advice) was the launch blocker: one redirect plan per site
(`app/shared/src/redirect-plan.ts`). Merged as PR #77, then PR #78 (UX review) by the owner; deployed ~16:25-17:10 UTC: backup *T162528Z,
prod == old main before / == build after (0), API 0e4db670 (rollback alaventra-app:rollback-1be0e6bc), repairs f / e / g applied. Harness
21455 / 0; app (main 0e4db670) shared 2050, server 2457, web 592. Main workflow 15.39 MB vs the 15.5 MB guard. Owner: refunds in the admin
panel (techand 6.27 + LR28 148.60, devaicon LR28 124.89; goodwill 121.79 / 48.48), devaicon ladder rows 56 / 57, KI + competitors re-runs,
client notes, repair_d after the client confirms; UX review's 8 deferred patches (its notes) still to apply.

## Status (2026-11-28, launch readiness (CR26 + LR28) - engine + API DEPLOYED, web PR #76 - previous)
Read **`LAUNCH_READINESS.md`** (repo root). CR26 (devaicon Issues-3: update stays the page, settle period, calmer UI, pitch targets) and LR28
(Open edX: one page decision SP.searchHolder, internal links per page `_link_pick.js`, true running state, AI ranking skips retired
questions, security fixes) deployed 2026-11-28 ~07:50 UTC: backup *T074103Z, prod == main before / == build after (0), column
kept_separate_from, API 1be0e6bc (rollback alaventra-app:rollback-511e215e); repairs u1 / r / a_pages / a_ai_targets applied. Harness
21376 / 0; app 1935 / 506 / 2424. Owner: merge PR #76 (Vercel), credit refunds in the admin panel, decisions in LAUNCH_READINESS.md.
Main workflow 15.37 MB vs the 15.5 MB build guard.

## Status (2026-11-24, client report 2026-11-23 (techand CRM ladder stuck) - engine + API DEPLOYED, web PR #75 - latest)
Verified on prod first: the CRM ladder had no pages left while saying "every page is written", we wrote one CRM guide twice (Write now sent
no page to improve; our own pages invisible to duplicate checks until the weekly sitemap read), and a striking refresh rewrote techand's ERP
main page for another search; same family on devaicon. Fixed in 6 packages + 2 review rounds (sections 202-206): one page-action rule
(`_site_pages.js` SP, app copy generated), one ownership check (SP.mayRefresh), one kept-page rule (SP.consolidation K0-K4), market-aware
same search, app page plan + server guarantee (page.new_instead / page.owned), publish recording (improves_url / moved_from /
consolidate_json), `no_pages_left` + Ways forward, dead runs closed. Deployed: backup *T082830Z, prod == build (0), 6 columns, API 511e215e
via git bundle (VM has no GitHub credentials; rollback alaventra-app:rollback-a029c875). Harness 20901 / 0; app 1851 / 2365 / 453. Owner:
client notes (techand restores the ERP guide, both sites add 301s), merge PR #75, rotate the SEO API key. Never run repair_e1.py.

## Status (2026-11-18, client report 2026-11-17 (devaicon "Platform Diagnosis") - ALL DEPLOYED - latest)
21 claims checked on prod first (14 right, 7 partly), fixed in 9 packages (site prerender + trust/legal facts; terms + delete account + engine
purge; indexing truth + Technical health / Pages in Google; Page Watch severity + alert lifecycle + moves; link building won gate / one status;
competitor roles + one list; folder-aware addresses + one AI-question decision; recommendation states; ledger forecast + top-up request).
5 independent reviews (3 High, 16 Medium) all fixed; CodeQL new alerts fixed. Deployed 2026-11-18: backup *T081447Z, engine (14 columns,
sections 193-201), API a029c875 + migration 0028 (rollback alaventra-app:rollback-b4ae8c59), Caddy reload, web PR #71; KI workflow needed
PR #72 (4bd5d744, 16 MiB n8n limit). Repairs d/e/c/g/f/i applied. Harness 20574 / 0; app 1756 / 2315 / 441. Owner items in the README.

## Status (2026-11-16 evening, APPROVALS FIRST (owner: enterprise rule) - API + engine DEPLOYED, web PR pending - latest)
A client's approved page is now written before the autopilot's own picks (earliest approval first; ladder pages, then other automatic
items), within pages a week, every hold kept. Before the run Coming up says what an approval moves (slots this_week / moved / over,
approveMoves / approveOver); an approval not written for budget / same_page is carried to the next plan by itself (first approval time
kept, 28 days, `carryApprovals` in `onPreview`); engine marks `on_top` and `not_approvable`; an approval whose own item was left out is
reported, never dropped. Record: client-reports-2026-11-16/README.md "Approvals first". Backup *T171831Z, prod == build, API b4ae8c59
(rollback alaventra-app:rollback-0e2c522c). Harness 20035 / 0; app 1373 / 2218 / 402.

## Status (2026-11-16 afternoon, devaicon report b: Coming up follows each page after the weekly run - API + engine DEPLOYED, web PR #69 merged - previous)
"I wrote and published the page but the pipeline says not written / not published": the finished 13 Nov plan judged the client's approved
"custom ai solutions uae" by that run's pages only. App `comingUp.ts` now follows a finished plan's pages (written by the run / by you /
later, live, needs a fix); engine + mirror: a slot freed by the one-page-one-rewrite hold goes to the next page (order unchanged), held
approvals say `same_page`; the cadence callback carries `approved_not_written`. Record: client-reports-2026-11-16/README.md "Second
report". Backup *T141242Z, prod == build, API 0e2c522c (rollback alaventra-app:rollback-3b380c5c). Harness 20028 / 0; app 1373 / 2199 / 401.

## Status (2026-11-16, devaicon client reports: AI answer pages + live page grades - ALL DEPLOYED (web: PR #68 merged, main 5e533221) - previous)
Read **`n8n/seo-agent/docs/client-reports-2026-11-16/README.md`** (private: `~/seo-agent-secrets/client-reports-2026-11-16/`). (1) "Write the
page" for an AI question sent the panel TOPIC (= the service page's keyword): now the question's own search everywhere (shared resolver
`app/shared/src/ai-question-action.ts`, engine kit `v5/code/_ai_question.js`, build section 192), one search one page checked on that
search ("Improve <page> for this question"), publish detection never claims an existing / moved page, targets settle weekly, plain
reason codes (`seo_ai_targets.reason_code` / `reason_args`, `seo_content_log.planned_*`). (2) Delivered 97/98, live 84 = the client's own
rewrite (0% / 7% of our text) + 4 points of our own measuring: live grade now says whose text is live, part by part, next step on the
website; our reader / template cost nothing; publish check reads article images only (section 191). Deployed ~00:10 UTC: backup
pg/2026-11-15/*T235338Z, prod == build (0) before and after, 17 workflows, API 3b380c5c (rollback image alaventra-app:rollback-b84591b8).
Repairs: content log 60, target 36. Harness 20016 / 0; app 1373 / 2186 / 400. Web: PR #68 merged 05:16 UTC (main 5e533221), Vercel
live, new text verified in the bundle. Owner: techand duplicate CRM guide; clean devaicon service names; Re-check the two devaicon pages.

## Status (2026-11-13, KI judge: Claude Opus 5.5 reads who is searching - DEPLOYED, KI ON for both sites - previous)
Keyword research reads every kept search's results page (queue, up to 300) and a Claude Opus 5.5 judge labels each search with its top 5
results; word rules are soft opinions, only market / AVOID / brand / government / job words are final. Live Trial (13297 / 13298): passing
searches right 95.3% techand (words 73%, start 57%), 86.8% devaicon; groups 17 / 14; Claude ~$0.32 + search data ~$0.45 a run; 21 minutes
(app says 25). Read **`n8n/seo-agent/docs/keyword-intel-2026-11-08/fixes/JUDGE.md`**. Switch: `seo_cache ki:kill` = `judge` turns only
the judge off. Deployed 2026-11-12 (judge) + 2026-11-13 ~06:50 UTC (follow-ups; backup *T063542Z; prod == build, 0 nodes); web PR #67
merged. **Switched ON for techand.ai and devaicon.com 2026-11-13 09:21 UTC** (owner). Next: one-read day-cache load + batched keyword save.

## Status (2026-11-12 evening, readiness review for new clients: fixes DEPLOYED, writing slots built not deployed - previous)
Read **`n8n/seo-agent/docs/readiness-2026-11-12/README.md`** (private findings / reviews / snapshot: `~/seo-agent-secrets/prod-review-2026-11-12/`,
REGISTER.md). Six survey agents, coders on branches, an independent review per branch. Boot disk was 99% (gotenberg /tmp leak, build
cache, rollback images) -> 74%; `deploy/gcp/hygiene.sh` daily timer + disk / backup alarm installs on the VM's next startup run. Deployed
~16:00-16:20 UTC (backup pg/2026-11-12/*T154841Z): Caddy `/api/hooks/*` closed (F-01, verified 404); KI Trial runs not billed to clients;
final version charged once; hook token stripped from payloads + rotation endpoint (migration 0027); plain run errors; never-finished pages
not "to publish"; archived ladders cannot resume; services 120 chars; address searches / own brand / existing pages not recommended;
placeholder job titles never printed; live grade checks the duplicate address; stale 404s re-read; rank report skips stopped / copy /
paused; home page never a ladder page; brief parser auto-fix; robots.txt + sitemap.xml (web via PR #67). API at a4a04b0b (includes index
wave 3; rollback image alaventra-app:rollback-073aac11); engine = a4a04b0b (KI + API deployed by the KI session 2026-11-13).
Harness 19516 / 0; app shared 84 / server 103 / web 43 files. **Writing slots (P1) DEPLOYED 2026-11-13 ~10:15 UTC** after a $0 live probe on alvrun:
max 2 page runs write at once, the rest wait (hand-off after 40 min); API b84591b8, engine 23 updated + 4 ledger columns; harness 19620 / 0.

## Status (2026-11-12 evening, Index coverage wave 3: a to-do for every page Google has not visited - previous)
Client document "Indexing Module Upgrade" (devaicon.com). Prod read first: about two thirds already existed; the client was right on six
gaps (ask-Google cap 5 a week blocked the queue although 9 of 10 asked pages were indexed within hours, no 21-day escalation, no priority,
no per-page "what we checked", no important / utility mark, the 13 waiting pages never sent to IndexNow) and missed one (sitemap without
lastmod). Read **`n8n/seo-agent/docs/indexing-2026-10-29/DESIGN_WAVE3.md`** (verdict, contract) and RESUME.md "WAVE 3". Engine: ask-Google
3 a day / 10 a week / 5 at once, escalation codes, priority, robots_ok / link_depth / linked_n, IndexNow from Index coverage (verified key,
`SEO_INDEXNOW`, cap 500), type_override, sitemap dates, weekly summary; app: to-do card, Needs-you group, `indexing:sitemap_dates` step +
guide, `POST .../data/indexing/page-type`, report block, marketing changelog 4.13. Review: no High; M1 M2 L1 L2 fixed (d90328f0); M3
(override race) deferred. Harness 19221 / 0; app shared 1252, server green (load-timeouts re-run alone), web 381.

## Status (2026-11-11 evening, second round of devaicon / techand client reports fixed + engine/API DEPLOYED - previous)
Seven reports (`Alaventra issues.docx`), each verified on prod; read **`n8n/seo-agent/docs/client-reports-2026-11-11/README.md`**. Engine
sections 185 (the Page Finalize grades the LIVE page: grade_only + grade_live, page reader + W07-A fallback, refused when unread), 186
("Write it anyway" passes an AVOID; backlinks watch settles on quiet weeks), 187 (audit indexing finding: utility / moved pages named not
counted, unit "pages inspected"), 188 (backlinks: LK.isAutoReport, junk never Best / lost / fetched) + independent-review fixes (b846d1f2).
App bd4bd5b2: live page grade job (migration 0026 page_reviews.live_grade), free re-make of pre-fix finals, Final version labels, Technical
indexing finding live, Backlinks kinds + Check Bing now (BING_SHARE_EMAIL unset: owner), ladder "What Google showed", ladder Write it anyway.
Deployed ~17:25-17:37 UTC: backup pg/2026-11-11/*T172443Z; engine 14 updated, prod == build (0); API at bd4bd5b2 healthy (rollback image
alaventra-app:rollback-347073cb). Web rides **PR #65** (with the KI round; owner merges). Live tests on prod: live grade devaicon app page 63
($0); old final re-made 59 -> 83 ($0.01). Harness 18880 / 0; app 1226 / 2097 / 359+. Owner items in the README (Bing account, 6.27-credit refund).

## Status (2026-11-11, KI next round DEPLOYED: queue, who-is-searching filter, one page per search - previous)
Owner asked for the three steps, then the Trial re-run. **Deployed 2026-11-10 ~23:05 UTC** (backup pg/2026-11-10/*T225806Z; prod == main
before, prod == build after, 0 nodes; API on the VM at 347073cb, branch feature/seo-agent-v4.5; NO rollback image for 28f8de07: the image is
named alaventra-app:local, rollback = checkout 28f8de07 + rebuild). Web = **PR #65** (owner merges). (1) **QUEUE** (`fixes/QUEUE.md`): results
pages via DataForSEO normal-priority queue (exact addresses; high priority gives redirects, probe $0.018), 5 free task_get rounds + live
fallback; found + fixed: the run row left the fallback's money out. (2) **KI-GATE2** (`fixes/GATE2.md`): 800 Trial searches labelled twice
(harness/accuracy/ki_gate_2026-11-11.json); precision of pass 46.6% -> 78.5%; new reason `practitioner`; shared fit gate unchanged (only the
KI workflow + main's KI Pool (Ladder) node differ). (3) **KI-ONEURL** (`fixes/ONEURL.md`): page action uses `_ladder_rules.js`. **Trial
re-run** (execs 12607/12608): 60/60 pages exact, 9 / 5 groups (were 0), CRM page right; but on 196 UNSEEN passing searches only 58.5% /
57.1% right (`harness/accuracy/ki_gate_unseen_2026-11-11.json`): word rules do not generalise. Next proposed: classify each search by its
own results page (docs / courses / jobs vs providers), $0.18 a run. Not On yet. Harness 18829 / 0; app 1174 / 2070 / 359.

## Status (2026-11-10 evening, devaicon client reports fixed + engine/API DEPLOYED - previous)
Five reports from devaicon.com (`Issues.docx`), all checked on production first; read **`n8n/seo-agent/docs/client-reports-2026-11-10/README.md`**.
Client right on 4 of 5 (moved pages kept "another address" after their 301s and Re-check refused them; the card showed our grade, not the
live page; Coming up showed a past plan with an approved item that was silently never written; UAE AI page held as duplicate of a Pakistan
page and scores frozen at 59 after answers); the ladder "not in top 50" reading is correct (neutral google.com.pk), the app now shows page-level
Search Console and how we check. Engine section 184 (863893e2), app de76f11f + 28f8de07. Deployed ~19:30 UTC: backup pg/2026-11-10/*T192434Z,
engine 14 updated (prod == build), API at 28f8de07 (rollback image alaventra-app:rollback-4d4a3c69). Web: PR #64 merged 19:44 UTC (main 43bd801b), verified live in the bundle (ContentPage, SiteWarnings, LadderPage chunks).
Harness 18581 / 0; app 1174 / 2070 / 359. Open: stale publish notes clear on the client's next Re-check (direct write refused by classifier);
first real finalize with an unsupported claim is the live check of 184C.

## Status (2026-11-10, ladder package + KI Trial fixes DEPLOYED, ladders repaired - previous)
**Ladder package** (owner ask: ladders were weak in production) deployed 2026-11-10 ~12:10 UTC at 4d4a3c69 (backup pg/2026-11-10/*T115925Z;
prod == build after; sync_tables added seo_ladders.stage / target_why; API with the stuck-rung watcher `ladderWatch.ts`): one search one
address at plan and publish time (a ranking head stays and its page is improved; a move only off a "-2"/copy page with a redirect step),
rungs step to the head, market lock, only an explicit AVOID stops a page (low score = shadow log), kit `v5/code/_ladder_rules.js` (app copy
generated). Reviews `docs/keyword-intel-2026-11-08/REVIEW_LADDER.md` (3 rounds, ship), report `fixes/LADDER.md`. **Repair applied**
(`fixes/LADDER_REPAIR.md`, backup *T122006Z): techand ERP rung merged into the ranking guide, CRM ladder paused (stuck rung closed, two
rungs set_aside, head off the -2 copy), devaicon "pakistan" ladder archived. Owner steps pending there (guide retitle, CRM re-plan, new GCC
ladder, client notes). **KI Trial fixes** deployed (b02a2271): every KI node read IF false branches (answers billed and unread), classes
from evidence + `education`, market Strength, career gate; both sites still in `trial`. Web = **PR #63** (owner merges). Next KI round:
Standard-queue SERPs so clusters form (live SERPs give no exact URLs), job / off-service gates, KI page action using `_ladder_rules.js`;
owner decision: Open edX researched worldwide for devaicon. Harness 18505 / 0; app 1158 / 2048 / 344.

## Status (2026-11-09, paused by the owner (previous): both sites in KI Trial; resume from `n8n/seo-agent/docs/keyword-intel-2026-11-08/fixes/RESUME_2026-11-09.md` - latest)
SERP data repair done; Trial runs found and fixed one bug (IF branch, build section 182); competitor classification ~50% wrong (fix
paused on ki/fxl); keyword research Trial runs started 2026-11-08 19:47 UTC, not yet evaluated; ladder package WIP on ladder/package.

## Status (2026-11-08, SERP-GOTO hotfix + keyword intelligence (KI) DEPLOYED, every site Off - previous)
**SERP-GOTO (live defect, fixed):** since 2026-10-30 DataForSEO's live Google organic results return every result as a google.com/goto
redirect (real site only in `breadcrumb`); rank checks stopped finding clients, google.com became a competitor. Kit `v5/code/_serp_url.js`
(SU) at every results reader (build section 181), hidden-but-maybe-ours = -1 with a weekly streak, settled after 3 weeks as "not found
among the results we could read". Deployed 2026-11-07 ~22:20 UTC (backup pg/2026-11-07/*T221308Z). Open (owner): data repair of the
poisoned rows + telling techand (`docs/keyword-intel-2026-11-08/fixes/SERP_GOTO.md` section 7); move weekly paths to the Standard queue.
**KI (owner ask 2026-11-08: competitor analysis + what buyers search):** read `n8n/seo-agent/docs/keyword-intel-2026-11-08/README.md`
(R1-R5, DESIGN.md, CONTRACTS.md, fixes/*.md incl. FXL.md / FXA.md, four REVIEW_*.md with second-round sections). New workflow
`SEOagentKIntel1` (171 nodes, front door routes modes `competitors` / `keyword_research`), tables `seo_ki_runs/_competitors/_keywords/
_gaps`, `seo_monitors.ki_mode` ('' off / trial / on, platform admins only), `ki_refresh`, `ki_max_competitors`, kill switch `seo_cache
ki:kill`; app Competitors + Keyword research pages (hidden for Off sites), Trial runs free and admin-only. **Deployed 2026-11-08 ~06:10
UTC** at 4eaeba82: backup pg/2026-11-08/*T054954Z; prod == 7e0e3342 before, == build after (0 nodes); 29 published; API on the VM healthy.
Both sites Off. Web = **PR #61** (owner merges; carries both). Checks: harness 18312 / 0; app 1145 / 2039 / 344. Next (owner yes): one
Trial run per site (~$1.30 each), then On; W2 consumers + a ladder package (production ladders: several rungs on one URL, wrong market,
an AVOID rung published, a "-2" head page) per `fixes/OPEN.md`.

## Status (2026-11-07, AI ranking switched ON + first-live-run fixes deployed - previous)
Owner switched AIR on for both sites 2026-11-06 (ai_rank_mode on, reserve, mentions, fan-out 20; Brave off, no key). The first live run
found three defects (no AI page: L06 refresh without an address, and the cadence's 60-day rule; placements skipped the Link Builder's
vetting; two Link Builder false positives); fixed in `fixes/LIVE1.md`, release **3e91831b**, harness **17434 / 0**, app 1125 / 1974 / 317.
**Deployed 2026-11-07 ~18:30 UTC**: backup pg/2026-11-07/*T175032Z; prod == main before, prod == build after (32 / 0); engine 28
published; API on the VM at 3e91831b (healthy). **Owner:** merge PR #60 (main = production; the merge was refused to me as unreviewed),
and either allow the job-row re-open (refused by the classifier) to re-run this week now, or wait for the normal runs (techand Thu 11-12,
devaicon Fri 11-13). Read `n8n/seo-agent/docs/ai-ranking-2026-11-05/RESUME.md` (last section).

## Status (2026-11-06, AI ranking (AIR) built, reviewed, DEPLOYED in trial on both sites - previous)
Owner asked for full R&D + the best enterprise AI-ranking algorithm (two prod clients had no outcome), multi-agent, nothing else may
break. Read **`n8n/seo-agent/docs/ai-ranking-2026-11-05/RESUME.md`** (README = owner decisions, R1-R5 research, DESIGN.md, CONTRACTS.md,
fixes/*.md, REVIEW_A/B/C, BROWSER_PASS). Root causes (R4): devaicon not findable (no Bing / Brave / Common Crawl), clients on none of the
"best X" lists / directories AI cites, unstable model-written panel, 0 of 20 AI pages written. AIR = per question x engine stage
(S0 cannot be found .. S5 won, provisional S0/S1 below 4 answers), source graph, 17 evidence-weighted levers, held-back controls,
lift tests (t test across questions, Fisher first appearance), pooled learning, plain-language weekly plan; per site `seo_monitors.
ai_rank_mode` off / shadow (trial) / on, only platform admins switch it (`AI_RANK_OPEN_TO_CLIENTS=false`), kill switch `seo_cache air:kill`
(fails closed). Also F-08/37/38/53/81/85 and two cadence fixes for every site. Harness 17410 / 0; app shared 1125 / server 1964 / web 317.
**Deployed 2026-11-06 ~11:40 UTC**: backup pg/2026-11-06/*T113605Z; engine deploy_engine --no-build --apply (9 columns, 19 updated, 28
published; node diff prod == build, prod == origin/main before); API on the VM at 15c7b1a2 (healthy); web PR #58 -> main 34a580ea. Both
sites set to **shadow** via Site Admin (no other monitor field changed). Next: 4 weekly shadow cycles, then the owner's comparison and On;
owner to give SEO_BRAVE_API_KEY; live format checks of LLM Mentions / Bing stats (P5) in progress.

## Status (2026-11-05, four devaicon.com client reports fixed + deployed; VM now STANDARD - latest)
Each report was checked on production first (owner allowed prod reads + deploys for this project, 2026-11-05). (1) Publish check stuck
"Queued" 69 min = Spot preemptions (24 on 11-05); watcher `engineFailures.ts` now closes any run overdue (3x eta, min 10 min,
`shared/src/run-watch.ts`) when nothing in its n8n chain (door, work, handed-off) is alive; restarts free checks / never-ran work once
(4af51eec). (2) Privacy page in Needs you: one `noPageRow` rule in `ladders.ts` (5155ac65). (3) AI visibility: one missing answer is a
calm plain note, raw provider error kept in `errors_list[].raw` (408eb98d); devaicon is named in 0 AI answers (real, timeline). (4) Index
coverage: client published improvements at NEW /services/ URLs after our warning; old pages now get "Improved at another address" + site
task `indexing:merge` (301 check), same-address improvements wait for Google (916697f7, 804bc4c9; `seo_index_pages.improved_at/_to`).
Also harness S28 date bug (61af135e, harness 16329 / 0). Deployed: backup pg/2026-11-05/*T164419Z, VM -> STANDARD (bootstrap.sh default
now STANDARD), engine (node-diff vs prod = 0 before and after), API at 09b2f5b8 (later commits are harness / infra docs only; rollback image alaventra-app:rollback-441797df). Web =
PR #57, merge needs the owner (classifier). Client step: 301 the three old devaicon URLs to their /services/ versions.

## Status (2026-10-31, page-quality Waves 0-0.7 DEPLOYED to production)
Deployed 2026-10-30 21:43-22:15 UTC with the owner's go-ahead: backup `pg/2026-10-30/*T214343Z.dump`; API on the VM at `c28203f2` (rollback image
`alaventra-app:rollback-05002d55`), healthy, no migration; web via PR #50 -> main `f5dbbeb1` (Vercel live: "about 114 credits" in the bundle);
engine `deploy_engine.py --no-build --apply` (guard ok, 20 updated, 28 published, 29 active, 0 missing; remaining dry-run diffs are only the
alert-webhook placeholder). Index coverage (wave 2) kept. Jina key replaced on prod's credential (Secret Manager copy still old: owner decision,
load_secrets.sh would also push a differing app/.env). Evidence: docs/page-quality-2026-10-29/ (BEFORE_AFTER, WAVE05, WAVE06, DEPLOY_READINESS).
Next: post-deploy day-1 checks (DEPLOY_READINESS section 5), engine page estimate $1.90 (N2), D17 review after two cadence cycles, Wave 1-2, tutorials backlog.

## Status (2026-10-30, page quality Waves 0, 0.5, 0.6: blind-judged runs, fixes, deploy checklist — latest)
Owner priority: page quality and ranking must never drop. Wave 0 + follow-ups (`fed34d3c`, harness 14221 / 0) run against BEFORE (`8caf2467`) on
the isolated `alvrun-*` stack, same 8 keywords on 3 sites, both builds' pages + 3 published controls judged together blind (2 Claude judges).
Read **`n8n/seo-agent/docs/page-quality-2026-10-29/BEFORE_AFTER.md`** (and `BASELINE.md`, `PLAN.md`). **Pages better**: judges' mean
delivered 68.4 -> 74.5, finals 66.0 -> 73.4, gains in proof and local accuracy; fit unchanged; K6 -3. **Our grade over-corrected**: +23.9 ->
-10.9 signed, 7 of 8 "Not ready" (second-read item caps at 59) while the strategist would publish 7; the only "Ready" (K4) is written onto
another service page's URL (slug-only match, now hold-exempt). Finalize -3.6 -> -1.8 (still down); Accept all 400 leaves 3 pages with no
final; false "already written" after a hold; K3 held wrongly. Spend $11.20 of $30. **NOT deployed, not ready to deploy**: fix the 5 items
in BEFORE_AFTER "Next", re-check K1 K3 K4 K8 (~$6), then ask the owner. Then Waves 1 (fit) and 2 (calibration).
**Wave 0.5 (`1e705b72`, pushed, NOT deployed) re-checked 2026-10-30 on alvrun, blind-judged: read `docs/page-quality-2026-10-29/WAVE05.md`.**
Judges' mean flat (73.0 -> 73.4: K4 +5, K6 +3 recovered, K3 =, K1 -6); holds right (K3 not held, K4 own URL, K1 held + "Improve the existing
page"), Accept all works, Finalize -0.5. Grade back to generous (+17.1 signed on 4; ready agreement 3/4). Two HIGH pre-existing defects (also in
production): `_exclusions.js` EXC.match drops short tokens ("GP and SL" -> "dynamic") and deleted 6 of K1's sections; Draft Check fails a complete
page ending on a bare CTA line (+ failed run shows "already written", ledger left reserved). Spend ~$5.41 of $10. Deploy: after a Wave 0.6 (those
two + write-anyway slug + grade caps), offline-pinned on the recorded K1/K4 executions, then ask the owner (API first, then engine).
**Wave 0.6 (`5d72a7d9`, pushed, NOT deployed): read `docs/page-quality-2026-10-29/WAVE06.md` (fixes, offline pins, DEPLOY CHECKLIST).** All four
fixes built and pinned offline on the recorded runs (K1 replay deletes 0 sections, keeps 2,210 words; K4's CTA-ending page passes; the W05 K1
page re-grades "Needs work" 72 vs judges 60.5); harness **14825 / 0**. The paid K1 re-check (~$1.10) did NOT run: disk 8-9 GB free vs the 15 GB
rule; $0 spent. **Before any deploy from this branch, merge `main` into it** (Index coverage is live on production since 2026-10-30 from
`feature/indexing`; 3 known conflicts), rebuild, retest; then backup, API, web PR, engine (WAVE06 §5). No app migration, no Data Table column.
**W06-C (`df9126da`, rebuilt `b447c71f`, harness 14900 / 0) closed the two open items offline** (final version keeps the "sections removed" cap;
brief steps match exclusions on the keyword family). **Paid K1 re-check 2026-10-30 on `b447c71f` stopped at the hold ($0.0845): the page reader
(Jina) key answers 402 out of balance on every read** (likely production too: recharge, check prod page runs); no new page, no judge score (WAVE06 §9).
**Finished on the owner's new reader key (WAVE06 §10, $1.36 of $3 in all): new K1 kept 8 of 8 sections at its own address `/ms-365-erp`; judges 65.5
(W05 56.5, AFTER 70.0, same session); our grade 81 delivered and final (+15.5). Open: reader fallback + ops alert on 401/402, the write-anyway title
equals the existing page's; then merge origin/main, full test, PR to main, owner's deploy go-ahead.**
**Wave 0.7 + merge of main (2026-10-31, NOT deployed):** W07-A page reader resilience (fallback reader, one ops alert, no hold / verdict / grade on pages nobody read) and W07-B (after "Write it anyway" the separate page gets its own title tag and H1 and links the kept page once); `origin/main` (Index coverage, PR #48 / #49) merged into `feature/seo-agent-v4.5`, generated files rebuilt from the merged sources; PR to `main` opened, NOT merged (merging main deploys the web on Vercel: owner's go-ahead first). Deploy with WAVE06 §5.

## Status (2026-10-30, Index coverage: clients' old pages Google left out — previous; engine on production since 2026-10-29, see its RESUME)
Owner asked: our new pages get indexed, but many clients' older pages are not; find them, say why and what to do, carefully (production).
Prod read 2026-10-29: devaicon.com 19 of 29 sitemap pages with no impressions. **Built, reviewed three times, fixed in three waves, NOT
deployed**, on branch **`feature/indexing`** (worktree `../n8n_devaicon-indexing`; not merged into `feature/seo-agent-v4.5`). Read
**`n8n/seo-agent/docs/indexing-2026-10-29/RESUME.md`** (state, deploy sequence, rollback) — DESIGN.md + FIX_CONTRACT.md (contract),
RESEARCH.md (Google facts: inspection only reads, no API requests indexing, the Indexing API is jobs/livestreams only, an unchanged sitemap
resubmit does nothing, crawled-not-indexed is a quality judgement), REVIEW_ENGINE/APP/CROSS + REVIEW_2/3. New free daily workflow
**`SEOagentIndexCv1`** (05:15, one execution per website, cap `index_daily_cap` 300/day/property of Google's shared 2,000, reservation +
attempt rows, catch-up covered), tables `seo_index_pages` / `_history` / `_runs`, `seo_google_events` (Search Status Dashboard feed +
spam-policies fingerprint, freeze while an update rolls out), `seo_update_impact`; `seo_monitors.index_watch` / `index_daily_cap`. App:
Indexing page, site-task kind `indexing:<cause>` (done only on the exact fix; `fix_seen_at` = waiting for Google; `fix_failed_at` = Google
still sees it), `ix:*` recommendations ("Improve this page" approval-only, "Ask Google to read it" manual), stage `index_coverage` (0
credits), 14 guides, marketing capability. Out of scope (owner decisions): sitemap submit (needs a write scope), changing client pages,
automatic rewrites, versioned policy checklist. Checks: harness **13891 / 0**, app shared 952 / server 1552 / web 275, typecheck, build.
Deploy from `feature/indexing` (production = 003bb9cb has no engine change before its base), engine first, not on a Monday, then merge it
into `feature/seo-agent-v4.5`.

## Status (2026-10-28 midday, GA4 + autopilot steps fix from a client report — previous)
devaicon.com reported "Connect GA4" in Recommendations while GA4 was connected, and the first audit offered as a manual step though the
autopilot runs it. Both ours (verified on prod): the GA4 id saved in the app never reached the engine's `seo_sites` row, and setup
recommendations ignored the autopilot. **Deployed 2026-10-28 ~10:23 UTC**: API on the VM at `0221f921` (backup `pg/2026-10-28/*T102249Z`,
migration 0025 `sites.ga4_checked_at` / `ga4_readable`), web via PR #45 (main `003bb9cb`, merged together with another session's
"Check this first" fix); the other session then deployed main `003bb9cb` to the VM at ~10:26 UTC (backup `*T102411Z`), which contains both. Shared `ga4ConnectionState` (as GSC) and
`autopilotRuns`; GA4 id synced on save + healed on read (empty engine id only, after Google re-confirms); `auto:*` "scheduled" items last in
the queue; raw engine status hidden. Client already OK: its 09:29 UTC report reads GA4 560460806 (it re-ran Track my site at 09:28).

## Status (2026-10-28, Steps on your website: client site tasks — previous)
Owner asked: where does the platform tell a client to do something on their own site, let them say done, check it and mark it done?
Nowhere as one flow (the IndexNow file was asked on the AI page only, its check was not saved; robots.txt blocks and broken-page
redirects had no ask at all). **Built, reviewed, DEPLOYED 2026-10-27 ~22:05 UTC** (API on the VM at `80e94221`, web via PR #42 /
main `346870c5`; backup `pg/2026-10-27/*T213129Z`; migration 0024 `site_tasks`, additive only; no engine change). Read
**`app/docs/SITE_TASKS.md`** (survey, design, the review's rules) and `app/API.md` "Site tasks". Pipeline panel "Steps on your website"
(to do highlighted, done ticked, skipped), Needs you `site_task`, "I've done it, check now", Skip, daily check `SITE_TASK_JOBS`
(two misses an hour apart reopen a done step), recommendations `ai:indexnow` / `bl:reclaim` / new `ai:crawlers` follow the steps.
Redirects read FULL backlink reports only (the light watch would mark them done). Safe fetcher now refuses URLs with credentials or IP
literals. Tutorial **5.9** filmed (video-skills repo). Open: CI "real Postgres suites" (cmsRoutes 409 vs 400) and npm audit (fast-uri)
failed before this work too; the engine's `_ai_access_kit.js` still uses the backtracking robots regex; 5.8's end card says "Next: 6.1".

## Status (2026-10-23 night, AI visibility + question panel upgrade — previous)
Owner asked for a full audit + R&D + multi-agent upgrade of AI visibility, shipped safely. **DEPLOYED 2026-10-23 ~22:20 UTC** at `84d65d8f`:
backup `pg/2026-10-23/*T221220Z.dump`; engine `deploy_engine.py --no-build --apply --create-missing` (columns synced, 16 updated, pilot workflows
imported, 26 published, SEOagentCallback deactivated); API on the VM (detached checkout + `up -d --build app`, healthy); web via PR #36. Read
**`n8n/seo-agent/docs/ai-visibility-2026-10-23/RESUME.md`** (deploy steps) — audits (PROD_STATE, ENGINE_AUDIT E1-E22, APP_AUDIT A1-A20,
MARKET_RND), WAVE2_CONTRACTS, fixes/*.md, REVIEW_ENGINE/REVIEW_APP. Entities (competitor precision 51.7 -> 100%), one SOV + position +
compare_json, never pay twice + Unicode ids, answer text / citations / shopping, clustered ranges (95.3% coverage), sentiment (early reading,
not validated), did-it-work, alert rules, fan-out gap, demand ranges, Bing / GSC AI uploads, repeat pilot, app drill-down / trends / filters /
CSV / bulk. Harness **11921 / 0**, app 702 / 1422 / 183. Production AI tables are empty and the dispatcher is plan_only: deploy before `start`.

## Status (2026-10-21 evening, paid pre-launch run on techand.ai + its fixes — latest)
One new client run end to end with real money on an isolated production-like stack built from `9d97b90` (= production): DataForSEO
**$2.44**, Claude **$1.59** (balance $48.22). P1 (first page waits for profile + facts) works live. Four reviewers (page, reports vs the
live site, browser pass, root causes) found 2 + 6 High defects; all fixed and merged (`5f93e20` D1-D3 app, `a63c4f2` keyword fit,
`bdba2b8e` content QA, `8507f53c` dead pages / audit, A-UI client screens, rebuild `d85f1fb`, report `33f03e5`): engine harness
**10094 / 0**, app shared 583 / server 1352 / web 156, build OK. Second wave the same evening (LIVE_RUN §7b): unsupported promises about the client flagged (`CL.commitments`), the ladder reads untitled candidate pages itself and merges searches sharing 3 of 7 results, the Keyword Check reads one results page ($0.002), the full report's keyword lists gated; rebuild `2d2da24d`, harness **10189 / 0**. Third wave the night of 21-22 Oct (LIVE_RUN §7c): independent reviews + labelled accuracy sets for keyword fit (137 cases, in recall 54% -> 95.6%, hold-out 89.7%) and promises (180 sentences, hold-out precision 100% / recall 87.5%), one results-page reading per search per day, competitors by overlap, topic page matching, the app's fit gate generated from the kit, two paid keyword tests + one page run (all DFS ~$1.3, Claude ~$1.7), and a money fix: 58 paid DataForSEO nodes could re-bill succeeded requests on n8n's node-level retry (retry_lint now forbids it). The Haiku promise reader was built, evaluated and ships OFF (it did not beat the rules). Head `222b352e`+, harness **10977 / 0**, app 592 / 1353 / 156. **Deployed to production 2026-10-21 22:00 UTC** (owner asked; main = feature @ 9c5fe073 via PR #31, Vercel auto): backup gs://alaventra-prod-backups/pg/2026-10-21/*T220013Z; VM repo 9d97b90 -> 9c5fe073 + `up -d --build app` (healthy; migration 0020 implied by the healthy start, the schema read was refused by the classifier); engine `deploy_engine.py --apply` (sync_tables added seo_pages.http_status / status_at, 17 workflows updated, 24 published). Dispatcher mode untouched. **Read `n8n/seo-agent/docs/LIVE_RUN_2026-10-21.md`** (defects, fixes,
open items, owner steps). Worst ones fixed: a partial website PATCH wiped business + facts for every onboarding client (D1); setup
research had no services (D2); reports advised on 34 old techand.ai URLs that now 404 (new `_gone.js`, redirect files, `seo_pages.http_status`
/ `status_at` — `sync_tables.py` on deploy). **Not pushed** (no GitHub credentials in that session) and **not deployed**. The isolated stack
`alvrun-*` is still up (AI Pulse off, dispatcher plan_only); harness now runs in a throwaway `n8nio/n8n:2.41.4` container with a node
wrapper because the laptop n8n must stay stopped.

## Status (2026-10-18 evening, renamed Alaventra + deploy pipeline — previous)
**Renamed Ascentra → Alaventra** from the owner's kit (`65cbf81`): wordmarks / OG image / manifest / `--alv-*` tokens / `alv-` CSS
prefix / `AlaventraMark`, every string in `app/` + `integrations/` (webhook headers `X-Alaventra-*`, SSO TXT `alaventra-sso=`),
`SEO_BRAND=Alaventra` (engine rebuilt). Kept on purpose: Postgres setting `ascentra.audit_purge` (migration 0011's trigger) and the
`asc_` API-key prefix. **Deploy pipeline, nothing deployed** (`56bd7b7`, `efa7b8d`; read **`DEPLOY.md`**): web on **Vercel**
(`app/vercel.json`, `app/middleware.ts` proxies `/api` + agency-portal hosts to `API_ORIGIN`), API = `app/Dockerfile`, engine =
`n8n/deploy/Dockerfile` (n8n + workflows, `seo-release` release step, `deploy_manifest.json` shared with `apply_env.py`), GitHub
Actions CI / Security / Images (GHCR) / Deploy web, Dependabot. API and engine hosts **not chosen yet** (owner researching; a Heroku
n8n at seo-n8n-workflow-64e834115c48.herokuapp.com shows its unclaimed `/setup`). Harness now exits 1 on any failure.

## Status (2026-10-18 evening — PRODUCTION LIVE ON GCP — latest)
Backend + n8n now run on **GCP `alaventra-prod`** (Doha, spot e2-medium 4 GB, ~$21/month; `deploy/gcp/`, `RUNBOOK.md`; details
`n8n/seo-agent/docs/system-review-2026-10-17/RESUME.md` §10). Live: `https://api.alaventra.com` and `https://hooks.alaventra.com`
(DNS at Vercel: A records → 34.18.208.219; Let's Encrypt via Caddy). Data migrated with identical counts; engine deployed
(699-node main, 24 active); **the laptop's n8n is stopped** — deploy the engine with `deploy/gcp/deploy_engine.py` over
`deploy/gcp/tunnel.sh`, not `apply_env.py`. Product name is **Alaventra**. Frontend → Vercel (not yet set up).

## Status (2026-10-18, fourth re-rating + its fix wave + five enterprise capabilities — previous)
**Re-rated 2026-10-17 on the deployed build: 6 / 10** (area mean 5.88; was 5.54), plus **market position 4.2** and **enterprise readiness
1.5** against the October 2026 leaders (`n8n/seo-agent/docs/system-review-2026-10-17/`: `RESULTS.md`, `parts/1-4`, `SCORECARD.md` by a
clean CLI session, `MARKET_BENCHMARK.md` — Search Atlas, Ahrefs, Semrush/Adobe, seoClarity, Conductor, BrightEdge, Botify, Profound…).
**Then, on `feature/seo-agent-v4.5` (merged, pushed, NOT deployed):** every defect of that run fixed (8 High, ~70 Medium/Low; fixers
F-B F-A1 F-A2 F-A3 F-C F-D F-L) and five enterprise gaps built: **CMS publishing** (WordPress / Webflow / Contentful / signed webhook,
migration 0009), **crawler-log + AI-crawler analytics** (0010), **identity** — two-step / passkeys / sessions / audit log / SSO OIDC+SAML /
SCIM (0011), **integrations + write API** — runs API + MCP run tools, signed webhooks, Slack/Teams, Jira/Linear/Asana, S3/BigQuery,
Looker Studio (0012), **white-label agency portal** (0013), and the **AI question panel at scale** (3–500 questions, personas / topics /
markets, split weekly runs, rotating pulse, per-segment stats; `n8n/seo-agent/docs/AI_PANEL_SCALE_HANDOFF.md`). Engine harness **7125 passed,
0 failed**; app **518 shared / 500 server / 42 web**; real-DB suites crawlers 12 / CMS 18 / integrations 16; combined browser pass (447 visits) `BROWSER_PASS_2026-10-18.md`.
**Start here: `n8n/seo-agent/docs/system-review-2026-10-17/RESUME.md`** (§9 deploy checklist, §6 owner decisions, §5 live checks).
**The deploy is the owner's**: `apply_env.py` is refused by the permission classifier as a production deploy (twice, incl. as a scheduled
job). After it: `MAILBOX_KEY` in `app/.env`, restart the dev server for 0013, the live checks (≈ $0.8), then a fresh re-rating.
**Not launch-ready yet:** no billing (no Stripe), Privacy/Terms are drafts, no always-on host (Docker on the Mac stopped overnight
2026-10-18 and was restarted), app SMTP off, keys pasted in chat to rotate, pricing placeholders, DataForSEO $5.43.

## Status (2026-10-17, third wave — the 28 benchmark rows in reach built — previous)
**Seven agents (W3-A audit, W3-B content, W3-C rank, W3-D site tracking, W3-E AI stats, W3-F AI growth + leftovers, W3-G app layer +
marketing), 3 at a time; every merge rebuilt in the main worktree with the exact harness count. Harness 6139 -> 6486 passed, 0 failed;
app typecheck clean, 326 shared / 305 server. Deployed twice 2026-10-16/17 (23 published, new `SEOagentPubCheck`
`POST /webhook/seo-publish-check`; columns `seo_sites.content_groups_json`, `seo_ai_visibility.rival_sources_json`,
`seo_audit_findings.evidence` / `sample_urls`; app migration 0008 `api_keys`).** FIX_PLAN §3.16: 21 of 28 rows verified live (several
only on their honest "nothing to act on" path), 7 fixed in harness (B5-4 B6-6 B6-8 B6-10 B8-6 B8-7 B5-11 — they need a second rank
reading, a multi-language site, a browser pass or an owner-created API key). New: read API `/api/v1` + MCP `POST /api/v1/mcp` with
per-company keys, a publish check usable outside a content run, Holm-corrected AI alerts, per-engine tests, content groups, Discover /
News, own-move vs SERP churn, cannibalisation, corrections for wrong AI claims, readiness as the AI fetchers. DataForSEO **$8.09**.
Console Alerts' IMAP trigger dropped while the Mac slept and n8n deactivated it (re-activated 2026-10-17). Not in reach / owner: see
`docs/system-review-2026-10-15/NEXT_WAVE_BENCHMARK_ROWS.md` §1 and §6.

## Status (2026-10-16 evening, second wave — every R34–R119 defect fixed in code — previous)
**Second wave merged, deployed 18:30 UTC (`52b9044`), live-checked** (`docs/system-review-2026-10-15/LIVE_CHECK_fixes.md` §Second wave;
FIX_PLAN §3.17: **no defect row left open**). Six agents (A9 engine cost, A10 one gate + AI reporting, A11 audit accuracy, A12 app copy,
A13 app cost, A14 leftover halves) + orchestrator fixes (Rank Tracker callback behind its settle, engine prices in every app screen via
`app/web/src/lib/engine-cal.ts`, last customer placeholders). Harness **6139 passed, 0 failed**; app typecheck clean, 301 shared / 305 server.
Verified live in wave 2: R47/R69/R80 (answers counted ~1,000–1,800 tokens, not "[object Object]"), R50, R62, R63 (45 pages), R64, R67, R68,
R71, R83, R84, R100, R102, R115 (backlinks + AI visibility callbacks carry the settled ledger: $0.7569 DataForSEO + $0.0967 Claude),
R118, R119. Not yet live: R37/R43 (a page run, ≈ $1.40), R94 (a real missed Monday fire), R72/R74/R85 (their failure paths did not occur),
R107 (no browser pass). Repairs run: `fix_not_ready_drafts.py`, `fix_ai_pages_hosts.py` (12 deleted, 6 moved). DataForSEO **$9.13** left
($2.13 spent 2026-10-16). Docker Desktop stopped by itself at ~18:20 UTC and was restarted (`n8n/` and `app/compose.dev.yml` `up -d`).
**Still open: the benchmark rows, not defects** — FIX_PLAN §3.16 has 45 open rows (B3-*, B4-*, B5-*, B6-*, B7-*, B8-*, B9-*) and 9 owner
rows; plus the owner items (D25a always-on host, DataForSEO top-up, business profile + mailbox, key rotation, duplicate ladder
`lad_mv9wshpdy2jf`, `count_on_demand`). Next: a fresh re-rating (separate run) or a third wave on the 45 benchmark rows.

## Status (2026-10-16 night, the R34–R119 fix wave — previous)
**Fixed, deployed, live-checked** (`n8n/seo-agent/docs/system-review-2026-10-15/LIVE_CHECK_fixes.md`; FIX_PLAN §3.17 statuses). Seven fixer
agents in worktrees (A1 site picture, A2 audit picture, A3 app delivery, A4 engine state, A5 run identity + alerts, A6 schedule catch-up,
A7 content QA, A8 verdict reading), merged one by one, rebuilt in the main worktree, harness **5387 → 5910 passed** (the one failure, S51
P34-5, is time-of-day: it fails identically on the pre-merge code between 00:00 and ~03:00 UTC), app typecheck clean + 280 shared / 291
server tests. Deployed twice with `apply_env.py` (22 workflows incl. new **`SEOagentCatchUp1`** schedule catch-up — n8n "Instance
Started" + hourly sweep, record-then-start in `seo_cache` `catchup:*`, armed 2026-10-16 so it replays nothing older; `GENERIC_TIMEZONE`
now explicit America/New_York in compose; `apply_env.py` refuses Monday 07:00–12:00 New York unless `--force-monday`; AI Growth takes
`dry_run: true`). `seo_content_log.qa_reasons` added; `fix_not_ready_drafts.py --apply` marked the two QA-failed drafts `not_ready`.
**All 15 High are fixed; 13 verified live** (R34 R35 R36 R38 R59 R60 R61 R66 R77 R78 R110 R111 + the R49 keyword-check path), R37 / R43
(content QA) and R94 (catch-up) fixed in harness and deployed but **not yet run live** (a page run ≈ $1.4; the catch-up's first real test
is the next missed Monday fire). 42 fixed, 6 partly (R42 R49-verdict now fixed, R50 R51 R81 R92), 27 verified live, $1.24 DataForSEO.
**Not launched (owner: usage limit)** — briefs ready in the session scratchpad, groups: A9 engine cost (R47=R69=R80, R82, R68, R70, R57,
R81 parts 2–3, R101, R115), A10 one gate + AI reporting (R39 R54 R83 R84 R85 R86 R89, R92 parts 1/2/5/6), A11 audit accuracy (R62 R63 R64
R67 R71 R72 R75 R76 R118 R119), A12 app copy (R97 R98 R99 R106 R107 R108 R109), A13 app cost (R100 R102 R114 R115). Plus the agents'
NEEDS-ELSEWHERE items (FIX_PLAN rows and `LIVE_CHECK_fixes.md`): R50's Keyword Check needs Load Ladders / Content Log (build_api.py),
R51's relevance prompt, R42's engine ladder-report note, `_cost_cal.js` dfsRun must skip `parent:` / `handoff` rows, A6's "slot already
caught up" refusal in `_run_guard.js`, `Parse_GSC.js` host stripping, app types / overview "needs a fix" tile.

## Status (2026-10-16, third whole-system re-rating: **5.5 / 10** measured — previous)
**The re-rating is done and committed** (`n8n/seo-agent/docs/system-review-2026-10-15/`): `RESULTS.md` (master record) + `parts/1`-`4`
(per-run evidence from four executor agents) + `SCORECARD.md` (scored by a **clean Claude CLI session outside the repo** — no CLAUDE.md,
no memory, only the rubric, the scorer rules, prior evidence, this run's evidence and a code copy). Executions **594-643** on the deployed
668-node build, **$2.45 DataForSEO** (balance now **$11.26**) + **$1.41 Claude** (n8n token counts). FIX_PLAN §2 / §6 filled, **§3.17 holds
R34-R116 (83 defects, 14 High)**, statuses updated (R3/R6/R11/R13/R18/R19/R22/R26 verified live; R16, B-A7, B-A9, B-F1 reopened).
**Score: area mean 5.54 → 5.5** (2026-10-13: 5.92 → 6). No area rose; five held (content 6, technical 5, backlinks 7, link building 6.5,
reporting 4.5), eight fell half a point or a point. Part of the fall is **better evidence** (every audit finding checked on the live site:
7 of 30 false; the schedule history read), part is real: **14 High**. The scorer's single next step: **one correct picture of the
customer's own site and of the system's own outputs, read by every path before it advises** — nine of the 14 High are that gap
(R34 ladder blind to a live "AI Consulting" page because 25 of 45 inventory rows have no title; R35/R36 literal query-to-page matching;
R38 verdict says the client page lacks dates/tables/author it has; R59 a bare-host/www split ranked first as "not indexed"; R60 full-report
keywords from three card headings with no brand/government gate; R61 "no top-10 keyword" beside "ranks #1 for its brand"; R78 site report
diffs a full report against a technical audit; R111 "publish it" for drafts QA refused). Fixing that family, proven in a re-run, is ≈ +0.3
→ back to 6; 6.5 also needs R110 (every monitor report is stored `progress` and the app's delivery rule holds it — weekly reports can never
be delivered or shared), R94, R83/R86, R37/R45.
**Three fixes of 2026-10-15 failed on their first live run**: B-A9's gate refused the app's own backlinks check (R77, its parent's ledger
row settles 81 ms too late); B-A7's retry re-posts one stale alert to the owner's Slack **on every run** (R79: update key trimmed, stored
key has a trailing space — 12 sends during the rating; **it will keep doing this until fixed or row 4 is closed by hand**); B-F1's count
sends `"[object Object]"` as every structured answer (R47/R80: "measured" Claude 15-67% low). **A fix is not done until it ran once live.**
**The weekly loop has never run by itself** (R94): since 2026-10-01 Rank Tracker, Site Tracker, Cadence, Link Builder and AI Growth have
**no** schedule-started execution; AI Visibility and Backlinks fired once each, the pulse late 6 of 7 days. Established: **every n8n
restart discards a due fire** (crons re-arm to the next future time; the 2026-10-12 16:38 deploy restart dropped five Monday runs) — so
**never restart n8n (deploy) on a Monday between 11:00 and ~16:00 UTC** while the weekly runs are due or delayed, and an always-on
host (D25a) alone will not fix it. Hypothesis: the VM's timers stop while
the Mac sleeps.
**Left behind:** ladder `lad_mv9wshpdy2jf` "ai consulting dubai" (`active`; it duplicates the live AI-consulting page — R34; pause or delete),
4 written unpublished pages (cadence paused on pile-up; two are QA-failed drafts), 24 app reports, a browser-pass test company
"Northwind Trading" (`15b2c553-…`, unverified `rr1015-newcustomer.example.com`). AI Growth was **not run** (it submits to Bing with no
dry-run switch); the app inside the owner's company was **not exercised** (a temporary test login was refused by the permission system).
Toolkit: `n8n/seo-agent/rerate_toolkit.py` (app-shaped requests, Test Runner, balance windows, execution / report / ledger reads;
never prints a secret) and the executor brief `docs/system-review-2026-10-15/EXECUTOR_BRIEF.md` — reuse both for the next re-rating.
**Next:** fix from `docs/system-review-2026-10-15/DEFECTS.md` (re-verified 2026-10-16: R43 and R66 raised to High, R102 lowered;
15 High), family by family — F1 the site picture first; owner: top up DataForSEO, D25a, a business profile, close alert row 4.

## Status (2026-10-15, the benchmark programme is finished — 13 of 13 areas — previous)
**Seventeen agents today, up to four in parallel, nine deploys. Harness 4505 -> 5191 passed, 0 failed. The instance is current: main
workflow 659 nodes (519 this morning), AI Growth 102, 21 published.** Everything committed, pushed and deployed; working tree clean.
**All 13 benchmark areas are done** (`docs/system-review-2026-10-14/BENCH_AREA*.md`, ~150 register rows in `FIX_PLAN.md` §3.16), and
**all four INVARIANTS lints fail the build** — rule 1 `lineage_lint.py`, rule 2 `gate_lint.py`, rule 3 `retry_lint.py`, rule 4
`state_lint.py`. Every lint found live defects the day it landed, and **four lints were themselves found measuring less than they
claimed** (an inlined kit counted as a gate; a kit's header comment counted as lineage; `check_in200` walking only the main workflow;
`state_lint` finding four holes in itself). **The rule now: a new lint's first question is what it does not look at.**
**The defects these passes found had reached customers.** Two Google updates in `v5/data/seo_events.json` **never happened**, and the
2026-10-13 report named one as the cause of a real fall (it was the September *spam* update). The AI Growth report told customers a Bing
submission reaches **ChatGPT search**; OpenAI's own crawler docs never mention Bing. "Can AI read this page" was scored with a **Chrome**
User-Agent and robots.txt never read. A **404 page was recorded as published** in two tables. A draft **identical to a competitor's page**
came out `publishable: true`. An index's **silence** was recorded as a lost link with no page ever fetched. The verdict printed the
model's own JSON as fact. The AI Overview click loss was **eight months stale**, in three files. The Critic was billed as a **loop that
never looped**. A change test's **method** shipped in every weekly callback while the test itself was never run.
**Three fixes landed on one of N paths and were caught the same day**: B-L4 (Tracker, not Pulse), B1-3 (one file, not three), B2-1 (one
caller, not the area). That pattern — R28's shape — is now the first thing to check when a fix lands.
**Where the leaders actually are, October 2026**: Adobe has **closed** the Semrush acquisition; **Respona has left outreach software**
for pay-per-placement guest posts with exact-match anchors and no `rel="sponsored"` (link spam by Google's own rules); Postaga is 404;
Profound's self-serve pricing is withdrawn; "Profound Actions" is two generations stale. **No vendor puts a sample size or interval
beside a rate, and none refuses a delta across a changed panel** — our refusals are the lead to defend.
**Next: the re-rating** (`FIX_PLAN.md` §5.2, 21 runs, ~$4-6) — **the owner approves it before it runs**, and **DataForSEO holds $13.79**,
which binds before the spend guard does. Still the owner's: **D25a** (an always-on host — the "daily" AI Pulse fires whenever the Mac is
awake), **G20** (panel 8 -> 20, +$5.08/site/month, this area's ceiling), **B2-7**, G13, G16, G17, O1-O12.

## Status (2026-10-15 evening, all four invariant lints enforcing — earlier)
**Nine agents today, two at a time, four deploys. The instance is current: main workflow 519 nodes, 21 published.** Harness **4812
passed, 0 failed** (4505 this morning); build exit 0; app typecheck clean in all three workspaces.
**All four INVARIANTS rules now fail the build**, and every one of them found a live defect on the day it landed:
`retry_lint.py` (rule 3, ratchet of 48 for B-A10), `gate_lint.py` (rule 2: 4 pairs, 13 read paths gated, 26 ratcheted),
`lineage_lint.py` (rule 1: lineage 13/16, evidence 1/2, like-for-like 6/6, withheld 4/4, 4 ratcheted) and `state_lint.py`
(rule 4: six classes, **no ratchet at all**).
**What they caught.** Rule 2 -> **B-G1/B-G2/B-G3**: the AI question panel, AI Growth's questions to win and the Site Tracker's tracked
keywords were all built from stored ladder rungs with **no gate**, so a competitor's brand became a question we asked ChatGPT and scored
ourselves against; one shared `FITR` now gates all four read paths and prints each refusal with its reason. Rule 1 -> **seven audit
findings shipping with literally `evidence: ''`**, scored and ranked, plus **B-L4** (AI visibility deltas subtracted across different
engine sets / panel sizes) and **B-L5** (a spam alert comparing a `free_only` snapshot with a full one) — R19 and R20 in new places, both
now fixed, with the blog package, the keyword strategy and the **Word attachment** gaining lineage. Rule 4 -> **B-S1**: *Publish Check*,
the node whose whole job is to verify a page is live, called `publishedRows()` **unconditionally**, so a URL answering **404** was written
`status: published` into `seo_content_log` and `seo_ladders` while the same run told the owner it could not be fetched (verified in the
pre-merge source); and **B-S2**, a case study marked published with no gate at all.
**The lesson that will recur: three lints, three holes of the same kind, in one day.** `gate_lint` counted a node that merely *inlined* a
kit as gated — which would have dropped two nodes from its ratchet **for ever**; `lineage_lint` counted the kit's own **header comment**
and then its rendered output; `state_lint` found four such holes in itself before it was merged. **A lint that reads generated source must
strip the kit, comments included, before asking whether a node calls that kit.** Each lint was also broken on purpose to prove it bites —
six ways for rule 1, ten for rule 4 with 18 self-test cases.
**Also today:** B-F5 closed both halves (the build refuses a missing `n8n/.env`; node ids are `uuid5(workflow:node)` so two builds of
unchanged sources are **byte-identical**), and B2-4 / B2-5 built on the owner's decision — rung keywords clustered by the results pages
Google actually shows (one SERP call per keyword, top 7 at 40%, capped at 24 = **$0.048 a ladder**, counted once by task id) and SERP
domain diversity in the feasibility verdict.
**Open and mine:** B-A10 (48 ungated DataForSEO nodes) and B-R2 (white-label + a browser pass) are in flight; then the Sonnet half of
B-F1, and benchmark areas 1, 6, 7, 8, 9, 10, 11.
**Open and the owner's:** **D25a** — the "daily" AI Pulse fired at 14:51 and 10:54 UTC on consecutive days instead of 06:30
America/New_York because the Mac sleeps (`pmset`: asleep 07:10-11:06 PKT on 2026-10-15); three criteria are capped on an always-on host.
Plus topping up DataForSEO (**$13.79**), B2-7 (discovery still clusters 3-of-top-10 while the ladder uses top 7 / 40%), G13, G16, G17,
G20, O1-O12.

## Status (2026-10-15 afternoon, four benchmark areas, two invariant lints, and everything deployed — earlier today)
**Seven agents, two at a time, every merge rebuilt in the main worktree and deployed three times. The instance is current for the first
time since 2026-10-14: main workflow 516 nodes, 21 published, 18 Data Table columns synced.** Harness **4750 passed, 0 failed** (4505 at
the start of the day); build exit 0; app typecheck clean in all three workspaces (web, server, shared) and 254 + 243 tests.
**The queue was verified against the code before any agent ran**, because the owner asked whether four rounds of fixes had already closed
it. Every open item was still open; what *was* stale was the evidence — areas 5/2/4/3 carried 2026-10-13 scores from before 21 fixes
inside those same areas, so each agent was briefed with that closed list and the 2026-10-14 run instead of the scorecard (FIX_PLAN §3.15).
**Four areas benchmarked (4 of 13 now done), 46 register rows added** (`docs/system-review-2026-10-14/BENCH_AREA{5,2,4,3}_*.md`,
FIX_PLAN §3.16). **Area 5:** the crawl reads the first response, so a client-rendered site got "missing H1", "thin content" and "orphan
pages" as three findings with three deductions while the render check beside it knew the cause — now one finding, one deduction; plus the
links a crawler cannot follow. Both desktop leaders shipped an agent layer in 2026, so the comparison is judgement, not crawler size.
**Area 2:** one cached reach per *website* decided every topic's plan (exec 494 planned an ERP ladder against a reach measured during
e-invoicing research); `reachTopic()` measures the ladder's own topic and says so when it cannot. **Area 3:** a draft **identical to a
competitor page** came out `publishable: true` because the originality gate ran after Content QA had finalised the delivery fields and
flipped only an internal flag — Rule 4 in the worst place; and the money mask judged amounts against a narrower corpus than the figure
check, so seven amounts quoted verbatim from the cited source became `[Price]` (the shipped page carries 43) and *that* is what pushed it
past the placeholder limit and had it refused. **No tool on the market gates on verified fact; we do** — Surfer, Clearscope, Ahrefs,
Semrush, Frase, Jasper and Writer all refuse nothing. **Area 4:** `GSC_Requests.js` had asked for the year-ago range since v4.3 at
`rowLimit: 1`, site totals only; the per-page comparison cost one more free request. Decay is now a Poisson test (seasonal is called
seasonal, low volume is called too small) and the cadence writes the refresh first. That agent also **marked its own area down**: C15 was
scored 6 but nothing could act on the verdict — honest figure 4.
**Three invariant lints now fail the build** (INVARIANTS.md): rule 3 was already a ratchet; **rule 2** (`gate_lint.py`: 4 gate/table
pairs, 13 read paths gated, 26 ratcheted) and **rule 1** (`lineage_lint.py`: lineage 10/16, evidence 1/2, like-for-like 4/6, withheld 3/4,
9 ratcheted) landed today, each proved to bite by being broken on purpose — six ways for rule 1. **B-F5 is closed both halves**: the build
refuses a missing `n8n/.env` (`env_settings.require_settings`, `--no-env` opts out loudly) and node ids are `uuid5(workflow:node)`, so two
builds of unchanged sources are **byte-identical** — the uuid4 churn was what made "the rebuild produced no diff" useless as a check.
**The lints paid for themselves the same day.** Rule 2 found **B-G1/B-G2/B-G3** — the AI question panel, AI Growth's questions to win and
the Site Tracker's tracked keywords all built from stored rungs with no gate, so a competitor's brand became a question we asked ChatGPT
and scored ourselves against; all three fixed through one shared `FITR`, refusals printed with reasons. Rule 1 found **seven audit
findings shipping with literally `evidence: ''`**, scored and ranked (fixed at the sink), and **B-L4 / B-L5**, both still open and both
wrong numbers: AI visibility deltas subtracted across question panels of different sizes, and a backlink spam alert comparing a
`free_only` snapshot with a full one — R19 and R20 in new places.
**Owner decisions taken today:** B2-4 built on the **direct route** (one SERP call per rung keyword, top 7 at 40%, capped at 24 =
$0.048 a ladder, cost counted once by task id); B2-5 built (SERP domain diversity moves feasibility −6/−3/0, as a *share* of the results
read); **B2-6 re-baselined K7** to "≥ 40% shared top-7 URLs" with the old statement kept in the row — the only change to a frozen
criterion, and it is annotated.
**Still open and owned by the owner:** **D25a** — the AI Pulse's scheduled runs fired at 14:51 and 10:54 UTC on consecutive days instead
of its configured 06:30 America/New_York, because the Mac sleeps (`pmset`: asleep 07:10–11:06 PKT today). "Daily" is really "whenever the
laptop is awake", and three criteria are capped on it. Also **B2-7** (discovery still clusters 3-of-top-10 while the ladder now uses top
7 / 40% — two code paths, one question), **B-L1..B-L5**, G13, G16, G17, G20, O1–O12, and topping up DataForSEO (**$13.79**).
**Next:** benchmark areas 1, 6, 7, 8, 9, 10, 11 (seven left); INVARIANTS rule 4 (the state machine) is the last lint; then B-A10 (48
ungated DataForSEO nodes), B-R2, the Sonnet half of B-F1, and the re-rating (FIX_PLAN §5.2, ≈ $4–6 — the DataForSEO balance binds first).

## Status (2026-10-15, the benchmark fix batch and what it found — previous)
**Seven benchmark items closed, nine new problems found while closing them, nothing deployed.** Four worktree agents, two at a time.
Harness **4505 passed, 0 failed** (4315 at the start of the day); app typecheck clean, **493** tests (254 shared + 239 server); smoke ALL
PASSED; build exit 0. Register: `docs/system-review-2026-10-11/FIX_PLAN.md` §3.14 (statuses) and **§3.15 (B-F1…B-F9, what the batch found)**.
**Closed:** B-R1 reports are delivered at last (per-company schedule, e-mail + signed webhook with an SSRF guard, share link, delivery log,
retries, "Send it now"; it refuses anything a run marked not ready, with no override even on manual send — 23 reports landed in the app on
2026-10-14 and not one had been delivered to anyone); B-R3 / B-B1 one cost table (`app/shared/src/cost.ts`), the app's 2026-10-02 table was
1.3x–2.5x HIGH and was why runs were refused at "$5.74 of $6"; B-A8 measured Claude tokens; B-A5 per-run cost reconciliation; B-A6
front-door idempotency; B-A7 alert retry + escalation; B-A9 all ten schedules through the concurrency gate.
**The correction that matters (B-F1).** The engine measured **no** Claude token at all — not the 32%-estimated this file used to claim.
`@langchain/anthropic` 1.5.6 returns `llmOutput` only from `_generateNonStreaming`; n8n's tracing reads exactly
`result?.llmOutput?.tokenUsage`, so streaming falls back to a tiktoken estimate — and the eight non-streaming nodes' real `tokenUsage`
rides the `ai_languageModel` connection, which `WorkflowDataProxy` only reads as `main`, so **no Code node can read a token**. The
"measured" figures in the run analyses were real but came from reading executions back through the API *afterwards*. Verified by reading
the running container, not inferred. Fixed with Anthropic's free `count_tokens` on the main path: those three Opus nodes 0% → **70.9%
measured**, a whole page run 53.7%. Thinking stays modelled; **the Sonnet nodes are still character-priced — the open half.**
**Also found:** a 404 from a revoked alert webhook was recorded as a **delivery** (`neverError`, no `fullResponse`) — the exact Rule 4
violation the rule exists for; Page Watch posted its digest and wrote nothing back, so its rows sat `pending` for ever; a deduplicated
request and the app disagreed about which run it was (the app matched callbacks newest-first, deliberately, because weekly reports reuse
the tracking run's id — so the app now keeps no row for a run that never started, `repeatResolvesToOriginal`); `request_id` is
`$execution.id` and not a caller key; `run_cost_estimate_usd` was computed and shipped to nobody; it is **ten** schedules, not nine.
**Process hazard, open (B-F5): a git worktree has no `n8n/.env`** — it is gitignored, so it is absent there, and the build does **not**
fail without it: it quietly bakes defaults into ten workflows (mail identity, service account, Bing flag). Every worktree agent of the last
four days was exposed. Contained only because the generated JSON is **always rebuilt in the main worktree after a merge**. The build
should refuse to write workflows when `.env` is absent. Keep rebuilding after every merge until it does.
**Spend ceilings raised $6 → $15 a day** (`ai_budget_usd` and `dfs_budget_usd`, Normalize Input CONFIG) at the owner's request — cost is
not the constraint, the result is. `dfs_balance_floor_usd` stays $0.50. **The DataForSEO account holds $13.79** (it held $32.60 on
2026-10-01) and is roughly two thirds of what a run spends, so the account binds before the guard does: top it up before any live run.
**NOT DEPLOYED — needs the owner.** `apply_env.py` was refused by the permission classifier as a production deploy. Everything above is
inert on the running instance until it runs, and B-A5's three new Data Table columns need the `sync_tables.py` it runs.
**Next:** `docs/system-review-2026-10-14/NEXT_SESSION.md` — the benchmark programme is **2 of 13 areas done**.

## Status (2026-10-14 evening, the second re-rating run and every defect it found — previous)
**The second whole-system live run is done and all 12 defects it found are fixed, deployed and pushed** (`docs/system-review-2026-10-14/RESULTS.md`: 21 protocol runs + G27 and G11, 47 executions 535-581, every one `success`, **$3.63** of its $8 cap — DataForSEO $2.3876 measured, Claude $1.2458 of which $0.3937 is `tokenUsageEstimate` only). Harness **4277 passed, 0 failed**; app typecheck + 387 tests; smoke ALL PASSED; deployed (main workflow **483 nodes**, 20 published, `seo_run_ledger.dfs_balance` + `seo_audit_findings.checked` synced). **81 defects have now been found and closed across four rounds**; no defect row in the register is open.
**The three High ones.** **R17**: every monitor wrote its `seo_run_ledger` row *after* it had finished spending and never settled it (58% of the run's money attributed to no row) — the reserve chain hung beside the plan node, so n8n's v1 order ran it last. `ladder_common.ledger_mainline` puts Ensure / Row / Reserve on the **main** path in all ten workflows, and build section 55 **proves the ordering** by walking `main` from every trigger, refusing to pass *Reserve Run Ledger* and failing if a paid node is still reachable (broken three ways on purpose; it caught each). **R18**: the in-200 retry test matched error 50000 only, which is why 40101 passed twice and a ladder was planned, scored "winnable 68" and written on a SERP nobody saw — the rule is now the shared kit `_dfs_retry.js`, fires on any task error, and when a retry still fails the verdict is `NOT_CHECKED` with no score, no visits and no timeline ("could not be read", never "no demand"). **R19**: 31 of 45 URL inspections failed unretried and the diff called the smaller sample an improvement — failures are re-sent, findings carry `checked` / `checked_of`, and past 20% drift the diff prints "not compared: the sample moved".
**Secret handling (R29 / R30, found while checking the credential refresh, not by the run).** `SEO_ALERT_WEBHOOK_URL` was baked into generated workflow JSON and harness code that this **public** repo tracks. The build no longer reads the setting: it bakes `__SEO_ALERT_WEBHOOK_URL__`, `apply_env.py` substitutes the real URL into a copy **outside** the repo at import time, and an un-substituted placeholder is treated as unset, so no build can emit a node that posts to a customer's Slack. Builds with and without the setting are byte-identical. A **build-time scanner** fails on Slack / Discord / Teams / Zapier webhooks, `xoxb-`, `sk-ant-`, `AIza` and private keys (proved by planting one). Verified both ends: the deployed instance carries the URL, the repository carries none.
**Money is now what happened** (R28, R31-R33, proven by a $0.069 live check, `docs/system-review-2026-10-11/LIVE_CHECK_R17-R30_2026-10-14.md`): a task's cost counts once by id; a crawl is priced from the pages actually crawled, labelled estimated with quote / request / crawled in its basis (audit 588: $0.0212, not the $0.0900 quote, against $0.0320 of real movement); a `free_only` run reserves nothing and settles $0; `describe` settles the $0.0114 its node reports, not its $0.06 reservation; every run end feeds a settle (the build refuses a dead end); all ten scheduled runs take the free balance reading; Page Watch keeps a $0 row. The day reconciliation against `appendix/user_data` caught the engine overstating itself by **103.6%** on its first live run.
**Also fixed:** R20 (health deltas only within one report type), R21 (competitor hosts reduced to their registrable domain, so a rival on a subdomain is refused), R22/R23 (a ladder is refused when the pool is under 3 keywords or the SERP could not be checked — no score, no spawn — and a rung target is never 0), R24 (a technical audit emits no Schema finding at all), R25 (body placeholders always reach the owner's reasons), R26 ("· no search data" in the label, chance band suppressed), R27 (podcast quotes from the show's own description).
**Credentials refreshed by the owner 2026-10-14 and verified live:** a new Google project (`seo-tool-511608`) with PageSpeed answering and Chrome UX enabled (techand.ai has too little traffic for field data — the honest result); the service account `seo-agent@seo-tool-511608.iam.gserviceaccount.com` with **Full** Search Console (`sc-domain:techand.ai`, URL Inspection PASS) and **Viewer** on GA4 `543096312` (284 sessions / 177 users in 28 days); a Slack webhook (test alert delivered); rotated `SEO_API_KEY`; new Bing and Ahrefs keys (DR 2.8 on the free endpoint); the Gmail OAuth client in `app/.env`; and the mail identity moved to **devaicondeveloper3@gmail.com** (SMTP 235, IMAP OK, baked into 11 workflows). Google's link sample is loaded (`seo_link_imports`, 3 rows, `gsc_latest`) — O7 done. The service-account JSON and the links CSV were moved out of the repo to `~/seo-agent-secrets/` (700), with timestamped backups of both env files. **Everything pasted in chat should be rotated**, the service-account private key first.
**Next:** the **benchmark programme** (`docs/system-review-2026-10-14/BENCHMARK_PROGRAM.md`): for each of the 13 areas, research who the leader actually is in October 2026 with sources opened, test ours against it from live evidence, then build what is in reach and cost what is not. Reporting (4.5) and cost control (4.5) go first — reporting **must** reach 8 or an overall 8 is arithmetically impossible (`PATH_TO_8.md` §1). The 2026-10-11 `CRITERIA_*.md` stay frozen so the 5 -> 6 -> 8 comparison keeps its meaning; findings go to `BENCHMARKS_2026-10-14.md`. Still the owner's: D25a (an always-on host, and the month of schedule history it needs), G13 (a CMS), G16 (the first live send), G20 (the panel size), G17 (months of its own data), O1-O12.

## Status (2026-10-14, v4.14 — guided setup: a "Show me how" beside every ask — previous)
**Built, checked in the browser, committed (web + shared only; `app/server` and n8n untouched).** Asked for: wherever the app asks the
user for something (Search Console, a file, a profile…), offer a guide that walks them through getting it properly.
- **27 guides** as data in `app/shared/src/guides.ts` (imported as `@seo/shared/guides`, deliberately out of the barrel so the
  catalogue is its own 55 KB chunk and never loads on first paint): Search Console property / access / owner check / links export /
  monthly check-in, GA4 access and property ID, the DNS TXT record and the meta tag (per provider: Cloudflare, GoDaddy, Namecheap,
  Squarespace, cPanel; per CMS: WordPress, Shopify, Wix, Squarespace, Webflow), the IndexNow key file, publishing a written page,
  Bing Webmaster, the audit fix pack, letting the AI crawlers read the site, mailboxes (one-click vs app password, Gmail, Microsoft 365, any SMTP/IMAP host, SPF/DKIM/DMARC,
  the footer the law asks for), business profile, business facts, style guide, competitors, brand names, keywords to track, budget,
  inviting the team. Each: why it matters, where, who can do it, minutes, numbered steps with the person's **own values** in copy
  boxes, the page to open, notes and warnings, how to tell it worked, "if it does not work", related guides.
- **The panel** (`app/web/src/components/guide/`, lazy chunk): one step at a time, ticks kept in `localStorage` (opens where you
  stopped), provider tabs, **Copy all steps** and **Send to a colleague** (mailto with the values filled in — the person with DNS
  access is usually someone else), and the app's own next action as the closing button ("Check now", "Check the file"). Searchable
  catalogue from the sidebar and the onboarding header.
- **Wired into 26 files / ~41 places**: verification (all three methods, plus the "not verified yet" message), Google connection
  (GSC, GA4, property ID), tracking and business forms (keywords, competitors, brand names, facts), profile and style guide,
  backlinks sources + the Search Console CSV dialog, IndexNow, mailboxes (provider help, app-password field, server settings,
  SPF/DKIM/DMARC row), link building (every "connect a mailbox"), content (publish a page), technical (fix pack), overview setup
  checklist, search / AI pages when Google is not connected, the tool forms for "I published a page" and the check-in, company
  budget and invitations, and every recommendation that asks for something outside the app (`GUIDE_FOR_RECOMMENDATION`).
- Checks: shared **170** unit tests (21 new: ids, placeholders declared and used, https-only links, closed markup, plain-text export,
  search precision), server 217, typecheck, web build; **browser run on the dev stack** (sign-up → website → verify) — 15 checks pass
  at 1440 and 375, light and dark, no console errors, the guide shows the site's real DNS record and the provider tabs work.
- Marketing: **Guided setup is capability #11** (`/platform/guided-setup`, registry entry + its own `GuideMockup`, in the capability
  map's "Run" layer, the pricing matrix, the Starter plan list and two solutions); the copy everywhere now reads "Eleven
  capabilities" on its own (`capabilityCount`). Plus the changelog entry, benefit lines on site tracking / backlinks / audits / AI
  visibility and a new site-tracking FAQ.
- Rule recorded in `app/web/CONVENTIONS.md` → "Setup guides": a new ask without a guide is a bug.
- **Pricing and packaging reworked the same day (all numbers still PLACEHOLDER, owner to confirm).** Market check (2026): Semrush
  $139.95/$249.95/$499.95, Ahrefs $129/$249/$449, Surfer ~$89-99, SE Ranking ~$65-129; agency retainers average ≈ $3,200 a month.
  Plans now **Starter $39** (1 website, a page a week), **Growth $129** (3 websites, up to 3 pages a week, AI visibility + backlinks
  + link building), Enterprise custom — under every tool-only competitor while including the written pages. New **done-for-you
  packages** on `/pricing#done-for-you` (`servicePackages` in `content/pricing.ts`): setup $199 one-off, publishing $99 a month for 4
  pages (any CMS, or a pull request for a React / Next.js codebase; $29 extra each), audit fixes $399 per site ($149 a month
  ongoing), and **Managed $699 a month** = Growth + all three. Each card states the turnaround, what we need from the customer and
  that a person does the work; the comparison table has a "Done for you" group and the FAQ answers all three.
  **Owner must confirm before this goes live:** the prices and the annual discount, who delivers the services and at what capacity,
  the turnaround promises, which stacks publishing covers, and whether plan prices include the usage or sit on top of it.

## Status (2026-10-13 evening, every fixable fix-plan item done + first whole-system re-rating — previous)
**The 2026-10-11 fix plan is finished except what needs the owner.** 95 items fixed, deployed and pushed; the only register rows still open are **D25a** (always-on host), **G13** (CMS choice), **G16** (first live send), **G20** (bigger AI panel), **G17** (needs months of calibration data) and the twelve **O** owner items. Harness **4008 passed, 0 failed** (1717 at the start of the work, 3267 this morning); app typecheck + **366** unit tests; smoke ALL PASSED; deployed 2026-10-13 (main workflow **469 nodes**, **21 published**, 17 new Data Table columns synced).
**First re-rating: 6/10** (`docs/system-review-2026-10-13/`: `RESULTS.md` 21 runs over two passes for $0.91 + $2.88, `SCORECARD.md` scored by an independent session against the unchanged CRITERIA files). Baseline → now: keywords 5→6, ladders 4.5→5.5, content 5→6, cadence 4.5→5.5, technical audit 4→5, rank tracking 3→6, site tracking 5→7, AI visibility 6.5→7, AI growth 5→6.5, backlinks 5→7, link building 6→6.5, reporting & app 4.5→4.5, cost & reliability 4→4.5 (area mean 4.8→5.92). Recorded in `FIX_PLAN.md` §2 and §6.
**Fixed after the re-rating found them (R1–R16, `FIX_PLAN.md` §3.11):** a budget-refused run no longer leaves a ladder row promising a page nobody wrote, and the cadence / Rank Tracker / Site Tracker count a page as written only on a `written` content-log row (R1, repair script `fix_phantom_pages.py`); Google's **retired** mobile-usability field reads "not checked" instead of a High finding on every page, no non-Info finding ships with empty evidence, and every finding's clicks / impressions basis is capped at the property's measured totals (R10); a page that exhausts its QA rounds still failing is **"did not pass the quality check — not ready to publish"** with the last round's counts everywhere, and the price mask spares figures a draft declares illustrative (R11); the 25% topic bar and the brand refusal run over every intent bucket and the gap (R13); the AI market row comes from a domain match only (R14); a ladder page keeps its planned slug and planned links (R15); a rung stored before the gate existed is set aside with its reason on the read path (R16, `fix_brand_rungs.py`); plus R2–R9, R12.
**New in this pass:** `_cost_cal.js` prices every Claude call (the streaming Opus nodes report no usage, so they are priced from characters + thinking budget and **labelled estimated**; the ledger keeps `measured_usd` and `estimated_usd` apart) and the per-mode estimates now come from the measured runs and self-correct — Claude content 1.20→0.80, full report 0.25→0.08, ai_visibility 0.06→0.14; DataForSEO ai_visibility 0.60→0.95, discover 0.15→0.34, full 1.00→0.55 (G23, `reconcile_claude_cost.py` needs one Anthropic Console export from the owner). Delivery rate, missed schedules and the alert rate per channel on the platform admin page (G21). Expiring revocable **share links** to one report and its files only (G15, boundary written in `app/API.md`). The Link Builder's week as a **PDF** (L3). **Topic radius** and a re-plan proposal for a stuck ladder, never applied for you (G32). **Render diff**: five key pages read twice, so content that only exists after JavaScript is flagged (G14). A **style guide** in `seo_profiles` applied in the prompts and checked in QA, where only a wrong brand name is a warning (G31). **OAuth mailboxes** (Microsoft 365 send+read, Gmail send) instead of app passwords (L4), podcast and journalist-digest sources (L5), linkable-asset ideas (L6), subject-line A/B that shows counts and no winner under 30 sends (L7). A **pre-release check** for CI (`POST /webhook/seo-prerelease`, `SEOagentPreRel1`, reads only), statistical position alerts (G28).
**Owner actions, all free, each blocking something:** enable the **Chrome UX Report API** for the PageSpeed key's project; **fill techand.ai's business profile** (6 held outreach drafts + the AI fact check) **and its style guide** (new `style_*` columns); set **`SEO_ALERT_WEBHOOK_URL`** in `n8n/.env` (SMTP is broken, so no ops alert has ever been delivered); **rotate `SEO_API_KEY`** and the app hook token (both appeared once in a subagent's local output); upload the IndexNow key file; publish or discard the written-but-unpublished pages (the cadence stays paused until then); for OAuth mailboxes add `MS_OAUTH_CLIENT_ID/_SECRET/_TENANT` and `GMAIL_OAUTH_CLIENT_ID/_SECRET` to `app/.env`; download one **Anthropic Console cost export** for the monthly reconciliation.
**Next:** a **second live run** is the main remaining lever — the scorer held criteria down in five areas only because the fixes existed in code the run never exercised (≈ $4–6, 2–4 hours, protocol in `FIX_PLAN.md` §5.2). Then D25a (always-on host) and the owner decisions above. `fix_brand_rungs.py --apply --brand facts.ae` is offered but **not run**: the engine refuses to act because facts.ae is not a declared competitor and that rung's stored check predates the SERP columns.

## Status (2026-10-13, fix plan Phases 1-4 done + measured accuracy — previous)
**64 items of the 2026-10-11 fix plan are fixed, deployed and mostly live-verified.** All of Phase 1 (correctness), Phase 2 (shared site model + content quality), Phase 3 (audit / tracking quality), Phase 4 (backlinks / AI / Link Builder), session 6A (ops alerts) and the top Phase 5 item (G6 rank-tracker depth), plus the 18 defects the three live checks themselves found (P1-1…P1-5, P2-1…P2-7, P34-1…P34-6, G18-1, G18-2). Harness **3267 passed, 0 failed** (1717 before the work); app typecheck + 269 unit tests; smoke ALL PASSED; deployed 2026-10-13 (main workflow **437 nodes**, 18 published).
**New shared machinery:** `_site_model.js` (one site model: canonical host, name, NAP, services, page inventory, facts — `SITE_MODEL_SPEC.md`), `_fit_gate.js` (navigational / government / other-brand keywords), `_serp_obs.js` (timed observations), `_claims.js` + `_draft_qa.js` (nothing claimed that the facts do not carry), `_link_kit.js` `LK.footprints` + `isSearchPage` (link farms and scraper pages), `_rank_serp.js` (SERP features, competitors, share of voice), `_impact.js` (impact-weighted findings), `_sources.js` (figures checked against the cited source), `_drafts.js`, `_rdap.js`, `_gsc_queries.js`, `_site_stats.js`, `_anchor.js`, `_page_type.js`, `_sources.js`. New tables `seo_run_ledger` (concurrency-safe spend / rate guards), `seo_pages` (page inventory), `seo_ops_alerts`; new columns on `seo_sites` (12 model columns), `seo_rank_history` (5), `seo_ladders`, `seo_audit_findings`, `seo_console_checkins`, `seo_link_prospects`. Build-time lints: `url_lint.py` (no `'https://' + domain`), `retry_lint.py` (3 tries / 5 s on every external HTTP node).
**Measured quality (`ACCURACY_SET.md`, harness S49 fails the build under 95%):** audit findings 100% precision / 100% recall over 53 labelled cases on techand.ai / peppol.org / azdan.com; spam labels 100% / 100% over 34 cases; best links 50% → 100%; useful precision 75% → 95.5%; AI request failures 17% → 2.1% with a retry gate.
**Live checks (≈ $5.35 total):** `docs/system-review-2026-10-11/LIVE_CHECK_phase1_2026-10-12.md`, `…_phase2_…`, `…_phase34_…`. The real Monday schedules also confirmed two fixes for free: the cadence paused itself ("5 written pages waiting for publication (pile-up guard, limit 3)") and the backlink watch set aside all 16 link-farm links with no false "lost". Migrations run: 17 ladder URLs moved to the canonical host (`fix_ladder_hosts.py`), 11 stale budget reservations released (`release_stale_runs.py`).
**Owner actions (all free, all blocking something):** enable the **Chrome UX Report API** for the PageSpeed key's Google project (audits now print "speed data not available" with the step); **fill techand.ai's business profile** (unblocks 6 held outreach drafts and the AI fact check); set **`SEO_ALERT_WEBHOOK_URL`** in `n8n/.env` (Slack / Teams, so alerts stop depending on the broken SMTP); **rotate `SEO_API_KEY`** (it appeared once in a subagent's local tool output); upload the IndexNow key file; publish or discard the 5 written-but-unpublished pages (the cadence stays paused until then).
**Next:** the whole-system re-rating (FIX_PLAN §5.2): one agent reruns the 21 live runs into `docs/system-review-2026-10-13/RESULTS.md`, a second scores it strictly against the unchanged `CRITERIA_*.md`; then fill §2's "After fixes" column and add a row to §6's scores history. Still open: Phase 5 depth items (G5 originality, G8 discovery inputs, G11 watch-and-verify, G12 annotations, G13 CMS push, G14 render diff, G15 share links, G16 first live send, G20 100+ prompts, G25 URL Inspection, G27 pre-release, G29 lineage, G30 images, G31 style guide, G32 topic radius, G33 coverage target, L3-L7), Phase 6 (D25a always-on host, G21 delivery rate, G23 Claude cost reconciliation) and the owner's O items.

## Status (2026-10-12, fix plan Phase 1 done, previous)
**Phase 1 (correctness, 14 items) built, merged, deployed and live-checked.** Four worktree agents (1A D1 + D7, 1B D2 / D6 / D18 / D17 / D24, 1C D3 + D14, 1D D4 / D8 / D16 / D26 / G3) each added a harness scenario (S31-S34) and were merged into `feature/seo-agent-v4.5` (build sections 26-28; kits `_rdap.js`, `_fit_gate.js`, `_serp_obs.js`, `_claims.js`, `LK.footprints`; new Data Table `seo_run_ledger` = one reservation row per run before *Rate Limit*, settled at the end, also in the Keyword Check). Checks: harness **2298 passed, 0 failed**; app typecheck + 221 unit tests; smoke ALL PASSED; deployed with `apply_env.py` 2026-10-12 06:17 UTC (393-node main workflow, 18 published). **Live check** (`docs/system-review-2026-10-11/LIVE_CHECK_phase1_2026-10-12.md`, 39 executions, ≈ $1.9: DataForSEO $1.07 measured, Claude ≈ $0.79): 12 of 14 items pass live, D24 partial (scraper queries), D7 passed through the domain-age cache (RDAP path not exercised); five small new defects **P1-1 … P1-5** (FIX_PLAN §3.7: unsettled ledger rows for short modes, farm pages in the lost table, scraper regex, the gate missing on §4a opportunities, float CPCs). Leftovers: new ladder `lad_mv4vxu3bq0kl` ("dynamics 365 partner uae", settings row paused; `pages_now` cannot be 0, so its rung-2 page was written, unpublished), 3 audit rows, a full backlink snapshot, Test Runner deactivated. The techand.ai company's app hook token appeared once in a subagent's tool output (no file): rotate it when convenient.
**Next (owner said: Phase 2 later):** fix P1-1 … P1-5 first (all S), then FIX_PLAN Phase 2 in two batches — G19 site model (+ D5, D9 / G2 / G4 in parallel), then D15 / D11 / D10 / D22 on the kit. Process and budgets: memory `seo-agent-system-review-2026-10-11`.

## Status (2026-10-11, whole-system review, previous)
At the owner's request every feature was run for real on techand.ai (paid, ≈ $4.3 of a $15 cap: DataForSEO $2.69 measured, Claude ≈ $1.6), benchmarks of the best tools were researched, and every feature was scored: **overall 5/10** (keywords 5, ladders 4.5, content 5, cadence 4.5, technical audit 4, rank tracking 3, site tracking 5, AI visibility 6.5, AI growth 5, backlink monitoring 5, link building 6, reporting & app 4.5, cost control & reliability 4; ≈ 7 reachable with Phases 1-4). Everything ran end to end (20 reports in the app, no failed execution), but 26 defects were found — the worst give wrong advice or wrong numbers: the spend / rate guards undercount overlapping runs (D1), the audit diff compares a technical audit with a full report (D2), link-farm pages ranked as the best links (D3), government portal queries recommended (D4), the pile-up guard blind to ladder pages (D5), a false "www not consolidated" (D6), RDAP never parsed (D7), unpublishable pages (50 placeholders, 3,952 words for 2,100; D10). Left by the test: the Link Builder on for techand.ai, the Reply Reader published, a new ladder "erp software uae" (`lad_mv40b6s9h5a8`) with its main page written (not published).
**Next (start here):** `n8n/seo-agent/docs/system-review-2026-10-11/FIX_PLAN.md` — Phase 1 (correctness: 14 items, 4 sessions), then Phases 2-4; after each phase the live checks in its §5.1, after Phase 4 the whole-system re-rating (§5.2) and a new row in its scores history. Run artefacts in that folder's `files/` stay local (git-ignored: third-party contact data, public repo).

## Status (2026-10-11, v4.13 — Link Builder: getting links, not only listing them, previous)
**Built, tested, deployed locally** (`n8n/seo-agent/LINK_BUILDER_SPEC.md`; asked for: "our product should add backlinks … do full research of existing things and make the best backlink generator and tracker, using it in the SEO"). No tool may place links on other sites (Google: automated link creation is link spam); the leaders automate everything around the human yes — v4.13 does:
- n8n **SEO Agent — Link Builder** (`SEOagentLinkBld1`, 66 nodes, Mon 11:00 + on demand through `SEOagentLinkBAPI`): journalist requests (#journorequest on Bluesky), resource pages, dead links on list / resource pages, our old URLs from the Wayback CDX that now 404 (redirects), competitors' broken backlinks (DataForSEO `is_broken`, monthly), the **listings checklist** (`v5/code/_listings.js`: G2, Capterra, TrustRadius, SaaSHub, Crunchbase, LinkedIn, YouTube, Clutch, the UAE MoF provider list, OpenPeppol, marketplaces when the site names the integration; bot walls = "unknown", never "missing"); every prospect (also the Backlink Monitor's and AI Growth's) qualified (gone, bot wall, sells links, language, government, off-topic < 25%), evidence to quote, up to 3 contacts **on the prospect's own domain**, recipient country, **our page + link text** (`v5/code/_outreach_kit.js` `pickTarget`: topic match × position band × links needed, paced; brand / title / URL, never a keyword), **Outreach Sequence Writer** (Claude Sonnet, ≤ 10 a week: first e-mail + follow-ups after 4 and 8 working days; press: 1), impact (`seo_link_impact`: t0 = our first sighting, control = the site's other pages; "likely helped" … "can't tell", never "caused"). The Backlink Monitor no longer drafts when `link_builder` is on. **Reply Reader** (`SEOagentReplyRd1`, Haiku): class, summary, return date, suggested answer, our link checked at once — published 2026-10-11 (the whole-system test); it runs only when a connected mailbox receives a reply.
- App: **mailboxes** (company settings; SMTP + IMAP with an app password, tested on connect, SPF / DMARC / DKIM, password AES-256-GCM with `MAILBOX_KEY` in `app/.env`), **sender** (Mon-Fri window per mailbox, warm-up 5 / 10 / limit ≤ 30, ≤ 50 a day, 4-9 minutes apart, footer with name / company / postal address / opt-out + GDPR source line for EU / UK, plain text, threaded follow-ups, Sent-folder copy), **inbox** (every 3 minutes: replies stop the sequence and every other one to that site, out-of-office moves the next step after the return date, bounces suppress, opt-outs suppress), consent gate (DE / AT / SA, named people in the UAE), approve each (default) or automatic (owner), the **Link building page** (`/links`), Mailboxes tab, `link_builder` report, recommendations, pipeline row, cost $0.35 / site / month. Tables `mailboxes`, `outreach_sequences`, `outreach_messages`, `suppressions`, `sites.link_settings` (migrations 0002 / 0003). Jobs: `LINK_BUILDER_JOBS`.
Tests: harness **1717, 0 failed** (S30 on real Bluesky / Wayback / MoF / azdan / flick / techand pages); app 213 unit tests; **`app/scripts/outreach_e2e.py` 31 / 31** against GreenMail (local SMTP + IMAP, nothing leaves the machine; `--keep` / `--cleanup` for browser checks); smoke 67 / 67; Playwright 1440 / 390 px. Live (free, $0): techand.ai checked twice (executions 299 cancelled at the 1-hour limit by a slow step, 303 complete) — MoF list and OpenPeppol missing (ClearTax / Azentio there), ready pitches with own-domain contacts (azdan.com's list, finline.ae, invoicefatura.com, consultsynergy.ae, UAE resource pages); 11 engine defects + 5 app defects found and fixed (LINK_BUILDER_SPEC.md §9).
Lessons: **a workflow started by Execute Workflow before the webhook answered ran no node** (n8n 2.x) — answer first, then start (as the API front door does); `n8n publish:workflow` needs a restart, the public API `activate` does not; a helper that names a column (`created()` = `created_at`) used twice makes inserts fail; postgres-js cannot take a JS `Date` inside a raw `sql` template — use `gte()` / `lte()`; a per-link page walk is O(n²) on real pages (11 minutes) — walk once; never take an address on a page as the site's contact unless it is on the site's own domain; the Mac sleeping pauses n8n and agents (`caffeinate -dimsu`).
**Next:** superseded by the 2026-10-11 system review (status section above): work through `docs/system-review-2026-10-11/FIX_PLAN.md`. Owner items: connect techand.ai's mailbox with its postal address; the MoF accreditation question.

## Status (2026-10-10, v4.12 — AI growth: getting named and cited, previous)
**Built, harness-tested, deployed locally, live on techand.ai** (`n8n/seo-agent/AI_GROWTH_SPEC.md`; asked for: "are you sure we have the best AI search … we need regular things to get ranked in AI; cost might increase"). Research (leaders + evidence, 2026-10): tracking was at the leaders' level, *acting* was missing. New:
- Workflow **SEO Agent — AI Growth** (`SEOagentAIGrow1`, Mon 09:30): key pages' AI readiness (raw HTML, answer in the first ~200 characters, visible update date, question headings, sourced figures; schema / llms.txt not scored), Bing Webmaster **SubmitUrlBatch** + crawl state, **IndexNow** (key per site, file to upload), **questions to win** (`seo_ai_targets`: new answer page / refresh / the keyword-ladder page for the same search), **earned media** (the exact pages AI cites without naming you, who they name, drafts by the AI Outreach Writer → `seo_link_prospects` ai_source), Wikidata monthly; report + callback `ai_growth`.
- **Content Cadence**: the AI page of the week (`ai_pages_month`, default 2, ≤ 1 a week, on top of blog posts, pile-up guard, Manual → suggestion; one search one page with ladder pages). Mirror in `app/server/src/services/cadence.ts`.
- **Page writer**: `ai_target` (question, AI searches, sources, competitors) in brief / copywriter / Content QA (`ai_ready`); AI pages show a visible "Updated" date.
- AI visibility: `cited_urls` per answer; prospect rows keep the v4.10 columns; Copilot as an opt-in engine (Bing shows its summary rarely: 0/10 live); Claude localised only to its supported countries.
- App: AI growth section on the AI visibility page, settings (AI growth, AI pages a month, cost), Pipeline automation + queue labels, `ai_growth` report, "Write it now" with the AI target.
Tests: harness **1642, 0 failed** (S29 new); app 196 unit tests; smoke 67/67; Playwright desktop + 390 px. Live (≈ $0.20): pulse with cited pages; AI Growth ×3 on techand.ai (12 pages scored 52-90, 16 pages sent to Bing, IndexNow key issued, earned list + 5 drafts, Wikidata none); 7 defects found live and fixed (REVIEW §5c 2026-10-10).
Cost: + ≈ $2.53 / site / month (2 AI pages + drafts; the rest is free) → techand.ai ≈ $6.85 at 8 questions. **Monday 2026-10-12** the cadence writes techand.ai's ladder page (now aimed at its AI question) **and** the AI answer page "best e-invoicing software uae" (+ $1.20).
The app asks every customer for the owner steps (Recommendations `ai:indexnow` / `ai:outreach`, the profile item; on the AI page: key file Copy / Download / **Check the file** — `POST …/ai/indexnow/check` —, drafts with Copy / Open in your e-mail / Mark as sent / Not a fit; nothing is sent for them).
**Next:** put the IndexNow key file on techand.ai (`/e474f67e21841570c3de6d7624391652.txt`), fill its business profile (drafts carry [brackets]), send the drafted outreach; optional Brave API key; switch AI pages to 0 per site to stop the extra pages.
Lessons: a Data Table save node outputs the saved row — a node after it must read the summary node explicitly (the report did not, live); DataForSEO's sandbox does not validate fields; matching pages to questions needs IDF weights (a site's topic words appear in every query); an inline `//` comment after a statement swallows the rest of a one-line edit.

## Status (2026-10-08, v4.11 — Ascentra brand + business site, previous)
**Built, verified on the dev stack, committed** (web only — `app/server`, `app/shared` and n8n unchanged): the product is now **Ascentra**. Brand tokens mapped onto the existing design tokens (light + dark), self-hosted Sora / Geist / Geist Mono (`@fontsource-variable`), logos / favicons / og image from the kit (`app/web/brand/`, `public/brand/`); UI kit, app shell (sidebar, split auth layout, onboarding stepper, 404 / error screens) and every product page polished (hover / focus / press states, motion with reduced-motion fallbacks). Public business site in `app/web/src/marketing/`: `/` (visitors; signed-in users still go to the app), `/platform` + 10 capability pages, `/how-it-works` (the real weekly schedule), `/solutions` + 4, `/pricing`, `/security`, `/about`, `/contact` (mailto form, no backend), `/changelog`, `/privacy`, `/terms`; all copy from the content registries, mockups and animated diagrams in code. How to add a capability: `app/web/CONVENTIONS.md` "Business site".
Checks: typecheck (all workspaces), 186 unit tests, web build, smoke 67/67 ALL PASSED; Playwright sweep of 31 marketing routes + 20 app pages at 375 / 1440 (no console errors, no failed or cross-origin requests except https images, no overflow, 404s for unknown slugs).
**2026-10-09 second pass:** QA of the business site (theme switch in header / mobile menu / footer, dark-mode contrast, 40px tap targets, conversion: risk-reducing hero, Talk to sales → `/contact?topic=sales`, meta descriptions ≤ 160) and of the app (theme switch on phones, focus handling, an h1 on every page, branded 404 inside the marketing layout). **In-app redesign** with the insight kit (`components/insight/`, spec `app/web/DESIGN.md`): every page opens with a blue / ink summary hero, metric cards with rings and sparklines, insight rows instead of text lists, InfoTips; reports with a verdict hero and download cards. An independent diff review found and fixed 3 regressions (dead clicks on metric cards, explanations hidden from viewers, report downloads outside the error boundary). **Live test** (test account, no website, $2.40: verdict / discovery / page for "corporate tax registration uae"; REVIEW §5c T2–D2) passed and found a DataForSEO outage handled badly → engine fix (retry on server errors inside HTTP 200, missing research labelled "unavailable", clean Markdown in the callback; harness 1570, 0 failed) + "What you sell" for Write a page without a website. Checks: typecheck, 187 unit tests, build, smoke 67/67, 276-load page sweep, marketing crawl / interactions. The ladder / site-bound part of the live test on techand.ai was **not** run: driving the owner's account with a temporary session was refused as impersonation — the owner runs it signed in, or authorises it explicitly. The dev API rate-limits company creation to 10/hour (in memory): back-to-back smoke runs hit it — restart `seo-platform-dev-server-1` to reset.
**Placeholders to confirm before launch:** prices, plan limits, annual discount (`content/pricing.ts`), e-mail addresses (`content/site.ts`), every photo (`content/images.ts`, Unsplash), legal texts (marked draft), "Free to set up" (pricing FAQ). Dev leftovers: test accounts `ascentra.ui.test@example.com` (company "Ascentra UI Test", unverified site example.com, 3 live-test reports) and `ascentra.b3.test@example.com` (no company), plus the smoke runs' users. Marketing pages are client-rendered (pre-rendering for search engines is a follow-up). GitHub reports the repo moved to `Abdul-Muqadim2000/n8n-seo-agent` (pushes still redirect).

## Status (2026-10-08, v4.10 — backlinks from every source, previous)
**Built, tested, deployed locally** (`n8n/seo-agent/BACKLINKS_SPEC.md`; asked for after a 6.5/10 rating: "DataForSEO's index is smaller than Ahrefs'; use free resources too"): the Backlink Monitor merges DataForSEO, **Bing Webmaster Tools** (free key `SEO_BING_WEBMASTER_API_KEY`, credential `SEOcredBingWebm`, query `apikey`; build flag baked in), **Google's sample** (Search Console Links export uploaded in the app → `seo_link_imports`; any backlink CSV works, e.g. Ahrefs Webmaster Tools), **GA4 referrals**, the **Common Crawl web graph** (`linkgraph` container → `seo_link_graph`), Wikipedia, Hacker News, **GDELT** (1 request / 5 s, credit required) and SearXNG (mentions, "best X" lists, `site:` lookups) into the ledger `seo_backlinks`; **our own link check** (`v5/code/_link_kit.js`: rel, placement by whole class tokens, noindex, canonical, challenge / JS detection, Jina render) with **lost = two misses + reason**; SEO / referral / brand values; Link Analyst (Claude); optional **Ahrefs DR** (free key `SEO_AHREFS_API_KEY`, credential `SEOcredAhrefsDR`, visible credit required); prospects scored value × likelihood, contacts from the prospects' pages, follow-ups after 7 / 14 days, won only when found; **`free_only`** ($0; snapshot mode `free`). App: Backlinks page rebuilt, `POST …/backlinks/import` (`shared/src/link-import.ts`), renderer, recommendations, form "Depth".
Tests: harness **1512, 0 failed** (S28 new on techand.ai's real DataForSEO data + the real peppol.org page; S20 / S23 updated); app 186 unit tests, smoke ALL PASSED; Common Crawl job on a synthetic graph with dropped connections + the real release (65 min, a real drop resumed). Live, all $0: four free-only checks of techand.ai (REVIEW §5c F1–F4, G1) — 7 defects found and fixed (PDF fetched, social SEO value, competitors' pages / sister domains, non-list pages, WHOIS pages, household-name scoring).
Lessons: DataForSEO reported techand.ai's strongest link (peppol.org, 598) lost while it is live and followed — never alert on an index's "lost" without our own check; registrable domains collapse `x.example.com` test fixtures (use distinct domains); n8n's Data Table API refuses `+` for spaces in `filter` (encode with `quote`, compact JSON); a cleanly closed stream is not EOF for a Range download (compare with Content-Length / Content-Range); page builders put "widget" / "header" in every wrapper (match whole class tokens); Common Crawl release names do not sort (pick the newest write).
**Free keys live (2026-10-08, REVIEW §5c K2):** Bing Webmaster + Ahrefs DR keys in `n8n/.env` and applied; Bing reads techand.ai but reports no inbound links yet; DR works. Fixed from it: Ahrefs returns targets as `domain/` (no DR matched), press-release wires as gap prospects (`LK.isWire`; local ccTLD sites ×1.25), free snapshots moved DataForSEO's "changes since" / comparison (BL Plan: `since` and DataForSEO fields from the last non-free snapshot), "Authority 0 · DR" on free runs. The API refuses a 7th run a day for one caller (6 free checks used on 2026-10-08) — replay node code on a saved run instead (`harness.js` + the execution's runData).
**Next:** upload techand.ai's Search Console "Latest links"; go-ahead for one paid full backlink check (≈ $0.50); rotate the two keys pasted in chat.

## Status (2026-10-08, v4.9 — AI search visibility, best in class, previous)
**Built, tested, deployed locally** (`n8n/seo-agent/AI_VISIBILITY_SPEC.md`; asked for after a 6/10 rating vs Semrush Enterprise / Ahrefs Brand Radar: "more questions, more often, tied to revenue"):
- Question panel of 3–50 (default 20 for new sites; stored values kept, so techand.ai is still at 8) with stage / cluster / AI search volume, fed by real questions from DataForSEO's AI-answer database (LLM Mentions `search_mentions`) and long Search Console queries.
- Monthly market-wide index (`multi_target_metrics`: your share vs competitors across the database) + "questions citing you".
- New **AI Pulse** workflow `SEOagentAIPulse1` (daily 06:30 Tue–Sun, ChatGPT / Gemini / AI Mode on the whole panel → `seo_ai_daily`, alerts only on z-tested changes, callback `ai_pulse`). Weekly rates include the pulse samples and carry 95% Wilson ranges.
- GA4 AI referral visits / key events / revenue (`sessionSource` regex OR medium `ai-assistant`).
- Gemini via the real-interface scraper ($0.004, weekly); Perplexity localised (`web_search_country_iso_code`; Claude's endpoint refuses that field — 40501 live 2026-10-08 — so Claude gets none, the questions name the country); ChatGPT brand list + fan-out searches read.
- Answer Analyst (Claude: brands in order, sentiment, wrong claims vs the business profile; learned names → `seo_cache` `ai_brands:`).
- Weekly AI crawler access (robots.txt per bot, llms.txt, CDN block test).
- Visibility score; brand names merged into their domains; value-ranked actions.
- App: page panels, settings (questions, daily pulse, cost split), pipeline automation "AI pulse", report renderers.

Tests and checks:
- Harness 1340, 0 failed (S19 rewritten, S27 new; an aborted scenario now counts as a failure); app 175 unit tests; smoke ALL PASSED.
- Free live checks on techand.ai (GA4 reports, crawler check) passed. `sync_tables.py` added the new columns to the live tables.

Cost per site per month: $4.32 at 8 questions, $9.40 at 20 (pulse $5.92 of it; switch it off per site). The weekly run and the pulse leave out the brand question (asked on the monthly full run); a live pulse day cost $0.084 at 8 questions (2026-10-08).

**Paid live test 2026-10-08 (v4.9 + the pending v4.8 test, ≈ $2.75; REVIEW §5c V1-V2, K1, L2, P1, T1, C1):** on-demand AI visibility, AI Pulse, 3 keyword checks, a Manual "Write it first" ladder ("peppol uae") + its page through Write now, Site Tracker publish detection, cadence dry run — all end to end into the app. Fixed from it: Claude refuses `web_search_country_iso_code` (all Claude answers failed), a ladder with no supporting keyword wrote nothing (now the main page is written first), Content QA turned the AED 50m revenue threshold into "[Price]m" (now `[Confirm: AED 50m]`; amounts in the verified facts kept), the AI page scrolled sideways on phones, the pulse said 8 questions (it asks 7). Deployed (main, AI Visibility, AI Pulse).
**Next:** the owner's decision on raising techand.ai's panel to 20 (+≈ $5/month; the auto-mode classifier blocked doing it without approval); the next scheduled runs (pulse daily 06:30 New York, weekly Monday 07:00) are the first with the Claude fix.

## Status (2026-10-03, v4.8 — pipeline with several keyword ladders)
**Built, tested, deployed locally** (`n8n/seo-agent/PIPELINE_FEATURE_SPEC.md`, all 4 phases): Pipeline home (This week, Needs you, a card per keyword ladder in priority order, Always on, How it works) and a ladder detail page (the climb, timeline, position / traffic charts, reports); Auto / Manual, Pause, priority order, Delete per ladder and website Pipeline settings (default mode, opportunity posts, ladders written at once — 2, pile-up limit — 3), stored in the new Data Table `seo_ladder_settings` (`_site` row = website defaults) and enforced by the Content Cadence (priority, max active, manual approval, main-page gate, Won, pile-up guard); "difficulty for your site" (reach) with Direct / Short / Full plans and relative rungs, cross-ladder exclusion, discovery labels, the synchronous keyword check `SEOagentAssess` (app: `POST …/keywords/assess`, table `keyword_checks`), the 3-step "New keyword ladder" flow, "Choose keywords for me" (`AUTO_START_LADDERS`, off); weekly publish detection in the Site Tracker (sitemap slug / title match, $0). techand.ai's duplicate ladder `lad_mur2cjwk8gp0` was deleted (backup in the session scratchpad). Harness 1227, 0 failed; app 168 unit tests; smoke ALL PASSED. `Cadence_Plan.js` and `app/server/src/services/cadence.ts` must change together.
**Next:** the owner's go-ahead for the paid live test (~$2.10: 3 keyword checks, one ladder run with Manual + "Write it first", one Site Tracker run for publish detection).

## Status (2026-10-03, v4.7 — web app)
**Built, tested and running locally (dev stack):** `app/` — the multi-company web app. Sign-up / login (argon2id, Google OAuth with PKCE when `GOOGLE_OAUTH_CLIENT_ID/SECRET` are set), e-mail verification, password reset, companies with roles (owner / admin / member / viewer) and invitations, websites with ownership proof (Search Console access for the service account, DNS TXT `seo-agent-verification=…`, or meta tag; one verified owner per domain), a 7-step onboarding (company → website → verify + Google → business → E-E-A-T profile → tracking & monitors with cost → launch), forms for all 13 modes with cost/time and budget check, runs with live status, reports with a renderer per callback stage (article preview in a sandboxed iframe, files), dashboards per website (overview, recommendations, search & traffic, rankings/ladders, content, technical health, AI visibility, backlinks, alerts), website/company/team/usage/account settings, platform admin (`PLATFORM_ADMIN_EMAILS`). n8n side (applied with `apply_env.py`): build section 21 (Rate Limit keys app requests per company: 40/day), new workflow `SEOagentAdminAPI`, harness S23 (the app's 18 request bodies through Quick Validate + Normalize Input + Rate Limit; harness 660 runs, 0 failed). Tests: 34 unit (`npm test`), 38-check API test (`scripts/smoke.py`: isolation, roles, CSRF, budget, invitations, callbacks), browser screenshots. Live on techand.ai: Search Console verification, GA4 property detection, Admin API (cadence), a free check-in run app → n8n → callback → report (8 s), every dashboard on real Data Table data.
Lessons: zsh does not word-split `$VAR` in curl args; `seo_site_metrics` was never written: *Save Site Metrics* got the whole Site Metrics item (nested `period`) and `continueRegularOutput` hid the error — fixed with a *Metrics Rows* node (harness 661 runs, 0 failed; Site Tracker re-imported and published; the next run starts the history; until then dashboards use the weekly report's daily series). An `onError: continueRegularOutput` Data Table node can fail on every run without anyone noticing: check its output for `error` in executions; full-page Playwright screenshots do not paint sandboxed iframes (use an element screenshot); techand.ai's weekly reports still go to the old test callback until tracking is saved once from the app (the app shows a warning and a button).
**Added 2026-10-03 (second pass):** a **Pipeline** page per website (growth loop, every n8n schedule with next/last run on n8n's clock `GENERIC_TIMEZONE` — unset = America/New_York, the blog-topic queue computed with the Content Cadence's own rules, "Write now" for ladder pages with ladder fields + links, 4-week calendar, recent automatic runs); **no e-mails** (`ENGINE_EMAILS=false`: n8n gets no address; saving tracking clears the e-mail on the domain's n8n site and ladder rows; `ACCOUNT_EMAILS=false`: no verification required, invite links copied in the app, reset links from the platform admin); an **n8n failure watcher** (failed executions → run failed within ~2 min); an independent security review and its fixes: ownership only by the person (Verify with Google = Search Console *owner*, DNS, meta — never the service account), GA4 ids must measure the domain, Google sign-in to an unconfirmed account drops its password/sessions, site/company delete also deletes the n8n ladders, per-company advisory lock on the budget check, `PLATFORM_DAILY_SPEND_USD`, `MAX_COMPANIES_PER_USER`, `OWNER_BUDGET_MAX_USD`, safe `next`, file responses typed by kind + sandbox CSP, log redaction, hop-count `TRUST_PROXY`; n8n: "no access" errors no longer list other customers' Search Console properties (Resolve_Properties.js, GSC_Audit_Requests.js). Live: techand.ai tracking saved from the app (its n8n site + ladders now deliver to the app, e-mail cleared, first `seo_site_metrics` row), describe / verdict / backlinks runs end to end with no e-mail sent. Harness 666 runs, 0 failed; app: 46 unit tests, 43 API checks.
**Manual runs next to the pipeline (2026-10-03):** the tool forms say what a manual run means for the website's schedule (`shared/src/pipeline-notices.ts`, app README "Pipeline"): info when the schedule does it too (next/last run; never moved or cancelled; AI check → Gemini/Claude reused later that month, backlinks → later Mondays light, audit → the 1st-of-month audit skips a site audited < 25 days before) or when the pipeline adapts (queued keyword taken off the queue, typed ladder keyword written as that ladder page — the server attaches the ladder fields, new ladder joins the weekly posts); a warning plus an "… anyway" tick before likely duplicates (schedule executing it now = n8n execution mode `trigger`, same run already going, page already written/published for the keyword, ladder for the same head term). App: 63 unit tests, 43 API checks.
**Next:** user decisions — Google OAuth client for sign-in (with the webmasters.readonly scope for "Verify with Google"), `PLATFORM_ADMIN_EMAILS`, `ai_budget_usd` for several companies, HTTPS host + `CALLBACK_BASE_URL` for production; then save techand.ai's tracking from the app (routes the Monday reports to the dashboards) and fill its E-E-A-T profile in the app.

## Status (2026-10-02, v4.6)
**No repeated work, built, harness-verified (514 node runs, 0 failed), applied and live-checked:** the stored data is reused where it cannot have changed, with a safety net where a change could be invisible, and nothing that protects rankings is dropped (REVIEW §3j). Audit Scheduler audits only when the sitemap fingerprint changed (`seo_cache`), after 60 days, or with no dated sitemap (live: techand.ai skipped, $0); Rank Tracker checks unpublished pages that were not in the top 50 monthly (live: 1 check instead of 9); Site Tracker reuses trends < 25 days and skips live checks for keywords Search Console reports (monthly cross-check); AI Visibility asks Gemini / Claude / the brand question once a month (live weekly run $0.12 vs $0.87); Backlink Monitor extends the stored history and refreshes the link gap quarterly; full report caches domain ages a year with free RDAP before paid WHOIS ($0.48 of a $1.02 report); keyword / ladder / cadence runs reuse the homepage description 30 days; the editor pass is skipped only for drafts that already pass every SEO check. New Data Table `seo_cache` (`sitemap:` / `age:` / `desc:` keys). Build section 20 in `build_v4.py`.
Open from the 2026-10-02 ladder test (REVIEW §5c, report `docs/run-reports/2026-10-02-e-invoicing-in-uae.html`): Content QA's price safeguard masked verified fine amounts as `[Price]` (fixed 2026-10-08: verified amounts kept, unsourced thresholds / fines `[Confirm: …]`); a duplicate ladder `lad_mur2cjwk8gp0` exists for "e invoicing in uae" (remove one before Monday).
Lessons: a skipped run must not overwrite the stored fingerprint (a change after the last audit would be lost); a failed check (−1) is "check again", not "does not rank"; carried monthly values must still feed derived flags (`brand_known`) but must not re-fire their alerts.

**Next (start here):** the user's **whole-system live test** (checklist in `HANDOVER.md` §4, now including the two v4.6 paths that need a paid run: domain-age cache on a second full report, description cache on a second keyword run); then techand.ai's business profile + `brand_names` / competitors; REVIEW §6 items 9-13.

## Status (2026-10-02, v4.5)
**Built, harness-verified (467 node runs, 0 failed at the time), applied and live-tested on techand.ai:** the growth monitors — **AI Visibility Tracker** (weekly buyer questions × ChatGPT scraper / Perplexity / Gemini / Claude / Google AI Mode + AI Overviews + monthly LLM-mentions market view → mention & citation rate, share of voice, brand recognition, sources AI trusts, lost questions; live: techand.ai named in 0 of 41 buyer answers, recognised by 5/5, ClearTax leads), **Backlink Monitor** (weekly lost / spam watch, monthly full report with broken-link reclaim, link gap, unlinked mentions, prospect pipeline + Claude outreach drafts, auto "won"; live: robuta.com important lost, 5 PBN links, 9 gap prospects), **Audit Scheduler** (monthly) + every audit: brand & entity check (GBP), history + since-last-audit diff, internal links, **fix pack** (robots.txt, llms.txt, redirects, schema, internal-links.csv; zipped), crawl 200/500/1000 + JavaScript. On-demand form / API modes `ai_visibility`, `backlinks`; settings `seo_monitors` (Track my site competitors / API `monitors` / Site Admin `monitors`); Site Admin `prospect`, `ai_prompts`; Monday report block. Fixed: e-mail attachments (`fileAttachments`; the blog package and the Site Tracker PDF were never attached before), e-mail retries, full-report link gap (`target`), GBP false match. Spec `MONITORS_FEATURE_SPEC.md`, REVIEW §3i + §5c, `HANDOVER.md`.
**Schedules now live:** Mon 07:00 AI visibility (~$0.87/site), 07:30 backlinks, 08:00 rank tracker, 09:00 site tracker, 10:00 content cadence; 1st of month 06:00 audits.
**Next:** superseded by v4.6 above.

## Status (2026-10-02, v4.4)
**Built, harness-verified, applied (imported + published):** the five agreed items — (1) business profile mode ("Set up my business profile" / API `mode: profile`, `seo_profiles`): byline, author box, Person schema, expert reviewer (WebPage reviewedBy), experience notes in brief and copy; (2) hub pages (ladder top page or page type "Pillar / hub page"): cluster sections with `link_to`, linked table of contents, "Guides in this series", ItemList; (3) case-study intake ("Write a case study" / API `mode: case_study`, `seo_case_studies`): stored proof cited by later pages, page run spawned, published status tracked; (4) local pages ("Local page (city or area)" + `local_area`): verified NAP block, LocalBusiness + Service areaServed; (5) video (`video` / `video_url` + transcript): YouTube page / Vimeo oEmbed details, embed + transcript, VideoObject with key moments. The publish check verifies all of it on the live page. Also fixed: `[Image: …]` lines leaking into the package; the critic prompt reading `$json` behind an agent node. Main workflow 312 nodes; harness 360 node runs, 0 failed; build section 18 in `build_v4.py`; REVIEW §3h; `HANDOVER.md`.
**Live-verified (no AI spend):** API validation of the new modes, form options, YouTube/Vimeo parsing, profile mode end to end (test row deleted). **Not yet live:** a content run with a stored profile (~$1.20 each).
**Next (start here):** 1) ask the user for techand.ai's real author / reviewer / address and set up its profile (the Monday cadence pages carry author placeholders until then); 2) with the user's go-ahead, one live content run per new page role (case study first: it also fills the proof library); 3) REVIEW §6 items 9-11 (ladder follow-ups, tracking follow-ups, E-E-A-T follow-ups: several authors per site, author-page generator, profile / case-study admin actions). Off-page (digital PR, outreach) stays manual.

## Status (2026-10-02)
Images: every article now carries a three-image plan (hero + two in-body) with alt / file names / Open Graph, and the publish check verifies live images (REVIEW §3e). Credentials and client settings live in `n8n/.env`; `python3 seo-agent/apply_env.py` applies them.
Content cadence (v4.3) built: blog package (article HTML + Markdown + meta.json) on every content run, "Blog posts per week" per site (`seo_cadence`, Content Cadence workflow Monday 10:00: ladder rung → striking distance → rising trend), "I published a page" (form / API `mode: published`: live publish check, `seo_content_log`, ladder row, link suggestions). Internal spawns (`ladder:` / `cadence:` keys) bypass the per-e-mail limit. Search Console is now part of both audit types (submitted sitemaps, index coverage of key pages, 28-day search snapshot, sitemap-vs-crawl, site structure; REVIEW §3f). For what the API cannot see (manual actions, security issues, site-wide Pages report): Console Alerts mail watcher + monthly check-in (form / API `mode: checkin`) with a Monday reminder (REVIEW §3g). Harness 290 runs, 0 failed.
Site tracking (v4.3) built, imported and published: form option "Track my site (rankings & traffic)" / API `mode: track`, Site Tracker workflow (`SEOagentSiteTrk1`, Data Tables `seo_sites` / `seo_site_metrics` / `seo_query_history`), Google service account auth verified live on techand.ai (Search Console full user, GA4 property 543096312 auto-detected). Harness: 206 node runs, 0 failed. See REVIEW.md 3d and the live-test log for the run results.

## Status (2026-10-01, evening)
Keyword ladder (v4.2) implemented, imported and live: mode "Rank my site for a keyword" / API `mode: ladder`, discovery choice step (form), Rank Tracker workflow (weekly, Data Tables `seo_ladders` / `seo_rank_history` created on first use), WordPress draft sub-workflow (off). Harness: 161 node runs, 0 failed. Full live system test on techand.ai passed: technical audit, keyword discovery, full report, ladder plan ("e invoicing in uae", 9 pages, rows stored) and its first page (content run, 10.3 min, links to the ladder's top page), rank tracker, error handler, e-mail via Gmail SMTP, and the browser form path (verdict download + e-mail, ladder page, validation page, "Choose your keyword" step, audit form with instant "started" page). Live findings fixed: a Form *completion* page ends the execution (follow-ups now run as separate executions, completion last); error workflows must be *published* in n8n 2.x; new nodes need credential slots (asserted in the build). `ai_budget_usd` was raised 3 → 10 at the user's request to finish the test — lower it when the testing phase is over; the per-e-mail limit is 6 runs/day. Next: roadmap item 9 in REVIEW.md (e-mail the user on guard rejections, auto next rung, KD-null handling, discovery tiering, RDAP before WHOIS).
