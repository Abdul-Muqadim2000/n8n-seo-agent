# Part 3: Link reality check (2026-12-10)

Method: free GETs only (UA `Mozilla/5.0 (compatible; AlaventraLinkCheck/1.0)`, 1 req/s per host, redirects followed), raw HTML parsed for `<a href>` to the client domain (bare or www), rel, meta robots / X-Robots-Tag, canonical, robots.txt for Googlebot. All rows in `3_link_checks.csv`. "Indexed" is NOT checkable for free; "indexable" = no noindex, no canonical elsewhere, not robots-blocked, not redirected to another domain. JS-only: no page in the sample hid the link behind JavaScript (0 JS shells with the domain in raw HTML only).

## Claimed sets (what the system says exists)
- **Won links: none.** `seo_link_prospects` holds 195 rows (98 + 2 low_value devaicon, 93 + 2 techand; statuses only `new` / `low_value`), `seo_link_outreach` 243 rows (needs_contact / needs_edit / recheck / held / not_fit / 1 drafted), app `outreach_sequences` 0 rows. Nothing was ever sent, so there is no won link from outreach.
- **`seo_link_impact` kind=link: 11 rows** (6 devaicon, 5 techand), all checked.
- **Ledger `seo_backlinks`: 1392 rows**: devaicon 1338 (1086 live, 242 at_risk, 10 lost), techand 54 (32 live, 18 at_risk, 4 lost), aragtibile **0** (no link rows at all, nothing to verify).
- **Finding: 777 ledger rows have NO source URL** (devaicon 773, techand 4; all marked live/at_risk, source `dfs` or `ga4`). These cannot be verified by anyone, including the system's own link check; they are domain-level DataForSEO rows.

## Sample
devaicon: all impact links + 75 top by seo_value + 75 random of the 565 rows with a URL = 155 pages. techand: all 50 rows with a URL (+4 without). aragtibile: none.

## Funnel (pages checked)
| Site | Claimed rows | With URL checked | Reachable (2xx) | Stays on own domain (no cross-domain redirect) | Link to client present | Dofollow | Indexable |
|---|---|---|---|---|---|---|---|
| devaicon.com | 1338 | 155 (sample) | 151 | 143 | 11 | **1** | **1** |
| techand.ai | 54 | 50 (all) | 50 | **4** | 2 | **1** | **1** |
| aragtibile.com | 0 | 0 | | | | | |

Devaicon unreachable: scamadviser 403, crunchbase 403, linkedin 999 (bot walls, unknown), five.co.in TLS error. Of 11 links found, 9 are nofollow, 1 dofollow-but-lost-in-system (anchorurl.cloud: system says `lost`, follow; reality: link present, nofollow), 1 genuine dofollow.

## System verdict vs reality (both directions)
**System too generous (false "live"):**
- techand: **46 of 50** URL rows resolve (301/302) to `cvgorilla.com/?src=<host>`: link-farm doorway pages ("/all/NNNN/N.html"). Our link is not on the page that answers; yet 26 are `live`, 18 `at_risk`. Zero real links among them. They are also spam-flagged by the system's `link_type` but still counted live.
- devaicon: 88 of 155 sampled are `at_risk` and 51 `live` with **no link to devaicon.com in the HTML** (no "domain in raw" either). Only 10 of the 61 sampled `live` rows really link. So roughly 80% of "live" claims in the sample had no link at all (cached DataForSEO index, never self-verified: `verified_at` empty on 1111/1392 rows).
- 773 + 4 URL-less rows claimed live, unverifiable.
- impact rows: gameeffect.xyz, otorented.com, dapoxetine.cyou (techand) and filmizleten.com, theminee.com (devaicon) all redirect to the spam doorway; no link. The impact table is measuring pages that do not contain a link. techand tracxn.com: link present but nofollow and robots.txt-blocked for Googlebot (system: live, 23 value).
**System too harsh / wrong:** anchorurl.cloud `lost` but the link is present (nofollow). The system's `rel`: one devaicon row says `follow` where the page has `nofollow` (11 checked, 1 mismatch).
**System right:** peppol.org (techand) and zynbox.cloud (devaicon) live, dofollow, as claimed; github.com/hassan1818 and tracxn nofollow as claimed.

## The real dofollow, indexable links (all that exist in the checked sets)
| Client | Source URL | Notes |
|---|---|---|
| techand.ai | https://peppol.org/members/full-members-list/ | member list, link to techand.ai, follow, 200, robots ok. The single real SEO link. |
| devaicon.com | https://zynbox.cloud/ | a real product site (an AI email assistant, plausibly the client's own build/portfolio, homepage footer-style link). Follow. |

Nofollow but indexable (brand/referral value only): github.com/hassan1818 (devaicon), and 8 nofollow links from a network of throwaway domains (`bhs-*.rest/.xyz/.cyou`, `seo-cartel-*.courses/.study`: scraper/SEO-spam sites; negative or neutral, should be on a disavow watchlist not counted as links).

## Takeaways for the upgrade
1. The ledger is mostly index noise: of 1392 "backlinks", at most **2 verified real dofollow links** exist in what we could check (~200 pages checked; unchecked remainder of devaicon's 565 URL rows is overwhelmingly the same spam family by `link_type`).
2. Nothing counts a cross-domain redirect as "not our link"; add it to the own link check (final host != source host, link absent).
3. A row with no `from_url` must never be `live`/count toward value; mark `unverifiable`.
4. Impact/won metrics must only use rows with `verified_at` and link present.
5. Not checked: Google indexation of any source page; about 415 unsampled devaicon URL rows; aragtibile (no data). Bot-walled hosts (LinkedIn, Crunchbase, ScamAdviser) left as unknown.
