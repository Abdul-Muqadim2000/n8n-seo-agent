# 08. The "Best Version Plan" (11 items): what we already have and what was missing

Research of 2026-12-11 against the code on `backlinks-upgrade` and production (read only). Each item is a feature for every website;
devaicon.com is the first user. Evidence with file and line numbers is kept with the private research notes; the key places are named
below. "Build" is what the next round adds (section 4 of the README after the build).

## Verdicts

| # | Item | Verdict | What exists | What is missing |
|---|---|---|---|---|
| 1 | Internal links to backlinked pages | **Missing** | The pages links land on are known (ledger `to_url`, snapshot pages). The content engine ranks internal links by topic (`_link_pick.js`). A free check that a page links to another exists (site task "link to pages Google cannot find yet") | No ranking of our pages by real linking sites, no suggestions, no card, no "resolved when found". The content engine does not use backlinks at all |
| 2 | Lost links | **Partial** | Four reasons (page gone, link taken out, their page moved to another site, site down) shown in the Lost tab; two misses before "lost"; our own 404s that hold links become redirect steps (monthly) | No action per row; a pitch to ask the link back only for "important" losses (none of devaicon's 4 qualifies); our own dead page is a separate list, not a Lost reason; lost rows re-read about every 4 weeks, not every run |
| 3 | Unlinked mentions | **Partial** | Brand and domain searched (paid index, our own search, news); the page is read to confirm it names us without a link; pitches drafted in Link building | The owner's name is never searched; job boards and spam only filtered at the pitch stage; the pitch always asks for the homepage; the Backlinks row has no draft or Approve |
| 4 | Broken-link replacement | **Mostly have** | The dead link's words are matched to our pages; no match holds the pitch ("publish one first"); the draft and the screen name both the dead link and our page | The match bar is low (0.2) and falls back to the homepage; a re-check of a stored pitch loses the dead link's words; the gate does not require the dead link to be named |
| 5 | Backlink gap | **Partial** | Sites linking to competitors and not to us, with spam, platforms and off-topic sites removed, fed to Link building without sending | Keeps sites linking to only 1 competitor; uses 3 of up to 5 competitors; never finds the page that links, so most rows are refused as "homepage only"; no "Make a pitch" button |
| 6 | Data report | **Missing** | The data exists (Search Console, AI visibility answers, competitors), charts and the CMS draft flow exist | Nothing builds a monthly report, charts, a press summary or pitches quoting a number |
| 7 | Expert quote alerts | **Partial** | Journalist requests from Bluesky and from journalist digests in the client's mailbox, matched to the site's topics, drafted in the owner's name | Deadlines kept as raw text (expired ones not dropped); Bluesky requests without an e-mail are never drafted; no alert; no topic watch list |
| 8 | Free tool plan | **Partial** | "Free tool / calculator" ideas (proven by competitor pages, or marked not yet proven); search volumes exist in keyword research | No keyword, monthly searches, outline, code draft or pages likely to link; shown only in the Link Builder report |
| 9 | Link to impressions | **Partial** | Each won link measured against the site's other pages ("likely helped" to "cannot tell") in "What your new links did" | Position only: no impressions, clicks not shown, no 28-day windows, "helped" not tied to impressions |
| 10 | Anchor mix | **Partial** | Anchors sorted into brand, address, generic, keyword, image; an Anchor texts panel | No page-title group, no per-keyword share, no settable limit; the one warning needs 10 linking sites (devaicon has 4) |
| 11 | Brand profiles | **Partial** | "Links you can add yourself" with G2, Capterra, Product Hunt, LinkedIn, Crunchbase and more; follow / nofollow known per site | No GitHub, Chrome Web Store, Medium, Hashnode, Substack, Linktree; no brand group or count; no tagline / description to copy; "I'm listed" does not trigger a check; no "Named" before / after |

## The rules section

| Rule | Verdict |
|---|---|
| Approval first | **Have**: nothing is sent, posted or published without a person's approval (round 1) |
| No paid or spam links, farms out of every list | **Have** (round 1 and 2) |
| Fix the Business profile first | **Check exists, gate missing**: the app already refuses to save a profile whose city, country and phone disagree (written for this exact case), but devaicon's stored profile predates the rule (city Sharjah, country Pakistan, UAE phone, checked on production today) and the Link Builder copies it without waiting |
| Dofollow / nofollow on every link, profile links called "brand" links | **Partial**: labels on some tables only; the group is called "Listings and profiles" |
| Measure every Friday run | **Partial**: there is no global Friday; each site runs weekly on its own day, and devaicon's day is already Friday. Referring sites, links won and "Named" are measured in separate places; impressions of linked pages nowhere; no one weekly record |

## Choices made for the build (the owner can change them)

- **Item 1 direction:** links go **from** the pages that have backlinks **to** the pages that sell, as the spec's "link strength must
  reach the pages that sell" says. In the content engine, "same rule" means the publish check's list "add a link to the new page from"
  prefers pages that have backlinks; it does not change any page text the engine writes.
- **Items 6 and 8 stay drafts:** the report page, its numbers, the tool's code and every pitch wait for approval; one report a month and
  one tool, with the method and sample sizes shown, to stay clear of Google's scaled-content policy.
- **Item 7:** a Bluesky request without an e-mail gets a draft the person copies into a reply by hand; nothing is posted.
- **Run day:** no global Friday is forced; each site keeps its own weekly day (devaicon's is Friday).
