# Rank protection and recovery: design (2026-12-15, draft 1; draft 2 changes below)

> **Draft 2 (after the SEO review V1, the architecture review V2 and the second code survey S2): CONTRACTS.md is the source of truth where
> this text differs.** Changes: (1) clean readings come from DataForSEO's normal-priority queue with poisoned results resolved, in the Rank
> Tracker, stored in their own table (the weekly live reading and `seo_rank_history` are untouched); Search Console by market leads whenever
> it has enough data, and our own reading alone never confirms a fall. (2) Fall lines depend on the starting position (falling off page 1
> counts), the first 56 days after publishing never count, demand dips (fewer searches) are not falls, the measure is the site's best page.
> (3) Nothing in the main workflow changes; four new tables, one writer each; no new ladder status (`fell` is display only). (4) "Refresh the
> page" is the existing improve-the-page run started from the decision card, after a copy of the live page is stored. (5) One cadence hold
> covers every automatic path (including AI pages) for any page that earned a ranking, and a ladder whose main search fell writes nothing
> until the client chooses. (6) Shadow writes only the new tables. (7) Built in two steps: step 1 now, step 2 (small fix links, restore,
> pooled verdict, AI Overview cause) after 2-4 shadow weeks.

Owner ask: when a keyword ladder that ranked loses its ranking, do the best thing an enterprise product can do. Owner rules: a ranked
ladder that drops must NOT run again by itself; tell the client and offer to re-run / re-rank it; small changes need the client's
permission; offer to "maintain" a ladder. Inputs: `RND_2026-12-14.md` (why the techand "ms 365 erp" fall was not real) and five R&D
reports (private: `~/seo-agent-secrets/rank-protect-2026-12-15/R1..R5`): R1 market leaders (Search Atlas, Ahrefs, Semrush, BrightEdge,
seoClarity, Conductor, Botify, Clearscope, Surfer, Frase, AccuRanker...), R2 the science of recovery (Google statements, studies), R3
permission and maintenance UX, R4 code survey, R5 production data set + paid probes.

## 1. What the leaders do, and the gap we fill

| Need | Best in market today | Gap |
|---|---|---|
| Is the fall real? | AccuRanker / SEOmonitor re-check before recording; DataForSEO: two readings | they stop at the number; nobody uses Search Console agreement or poisoned-page checks |
| Why did it fall? | seoClarity / AccuRanker alert when another page of yours ranks | nobody names one cause from evidence |
| What to do? | Frase auto-fixes on -20% traffic; CitationBench refresh on -5 places; OTTO auto-deploys | flat thresholds, no noise allowance, no hold during Google updates or after an edit |
| Permission | BrightEdge: links / schema automatic, titles / H1 approved; Google Ads "Maintain your ads" opt-in bundle; OTTO approval mode | approvals are per change or category, never by risk with the cost and what it moves |
| Undo | overlays only (OTTO, Ahrefs Patches, PageWorkers) | nobody restores the version of an article that ranked |
| Did it work? | nobody measures against a control | |

Alaventra will be the first product that joins the four steps: **confirm, diagnose, ask with priced choices, measure**, with the
client's permission at the centre.

## 2. Principles (each from the research; strength in R2's terms)

