# Linkable assets for techand.ai: build brief (R2-Q, 2026-12-11)

Why assets: part 5 found no calculator, dataset, checker or reference table on the site. Two assets below fit its two strongest topics (UAE e-invoicing and Dynamics 365 cost). Nothing here is built, submitted or sent. White-hat only.

## Read this first: the e-invoicing facts moved

Secondary sources checked on 2026-12-11 disagree, and some changed during 2026. I could NOT confirm any of this from a primary Ministry of Finance (MoF) text, so the client must read the MoF documents before anything is published.
- Start of the first phase: several sources (Avalara, Wafeq, Gulf News) say the deadline to appoint an accredited service provider (ASP) for businesses with AED 50 million or more moved from 31 July 2026 to 30 October 2026, with issuing from 1 January 2027. One consultancy page (RSM) still shows 31 July 2026. Smaller businesses: appoint by 31 March 2027, live 1 July 2027. Government entities: appoint by 31 March 2027, live 1 October 2027.
- Penalties: most sources cite Cabinet Decision 106 of 2025 (AED 5,000 for each month or part of a month of delay in appointing an ASP, AED 1,000 a day for some failures, AED 100 per invoice capped at AED 5,000 a month). RSM says Cabinet Decision 173 of 2026 replaced it with new amounts and a 12 month cap, and the Xero UAE guide links to a "Cabinet Decision No. 173 of 2026" file on mof.gov.ae. Both could be right: the figures above are 2025 figures and may be out of date.
- The MoF published new files in October 2026 (a guidelines PDF, Ministerial Decision 168 of 2026 on eligibility criteria, Ministerial Decision 197 of 2026 amending earlier decisions, Cabinet Decision 173 of 2026). Their paths were seen as outbound links on the Xero guide page. The client must open them and encode only what they say.

Because dates and fines move, the asset must be built as a dated reference with a visible "last verified" log, not as a one-off article.

## Market gap (checked 2026-12-11)

