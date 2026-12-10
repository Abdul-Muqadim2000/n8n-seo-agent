# 2C. Competitors and how they earn links (2026-12-10)

Method: production read-only SQL (n8n Data Tables) + free web search. No paid calls. Not checked: competitors' full backlink profiles (would need DataForSEO / Ahrefs, forbidden), aragtibile.com (no competitor, ledger or prospect rows exist for it), any login-gated checker.

## 1. What the system stores
- `seo_monitors.competitors` is EMPTY for both sites (the owner never declared any). `seo_ki_competitors` holds about 90 devaicon and 60 techand rows, `declared = false` on all. Three are `chosen` per site; the backlink monitor's `competitors_json` (snapshots 2026-12-03/04/10) uses exactly the chosen ones.
- Link-gap evidence already paid for: 8 `gap` and 19 `comp_new` rows in `seo_link_prospects` (origin `dfs`), all status `new`, none ever acted on.
- Ledger (`seo_backlinks`): devaicon 1338 rows, techand 54 (real ones: peppol.org DR 78 directory, tracxn.com DR 79, vercel.com, youtube, linkedin; the rest is spam / scraper). Almost nothing in it is a link a competitor would also have.

## 2. Competitor set (real business rivals only)
Excluded: directories (clutch, capterra, designrush, rightfirms), job boards, platforms, principals (microsoft, openedx.org, peppol.eu), government, media, publisher lists.

**devaicon.com** (AI / custom software / Open edX, UAE-Pakistan)
| Domain | Why |
|---|---|
| competenza.ae | chosen, top score 38.2, Dubai AI + custom software, appears in the same "top AI companies in Dubai" lists |
| carmatec.com | chosen, largest SERP share 10.5%, UAE + Qatar custom development |
| drcsystems.com | chosen, offshore dev shop in the same lists |
| sisgain.ae | chosen, UAE dev firm |
| growthfactors.ae | chosen, UAE |
| edly.io | candidate, direct Open edX provider (note: Edly is part of Arbisoft, so check for relatedness before treating as a rival) |
| aulasneo.com, raccoongang.com | Open edX service providers (Aulasneo has an openedx.org marketplace page) |
| pixeltech.ai, bemea.com | candidates, AI / dev in the Gulf |

**techand.ai** (Dynamics 365 / ERP / UAE e-invoicing)
| Domain | Why |
|---|---|
| intwo.cloud | chosen, Dynamics 365 partner in UAE (press: Microsoft Inner Circle 2023-24, Complyance e-invoicing partnership) |
| cleartax.com | chosen, MoF-accredited e-invoicing provider; runs its own "FTA approved providers" list page |
| visionet.com | chosen, Dynamics / e-invoicing |
| neologix.ae, dynamicsstream.com, lits.services, concettolabs.com, bemea.com | candidates with top scores (31-38), UAE Dynamics / e-invoicing |
| invopop.com, daftra.com | e-invoicing product rivals |

## 3. How they earn links (evidence)
Their `comp_new` rows (the system's own stored sightings) show the pattern: almost all are **listicles and directories**, not editorial press.
- devaicon rivals: "Top 10 AI Automation Companies in Dubai" (rndexperts.com), "Top 10 Custom Software Development Agency in Dubai" (impalaintech.com), mobileappdaily.com directory, primefirms.co, revenuebase.ai company profile, viesearch.com results, plus topdevelopers.co, topsoftwarecompanies.co, techreviewer.co, appdevelopmentcompanies.co (the 8 gap rows).
- Web check: Competenza is on Clutch (UAE AI lists) and Sortlist ("Fastest Growing Tech Company" badge, 2025); Carmatec has an awards page (AppFirmsReview UAE, ITFirms, Google Partner, Qatar MoTC SME programme partner), i.e. award/directory badges they link to from their own site and which link back.
- techand rivals: Intwo earns links from partner announcements and trade press (Zawya / PressR 2023-24 Inner Circle award, GITEX exhibitor page, own "news" posts about the Complyance partnership); Visionet from vendor partner directories (Coveo, Atlassian Partner Directory); ClearTax from "best UAE e-invoicing software" blog roundups (elitemindz.co, eloerp.net, cloud6.ae), news (gulfbusiness.com) and being on the MoF ASP list (mof.gov.ae lists accredited providers; ClearTax says 83 on the register).
- Open edX niche: openedx.org/marketplace lists Edly, Aulasneo (provider profile pages). Raccoongang not found there in search.
- Could not verify: any competitor's Clutch / GoodFirms / DesignRush rating counts (pages not read; Sortlist blocks fetches with 403).

## 4. Domains linking to 2+ competitors but not to us
From the stored gap rows (cross-checked: none of these 8 domains is in our `seo_backlinks` ledger; only crunchbase.com is in the ledger and it is not in the gap set). All are status `new`, never contacted.
| Linking domain | Our site | Links to | Page type | White-hat approach |
|---|---|---|---|---|
| topsoftwarecompanies.co | devaicon | competenza, drc, carmatec | paid-ish listing site | free profile submission only if editorially vetted; skip if "pay to be listed" |
| techreviewer.co | devaicon | same 3 | review directory | claim/submit company profile (free tier) |
| revenuebase.ai | devaicon | same 3 | company data profile | claim profile, add accurate details |
| appdevelopmentcompanies.co | devaicon | same 3 | listicle directory | submit company for inclusion |
| topdevelopers.co | devaicon | competenza, carmatec | ranking directory | submit profile |
| viesearch.com | devaicon | drc, carmatec | search results page (low value) | skip |
| hiredeveloper.ae | devaicon | competenza, carmatec | UAE directory | submit profile, UAE-relevant |
| partnerbase.com | techand | intwo, visionet | partner directory | claim profile if techand holds a Microsoft partner status |

Beyond the stored gap rows (single-competitor, so not "2+" but cheap and relevant, from the web check):
- rndexperts.com, impalaintech.com "top companies in Dubai" lists, mobileappdaily.com, primefirms.co: pitch inclusion with real client data (editorial outreach, no payment).
- Clutch, Sortlist, GoodFirms, DesignRush profiles for devaicon (all of which rivals have; devaicon ledger shows none except crunchbase).
- openedx.org marketplace (devaicon, if it provides Open edX services; Edly and Aulasneo are listed).
- MoF ASP list: only if techand pursues accreditation (90 working-day process); until then, a Peppol / MoF "how we integrate" page is the linkable asset.
- Microsoft Partner / AppSource listing and Dynamics 365 partner directories for techand (Intwo's route).

## 5. Findings for the builder
1. `seo_monitors.competitors` empty, so the gap is computed from the KI "chosen" three only; two of devaicon's chosen rivals are weak links-wise (the gap rows concentrate on 3 domains). Use 5-8 per site.
2. Gap prospects (8) were never acted on; the useful ones are directory-profile tasks (claim/submit), a listings-checklist job, not cold e-mail. Competitor-only listicles need evidence (case, data) to pitch.
3. Our real profile is almost all spam / scraper links (techand 54 rows, devaicon 1338, nearly all spam), so competitor gaps matter more than any "lost link" watch.