1. **One reading is never a fall** (S). Confirmed = two readings agree, 3+ days apart, or one reading plus Search Console agrees.
2. **Doing nothing is the default for a page that still earns traffic** (S: Google's debugging guide, Sullivan 2024). Small moves
   inside a band's noise are never reported.
3. **No change while Google is changing** (S): freeze from an update's start until 7 days after it ends (14 for our verdicts).
4. **No verdict within the settle period** (M): 28 days after publishing or a change (60 for a content rewrite, 14 for a title).
5. **Owner rule: nothing that had ranked is rewritten, re-run or re-planned without the client's yes**, at every autopilot level. The
   only standing permission is the per-ladder "Look after this ladder" switch, off by default.
6. **The autopilot may always, for free:** measure (incl. the confirming re-check), diagnose, show states, write report lines, open
   site tasks for a broken page, wait out an update, stop paying for retired rungs.
7. **One cause, named from evidence, cheapest and most certain first**; a measurement problem is ours, never the client's.
8. **One decision per search per episode**, updated, never repeated; at most one e-mail and three decisions per site per week.
9. **Every action is measured** against the site's untouched pages: "back up", "partly", "not back yet", "can't tell yet", never "caused".
10. **Low volume is said honestly**: below about one impression a week, "too few searches to confirm".

## 3. The measurement fix (ships for every site, switch independent)

Today one live reading a week at depth 50 decides "dropped out of the top 50", and five app surfaces show it as fact.
- **The app stops calling one reading a drop** (all sites): "Not found in this week's check (one reading)" until a second reading
  agrees; `rank:drop`, the ladder timeline, the rank board, webhooks and summary counts count only drops seen in two readings in a row,
  and the engine's `move_kind = with_page` ("the whole results page changed") is never a drop.
- **Retired rungs are no longer bought a reading** (merged / set_aside / stopped), and a rung without a market is refused with a reason
  instead of failing every week.
- **The won-ladder text says what happens** (monthly check), and a won ladder whose confirmed state falls leaves "Won".

## 4. Rank protection (behind `seo_monitors.rank_protect` = off / shadow / on)

### 4.1 Confirmed reading (draft 1 text; see the draft 2 note and CONTRACTS C3)
When a search's new reading moves past its band's noise (ranked <-> not found, a band change, top-10 overlap with the last reading
under 50%, or a different page of ours), the tracker buys **one confirming reading** from DataForSEO's normal-priority queue (exact
addresses, no redirect links, depth from the R5 probe), never from the same-day cache, capped per site per week. Shadow and on both run
it (it is cheap: ~$0.002-0.006); a kill switch `seo_cache rp:kill` stops every paid confirm (fails closed).

### 4.2 Google's own figure by country (Site Tracker)
For searches under protection the Site Tracker also asks Search Console for the tracked queries **in the site's market** (country
filter) by page, 28 days and the 28 before. Free. Used as confirmation only above a minimum of impressions (R2: 20 in the two windows,
calibrated on R5).

### 4.3 One state per search (new kit `_rank_state.js`, RST; app copy generated)
Bands: top3 (1-3), p1 (4-10), p2 (11-20), p3 (21-30), deep (31-50), beyond (not found). Noise: top3 3 places, p1 5, p2 8, deeper
= band only.

