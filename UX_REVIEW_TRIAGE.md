# UX review triage (2026-11-28)

Source: "Alaventra UI/UX Review" (Nov 28, 2026, @DevaiconDeveloper3). It is not in the repo; it was found at
`~/Downloads/Alaventra UI UX Improvments.md`. Branch `fix/ux-review-2026-11-28` (worktree `../alaventra-ux-review`), from `main`
2758eb0c. Presentation only: no API, billing, engine, metric calculation or schema change. File log: `SESSION_NOTES_UX_REVIEW.md`.

_Status (2026-11-28 21:40 UTC): PR #78 merged after #77 and deployed (Vercel). The deferred patches of section 4 are now APPLIED on branch `fix/ux-review-deferred-2026-11-28` (follow-up PR): the `ux-review-deferred/` folder is removed there; two merges were resolved by hand (SearchPage keeps the metrics layer's `changePct` values; ki/common keeps both new imports), the compact missing-data note now says "Run it again to read the rest" to match TR28-E, and list Download buttons are named per report. Full web suite 69 files / 603 passed / 0 skipped; build passes._

_Earlier status: done for this session (2026-11-28 12:40 UTC). Shipped in this branch: shared components + the parts in files no other session is editing; everything else is in `ux-review-deferred/` (section 4)._

## How this was evaluated

- **Measured, not assumed.** A local copy of the app on its own ports (web 5185, API 4310, Postgres 5446, an n8n data store
  5689), built from this worktree, on a clone of the tutorial demo database: a year of seeded **devaicon.com** data (clicks, ladders,
  pages, AI answers, backlinks, outreach). Production was not used (read-only rule; the demo data is the realistic set we can click
  around in without risk). Counts therefore differ from the reviewer's screens (production techand.ai / devaicon.com); what is
  compared is the **structure** (sidebar items, controls per card, characters per page, statistics wording, contrast).
- Tools: Playwright 1.55 + axe-core 4.10 (WCAG 2.0/2.1 A + AA) at 1440, 768 and 375 px, light and dark; CLS from a
  `layout-shift` PerformanceObserver; scripted key tasks (a proxy for the review's 3-person timing: clicks and path are exact, the
  time is a script's time, not a person's).
- Each claim got one class: **Ship** (agree, before launch) / **Post** (agree, after launch) / **Partly** (better alternative) /
  **Disagree** / **Other session** / **Decision** (owner).

## 1. Evaluation table (pending: measured column)

