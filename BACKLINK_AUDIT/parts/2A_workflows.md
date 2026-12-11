# 2A: How top link-building teams run the workflow (2025-2026)

Method note: built from WebSearch result summaries only; no page could be opened in full. Where a number comes from a secondary summary, it is marked "(secondary)". Many pages show no publication date in search results; "date n/k" means not known. Vendor-run studies are marked **[vendor]**.

## 1. Pay-per-link vs earned (who is who)
- **Digital Olympus**: per-link pricing, about $500-$900 a link, minimum contract about $40,000, relationship outreach to place links in existing content, no content produced for the link (CEO quote in Editorial.Link's pricing article, date n/k). https://editorial.link/link-building-pricing , https://digitalolympus.net/link-building-services . **Pay-per-link: treated as paid placement.**
- **Editorial.Link**: per-link pricing, six-month replacement guarantee, client pre-approval (roundup, secondary). Outreach per anchor plan. **Pay-per-link.**
- **uSERP**: retainers from $5,500 / $10,000 / $15,000 a month plus a placement marketplace (roundup, secondary). Mixed: digital PR plus paid placement. https://clutch.co/profile/userp?page=2
- **Authority Builders**: marketplace of paid placements; not white-hat.
- **Fractl, Siege Media, Page One Power, Digitaloft**: content/PR-led or relevance-led earned links. Fractl case: 450 backlinks from DA 60+ publishers for Payless Power (Fractl's own claim, https://www.frac.tl/ ; **[vendor]**). Digitaloft analysed 500 digital PR campaigns from 114 businesses: average campaign earns links from 42 unique domains, 5% earn none (https://digitaloft.co.uk/insights/digital-pr-link-building-statistics, date n/k). I found no published pitch-to-link rate for Fractl.
- **Google's rule** (spam policies): paid links, excessive link exchanges and "automated programs or services to create links" are link spam unless qualified with rel="nofollow" or rel="sponsored"; manual and algorithmic action possible. https://developers.google.com/search/docs/essentials/spam-policies ; https://developers.google.com/search/blog/2021/07/link-tagging-and-link-spam-update . This is why no tool should place links itself; automation belongs around the human yes.

## 2. Funnel stage by stage

### Prospecting
- Sources used by leaders: competitor/link-gap lists, SERP scraping, resource pages, journalist-request feeds, broken-link and reclaim lists, unlinked mentions. Ahrefs' prospecting guide starts qualification with relevance, domain rating, organic traffic and traffic value (https://ahrefs.com/blog/link-prospecting, date n/k).
- Siege Media offers a prospecting scorecard that checks whether the page links out to external resources and its external-to-internal link ratio; it looks at one page, not the whole site policy (https://www.siegemedia.com/marketing/link-building-prospecting-scorecard).

### Qualifying (criteria named in sources)
- Relevance first. Page One Power: if you cannot honestly say your link makes sense on that page, drop the prospect; organic search is the target, referral a secondary benefit; nofollow can still be worth it (https://www.pageonepower.com/linkarati/link-prospecting-common-sense).
- Real organic traffic as a manipulation check (Ahrefs, above).
- Outbound behaviour: does the site link out at all; outbound count per page dilutes referral value (Bounteous, https://www.bounteous.com/insights/2013/02/25/what-makes-good-backlink-prospect-framework-qualifying-prospects-link-building/ , 2013, dated but still cited).
- Spam signals, topical authority: named qualitatively in the sources above; **I found no source with numeric thresholds** (traffic floor, outbound ratio). Any threshold we set is our own judgement and should be calibrated on our data.
- Sellability: Ahrefs' experiment found only 12.6% of sites approached would sell a link insertion at all (secondary, via Searchlab; ~2024). A site that sells links is a risk signal, not a target.

### Contact finding
- Several-contact outreach: the Backlinko/Pitchbox study associated contacting several people at one organisation with higher response (about 1.6x, secondary summary). Contacts should be on the prospect's own domain.

### Outreach and personalisation
- Backlinko x Pitchbox, 12M emails (**[vendor]**, Semrush-owned; date n/k, ~2021-22): overall reply rate 8.5% (YouGov summary says 8.1%); personalised subject +30.5% responses; personalised body +32.7%; subject 36-50 characters did best; guest-post and roundup pitches had the highest reply rates. https://backlinko.com/email-outreach-study , https://yougov.com/articles/23020-915-outreach-emails-do-not-get-response
- BuzzStream, 31M emails / 86k campaigns (**[vendor]**, ~2025): average reply rate about 0.85%; small campaigns more than 3x as effective as large; open rates fall with campaign size. https://buzzstream.com/blog/spray-and-pray-study/
- BuzzStream, 12,000 campaigns (**[vendor]**, older): merge-field-only templates 16% average reply in that sample; genuine personalisation +10.7% (secondary). https://www.buzzstream.com/blog/buzzstream-data-the-outperforming-outreach-tactics-we-learned-from-analyzing-12000-campaigns/
- Reply rates differ 10x between studies because "reply" and the sample differ (link outreach vs general sales; positive vs any). Do not quote one as our target; measure ours.
- Hunter 2025 (**[vendor]**, general cold email, 31M emails): average reply 4.5%; with follow-ups 4.9% vs 3% without; 25% of respondents find follow-ups annoying and excessive follow-ups drive spam complaints. https://hunter.io/the-state-of-cold-email-2025

### Follow-up cadence
- Backlinko/Pitchbox: one extra follow-up +65.8% replies; best result at 3+ messages (secondary summary suggests 2-3 follow-ups over 7-10 days).
- BuzzStream: sequences with follow-ups get about 85% higher reply rates than single emails (8M emails, 65k digital PR campaigns); first follow-up 1.74% reply vs second 0.59% (via AirOps summary); wait about 48 hours before the first follow-up; 57% of link-building replies and 69.4% of digital PR replies arrive within 6 hours (51M-email study). https://www.buzzstream.com/blog/how-long-to-get-email-replies/
- Pitchbox guidance: 3 attempts, 2 at minimum; each adds up to 10% reply rate. https://pitchbox.com/academy/getting-started-with-pitchbox/how-to-boost-your-response-rate/
- Consensus: 1-2 follow-ups after the first mail (our current 4 and 8 working days is in line), then stop. Diminishing returns are measured, and complaints rise.

### Deliverability and volume
- Google/Yahoo bulk-sender rules (Feb 2024; Google enforcement tightened June 2024): bulk = about 5,000 messages a day to Gmail per domain (permanent once reached); SPF + DKIM + DMARC (at least p=none); one-click unsubscribe (RFC 8058) for promotional mail, honoured within 2 days; user-reported spam rate under 0.3%, aim under 0.1%. https://support.google.com/a/answer/14229414 , https://customer.io/learn/deliverability/email-sending-requirements-gmail-yahoo . Microsoft has similar thresholds. 1:1 outreach from a human mailbox is below the bulk line, but complaint rate still applies.
- Per-mailbox volume (all **[vendor]** cold-email tools): warmed mailbox 25-35 cold emails a day, ceiling about 50 (Smartlead, Woodpecker, Snov); new mailbox start about 15 a day; warm-up about 3 weeks; cut volume if bounces exceed 2% (Snov). https://www.smartlead.ai/faq/daily-sending-limits , https://woodpecker.co/blog/how-many-cold-emails-to-send-per-day/ , https://snov.io/knowledgebase/how-to-scale-email-sending-volume/ . Platform ceilings (Workspace 2,000, Gmail ~500) are abuse limits, not targets. Our limit of 30 a day with 5/10 ramp matches the conservative end.

### Tracking and reporting
- Metrics leaders report: prospects, emails sent, open (unreliable), reply rate, positive reply, links won, link rate per email, DR/traffic of linking site, time to link, cost per link, and later indexed/live status and traffic impact. BuzzStream lists 12 digital PR metrics (https://buzzstream.com/blog/digital-pr-metrics). Digital PR results take 3-6 months to show (BuzzStream State of Digital PR, roughly half of respondents).
- Link rate per email: **no solid public figure found for link outreach**; the best proxy is the funnel from our own data.

### Cost per link (all with caveats)
- BuzzStream digital PR survey (~70 agencies/freelancers, 2025): average £445 ($597); UK £610, US £260; a third did not know their own cost. https://www.buzzstream.com/blog/state-of-digital-pr-2025/ (secondary summary)
- Ahrefs experiment (~2024, 450 sites): average link insertion price $361, guest post about $78 (secondary via Searchlab).
- BuzzStream link insertion data (~420k sites): average $179 insertion, $461 guest post. https://www.buzzstream.com/blog/link-insertion-costs/
- Editorial.Link survey of 518 SEOs: $508.95 is the average "acceptable" cost per quality link (opinion, not price paid).
- Takeaway: $200-$600 per link is the market for bought/outsourced links; an automated earned-outreach tool competes on cost per approved, tracked link.

## 3. What leaders automate vs keep human
- Automated: prospect discovery, metric pulls, dedupe against sent, contact lookup, verification, template merge, send scheduling, follow-up timing, reply detection, bounce/out-of-office handling, link checking, reporting.
- Human: choosing the angle and asset, deciding whether a prospect is truly relevant, personalisation lines, replies to real people, negotiation, anything paid. Google's stance forbids automated link creation, so the human yes stays.
- BuzzStream's data (smaller campaigns beat large ones 3x) supports capped, targeted batches over volume.

## What a world-class system must do
1. Never place or buy links itself; automate everything around the human approval, and flag paid or sponsored placements (rel="sponsored").
2. Qualify on relevance first; drop any prospect where the link would not make sense on the page (Page One Power rule).
3. Check real organic traffic, outbound link pattern (does it link out, how many), and spam/link-seller signals, with thresholds calibrated on own outcomes because public sources give none.
4. Keep a recorded reason for every accept and reject so scoring can be audited.
5. Find 1-3 contacts on the prospect's own domain, verify addresses, and de-duplicate across the company's sites.
6. Require real personalisation (subject and body tied to a specific page fact); block merge-field-only drafts.
7. Cap batch size and per-mailbox volume (about 30 a day warmed, ramp for new, hard stop above 2% bounce), spread sends in the working hours of the recipient.
8. Enforce SPF/DKIM/DMARC checks, a one-click unsubscribe/opt-out header, a visible opt-out, and monitor complaint and bounce rate against the 0.1%/0.3% lines.
9. Follow up once or twice (about 2 working days to first follow-up is the vendor norm; ours 4 and 8 is acceptable), then stop; stop everything on any reply or opt-out, per person and per site.
10. Read replies, classify them (positive, ask for price, no, out of office, bounce), and route paid-link requests to the human, never accept silently.
11. Verify the link ourselves after a "yes": found, rel, placement, indexable, then recheck; mark lost only after repeated misses.
12. Report the full funnel per site: prospects, qualified, contacted, replied, positive, won, live, indexed, with rates at each step and our own link rate per email, instead of quoting vendor averages.
13. Track cost per won link (AI and data cost divided by verified links) and time to link, so the customer can compare to the $200-$600 market.
14. Measure impact only against a control group and call it "likely helped", with results shown after 3-6 months, not in week one.
15. Learn from outcomes: feed reply and link results back into prospect scoring, angle choice and send timing, per vertical.
