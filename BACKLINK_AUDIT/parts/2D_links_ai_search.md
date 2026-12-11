# 2D. Links and AI search: what the evidence says (researched 2026-12-10)

Labels: [C] correlational, [D] descriptive (counts of what AI cites, no causal claim), [V] vendor-run or vendor-sold study (conflict of interest noted). No study found here proves causation.

## 1. Backlinks vs unlinked brand mentions vs authority

| Study | Sample, date | Finding | Type |
|---|---|---|---|
| Ahrefs, 75k brands, AI Overviews (2025) | 75k brands | Branded web mentions Spearman 0.664; branded anchors 0.527; branded search volume 0.392; DR 0.326; backlinks 0.218. Median AIO mentions by web-mention quartile: 0 / 3 / 14 / 169. About 26% of brands had zero mentions and were excluded. https://ahrefs.com/blog/ai-overview-brand-correlation/ | [C][V] |
| Ahrefs, same method on ChatGPT, AI Mode, AI Overviews (published 2025-12-12) | 75k brands, DR>40, one keyword of 800+ searches/month each | Web mentions 0.664 / 0.709 / 0.656 (ChatGPT / AI Mode / AIO); branded anchors 0.511 / 0.628 / 0.527; branded search 0.352 / 0.466 / 0.392; DR 0.266 / 0.285 / 0.326; backlinks "very weak" (no value given); YouTube mentions about 0.737. The authors state that raising these metrics may not raise visibility. https://ahrefs.com/de/blog/ai-brand-visibility-correlations/ | [C][V] |
| Seer Interactive, "What drives brand mentions in AI answers" | about 10,000 questions via GPT-4o | Page-one Google ranking about 0.65 correlation with brand mention; Bing about 0.5-0.6; backlinks "weak or even neutral". https://www.seerinteractive.com/insights/what-drives-brand-mentions-in-ai-answers | [C] |
| Seer Interactive, 2026-03-30 | 62 brands, 4 industries, 1,046 prompts, 27k+ ChatGPT responses (Scrunch AI), about 350 tests, only 21 survived FDR correction | Citation visibility: Domain Authority avg r 0.750; backlinks from DA 60+ sites 0.696; mentions in "best of" articles 0.688; total backlinks 0.687; referring domains 0.685. Strongest in Travel and Technology; in B2B SaaS/FinTech backlink metrics showed no significant relationship and only industry-publication mentions were positive. Technology: news-site backlinks r 0.730. No metric held across 3 or more industries. Authors name brand size as a confounder. https://seerinteractive.com/insights/what-if-the-best-geo-strategy-is-the-one-you-stopped-investing-in | [C] |

Reading across them:
- The two Seer studies and Ahrefs disagree on raw backlinks. Seer's 62-brand set finds links related; Ahrefs' 75k set finds them weak next to mentions. Both are confounded by brand size (big brands have everything). Neither isolates a link's own effect.
- The consistent thread is that being talked about on many third-party pages (mentions, "best of" articles, branded anchors) tracks AI visibility better than link count. Links from high-authority publications (DA 60+, news) did better than link volume in Seer's data. A link is also a mention, so a link on an editorial page counts for both.
- Direction of causality is open: well-known brands attract links and mentions, and AI names well-known brands.

## 2. Which domains AI cites (descriptive, shifts quickly)

- Semrush, 230k+ prompts, 100M+ citations, ChatGPT search / AI Mode / Perplexity, 2025-07-14 to 2025-10-12: ChatGPT top domains Reddit and Wikipedia, then Medium, Forbes, LinkedIn. AI Mode: LinkedIn, YouTube, Reddit. Perplexity: Reddit, LinkedIn, NIH. Reddit on ChatGPT fell from nearly 60% of responses (early Aug) to about 10% (mid Sep); Wikipedia from about 55% to under 20%; Forbes doubled after September. https://www.semrush.com/blog/most-cited-domains-ai/ [D][V]
- Profound, 30M citations Aug 2024 to Jun 2025, as reported by Search Engine Roundtable: Wikipedia 47.9% of ChatGPT's top-source share; Reddit 21% on AI Overviews and 46.7% on Perplexity. https://www.seroundtable.com/chatgpt-google-aio-sources-39578.html (secondary report, original not opened) [D][V]
- Take-away: the top-cited list differs by engine and changes within weeks. Do not hard-code "Reddit and Wikipedia" as targets; measure per client and question.
- Muck Rack, "What is AI Reading" (editions Jul 2025, Dec 2025, May 2026; latest 25M+ links): earned media 82-89% of cited links, 84% in May 2026, paid/advertorial 0.3%; journalism about 25-27%. "Earned" is defined broadly (includes Wikipedia, academic, government, social). https://www.globenewswire.com/news-release/2026/05/07/3290268/0/en/generativ [D][V, PR vendor]
- Content types (Wix Studio, 75k answers): listicles 21.9%, articles 16.7%, product pages 13.7%; comparison/alternative pages under 3%. https://www.wix.com/studio/ai-search-lab/research/content-types-most-cited-by-llms [D]
- Seer, 2M ChatGPT citations, Nov 2025 to Feb 2026 (post 2026-02-25): "best/top" listicles 16.6% of citations, but down 30% Dec to Jan (160K to 111K), versus total citations down 22.7%; growing listicles had 10-20 items, data or stated method. Seer's advice: avoid low-quality listicle production. https://www.seerinteractive.com/insights/the-listicle-window-is-closing-in-ai-search-30-decline-mom [D]
- Review platforms: contested. G2's own analysis (about 35k ChatGPT citations, Dec 2025) gives G2 plus Capterra/Software Advice/GetApp 84% of review-platform citations; a Profound executive is quoted at about 33% G2 share on ChatGPT/AIO and about 75% on Perplexity; DerivateX (40 software categories, ChatGPT with search) found G2 and Capterra got zero citations and vendors' own pages were 51% of sources. https://learn.g2.com/do-more-g2-reviews-mean-more-ai-visibility ; https://aithority.com/saas/unknown-blogs-beat-gartner-and-g2-in-chatgpts-software-recommendations/ [D][V, G2 sells this] Treat as category-dependent: check per client.

