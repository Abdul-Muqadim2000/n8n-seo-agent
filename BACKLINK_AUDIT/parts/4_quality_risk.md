# Part 4: Quality and risk of the backlink ledger (2026-12-10)

Source: `seo_backlinks` (1,393 rows: devaicon.com 1,338, techand.ai 54, one row without a site; aragtibile.com has no link rows) and `seo_backlink_snapshots` (latest light runs 2026-12-04 devaicon, 2026-12-10 techand). Rows are one per referring domain. Private dump: `~/seo-agent-secrets/backlinks-2026-12-10/4/`. Types come from the system's own `link_type` / `note` plus a domain check by me; the ledger has no editorial/news label, so none could be found.

## 1. Referring domains by type

| Type | devaicon.com | share | techand.ai | share |
|---|---|---|---|---|
| Scraper / automatic report page (whois, "site worth", traffic stats) | 775 | 57.9% | 1 | 1.9% |
| Link farm / PBN footprint (sells links, same path on 3-495 sites, gambling) | 553 | 41.3% | 44 | 81.5% |
| Directory / listing (Crunchbase, bebee; Tracxn, OpenPeppol) | 2 | 0.1% | 2 | 3.7% |
| Social / profile (LinkedIn, GitHub; LinkedIn, YouTube) | 2 | 0.1% | 2 | 3.7% |
| Own / sister property (zynbox.cloud, "by Devaicon") | 1 | 0.1% | 0 | |
| Other, unlabelled (five.co.in, gulfleads.ae, ready.pro, akii.com; aocr.org, snnews.net, vercel.com, 2 lost spam) | 4 | 0.3% | 5 | 9.3% |
| Other spam (bye.fyi link dump) | 1 | 0.1% | 0 | |
| Editorial / news, review platform, partner, forum, blog comment | 0 | | 0 | |

Cheap/abuse TLDs (.shop .store .website .online .site .space .xyz .click .cyou ...) cover 1,263 of 1,338 devaicon rows (94%) and 13 of 54 techand rows. 1,310 of 1,338 devaicon links are "follow", which is itself typical of bought spam.

## 2. Spammy / risky domains and where I agree with the system

- Link farm rule (`footprints`, `_link_kit.js:231`): the same page path on 3+ sites, or the same long keyword anchor on 3+ sites. On devaicon, 491 rows share `/dir/quality-backlink-ser...` (495 sites), others `/all/812/29.html` (27), `/ai/kunstig-intelligens-...` (8). On techand 24 and 10 sites share `/a...` paths. I agree: every one of these is a bulk link-selling network ("Premium Link Building Services", "High Quality Dofollow Backlinks DA 50 PA 40 Premium PBN Network Service", "TG @BHS_LINKS", "@SEO_CARTEL").
- Auto-report rule (`isAutoReport`, `AR_CHEAP_TLD` + tool-word names, `_link_kit.js:252`): 775 devaicon rows (e.g. pageranking.website, localtraffic.shop, domainanalytics.store). I agree. Most have an empty anchor, so no real link exists.
- Spam score: 1,011 of 1,338 devaicon rows have DataForSEO spam score 50 or more; techand 46 of 54. Consistent with the labels.
- Disagreement 1: the kit labels ~540 devaicon rows `anchor_kind = url` because the seller text ends with "devaicon.com". These are sold-link adverts, not naked URLs. The anchor mix in the snapshot (`kinds`: url 3, image_or_empty 774) therefore understates the spam. The snapshot already flags them "farm: true".
- Disagreement 2 (minor): five.co.in (spam 30), ready.pro (50, lost) and akii.com (lost) are unlabelled. Only five.co.in is worth a human look. The system is not wrong, just silent.
- Not flagged but worth a look: techand.ai shows seonix.agency (a link seller) inside the farm list; vercel.com (DR 92, GA4 referral) and peppol.org (DR 78, follow, member listing) are real and valuable.

## 3. Anchor text mix (live and lost, all sources)

| Kind | devaicon | techand |
|---|---|---|
| Empty / image | 778 (58.1%) | 6 (11.1%) |
| Sold-link advert text ending in the domain, labelled `url` by the kit | 540 (40.4%) | 28 (51.9%) |
| Exact-match / money (all link adverts: Telegram, niche edits, "Premium High DA") | 18 (1.3%) | 20 (37.0%) |
| Brand | 1 | 0 |
| Generic | 1 | 0 |

Against the common healthy profile: the snapshot cites Linkody (865,000 monitored backlinks, June 2026), which the system stores as url 15 / money 56 / brand 18 / image 10 / generic 1 (the store's own labels; I could not independently verify it, and its "money 56" looks odd for a healthy norm). Usual SEO folklore says branded and naked-URL anchors dominate and exact-match stays in the low single digits; I did not cite a specific source. The data cannot be read against any healthy range because 99% of anchors are spam adverts.

Over-optimisation: none by us. Every money anchor sits on a seller's page, not a campaign of ours. Among the ten or so real links, anchors are brand or naked URL ("by Devaicon", "https://devaicon.com/"), which is healthy.

## 4. Disavow candidates

File: `BACKLINK_AUDIT/disavow_candidates.txt`, every line commented out, header says NOT SUBMITTED.

| Tier | Domains | Action |
|---|---|---|
| A: link sellers / PBN footprint (anchor advertises links, includes gambling-network pages on techand) | 563 | Disavow only if a manual action |
| B: other link-farm footprint | 10 | Consider only if a manual action |
| C: automatic report pages | 776 | Never disavow, Google ignores them |

Recommendation: submit nothing. Google's own guidance says disavow is for a manual action or a paid/unnatural pattern you created, and spam links are ignored since Penguin 4 (2016). No manual action is recorded for these sites in this ledger (I did not check Search Console). Submitting 1,349 domains would add risk and effort for no ranking gain.

## 5. Is the devaicon.com ledger mostly junk?

Yes. 1,328 of 1,338 rows (99.3%) are scrapers or link-farm entries. A human would call real: Crunchbase, LinkedIn, GitHub (nofollow profile), zynbox.cloud (own product), and perhaps five.co.in and gulfleads.ae. That is about 4 to 6 real domains, or 0.3% to 0.5%. Four of the other rows are lost (bebee.com, gulfleads.ae, ready.pro, akii.com). The meaningful count of editorial links is zero.

techand.ai is better but still 81% farm: real ones are peppol.org (member listing, DR 78), vercel.com (DR 92), tracxn.com (nofollow), LinkedIn, YouTube, aocr.org, snnews.net: about 7 of 54 (13%).

Consequence for the product: "referring domains 1,338" is not a measure of authority. The 0 DR and `rank 0` in the snapshots and the lack of editorial, review, partner and press links point to the real gap: nothing earned exists to build on, so the system should report "real linking domains" separately from raw counts.

## Not checked

Search Console manual actions page, live fetches of the links (none made), anchors for the ~10 real links beyond the ledger, and any authoritative anchor-mix benchmark.
