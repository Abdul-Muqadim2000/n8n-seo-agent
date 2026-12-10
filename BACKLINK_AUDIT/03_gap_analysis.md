# 03. Gap analysis: our system against world-class practice

Phase 3, 2026-12-10. Compares [01_current_system.md](01_current_system.md) (what we have, with production evidence) with
[02_world_class_playbook.md](02_world_class_playbook.md) (what the best do). "Fix" names the Phase 4 package that addresses it
(BL-A app review queue, BL-B engine Link Builder, BL-C engine Backlink Monitor, BL-D funnel reporting) or "owner" when it needs a decision,
a key or content only the owner can give.

Impact: H = changes whether any link gets won; M = changes how many or how reliably; L = polish. Effort: S under a day, M a few days,
L a week or more.

## Gap table

| Capability / tactic | Best-practice version | What we have | Status | Fix needed | Impact | Effort |
|---|---|---|---|---|---|---|
| Human review before sending | Every pitch approved by a person, editable, then sent | Approval exists, but every pitch is held for "[Your name]", approve answers 409, edits are not saved | **Broken** | Sender name from the mailbox; save edits; approve held-then-fixed pitches; log refusals (BL-A, BL-B) | H | S |
| Pitch quality gate | Refuse invented claims, placeholders, hype; never block a good pitch | Strong gate, but false holds on quoted text and the client's own product names | **Weak** | Skip quoted text and own service names (BL-A) | H | S |
| Re-drafting held pitches | Fix the cause, redraft | Held rows never redrafted | **Broken** | Re-gate / re-queue held rows each run (BL-B) | H | S |
| Directory / partner / marketplace profiles | Systematic claim of every relevant profile (rivals' main link source) | Checklist exists; 33 of 36 "unknown" with no ask; listing rows refused as "not a fit" | **Broken in effect** | "Do it yourself" to-dos with URL and steps; unknown becomes "check and claim" (BL-B, BL-D) | H | M |
| Category listicles naming rivals | Ask for inclusion; prioritise lists AI cites | Found as gap / AI-source prospects, then mostly drafted as e-mails that were held, or refused | **Weak** | Gap directories and lists become inclusion to-dos or pitches with priority by AI value (BL-B) | H | M |
| Prospect qualification | Relevance, traffic, outbound pattern, spam signals, reason per decision | Relevance and refusals strong, reasons recorded; resource-page test lets news and product pages through; farms can reach the prospect list | **Weak** | Require on-topic outbound links for resource pages; never a farm (BL-B) | M | S |
| AI-aware prioritisation | Prospects already cited in AI answers first | `ai_source` prospects exist (140) but are not ranked above others | **Weak** | AI value boost (BL-B) | M | S |
| Contacts on own domain | 1-3 verified contacts | Done | Working | Keep | - | - |
| Personalised drafts | Tied to a fact on their page | Done (quote required) | Working | Keep | - | - |
| Volume caps, deliverability, opt-out, consent | Warm-up, caps, SPF / DKIM / DMARC, List-Unsubscribe | Done in the app, tested offline | Working (never used live) | Keep; first live send is the owner's | - | - |
| Follow-ups | 1-2, stop on reply | 2 follow-ups at 4 and 8 working days, stop on reply | Working (never used live) | Keep | - | - |
| Reply handling | Classify, suggest answer, route paid-link asks to a human | Reply Reader built | Working (never used: nothing sent) | Keep | - | - |
| Link verification after a yes | Fetch, rel, placement, indexable, weekly recheck | Own check is correct but covers 20% of rows, and a cross-domain redirect counts as live | **Weak** | Prioritise won and best links every week; redirect away = not here; alerts on lost / nofollow (BL-C) | M | S |
| Honest ledger and reporting | Real referring domains separate from junk | 1,338 "backlinks" shown for a site with about 5 real ones; rows without a source URL shown live | **Broken (misleading)** | `real_domains` next to the raw count; no-URL rows "unverified"; advert anchors labelled (BL-C) | M | S |
| Funnel per tactic | found, qualified, ready, sent, replied, won, live, with rates | None (counts by status only) | **Missing** | Funnel in the engine report and the app (BL-B, BL-D) | M | M |
| Silent failure alerts | Alert on dead sources and stalls | None for Bing, GDELT, 13 weeks of zero pitches | **Missing** | Ops alerts on auth errors and stalls; "why nothing went out" line (BL-B, BL-C) | M | S |
| Free link sources | Bing, Common Crawl, Google's sample, news | Bing key dead on production; Common Crawl off; GDELT rate-limited; Google sample uploaded once | **Broken / idle** | Owner: push the rotated Bing key; decide on Common Crawl (needs disk and CPU on the VM). Code: GDELT pacing, plain error text (BL-C) | M | S (code) |
| Journalist requests | Qwoted / Featured / Help a B2B Writer, answered within an hour | Bluesky #journorequest only; 0 matches in 17 reports | **Weak** | Owner: accounts on Qwoted / Featured (free tiers exist) and a daily digest into the mailbox; then the engine can read the digest (exists as `digest` type). Not built now: needs accounts | M | M (owner) |
| Unlinked mentions | Detect and ask for the link | Detection via SearXNG; 3 mention prospects; GDELT dead | **Weak** | GDELT pacing (BL-C); mention counts per month in the report (later) | M | S |
| Broken-link building | Competitors' broken links | Monthly, 19 rows, low yield | Working, low yield | Keep | L | - |
| Reclamation (our 404s with links) | 301 old URLs | Wayback check exists; nothing to reclaim on these sites | Working (nothing found) | Keep | L | - |
| Linkable assets | Data pages, calculators, checkers | None on any client site; idea generator yields 0 | **Missing** | Owner / content: build one asset per site (ideas in part 5). The engine must not auto-generate pages (spam policy) | H (long term) | L (owner) |
| Impact measurement | Control group, months | Built, but measures links we did not win | **Weak** | Measure only won links (follows once links are won) | L | S |
| Cost per won link | Tracked | Run cost tracked, no won links | Missing (no data yet) | Add once links are won (later) | L | S |
| Learning from outcomes | Scoring tuned on own reply / win rates | None (no outcomes yet) | Missing | After 50+ sends: calibrate (60-90 days) | M | M |
| Disavow / risk | Only on manual action | No disavow tooling; junk labelled | Working (correct to do nothing) | Keep: no disavow file submitted | - | - |

## Root causes, ranked: why our backlinks are not working

1. **The pipeline stops one step before a human, and the human cannot push it through.** Every pitch since 2026-10-30 is held for
   "[Your name]" because the writer signs with a profile person the clients never entered, while the app already knows the sender from the
   connected mailbox. The app then refuses held pitches without saying why and cannot save an edit. Result: 0 e-mails, ever.
2. **The highest-yield tactic for these clients is thrown away.** Their rivals' links come from directories, partner pages and "top
   companies" lists. Our system finds these and then marks them "not a fit" (listing) or "unknown" (checklist), so the client is never asked
   to claim a single profile.
3. **Effort goes to the wrong prospects.** 63% of checked opportunities are competitors or off-topic; resource-page detection admits news
   and product pages; prospects AI already cites are not ranked first.
4. **Nobody can see that it is not working.** No funnel, no "why nothing went out", no alert on a dead Bing key or on 13 weeks of zero
   pitches. The reports instead show 1,338 "backlinks", so the problem looked like the opposite of what it is.
5. **The free data sources are dead or off** (Bing key, Common Crawl, GDELT), so prospecting leans on one paid index full of spam.
6. **There is nothing to link to.** No client site has a data page, calculator or checker, which caps every content-based tactic. This one
   is content work for the owner and the clients, not code.

Causes 1-4 are code and are fixed in Phase 4 (see [README.md](README.md) section 4). Causes 5-6 need the owner (key push, Common Crawl
resources, journalist-platform accounts, asset content).
