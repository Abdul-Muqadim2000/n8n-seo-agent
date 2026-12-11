# Linkable assets for devaicon.com: build brief (R2-Q, 2026-12-11)

Why assets: part 5 found no calculator, dataset, template or original research on the site. A pitch with nothing to link to gets nothing. These two assets give the Link Builder something real to offer on launch day. Nothing here is built, submitted or sent. White-hat only: no paid placements, no generated pages.

Research method: free web search plus polite GETs of public pages on 2026-12-11. Private evidence (raw pages) is outside the repo.

## What the market looks like (checked 2026-12-11)

- AI cost in Dubai: nine agency cost pages read or searched (Apptunix, Cubix, Vlink, Sisgain, Branex, Riseup Labs and others). Ranges disagree (chatbots from AED 40,000 or AED 100,000, enterprise at AED 1,000,000 or AED 3,000,000 and up). Every one is written by a vendor that sells the work. Of the six pages fetched, only one cites an outside data source (Vlink cites a Statista market page). I found no neutral price index for the UAE or Pakistan. This is the gap.
- Open edX hosting cost: the forum threads and vendor pages give wide, unsourced numbers (one provider says USD 3,500 to 10,000+ a month for self-hosting, another directory says managed hosting starts near USD 500 to 2,000 a month). I found no dedicated Open edX hosting cost or sizing calculator. The forum points people to one 2018 blog post by a community member. This is the gap.

## Asset 1 (build first): "AI automation cost in the UAE and Pakistan, 2026 benchmark"

**What the page is.** One data page with a short method note, three tables (by project type, by engagement model, by market), a plain downloadable CSV, a chart, and a small range estimator (pick project type and size, get a low to high range with a "based on N projects" label). It extends the two cost tables already on `/insights/ai-automation-cost-uae` and the engagement models page.

**Why this one.** It is the page journalists, bloggers and "how much does AI cost" authors need: a number with a source. Vendor blogs quote each other. A page that shows its method and sample size is citable. It also feeds AI answers (AEO) because the figures are explicit and dated.

**Data the client must supply (real only).**
- For each past delivery (anonymised, no client names unless allowed): project type, market (UAE, Pakistan, other GCC), team size, calendar weeks, fixed price or monthly rate, currency, year, whether a run cost was included.
- Current rate cards per role in AED and PKR, and the engagement models actually offered.
- Written permission from the owner to publish ranges derived from client work.

**What must NOT be invented.** No ranges copied from competitor pages. No "average" from fewer than 8 projects per row: below that, show "not enough data yet" for the row. No inflation factors, no forecasts. If a market has no deliveries, leave it out. Never present a vendor blog's figure as ours.

**Outline.**
1. Headline finding in two sentences, with the date and sample size.
2. Method: where the numbers come from, what is excluded, how ranges are built (min, median, max, N).
3. Table 1 by project type (chatbot, document automation, agent workflow, integration, custom model).
4. Table 2 by engagement model (fixed, monthly team, hybrid) and market.
5. What drives cost up or down (list, each tied to a row of data).
6. Range estimator (static table lookup, no AI call).
7. Download CSV, citation text to copy, "last verified" date and a version log.
8. FAQ with plain answers. Link to the service pages that fit each project type.

**Rough effort.** Data pull and cleaning: 2 to 3 days (owner or delivery lead). Page, tables, CSV, estimator: 3 days. Review and legal OK: 1 day. About 1.5 weeks elapsed.

**How to keep it current.** Review each quarter (add new deliveries, re-run the tables). Show "Last verified" and a short change log. If fewer new projects than 3 in a quarter, say so and keep the old date. Re-send to past citers only when a headline number moves by more than 15 percent.

**Outreach angle.** "We published project-level cost ranges with sample sizes; your readers keep asking what AI costs in the UAE." Offer the CSV and a one-line quote. No payment, no link swap.

## Asset 2: "Open edX hosting cost and sizing calculator"

**What the page is.** A form (learners, peak concurrent learners, courses, video hours, region) that returns a monthly infrastructure range for three setups (single server, small cluster, Kubernetes), with the assumptions printed under the result and a link to the cloud price pages used. It expands the one table on `/services/open-edx-hosting`.

**Why.** Forum threads ask this question every year and the answers are unsourced. A calculator with stated assumptions is a tool people bookmark and cite. It also supports the Open edX marketplace application (proof of operating experience).