| State (client chip) | Enter when |
|---|---|
| new (New page) | published / changed within its settle period |
| climbing (Climbing) | consensus band improved over 4 weeks, or Google's position improved 3+ places |
| holding (Holding) | stable |
| won (Top 3) | top 3 in 3 consecutive confirmed readings |
| volatile (Unsettled) | readings disagree, or our reading and Google's disagree by 2+ bands; a falling tracker with Google improving is always this |
| watch (Unsettled) | one bad reading not yet confirmed |
| slipping (Slipping) | confirmed: 2 of the last 3 readings 2+ bands below baseline over 14+ days AND (Google agrees, or Google too thin and the confirming read agrees) |
| lost (Gone from results) | confirmed: beyond in 3 readings over 14+ days incl. a confirming read, and no Google impressions on the target for 14+ days |
| recovering (Being fixed) | an action the client chose went live; waits its observation window |
| parked (Resting) | the client chose "Stop working on this search" or "Do not ask again" |
Flags: `displaced` (Google shows another of our pages: 2 of the last 3 readings or Google's page), `frozen` (update window / settle),
`earned` (the search really ranked: top 20 in 3+ readings, or Google position <= 20 with 20+ impressions). Only an earned search can
reach slipping / lost; an unearned one stays in the ladder's normal climb (stuck / Ways forward).

### 4.4 Diagnosis (stops at the first certain cause)
D0 measurement (our readings disagree with Google, unread / redirect results) -> D1 page broken (4xx / 5xx / noindex / redirect /
canonical elsewhere, from Page Watch and Index coverage) -> D2 not indexed -> D5 Google update window -> D4 displaced (another page of
ours holds it) -> D3 page changed (our refresh, or the client's text: live grade kept share) -> D6 intent shift (top 10 changed kind)
-> D7 competitor gain (new pages above us) -> D8 links lost -> D9 unknown. Each gives a reason code, one plain sentence and evidence.

### 4.5 What happens on a confirmed fall (the owner's rule)
Nothing is rewritten. The client gets **one decision card** (Needs you, ladder page, weekly e-mail top block) with the evidence, the
cause, how sure we are in words, and priced choices; our suggestion is marked only when we are fairly sure:

| Choice | What it does | Credits |
|---|---|---|
| Leave it for now | we keep checking weekly and say if it falls further | none |
| Make a small fix | links to this page from the ladder's other live pages (a site step with the exact links; through CMS publishing when connected); text untouched | none |
| Refresh the page | a page run that improves this page at its own address against the pages now above it (cadence source `recover`, approvals-first, uses a page slot); the earlier version stays available | a page run |
| Plan it again | the existing re-plan (Ways forward), nothing changes until saved | as re-plan |
| Stop working on this search | the search rests; checked monthly | none |
Plus "Remind me in 2 weeks" / "after Google's update ends". Cause-specific cards: D1 / D2 = an urgent site task ("fix this first;
rewriting will not help"); D4 = two choices only ("Let {holder} carry this search" / "Keep {target} for this search"); D5 = no card,
a chip line with the date we look again; D0 = Unsettled chip only, ops alert to us.

### 4.6 "Look after this ladder" (the owner's "maintain")
Per ladder, **off by default** at every level, offered when the ladder first reaches the top 10 and on every fall card. When on, for
this ladder only and only when we are fairly sure: links (small fix) and a refresh of the ladder's own page at its own address for D7
(competitor gain) and once for D9; never during an update or a settle period; at most one refresh per page every 8 weeks; a monthly
credit cap per ladder (default: one refresh); it never writes a new page, changes which page a search belongs to, re-plans or stops;
after 2 fixes that did not bring a page back it stops and asks. It takes a page slot after the client's approvals. Every action is in
the ladder's "What we did" log and in Coming up (skippable).

### 4.7 The back door is closed
Decay, striking-distance, AI refresh and improve-top never pick a page whose search is watch / slipping / lost / recovering / parked
(engine and app mirror), so no existing automatic path runs a recovery behind the client's back.

### 4.8 Telling the client (tiers)
0 chip on every keyword (Rankings, ladder page, Pipeline card) with a "How we know" line; 1 weekly report line when a state changes;
2 decision card for a confirmed fall on an earned search (weekly e-mail block, never a separate mail); 3 same-day alert only when the
ranked page is broken. One alert per search with the existing open / seen again / resolved lifecycle (`seo_console_alerts`, condition
key `rank:<site>:<search>`), resolved when the search is back or the client chose. Unsettled is never pushed.

### 4.9 Did it work?
Every chosen action gets an observation date (links 3-6 weeks, refresh 6-8 weeks); the verdict compares the search's band with the
site's untouched tracked searches in the same band: back up / partly / not back yet / can't tell yet. "Not back yet" offers the next
step in a fixed order: small fix -> refresh -> plan it again -> rest.

## 5. Cost
Confirming reads ~$0.002-0.006 each, a few per site per week (cap); Search Console free; states and diagnosis free; actions only when
the client chooses (or within the Look after cap). Monitoring under $0.50 per site per month.

## 6. Rollout
Ships with `rank_protect` off for every site; section 3 fixes apply to all. Platform admins switch a site to shadow (computed and
stored, admins see it, nothing client-facing, confirming reads run), compare 2-4 weekly cycles with Search Console and a person's
reading, then on. Kill switch `rp:kill`.

## 7. Owner decisions (defaults used until told otherwise)
1. Name: "Look after this ladder" (default) or "Maintain this ladder".
2. Look after cap: one refresh a month per ladder (default).
3. Small fix free (default) or priced.
4. Won ladders checked weekly when protection is on (default), monthly otherwise.