- A readiness checker exists: the Alaan e-invoicing readiness check (alaan.com/tools/e-invoicing-readiness-check, fetched, 200) maps revenue and VAT status to a phase and deadline. A global scorecard exists (e-invoice.app, ClearTax). Neither starts from "which ERP do you run and what must change in it".
- I found no free UAE e-invoicing penalty calculator and no dated, single penalty and deadline table kept by an independent party. Vendor pages (Daftra, Wafeq, Tally, Movingo, RSM) each explain penalties in prose.
- Dynamics 365 Business Central: Microsoft has no official calculator; its regional pricing page sends buyers to a partner. Partners publish calculators aimed at the US and UK (Cargas page fetched, 200, a calculator on it; Sharp's UK calculator page answered 406 to our fetch, seen only in search). No UAE-specific one found.

## Asset 1 (build first): "UAE e-invoicing readiness checker and dated deadline and penalty table"

**What the page is.** Two parts on one URL. (a) A short checker (turnover band, VAT registered, ERP or accounting system, whether a service provider is chosen) that returns the phase that applies to the business, the dates that apply, the penalty exposure per month of delay in plain numbers, and the next three steps. (b) Under it, the reference table: phase, who, appoint-by date, live date, penalty rule, source link to the MoF file, and "last verified" date. Add a change log.

**Why this one.** Deadlines and fines are the most searched and most cited facts in this topic. A table that is dated, sourced and kept current is what accountants, ERP vendors, news desks and AI answers link to and quote. The checker adds the part vendors skip: what changes inside Dynamics 365 or the client's ERP (Peppol PINT AE fields, access point connection), tied to the existing guides.

**Data the client must supply (real only).**
- The current MoF texts (decisions and guidelines) read and summarised by a person at techand who is responsible for the content, with the exact file links.
- Which ERP integration steps techand really performs for Dynamics 365 (so the "what changes in your ERP" lines are true).
- Who signs off each update (one named person, internal).

**What must NOT be invented.** No dates, thresholds or fine amounts from memory or from vendor blogs. If two sources conflict and the MoF text is unclear, show the MoF wording and say it is unclear. No claim that techand is an accredited service provider (it is not on the MoF list; the review queue item 1 explains the route). No "we guarantee compliance".

**Outline.**
1. One paragraph: what is mandatory, for whom, and the one date that applies to the reader.
2. The checker (client-side, no data stored).
3. Deadline and penalty table with MoF links, dated.
4. What changes in your ERP (short, Dynamics 365 specific, links to the two existing techand guides).
5. How to choose a service provider (link to the MoF "considerations for selecting an accredited service provider" PDF).
6. Last verified date, change log, correction route.

**Rough effort.** Reading and summarising MoF texts: 1 to 2 days. Build: 3 days (static page). Review by a tax or finance adviser the client trusts: 1 day. About 1.5 weeks elapsed.

**How to keep it current.** A named owner checks the MoF e-invoicing page on the first working day of each month and after any news. Update the table and the log the same day. Re-send to past linkers only when a date or fine changes.

**Outreach angle.** "A dated, sourced deadline and penalty table, updated monthly, free to cite." Offer a one-line quote for accountants and ERP blogs. No payment, no swap.

## Asset 2: "Dynamics 365 Business Central vs Finance and Supply Chain: UAE total cost of ownership calculator"

**What the page is.** A form (users by licence type, modules, entities, integrations) returning a licence cost range and an implementation range for the two products, with every assumption listed and the date of the Microsoft price used. It builds on the cost tables in `dynamics-erp-cost-uae` and `evergreen-erp-in-dynamics-365-cloud`.

**Why.** Dynamics pricing is the most linked topic in this niche, Microsoft offers no calculator, and no UAE one was found.

**Data the client must supply (real only).** List prices copied from the Microsoft UAE or USD regional pricing page with the capture date; implementation ranges from at least 5 real techand projects (anonymised: users, modules, weeks, total); permission to publish.

**What must NOT be invented.** No licence prices from partner blogs (they disagree: Essentials USD 70 to 80 a user a month across sources). No "typical" implementation multiplier unless techand's own projects show it, with N. No claim that Microsoft endorses it.

**Outline.** Intro, calculator, assumptions and price date, three anonymised worked examples, what the tool leaves out (customisation, data migration quirks), link to the cost guide, last verified date.

**Rough effort.** Prices and project data: 2 days. Build: 4 days. Review: 1 day. About 2 weeks elapsed.

**How to keep it current.** Re-check Microsoft prices each quarter and when Microsoft announces a licence change. Log the date.

## Outreach targets for launch day

Fetched 2026-12-11. These are pages on the same topic that already link out to a primary source or a data source. A dated table or tool is a natural next link for the author. Find a public contact route on each site; no private addresses.

### For asset 1 (e-invoicing checker and table)

| # | Page | Outbound link seen | Why it would link to ours |
|---|---|---|---|
| 1 | https://www.xero.com/ae/guides/uae-e-invoicing-2027/ | mof.gov.ae e-invoicing portal; MoF guidelines PDF; Ministerial Decisions 168 and 197 of 2026; Cabinet Decision 173 of 2026; peppol.org | A guide that links straight to the decisions; a dated penalty and deadline table is a readable companion. Vendor page, so low odds; pitch the editor of the guide. |
| 2 | https://www.zoho.com/ae/books/academy/taxes-and-compliance/uae-einvoicing-compliance-guide.html | MoF guidelines PDF, mandatory-fields PDF, ASP selection PDF, EmaraTax | Academy guide with a readiness checklist; could cite a live checker. Vendor page, low odds. |
| 3 | https://movingo.ae/blog/uae-e-invoicing-penalties | Zawya survey, MoF guidelines v1.1 June 2026, Cabinet Decision 106, Ministerial Decisions 243 and 244 | Penalties explainer; our table would show the changed figures. |
| 4 | https://www.wafeq.com/en-ae/tax-and-reporting/uae-e-invoicing-penalties | FTA e-services, mof.gov.ae, peppol.org members list | Penalties page that links to reference lists. Vendor page. |
| 5 | https://www.rsm.global/uae/node/310 | MoF guidelines PDF (section refs) | Advisory firm page that cites the MoF guidelines; it also still shows the older 31 July date, so a dated table is a useful correction. |
| 6 | https://gulfnews.com/business/tax-news/e-invoicing-countdown-what-uae-companies-must-do-before-october-30-1.500692228 | no useful outbound links found (page read, only app and social links) | News desk on this topic; a quotable dated table is a story source. Use the news tip route, not a link request. |
| 7 | https://www.khaleejtimes.com/kt-network/uae-firms-urged-to-act-as-october-30-e-invoicing-deadline-nears | not checked for outbound links | Sponsored network section ("kt-network"); likely paid content: skip unless confirmed editorial. |

### For asset 2 (Dynamics cost calculator)

| # | Page | Outbound link seen | Why it would link to ours |
|---|---|---|---|
| 8 | https://gloriumtech.com/dynamics-365-business-central-pricing-guide/ | microsoft.com Business Central pricing page | Pricing guide that cites Microsoft's page and has no calculator. |
| 9 | https://topdynamicspartners.com/learn/business-central/pricing | microsoft.com Business Central pricing page | Directory learn page (also in the review queue as item 6). Pricing guide with no tool. |
| 10 | https://cargas.com/software/microsoft/dynamics-365-business-central/pricing/ | the page itself hosts a calculator (32 mentions) | Comparable asset, not a target: shows the format works; a rival. |

### Honest count

The brief asked for 10 to 20 verified targets per asset. Verified: 6 usable plus 1 skip for asset 1 and 2 usable plus 1 comparable for asset 2. The UAE e-invoicing pages link almost only to regulators (MoF, FTA, Peppol), not to third-party tools, so there is no population of "pages linking to a checker" to list. Alaan's tool is the only UAE checker found, and no page I could fetch links to it. Not verified: pages that link to Sharp's or Cargas's calculators (needs a backlink index; forbidden spend), and Alaan, e-invoice.app, ITQlick pages behind 403.

## Owner checklist

1. Decide who at techand reads the October 2026 MoF files and owns the monthly check.
2. Choose asset 1 first.
3. Confirm project data may be used for asset 2.