| ID | Review claim / recommendation | Measured | Class | Reasoning | Status / commits |
|---|---|---|---|---|---|
| UX-1 | Raw fields and IDs on screen (confirmMismatch, contentRequestId, needsOk, "Reference", ISO timestamps) | not re-measured (the audit was lost in the reboot) | Other session | Tester-report session item M1 (agent H) owns raw keys, ISO times, plurals, "56 56". Verified at the end against the review's examples (section 4). | deferred: tester-report M1 (worktree tr-h) is mid-work; not verified at the end (section 4) |
| UX-2 | One "Download" menu instead of PDF/Word/HTML/Markdown/Files; one filled primary button per card | Content card in its "needs a fix" state: Report, PDF, Word, HTML, Markdown, Files, See what to edit, I published it, plus the page URL = up to 9 controls (true). Report page Downloads: one card per file | Ship | Pure presentation; no file, URL or permission changes; every format stays one click away in the menu. Built as shared `DownloadMenu` + `CardActions`. | shipped: `DownloadMenu` replaces the per-format chips in report lists, the report page Downloads and the Content cards (via `FileLinks`): busiest card now Report, Download, See what to edit, I published it (4 controls, 1 filled). The full one-primary row (`CardActions`, `content-card-actions.tsx`) is built and tested but NOT wired: ContentPage.tsx is being edited by tester-report (tr-h, tr-k): `ux-review-deferred/comp.patch` |
| UX-3 | Collapse Why / How / "How we check it" and "How X works" panels; show onboarding panels once | Recommendations: Why / How / How we check it was ALREADY behind a closed toggle on every card (main 2758eb0c, `recommendations.tsx:150`); what made the card long is the full detail paragraph | Ship (flagged) | Text stays in the DOM behind "Details" / a "?" link; dismissal per person. Behind the `simplify` flag (off = open as before). Pipeline panels are in the launch-readiness session's area: proposal only. | shipped: card shows the first sentence; the rest and "Recommended since" join the one "Details" toggle; site-task "How we check it" behind Details; `OnceExplainer` built and tested (no call site outside deferred files yet). Ladder "how to read this": deferred (LadderPage.tsx, tr-b): `disc.patch`. Pipeline panels: not touched (launch-readiness area) |
| UX-4 | Plain verdicts ("Up 75%", "No real change"); method in a tooltip; position change in words | confirmed in code: AI hero "You're named in X% of AI answers, no real change", hint "95% range a to b, N answers"; Search average position "+1.4" where + means moved up | Ship | Wording only: same numbers, same digits; the app's own significance flags decide "real change". Analysts keep the range / sample size one hover or focus away. | shipped: `ChangeVerdict`, `PositionChange`, `RateWithMethod`; `AiDelta` (AI hero, metric cards, Overview tile) and `aiHeadline` now read "Up 2.0 pts" / grey "No real change", the test in an info tip; filtered-view rates keep their range in a tip. Search, Rankings, AI page hints and the AI report: deferred (tr-a, tr-b, tr-e, tr-h): `stats.patch` |
| UX-5 | Advanced switch moving Crawlers, Indexing, Technical findings, Runs, Reports out of the main sidebar | website sidebar = 16 pages (14 with keyword research off), already in 3 collapsible groups: 8 rows at first paint; company 4-5 items | Ship dark + Decision | Built per person, behind flag `advancedNav` (default OFF: the sidebar is unchanged at launch). Pages move into one "Advanced" group, never removed; deep links keep working. Default for existing users is the owner's call (section 5). | built dark: `lib/nav-advanced.ts`, `AdvancedNavGroup.tsx`, tests. The sidebar wiring (OrgLayout.tsx, tr-h) and the account-page switch are deferred together (`nav.patch`) so no half-working switch ships. Technical health stays in the main menu on purpose: its findings table is inside the health summary page |
| UX-6 | Card titles and banners rewritten (one sentence, action first, same word for the same thing); strings centralised | confirmed: "just off page one" (ReportSummaryLine), "Part of the last reading is missing" (ki/common), "Make it again for free" (review-status) | Partly | Done for the review's table and the banners in files no other session is editing; strings in `lib/copy.ts`. Titles generated in `app/shared` text builders are being edited by the tester-report session today (site tasks, redirects, outreach): proposed text only. | shipped: "Make it again for free" -> "Update the grade (free)"; `lib/copy.ts` started. The other strings live in files tester-report edits: `copy.patch`. Shared text builders untouched (tr-f edits site-tasks.ts, indexing.ts, redirect-plan.ts, outreach.ts) |
| UX-7 | Empty / error states: one sentence, one button, way back; "data couldn't load" banners hide after 24 h | "Company not available": `OrgLayout.tsx:227` ErrorState with Retry only (true, no way back). Crawlers not connected: a full page of setup panels (true) | Partly | Empty states: yes. Error screen way back ("Company not available"): tester-report item L26 (agent H) owns it; proposed diff in section 4. Auto-hiding a real data gap after 24 h hides a true problem from analysts: instead the banner shrinks to a one-line note after 24 h and still says the data is missing. | shipped: Crawlers not connected = one sentence, one "Upload a log" button, the guide link, the rest behind "More ways to connect, and details". Banner shrink after 24 h: built, deferred (ki files, tr-e): `copy.patch`. "Company not available": tester-report L26 (tr-h) |
| UX-8 | Fewer cards: explanation-only cards to text, "show 5 then Show all", no nested cards, no duplicate tiles | Technical: the score shows 4 times (hero ring, hero change, first tile, chart; the review said 3). Long lists on Competitors / Indexing; Backlinks spam table | Partly | Low-risk parts only (Show all lists, spam links collapsed to one line, duplicate tiles, Crawlers not-connected state). Converting card grids to tables and flattening heroes is a page restructure: post-launch. | shipped: `ShowAllList`; Crawlers ~7 panels -> 1 hero. Deferred (tester-report started editing these pages at 12:15 UTC): Technical duplicate score tile (5 -> 4 tiles, the explanation moved to an info tip on the ring) and Indexing Google updates "2 then Show all": `dense-health.patch`; Competitors lists and the Backlinks spam line (tr-e, tr-g): `dense.patch` |
| UX-9 | Secondary text below WCAG AA; body text under 14 px | every text token passes 4.5:1 on every surface in both themes (lowest: ink-3 on surface-3 4.87 / 4.89, good-text on good-soft 4.73). Sizes: text-xs (12 px) 781 uses, text-sm 357, text-[11px]/[10px] 228 (148 in marketing mockups) | Ship (tokens) | Fixed at the token level in `index.css`, guarded by a contrast test. Raising every 12 px label would change hundreds of components the day before launch: counted and proposed. | shipped: `ux-a11y.test.ts` guards 39 text / surface pairs in both themes; no token changed (none failed). The review's "below 4.5:1" did not reproduce at token level; axe-core in the browser not re-run after the reboot (section 8) |
| UX-10 | Credits shown everywhere with different estimates | formats: "about N credits", bare "N credits", monthly figures with and without "about"; no "(s)" in the web app | Partly / Other session | Differing estimates (467 vs 507, 114 vs 146) are tester-report item M11 (agent C): the numbers are theirs. This branch adds one display formatter and the inventory; moving monitor estimates to the Credits page is post-launch. | shipped: `lib/credit-format.ts` (wraps the existing formatters, same values) in 4 tools screens. Monitor settings estimates: deferred (tr-d, tr-e): `a11y.patch` |
| UX-11 | Rename ladder -> Topic plan, rung -> step, recommendation -> task | raw occurrences incl. code identifiers (upper bound), web+marketing / server / engine / tutorial catalogue: ladder 1198 / 2251 / 2861 / 83; rung 276 / 214 / 904 / 3; recommendation 223 / 243 / 27 / 33 | Decision | Touches docs, marketing, tutorials, e-mails and engine text. Label map `lib/terms.ts` prepared so the web rename is one line; inventory in section 5. | prepared: `lib/terms.ts` (`TERMS`, `term()`), not wired; section 5 |
| UX-12 | "19 sidebar pages plus 4 company pages" | 16 website pages (not 19), 3 collapsible groups, 8 rows at first paint; 4-5 company items | Disagree (overstated) |  | counted from `SITE_NAV` (OrgLayout.tsx); see UX-5 |
| UX-13 | Same to-do list on 4 pages with different counts | not measured (post-launch or other session) | Other session + Post | The counts are tester-report H3 / M2 (one metrics layer). The single To-do inbox is plan item 8: post-launch, after the metrics layer (section 6). | deferred |
| UX-14 | Pipeline about 25,000 characters, AI visibility about 128,000 | not re-measured (audit lost in the reboot) | Other session | AI visibility page size / slow first load is tester-report L4 (agent H). | tester-report L4 (AI visibility about 130k characters) |
| UX-15 | Slow and shifting loads (Pipeline skeletons after 6 s; Content 13/95% -> 14/100%) | not re-measured | Other session | Performance: tester-report L4. CLS measured before / after for this branch's own changes (section 3). | tester-report L4 |
| UX-16 | "Offer a light theme" | System / Light / Dark switch exists (`ThemeMenu.tsx`); light is the default on a light OS | Disagree (exists) |  | review wrong |
| UX-17 | "CMS publishing (WordPress, Webflow) ... 3-4 weeks" | CMS publishing exists: WordPress, Webflow, Contentful, signed webhook (Website settings > Publishing, `components/site/cms/PublishingSettings.tsx`); weekly publish detection exists | Partly (exists) |  | review wrong on the build; the gap is the card's primary action and faster detection (section 6, item 10) |
| UX-18 | "Gradient banner on Home only; plain header elsewhere" | SummaryHero is a flat brand colour (ink / blue); no gradient anywhere in the app except the skeleton shimmer; 21 pages use the hero | Disagree (premise) |  | plain headers belong to the 5-area redesign: post-launch |
| UX-19 | Manual "I published it" / "I've done it, check now" steps | not measured (post-launch or other session) | Post | Removing "check now" changes behaviour (and weekly publish detection exists). Kept; see plan item 10. | not started |
| UX-20 | Spam backlinks in counts and lists | Backlinks "Spammy" tab lists every spam link as a table | Partly | List collapsed to one line; counts untouched (metrics are the other session's). | one-line collapse built, deferred (BacklinksPage.tsx, tr-g): `dense.patch` |
| UX-21 | Company switcher and credits into the avatar menu | not measured (post-launch or other session) | Post | Structural; agency users switch client workspaces often. | not started |
| UX-22 | One "+ New" button replacing "Run an analysis" | not measured (post-launch or other session) | Post | Removes the entry to 10+ analyses experts use; needs the To-do / Pages areas first. | not started |
| UX-23 | Breadcrumbs and back links on detail pages | report page back link is always "All reports"; ladder page back link says "Pipeline" | Ship (where missing) |  | "Back to Content" from a Content card (ReportPage.tsx, tr-a) and "Back to keyword ladders" (LadderPage.tsx, tr-b): built, deferred |
| UX-24 | Run as a short status; notify when a long run finishes | not measured (post-launch or other session) | Partly / Post | Raw fields: tester-report M1. Notifications need server work: post-launch. | not started |
| UX-25 | Website settings in tabs with save per tab | not measured (post-launch or other session) | Post | Form restructure; tester-report agent D is changing settings / facts today. | not started |
| UX-26 | One number format everywhere (15.1K vs 15,054) | not measured (post-launch or other session) | Other session | Metrics layer (tester-report agent A). | not started |
| UX-27 | Chart axis labels, legend next to lines, hover labels on event markers | not measured (post-launch or other session) | Post | Chart component work with visual regression risk. | not started |
| UX-28 | Status colours with meaning only | mixed colours confirmed: AI source type "official" in accent; SERP "competitor" badge in accent | Partly | Applied where this branch edits (verdicts); a full badge audit is post-launch. | neutral badges built, deferred with the AI report / Rankings files: `stats.patch` |
| UX-29 | Keyword research: 3 columns, Easy/Medium/Hard, hide "34, likely 27 to 38" | "34, likely 27 to 38" confirmed (`lib/ki.ts` `kiScoreText`) | Partly | The range goes into an info tip (same numbers); new columns / labels are a product change. | info-tip version built, deferred (ki files, tr-e): `copy.patch` |
| UX-30 | Competitors comparison table; 48 suggestions behind "Find more" | Competitors: "Suggested", "You follow", "Watchlist" ALREADY collapse with Show more; two other lists did not | Partly | Suggestions collapsed / Show all today; a you-vs-them table is new UI (post-launch). | deferred (tr-e): `dense.patch` |
| UX-31 | Outreach as e-mail previews; one mailbox banner | "Connect a mailbox" shows 3 times: page banner, hero next step, inside the Approve dialog (where it is the only visible reason Approve is disabled) | Partly | One banner if the per-pitch repeats are the same action; previews post-launch. | kept: removing the dialog notice would hide the reason; the hero repeat can go after launch |
| UX-32 | Home: one status line, 3 numbers, top 3 tasks; drop Latest reports / Content pipeline | not measured (post-launch or other session) | Post | Restructure of the most-visited page, and its counts are being unified by the other session today. | not started |
| UX-33 | Plan items 8-11 (To-do inbox, 5 areas, CMS + detection, onboarding / light theme) | - | Post | Design proposals in section 6. | proposals |

## 2. Where the review was wrong or would hurt users

| Claim | What is true | Evidence |
|---|---|---|
| "19 sidebar pages" | 16 website pages (14 when keyword research is off), already in 3 collapsible groups (Search, Site health, AI and links): 8 rows at first paint | `SITE_NAV`, `SITE_NAV_GROUPS` in `components/layout/OrgLayout.tsx` (CR26 navigation) |
| Recommendations "explain Why / How / How we check it on every card" | That block was already behind a closed toggle on every card; the length came from the full detail paragraph shown on the card | main 2758eb0c `pages/site/_components/recommendations.tsx:150` (`detail` + `detailLabel` in a closed `InsightItem`) |
| "Offer a light theme" | Exists: System / Light / Dark in the account menu; the reviewer was on dark | `components/layout/ThemeMenu.tsx` |
| "CMS publishing (WordPress, Webflow) ... 3-4 weeks" | Exists since 2026-10-18: WordPress, Webflow, Contentful, signed webhook, drafts by default; weekly publish detection exists | `components/site/cms/PublishingSettings.tsx`, `app/docs/CMS_PUBLISHING.md` |
| "Gradient banner on Home only" | There are no gradients (brand rule); heroes are flat ink / blue | `components/insight/cards.tsx` `SummaryHero`; the only gradient in `index.css` is the skeleton shimmer |
| "Several text colours look below the WCAG minimum" | Every text token passes AA on every surface in both themes; thinnest margins 4.73-4.89 | `test/ux-a11y.test.ts` (39 pairs, both themes) |
| "88 appears 3 times" (Technical) | True, and in fact 4 (hero ring, hero change, first tile, chart) | `pages/site/TechnicalPage.tsx` |
| "Hide spam backlinks from counts" | Would change numbers the other session is unifying, and analysts use the spam count (disavow decisions). Collapsing the list is enough | UX-20 |
| "Auto-hide 'data couldn't load' after 24 h" | Hiding a real data gap misleads analysts; shrink to a one-line note that still says data is missing | UX-7 (built, deferred) |
| "Drop 'I've done it, check now' where a daily check runs" | Behaviour change: the button is the fast path (the daily check waits up to a day, and redirects only on full backlink reports) | `app/docs/SITE_TASKS.md` |
| "Replace Run an analysis with + New (3 jobs)" | Removes the entry to 10+ analyses SEO specialists run (audits, backlinks, AI checks, verdicts); post-launch with the 5 areas | UX-22 |
| "Move Company switcher into the avatar menu" | Agencies switch between client workspaces many times a day | UX-21 |
| "Remove 'Connect a mailbox' under every pitch" | Inside the Approve dialog it is the only visible reason the Approve button is disabled | `_components/links/drafts.tsx` (UX-31) |

## 3. Before / after

**What could not be done.** The browser measurements (full-page screenshots at 1440 / 768 / 375, axe-core in light and dark, CLS,
cards per page, the timed key tasks) were being captured by the audit agent on the local demo stack when the Mac rebooted at about
10:10 UTC (load average above 500 from the parallel sessions' test containers). The reboot cleared the session scratchpad, which held
the stack configuration, the Playwright / axe scripts and the partial results. With the machine still at load 150-300 afterwards, a
rebuild and re-run would not have finished inside the session; the numbers below are therefore taken from rendered component markup
(tests) and from the code, and are marked so. **Before launch, run a browser pass** (`app/scripts/browser_pass.mjs` covers axe
contrast, overflow and h1 at 1440 / 375 in both themes) on this branch.

| Screen | Before (main) | After (this branch, `simplify` on) | Source |
|---|---|---|---|
| Recommendations card, visible text of the default view | 348 characters | 220 characters (rest behind "Details") | rendered markup, `ux-disc.test.tsx` |
| Content card in "needs a fix" | up to 9 controls: Report, PDF, Word, HTML, Markdown, Files, See what to edit, I published it, page link | Report, Download (menu), See what to edit, I published it; with `comp.patch`: 1 filled button + Report link + Download + "More actions" | code + `ux-comp.test.tsx` |
| Report page "Downloads" | one card per file (5-8 cards for a written page) | one Download menu + a line naming the formats | `visuals.tsx` `ReportDownloads` |
| Report lists (Reports page, Content tables) | a chip per format + "Files (N)" popover | one Download menu (same links, same new-tab / download rule per file) | `files.tsx`, `_components/reports.tsx` |
| Technical health tiles | 5 (score repeated 4 times on the page) | 4 with `dense-health.patch` (deferred; explanation kept in an info tip on the ring) | `TechnicalPage.tsx` |
| Crawlers, no log connected | hero + ~7 setup panels and cards | hero with one sentence and one "Upload a log" button; the rest behind "More ways to connect, and details" | `CrawlersPage.tsx`, `ux-dense.test.tsx` |
| Indexing, Google updates | every update since Feb 2026 | the 2 most recent, then "Show all N updates", with `dense-health.patch` (deferred) | `IndexingPage.tsx` |
| AI visibility change chips (hero, cards, Overview tile) | "+0.4 pts vs last check, within noise" | grey "No real change", the measured figure and test in a "How we measured this" tip | `ai-compare.tsx`, `aiVisibilityF3.test.tsx` |
| Sidebar | 16 website pages in 3 groups + company items | unchanged (flag off); with `nav.patch` and the flag on, simple mode: 14 website pages + "Advanced" (Indexing, Crawlers), company minus Runs, Reports (in their own Advanced group) | code |
| Key task "publish the waiting page" | Overview > Content (1 click) > the card's "Report published URL" among up to 9 controls | same 1 click; with `comp.patch` "I published it" is the card's only filled button | code path, not timed |
| Key task "did traffic go up this month" | Overview clicks tile shows "+22.4%" (0 clicks) | Overview unchanged here; Search page reads "Up 22.4%" with `stats.patch` | code path, not timed |
| axe-core contrast at token level | all text tokens pass 4.5:1 | unchanged, now guarded by a test (39 pairs, both themes) | `ux-a11y.test.ts` |
| Layout shift | n/a | preferences read on the first render (no flash); Crawlers header button kept on load (review fix) | code review |

## 4. Changes deferred due to overlap with the other sessions

The tester-report session (integration branch `fix/tester-report-2026-11-28`, agent worktrees `../alaventra-tr-{a,b,d,e,g,h,k}`) has
**uncommitted** edits in 18 of the web files this branch also changed (checks at 11:30 and 12:15 UTC, `~/ux-review-tmp/overlap.sh`). The
launch-readiness branch is merged and idle (0 commits ahead of main). Per the rule, this branch does not edit those files: the exact
changes are in `ux-review-deferred/<scope>.patch` (made against this branch's base, `git apply --3way` after the tester-report
branch lands, then re-run the scope's test file, which is already in this branch).

| Patch | Files (owner in tester-report) | What it does |
|---|---|---|
| `comp.patch` | `pages/site/ContentPage.tsx` (tr-h, tr-k), `pages/runs/ReportPage.tsx` (tr-a) | wires `ContentCardActions` (one filled button by state, rest in "More actions"); "Back to Content" on a report opened from a card |
| `disc.patch` | `pages/site/LadderPage.tsx` (tr-b) | "Back to keyword ladders"; the "not in the top 50 yet" explanation behind "How to read this" |
| `stats.patch` | `SearchPage.tsx` (tr-a), `RankingsPage.tsx` (tr-a, tr-b), `AiVisibilityPage.tsx`, `ai-answers.tsx`, `ai-panels2.tsx` (tr-e), `components/reports/ai.tsx` (tr-e, tr-h) | plain verdicts on Search / GA4 changes, "Moved up/down N places", AI hero hint without the range (range in the tip), neutral non-status badges |
| `nav.patch` | `components/layout/OrgLayout.tsx` (tr-h), `pages/settings/AccountPage.tsx` (with it) | the Advanced group in the sidebar and the "Show advanced pages" switch (both only when `advancedNav` is on) |
| `a11y.patch` | `components/site/MonitorSettingsFields.tsx` (tr-d, tr-e) | the credit formatter in the monitor estimates |
| `copy.patch` | `components/reports/ReportSummaryLine.tsx` (tr-a, tr-h), `lib/ki.ts`, `_components/ki/common.tsx` (tr-e) | "4 keywords are close to page 1 of Google"; stale-data banner shrink after 24 h; "likely X to Y" into an info tip |
| `dense.patch` | `BacklinksPage.tsx` (tr-g), `CompetitorsPage.tsx` (tr-e) | "N spam links ignored. No action needed." one-liner; Show all on two competitor lists |
| `dense-health.patch` | `TechnicalPage.tsx`, `IndexingPage.tsx` (tester-report, from the 12:15 UTC check) | Technical: drop the repeated score tile, keep its explanation as an info tip on the ring; Indexing: Google updates show 2, then Show all |

Items the tester-report session owns outright (not redone here): raw keys / ids / ISO times (M1), plurals and casing (L2), "56 56"
screen-reader duplicates (L3), slow load and AI visibility page size (L4), "Company not available" way back (L26), one metrics layer
and every count (A), credit estimate mismatches (M11). Their coverage of the review's examples (`confirmMismatch`, `contentRequestId`,
`Reference 19665`, `needsOk: 3`) could not be verified: none of their branches was committed at the time of writing.
Proposed diff for L26, if tr-h does not cover it (`OrgLayout.tsx:227`):
```diff
-  if (org.isError) return <ErrorState error={org.error} title="Company not available" />;
+  if (org.isError)
+    return (
+      <div className="space-y-3">
+        <ErrorState error={org.error} title="Company not available" />
+        <ButtonLink to="/" variant="secondary" size="sm">Go to your companies</ButtonLink>
+      </div>
+    );
```
Pipeline (launch-readiness area, now idle): proposals only. "Weekly pages stopped" -> "New pages are paused. Publish 3 waiting
pages to continue." with a "See the waiting pages" button; the "How it works" / "How Coming up works" panels -> `OnceExplainer`
(`components/insight/once.tsx`, a drop-in: `<OnceExplainer id="pipeline-how" title="How the pipeline works">...</OnceExplainer>`).

## 5. Decisions needed from the owner

1. **Terminology** (UX-11). Options: (a) keep "keyword ladder / rung / recommendation" (no work; the tutorials, 83 catalogue mentions
   of "ladder", stay right); (b) rename in the app only via `lib/terms.ts` (`active: 'proposed'`), keeping engine / e-mail text
   for later (mixed words for weeks); (c) full rename in one release: web, marketing, server e-mails, engine report text, docs, and
   re-film every tutorial that says the word (batched pass, owner rule 2026-10-30). Raw counts (upper bound, incl. identifiers):
   ladder web+marketing 1198 (marketing 242), server 2251, engine 2861; rung 276 / 214 / 904; recommendation 223 / 243 / 27.
   Recommendation: (a) now, (c) together with the 5-area redesign, since both re-film the same tutorials.
2. **Advanced switch default** (UX-5). Flag `VITE_UX_ADVANCED_NAV` (off), `VITE_UX_ADVANCED_DEFAULT` = `new-off` (simple sidebar for
   accounts created on or after `VITE_UX_ADVANCED_SINCE`, every page for existing accounts), `off`, or `on`. Recommendation: `new-off`:
   existing clients (techand, devaicon) keep the menu they know; new sign-ups start simple. It only matters once `nav.patch` lands.
3. **`simplify` flag** (default ON in this branch): collapsed details, Show all lists, Download menus, plain verdicts.
   `VITE_UX_SIMPLIFY=false` on Vercel (redeploy of the same commit) or `localStorage['alv.flags']='{"simplify":false}'` per browser
   restores the previous screens. Confirm ON for launch.
4. **Preferences across devices**: dismissed explainers and the Advanced switch are kept per person in the browser
   (`lib/user-prefs.ts`). Following a person across devices needs a server field (one column, post-launch). Accept for launch?
5. **Monitor credit estimates** stay in tracking settings (UX-10); moving them to the Credits page as one line is a post-launch call.

## 6. Post-launch design proposals (plan items 8-11)

Suggested order: **8 -> 11 (onboarding part) -> 9 -> 10.** The inbox gives the single count every other area links to; the 5 areas
only make sense once tasks have one home; CMS detection is the largest and the least visible gap (publishing already exists).

### 8. One To-do inbox (review: 1-2 weeks; estimate here 1.5-2 weeks)
- **What changes.** A new `To-do` page per website: every item a person must act on (page approvals, "publish this page", fix a
  draft, recommendations of type action, site tasks on the client's website, pitches to approve, mailbox / Google setup), one row
  each: verb + object, one line of why, one primary button, "Not now" (snooze 7 days). Grouped by who acts: "You, in Alaventra" /
  "Your web developer" (redirects, robots.txt, sitemap: with "Send to my developer" = the existing guide's "Send to a colleague"
  mail + copy). Overview shows the top 3; Pipeline's "Needs you", Recommendations and Content's "Next step" link into it filtered;
  the sidebar badge is the only count.
- **Data dependencies.** The count must come from one source: the tester-report session's metrics layer (H3 / M2: today Overview
  "6+", Recommendations 27 and Pipeline 15 disagree because each page derives its own list). Items exist already: `recommendations`,
  `site_tasks`, ladder "needs you" rows (`ladders.ts` `noPageRow`), outreach approvals. Needs one server endpoint that merges them
  with a stable id + kind + priority + owner ("you" / "developer"), and a `snoozed_until` per item (new table or a column on each
  source: a migration).
- **Migration risk.** Medium: three pages keep working during the move (they read the same endpoint filtered); remove their own
  lists only after a week of the inbox in production. Risk of an item vanishing from every list: guard with a server test that every
  open item of every source appears in the inbox.
- **Effort.** Server merge endpoint + snooze 3-4 days; inbox page + row component (reuse `CardActions`) 3 days; wiring Overview /
  Pipeline / Recommendations / Content to it 2-3 days; tests + tutorial backlog rows 1-2 days.

### 9. Five areas: Home, To-do, Pages, Results, Outreach (review: 2-3 weeks; estimate here 3 weeks)
- **What changes.** Sidebar: Home (Overview), To-do (8), Pages (Content + ladders + keyword research as tabs: "Pages", "Topic plans",
  "Find keywords"), Results (tabs: Google = Search + Rankings, AI answers, Competitors, Links = Backlinks; one shared date range),
  Outreach (Link building + mailboxes). Settings and the Advanced group (Crawlers, Indexing, Technical findings, Runs, Reports) as
  today's Advanced switch (UX-5, built in this branch behind a flag) at the bottom.
- **Data dependencies.** A shared date-range context for Results tabs (each page today has its own period: Search 28 days,
  Rankings weekly, AI visibility weekly panels): the metrics layer must expose the same periods. Route redirects from every old URL
  (reports, e-mails and the tutorials link to them).
- **Migration risk.** High for returning users and for the 87 tutorial films (every film that shows the sidebar is wrong after
  this): do it in one release with redirects, a one-time "The menu has moved" note, and the tutorials re-filmed in the batched pass
  (owner rule 2026-10-30). Keep the flag so the old sidebar can return for a week.
- **Effort.** Layout + routes + redirects 1 week; Results tabs with a shared range 1 week; Pages tabs 3-4 days; tests, marketing
  pages, tutorials backlog 2-3 days.

### 10. CMS publishing and automatic live-page detection (review: 3-4 weeks; estimate here 1-1.5 weeks)
- **The review is partly wrong here: CMS publishing exists** (Website settings > Publishing: WordPress, Webflow, Contentful or a
  signed webhook; pages are sent as drafts from their report; `app/docs/CMS_PUBLISHING.md`). Weekly publish detection by sitemap slug /
  title also exists (Site Tracker, v4.8). What is missing: (a) the Content card's primary action should be **"Send to WordPress"**
  when a connection exists and **"I published it"** only when none does; (b) detection is weekly, so "I published it" is still the
  fast path; (c) after one manual URL, later pages of the same site could be detected from that URL pattern.
- **Data dependencies.** `cms_connections` (exists), the publish-check endpoint (exists, `POST /webhook/seo-publish-check`), a daily
  light sitemap check per site for pages waiting (engine: a new schedule or the Site Tracker daily; costs nothing: sitemaps are free).
- **Migration risk.** Low for (a) (presentation, uses the existing CardActions primary choice); medium for the daily check (engine
  schedule, n8n restart rules: never deploy on Monday 11:00-16:00 UTC).
- **Effort.** (a) 1 day; daily detection 3-4 days engine + 1 day app; URL-pattern learning 2 days.

### 11. Onboarding (3-step setup + first-week checklist) and light theme (review: 1-2 weeks; estimate here 1 week)
- **The light theme exists** (System / Light / Dark switch in the account menu; the reviewer was on dark). What remains is the
  onboarding: today 7 steps (company, website, verify + Google, business, E-E-A-T profile, tracking, launch). Proposal: 3 steps
  (website + verify, Google, what you sell) with profile and tracking defaults applied and moved to a **first-week checklist** on
  Home (fill your business profile, approve your first page, publish it, connect a mailbox), each linked to its existing setup guide.
- **Data dependencies.** The onboarding step machine (`orgs.onboardingStep`, server-validated order) and the defaults the tracking
  step writes; the checklist reads existing state (profile filled, first page approved / published, mailbox connected).
- **Migration risk.** Medium: the server enforces the step order; a shorter flow must still write the same defaults. Existing
  companies are not affected (they are past onboarding).
- **Effort.** 3-4 days onboarding (server step map + web), 2 days checklist, 1 day tests + tutorials backlog (Series 1 films change).

## 7. Merge plan

Trial merge at 12:30 UTC (scratch worktree, removed after): this branch merged with `fix/launch-readiness-2026-11-28`,
`fix/tester-report-2026-11-28` and **each** tester-report sub-branch `fix/tr28-{a,b,c,d,e,f,g,h,k}` on its own: **all clean**
(`git merge-tree` confirms tr28-f); the uncommitted diffs in `../alaventra-tr-{a,b,c,k}` also apply cleanly on top. No file of
this branch is changed by any tr28 branch. (The tr28 sub-branches conflict **with each other** in `n8n/seo-agent/harness/
scenarios_v5.js`, `SEO_Agent_Site_Tracker.json`, `server/services/pipeline.ts`, `summaries.ts`, `recommendations.ts`,
`shared/format.ts`, `web/components/reports/tracker.tsx`: that is the tester-report session's own integration.)

Recommended order:
1. **Tester-report** integrates its sub-branches and merges first (it changes numbers, engine and server; it is the riskier one).
2. **This branch** next: `git merge fix/ux-review-2026-11-28` (web only, presentation; expected clean).
3. Then the **deferred patches**, one at a time, each followed by its test file (already in this branch, cases marked
   `it.skip` / `describe.skip` "enable with ux-review-deferred/<patch>"): `git apply --3way ux-review-deferred/<patch>`, resolve
   against the tester-report change in the same file, un-skip, run `tsc` + the test file. Order: `comp`, `disc`, `dense`,
   `dense-health`, `stats`, `copy`, `a11y`, `nav` (nav last: it also needs the owner's flag decision).
4. Launch-readiness is merged to main already (PR #76) and idle: nothing to merge.

Rollback without a code change: `VITE_UX_SIMPLIFY=false` (Vercel env + redeploy of the same commit) or per browser
`localStorage.setItem('alv.flags', '{"simplify":false}')` restores every collapsed / menu / verdict screen of this branch to the
previous rendering. The Advanced navigation stays off unless `VITE_UX_ADVANCED_NAV` is set.

## 8. Final checks (12:15 UTC, commits b0b75135..2ca5ac6c)

| Check | Result |
|---|---|
| Typecheck web (`tsc -p web/tsconfig.json`) | clean (run twice: after integration and after the review fixes) |
| Web test suite, full (after integration, before review fixes) | 563 passed, 14 failed of 577: 10 needed code from the deferred patches (now `skip` with a pointer), `ki.test.tsx` (restored to main; its change is in `copy.patch`), `ux-comp` FileLinks (test bug: JSX space; fixed), `creditScreens` and `onePrice` (5 s timeouts under load average 150-300) |
| Affected files re-run after the fixes (15 files incl. every `ux-*`, ki, pageReview, finalFiles, aiVisibilityF3, creditScreens, onePrice, crawlers, indexingWave2) | **140 passed, 10 skipped, 0 failed** (`--testTimeout=60000`; 25 minutes under load) |
| Full suite after the fixes | **not re-run** (the first full run took about 30 minutes under the current load); the fixes touched only the files re-run above |
| Shared / server tests | not needed: this branch changes `app/web` only |
| Lint | the web workspace has no linter configured (no ESLint in `app/`); typecheck is the static check |
| Build (`vite build` + prerender) | **not run** (time and load); typecheck clean. Run `npm run build -w @seo/web` before merging |
| axe-core in the browser, CLS, screenshots, timed key tasks | **not run**: lost in the reboot (section 3). Token-level contrast is enforced by `ux-a11y.test.ts` |
| Independent review | done (skeptical reviewer, code only): 2 blocking (tests depending on deferred code; Technical score explanation lost with the tile) and 4 should-fix (link text, Crawlers header shift, abbreviation split, duplicate download names) found; **all fixed except duplicate accessible names on list download buttons** (the callers are in deferred `ContentPage.tsx` / Reports list: pass `context` when applying `comp.patch`) |
| Secret scan of the diff | clean |
| Copy rules (no em dash, curly quotes, ellipsis character) | checked by the reviewer and `ux-copy.test.tsx` |