**Data the client must supply (real only).**
- At least 5 real deployments (anonymised): learner count, peak concurrency, instance sizes, storage, monthly cloud bill, Open edX release, whether video is hosted separately.
- Which cloud regions they run in and the date of the price lists used.

**What must NOT be invented.** No sizing tiers without a real deployment behind them. No staff-cost or "hidden cost" percentages from vendor claims; if included, cite a named source and label it. No price figures that are not on a public price page dated in the footer.

**Outline.** Intro (who it is for), the calculator, assumptions table, three worked examples taken from real anonymised deployments, what the calculator does not cover (staff, support, custom plugins), link to a hosting enquiry form, last verified date.

**Rough effort.** Data gathering 2 days, build 4 to 5 days (static JS, no backend), review 1 day. About 2 weeks elapsed.

**How to keep it current.** Re-check cloud prices every quarter and on each new Open edX named release. Log the price-list date. Retire a tier if no deployment supports it.

**Outreach angle.** Forum answer where the question is asked (read the forum rules first; answer the question, link only if it directly helps), plus the hosting-cost authors listed below.

## Outreach targets for launch day

Each row was fetched on 2026-12-11. "Outbound link seen" means the exact link was present in the page HTML or text. These pages link to a cost resource of the same kind, so an editor or author there has shown they cite such resources. Targets are pages, not people: find a public contact route on the site itself when working them. Do not use private addresses.

### For asset 2 (Open edX cost calculator)

| # | Page | Outbound link seen | Why it would link to ours |
|---|---|---|---|
| 1 | https://discuss.openedx.org/t/open-edx-cost-for-hosting/751 | links to blog.lawrencemcdaniel.com/how-much-does-open-edx-cost/ | Thread asks the exact question; a calculator answers it with numbers. Post as a reply, follow forum rules, no promotion. |
| 2 | https://discuss.openedx.org/t/cost-estimates-on-aws-for-1500-students/2150 | links to the same cost article | Same question, AWS sizing for 1,500 learners; the calculator covers it. |
| 3 | https://blog.lawrencemcdaniel.com/how-much-does-open-edx-cost/ | links to the Appsembler cost article and to the Open edX service providers wiki list | The cost article the forum keeps citing; offer the calculator to the site as an update. Appsembler URL returned 404 on 2026-12-11, so the article has a dead link we can offer to replace. |
| 4 | https://edly.io/blog/is-saas-open-edx-good-for-me/ | links to the same McDaniel article and the openedx.org hosting marketplace category | A rival's blog (Edly). Low odds; listed only so nobody wastes time wondering. Do not pitch. |
| 5 | https://openedx.atlassian.net/wiki/spaces/COMM/pages/65667081/Open+edX+Service+Providers | linked from the McDaniel article as the "list of service providers" | The community providers list (see review queue item 2 for the listing itself). |

### For asset 1 (AI cost benchmark)

| # | Page | Outbound link seen | Why it would link to ours |
|---|---|---|---|
| 6 | https://blog.hubspot.com/marketing/ai-cost | OpenAI tokenizer tool, AWS pricing pages, a data-annotation cost article, a news cost report | A general AI cost explainer that cites cost tools and data. Has no UAE or Pakistan data. Pitch the benchmark as a regional data point. |
| 7 | https://vlinkinfo.com/blog/artificial-intelligence-software-development-cost-in-dubai | https://www.statista.com/outlook/tmo/artificial-intelligence/united-arab-emirates | A Dubai AI cost page that cites an outside market source. It is a competing vendor, so a link is unlikely. Listed as evidence that such pages do cite outside data. |
| 8 | https://riseuplabs.com/ai-software-development-cost-in-dubai-uae/ | links to a Clutch profile only | Vendor blog, no data source. Not a target. Evidence for the gap. |

### Honest count

The brief asked for 10 to 20 verified targets per asset. For both devaicon assets I could verify 5 plus 3 (8 rows, of which 2 are evidence only and 1 is a rival: 5 usable). Reasons: very few pages link to calculators in this niche, and the ones found were behind 403 blocks (ITQlick, Edunext, G2). Round-3 work: fetch ITQlick, Edunext and e-learning directories with a browser, and run the Link Builder's resource-page search once the asset is live (it will find new linkers by itself).

## Owner checklist

1. Choose asset 1 first. Confirm you can publish ranges from client work.
2. Name who pulls the delivery data and by when.
3. After launch, tell the Link Builder the asset URL (see README in this folder).