## 3. How engines choose sources

- Google AI Overviews: Ahrefs found 76.1% of cited pages ranked top 10 (1.9M citations, Jul 2025) but only 37.9% in the March 2026 update (4M cited URLs, 863K results); 31.0% ranked beyond 100, and 18.2% of those were YouTube. https://ahrefs.com/blog/search-rankings-ai-citations/ ; https://ahrefs.com/blog/ai-overview-citations-top-10/ [D] Methods differ, so the drop may be partly methodological. Ranking still matters but is no longer the whole story.
- Other assistants: Ahrefs (Aug 2025) found only 12% of links cited by ChatGPT, Gemini and Copilot were in Google's top 10 for the same prompt; Perplexity about one in three. https://ahrefs.com/blog/ai-search-overlap/ [D]
- ChatGPT search: reported in 2024 to draw on Bing's index (Search Engine Roundtable, https://www.seroundtable.com/bing-powers-chatgpt-search-38345.html); later claims of a shift away from Bing are practitioner analyses, unverified. Not indexed in Bing means likely invisible there (existing Bing/IndexNow work stays valid). Seer found Bing and Google rankings both predict mentions.
- Not found: any primary OpenAI or Perplexity statement on source ranking. Treat the mechanics as unknown and measure outcomes.

## 4. What this means for link building

1. Links earn their keep through the page they sit on. The pages AI cites are listicles, roundups, news and industry-publication articles, review/comparison platforms, Reddit/LinkedIn/YouTube, Wikipedia. A link or mention on those is worth more to AEO than a link from a generic blog.
2. Unlinked mentions matter on their own (strongest correlate in Ahrefs). A prospect that mentions or lists competitors but not the client is a stronger AEO target than a link-only prospect. Our "pages AI cites without naming you" list is exactly this.
3. Authority tiers: Seer's DA 60+ and news-site backlink correlations support weighting publication-grade domains above volume. Caveat: single snapshot, brand-size confounded, not seen in B2B SaaS.
4. Entity consistency (Wikidata, Crunchbase, LinkedIn, review profiles) is not covered by any correlation study found here; keep it as hygiene backed by Muck Rack and Semrush showing LinkedIn/Wikipedia heavily cited, not as a proven lever.
5. Measurement must be per client: citation frequency changes week to week (Reddit 60% to 10%), and engines disagree. Claims of lift need controls.

## Rules for our link system

1. Rank prospects by two scores: link value and "AI value". AI value = the page already appears in our AI answer citations (seo_ai_answers cited_urls) for the client's tracked questions, or cites 2 or more rival brands for those questions. Show both; sort by the product.
2. Top priority: pages AI cited for a client question that name competitors but not the client (listicles, "best X in UAE", comparisons). Goal is inclusion (link or at least named mention), not only a link.
3. Treat an unlinked mention as a win to record and a prospect to convert: count it in the ledger separately from links, and ask for the link as a second step. Never discount a no-link brand mention to zero.
4. Prefer editorial publication and industry-publication placements over directories and guest-post networks; weight authority tier (DA 60+ / news) above volume. Apply this as a tie-breaker, not a hard filter, since the evidence is correlational and absent for B2B SaaS.
5. Maintain a per-engine cited-domain map from the client's own answer data, updated weekly. Do not use fixed lists of "Reddit, Wikipedia" targets; the shares moved by 5x in weeks.
6. Review and comparison platforms: add the client's profile only where our own AI data shows that platform cited for the client's category on at least one engine (G2 and DerivateX evidence conflict). Otherwise keep them in the listings checklist at low priority.
7. Reddit, LinkedIn, YouTube, Wikipedia: never place or script links there automatically. Flag them as "participate genuinely" tasks (human-owned), because they are heavily cited but manipulation is link spam and risks bans.
8. Listicles: pitch only to lists that are fresh, have a stated method, and 10-20 items or are updated this year (Seer: growing lists look like this); deprioritise thin top-5 pages.
9. Cheap first: confirm the prospect page is indexed in Bing and Google (our IndexNow/Bing work); a cited page not in Bing is a weaker target for ChatGPT search.
10. Co-citation: when drafting outreach and anchor text, use brand name plus the category term the AI question uses (branded anchors correlated 0.51-0.63 in Ahrefs). Never exact-match keyword anchors.
11. Measure with a control group, as the impact table already does: for each won placement record the question set, our answer-rate before and after (Wilson ranges, at least 4 answers, per engine), and a held-back set of questions without placements. Report "likely helped / cannot tell", never "caused". Minimum window 4 weeks.
12. Report the confounder: show the client's brand-mention count per month (all web mentions) next to links, so growth in mentions, the strongest correlate, is visible even when links stay flat.
