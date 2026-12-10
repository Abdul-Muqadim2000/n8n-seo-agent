# 02. How the best link builders work: a practical playbook for our system

Phase 2, 2026-12-10. Four research agents (web search, 2024-2026 sources; vendor figures marked as such). Full notes with every source:
[parts/2A_workflows.md](parts/2A_workflows.md), [parts/2B_tactics.md](parts/2B_tactics.md),
[parts/2C_competitors.md](parts/2C_competitors.md), [parts/2D_links_ai_search.md](parts/2D_links_ai_search.md).

**Caveat on the sources.** The agents read search results and excerpts; few pages were opened in full, and several figures are vendor
research (Pitchbox, BuzzStream, Qwoted, Muck Rack) or secondary coverage. Treat single numbers as orders of magnitude. Every claim in this
file has its source in the part it came from.

## 1. Who is worth copying

- **Earned-link agencies** (Siege Media, Fractl, Page One Power): content and data first, outreach second, relevance as the first filter
  ("would this link make sense on the page?"), a human approves every pitch, links verified after a yes.
- **Pay-per-link vendors** (Digital Olympus, Editorial.Link, uSERP's marketplace, Authority Builders): fast but they sell placements. Under
  Google's link-spam policy a paid link must carry `rel="sponsored"`; buying followed links is a violation. **We do not copy this model.**
- **Tool makers' research** (Backlinko + Pitchbox 12M e-mails, BuzzStream 31M e-mails, Ahrefs, Semrush, Seer, Profound) gives the funnel
  numbers below.

## 2. The end-to-end workflow world-class teams run

| Stage | What they do | Automated | Human |
|---|---|---|---|
| Prospecting | Gap (sites linking to 2+ rivals, not you), rivals' new links, unlinked mentions, broken links on resource pages, journalist requests, listicles in the category, partner / vendor directories | Finding, de-duplicating, scoring | Choosing the angle per campaign |
| Qualifying | Relevance first, then real organic traffic, outbound-link pattern, spam and link-seller signals, page indexed; a recorded reason for every accept and reject | Scoring and refusals | Borderline calls |
| Contact | 1-3 contacts on the prospect's own domain, verified, de-duplicated across clients | Yes | No |
| Outreach | Personalised to a specific fact on their page; one clear ask; one link | Draft | **Approve every pitch**, edit claims |
| Follow-up | 1-2 follow-ups, then stop; stop everything on any reply or opt-out | Yes | Answer replies |
| Verification | Fetch the page after a yes: link found, rel, placement, indexable; recheck weekly; "lost" after repeated misses | Yes | No |
| Reporting | Funnel per tactic with rates at each step, cost per won link, time to link | Yes | Reading it |

## 3. Numbers to plan with (and why we must measure our own)

| Metric | Figure | Source (in part 2A / 2B) |
|---|---|---|
| Reply rate, link outreach | 8.5% (12M e-mails) | Backlinko / Pitchbox |
| Reply rate, all outreach | 0.85% (31M e-mails) | BuzzStream |
| Cold link rate, gap / resource / broken link | 3-8%; broken links about 4% | several, part 2B |
| Unlinked mention conversion | 15-40% (warm, weak evidence) | blog roundups, grade C |
| Journalist request success | about 9% when answered within 1 hour, 0.2% after 48 hours | Qwoted 2025 (vendor) |
| Effect of one follow-up | about +66% replies | Backlinko / Pitchbox |
| Personalisation | about +30% replies | several |
| Per-mailbox volume | 25-35 a day warmed, about 50 ceiling; spam complaints under 0.3% (ideally 0.1%) | Google / Yahoo sender rules 2024 |
| Cost per earned link | about $180-$600; digital PR about $600-$1,500 | BuzzStream 2025, Ahrefs, agency pricing |

The spread between 0.85% and 8.5% is the point: reply rates depend entirely on targeting and personalisation, so our system must report
its own funnel instead of quoting averages.

## 4. Tactics ranked for our clients (small B2B service firms in the GCC and Pakistan)

From part 2B, combined with what part 2C found the clients' rivals actually do:

| Rank | Tactic | Why it fits | Expected links / month / site | Risk |
|---|---|---|---|---|
| 1 | **Partner, marketplace and directory profiles**: Microsoft AppSource / partner finder (techand), Open edX marketplace (devaicon), Clutch, GoodFirms, Crunchbase, UAE e-invoicing accredited-provider list, chambers | The clients' rivals earn most of their links this way (part 2C); free; a profile claim, not a cold e-mail | 2-4 in the first 3 months, then 0-1 | Very low (refuse paid / sponsored placements) |
| 2 | **"Top companies in Dubai / UAE" listicles and category lists that name rivals but not us** | These are also the pages AI answers cite (part 2D): one inclusion helps search and AI | 0.5-2 | Low (refuse pay-to-list) |
| 3 | **Journalist requests** (Qwoted, Featured, Help a B2B Writer, #journorequest; HARO's Connectively closed 2024-12-09) | High authority, speed is everything | 0.5-2 | Low |
| 4 | **Unlinked brand mentions** | Warmest outreach there is; also counts for AI visibility | 0.5-2 | None |
| 5 | **Gap, resource-page and broken-link outreach** | The classic cold channel; works only with tight relevance | 1-2 | Low |
| 6 | **Chambers, associations, user groups** (Dubai Chamber, Microsoft user groups, Open edX community) | Local trust signals | 0.3-1 | Low |
| 7 | **Linkable assets** (benchmarks, calculators, checkers) | Makes ranks 3-5 work far better; needs building | 0.5-3 after launch | Low |
| 8 | Digital PR, podcasts, expert roundups, editorial guest posts | Good but effort-heavy for small firms | 0-1 | Low if unpaid; high if paid and untagged |
| - | Scholarship links, PBNs, paid followed links, comment / forum / profile spam, auto-generated pages | **Never** | - | Google manual actions |

## 5. Links and AI search (part 2D)

- **Mentions beat links for AI visibility.** Ahrefs (75k brands): branded web mentions correlate 0.66-0.71 with AI visibility; backlinks
  0.22 on AI Overviews, DR 0.27-0.33. Seer (62 brands, 2026-03): referring domains 0.69, mentions in "best of" articles 0.69, but nothing
  held across 3+ industries and no backlink effect in B2B SaaS. All correlational.
- **The cited sources move fast.** Reddit's share of ChatGPT citations fell from about 60% to 10% in six weeks (Semrush); Google AI
  Overviews citing the top 10 fell from 76% to 38% (Ahrefs, 2025-2026). Use the client's own citation data, never a fixed list.
- **What this means for us:** rank prospects by link value and by "AI value" (the page is already cited in the client's AI answers or
  names 2+ rivals for the client's questions); pursue inclusion in cited lists even without a link; count unlinked mentions as a win;
  use brand + category anchors, never exact-match keywords; measure with held-back questions.

## 6. The fifteen requirements we hold our system to

From part 2A (1-15) and part 2D (AI rules folded in):

1. Never place or buy links; automate everything around a human yes; refuse paid placements or require `rel="sponsored"`.
2. Relevance first: would the link make sense on that page?
3. Check real traffic, outbound-link pattern and spam / link-seller signals; calibrate thresholds on our own outcomes.
4. Record a reason for every accept and reject.
5. Contacts on the prospect's own domain, verified, de-duplicated across a company's sites.
6. Personalisation tied to a fact on their page; no merge-field-only drafts.
7. Volume caps per mailbox (about 30 a day warmed), sending in the recipient's working hours.
8. SPF / DKIM / DMARC, one-click opt-out header, visible opt-out, bounce and complaint monitoring.
9. One or two follow-ups, then stop; stop on any reply or opt-out, per person and per site.
10. Read and classify replies; route paid-link requests to a human, never accept silently.
11. Verify the link ourselves after a yes and every week after; lost only after repeated misses.
12. Report the funnel per tactic with rates: found, qualified, ready, sent, replied, won, live.
13. Track cost per won link and time to link.
14. Measure impact against a control group; "likely helped", never "caused"; results after months, not weeks.
15. Learn from outcomes: feed reply and win rates back into scoring and angle choice.

How each requirement maps to what we have is in [03_gap_analysis.md](03_gap_analysis.md).
