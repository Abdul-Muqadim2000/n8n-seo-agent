# Live checks (paid, small) 2026-12-16

Run from a node:22 container with credentials passed by environment variable (never printed). Scripts were throwaway probes; the
production engine was not touched.

## 1. B3 competitor link watch: DataForSEO backlinks/backlinks/live with the combined filter (cost $0.02436)
Request exactly as `v5/code/_comp_links.js` watchBody builds it: target carmatec.com, one_per_domain, live, include_subdomains,
filters `[['first_seen','>','2026-11-16 00:00:00 +00:00'],'and',['backlink_spam_score','<',30]]`, order by domain_from_rank desc, limit 10.
Result: HTTP 200, task 20000 Ok, 112 matching linking sites, 10 returned, every first_seen after the date, every spam score under 30.
The live API accepts the combined filter (the sandbox could not prove it). Cost equals the package's estimate ($0.024 a request + rows).
Rows included g2.com, goodfirms.co, selectedfirms.co, topsoftwarecompanies.co (directories / lists, nofollow mostly) and two
social-bookmark sites with spam 20 and 25 (socialbookmarkssite.com, video-bookmark.com): the junk filter must keep those out of the
weekly alert lines (checked in review).

## 2. E1 competitor homepage fallback: plain GET vs the page reader (Jina, ~$0.003)
- clutch.co: plain 403 (bot wall); reader 200 with 3,040 characters of the real page: the fallback reads it.
- g2.com: plain 403; reader 200 but 255 characters with Jina's "may be requiring CAPTCHA" warning: `KIW.homeRead` strips the reader's
  header and warning lines and refuses the rest as "no readable text", so a bot wall is never read as the business's words. Correct.
- carmatec.com: plain 200 (967 KB), reader 200 (59 KB): both read.
