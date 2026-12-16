# Backlinks: Best Version Plan (Developer Spec)

## Features to build (one run)

### 1. Quick-win link agent (mentions, lost links, link insertion, broken links)

- Do: run four checks every week and turn each result into a ready pitch.
- (a) Sites that name the brand without a link.
- (b) Lost links, with the reason and the fix (ask for it back, or a 301 redirect).
- (c) Articles on our topic that do not link to us, with one suggested sentence and our link.
- (d) Broken links on relevant sites: count only a real 404 or dead domain, follow redirects, skip temporary 5xx, recheck before sending; offer our best matching page.
- Rank rows by authority and relevance, drop spam, show the contact.
- Helps devaicon: these sites already know devaicon or link to it, so they say yes more often; 4 lost links to win back.
- Done when: each row shows page, sentence, contact and draft with an Approve button; a won link appears in "What your new links did".

### 2. Data report and stat-update outreach

- Do: every month build a report from our own data (Search Console, AI visibility, competitors): page draft, 5 charts, press summary.
- Find pages that cite older figures and pitch the new figure with the report link.
- Helps devaicon: it owns data journalists do not have; old-figure pages already link to this kind of data.
- Done when: the report is published; each stat-update row shows page, old figure, new figure and draft.

### 3. AI citation seeding and "best of" list inclusion

- Do: for each AI question list the sources AI cites where competitors appear and we do not.
- Find "best X in the UAE" lists and pitch inclusion with a ready blurb and facts.
- Make a plan per source (listing, review, mention, article).
- Helps devaicon: AI visibility already shows "Cited by AI" prospects (57); this turns them into placements.
- Done when: each source has a plan, a status and a blurb; the AI visibility "Named" count is tracked.

### 4. Guest article agent

- Do: find sites that accept contributors.
- Write a full article in that site's style with the content engine and attach it to the pitch.
- Owner edits and approves.
- Helps devaicon: a ready article gets more yes answers; real topics exist (agentic AI, software in the UAE).
- Done when: each pitch has an article draft; a won link is tracked in "What your new links did".

### 5. Competitor link intelligence (Ahrefs-style)

- Do: owner adds up to 5 competitor domains.
- Show referring domains, source and target URLs, anchors, authority and spam, and domains shared by several competitors.
- Group by method (guest post, resource page, directory, editorial).
- Email an alert when a competitor gets a new link.
- Export CSV or PDF; each row has "Make a pitch".
- Helps devaicon: shows where carmatec.com and others get links; the gap list already has 7 domains.
- Done when: the report exports; the alert and the "Make a pitch" button work.

### 6. Ahrefs data import (checks and measures links, does not create them)

- Do: on the Backlinks page add "Import from Ahrefs Free".
- Owner verifies the site in Ahrefs Free (up to 1,000 backlinks at once), exports and uploads the CSV.
- Merge with Search Console, Bing and DataForSEO; remove duplicates; add Ahrefs authority and link type (nofollow, UGC, sponsored); label the source "Ahrefs".
- Optional "Ahrefs API key" field for owners with an Ahrefs plan, to pull weekly.
- Ahrefs only shows existing links; new links come from items 1 to 4, 7 and 8.
- Mark spam: imported rows are marked real or spam, kept out of the real link count, and spam domains can be exported as a disavow file (Ahrefs shows 833 links for devaicon.com, the free sample is all spam).
- Never scrape Ahrefs' public pages. First check that the free plan allows export and which API plan exists.
- Helps devaicon: adds authority and link type to its 4 real linking sites and fills gaps in other sources.
- Done when: the upload shows merged, new and duplicate counts; rows are labelled "Ahrefs"; a weekly reminder asks for a fresh export.

### 7. Mailboxes inside Backlinks (multi-mailbox and Sign in with Microsoft)

- Do: add a Mailboxes section on the Backlinks page.
- Connect several mailboxes, choose the sender per campaign, optionally spread pitches across mailboxes.
- Show connection status and daily limit; allow disconnect.
- Add "Sign in with Microsoft" (OAuth) so Microsoft 365 mailboxes connect without SMTP AUTH or an App Password.
- Helps devaicon: techand.ai cannot connect a mailbox today (error 535 5.7.139, SMTP AUTH disabled for the tenant); devaicon can send from more than one mailbox.
- Done when: the techand mailbox connects with Microsoft sign-in; status and limit show per mailbox; pitches rotate across mailboxes.

### 8. Directory and profile finder (W3Era-style)

- Do: for any site, pick the category and country and show a curated list of directories, company listings and profile sites (not thousands of random URLs).
- Each row shows URL, steps, link type (follow or nofollow) and quality score.
- Owner marks it pending, done or rejected; a weekly check confirms the link is live.
- Drop spam and duplicates; submit automatically only where the platform allows it.
- Helps devaicon: it already has a 16-entry list (Clutch, G2, Capterra and others); this makes the same list work for every niche and country.
- Done when: a list appears for any site; statuses are saved; a live link turns the row to done.

## Information

- Ahrefs only shows links. It never creates, pitches or places one.
- Ahrefs Free: verified sites only, unlimited sites, up to 1,000 backlinks at once with link type. CSV export not confirmed; check first.
- Public free checker: any site, small sample only. devaicon.com: DR 10, 833 backlinks, 19 rows shown, all spam.
- Ahrefs API (optional, paid): Lite $129/mo, Standard $249/mo, Advanced $449/mo, Enterprise on request.
- Standard or higher is needed for Link Intersect and broken backlinks.
- Ahrefs help pages say new third-party apps may need Enterprise. Confirm in writing before launch.
- With a key: backlinks of any domain, DR, follow or nofollow, competitor gap, broken backlinks, keywords, rank tracking, AI visibility, weekly refresh.
- Without a key: owner imports a CSV from Ahrefs Free for their own verified site.
- Free links Google accepts: profiles and directories (Clutch, G2, Capterra, Crunchbase, LinkedIn, GitHub), mentions, lost links, guest articles, data reports, broken-link replacement, partner pages, journalist requests.
- Never: paid links, link exchange networks, mass directories, auto-generated pages.
- Real links take weeks and each needs outreach.

## Rules and how success is measured

- Approval first: nothing is emailed, posted or published without the owner pressing approve.
- No paid links, no link exchange networks, no spam; they break Google's link spam policy. Keep link farms and automatic pages out of every list.
- Fix the Business profile first (it mixes Sharjah, Pakistan and a UAE phone number); pitches that show an address or phone are held until it agrees.
- Label dofollow or nofollow on every link.
- Measure every Friday run: referring sites, impressions of linked pages, links won, AI visibility "Named" count.
- Monitoring: every won link is rechecked weekly (live, follow or nofollow, anchor text); a removed link raises an alert and goes to item 1.
