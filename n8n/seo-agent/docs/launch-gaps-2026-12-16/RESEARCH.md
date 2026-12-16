# Launch gaps 2026-12-16: research and fact check

Scope: fact-check `INPUT_gap_analysis.md` and `INPUT_backlinks_spec.md` against primary sources, and recommend the best-in-class approach
per item. Extends `/Users/abdul.muqadim/alaventra/GAPS.md` (benchmark of 2026-12-12, matrix of 12 vendors); nothing in that file is
repeated here. Every fact carries the URL it came from. Pages were read on 2026-12-16 through a fetch tool that summarises pages; where a
page did not load or did not say, this file says "not found". Vendor pages describe what the vendor claims, not tested results.

Note on our own code (read while checking item B): the app already has Microsoft 365 through Graph (`Mail.Send` + `Mail.Read`) and Gmail
send-only (`gmail.send`) in `app/server/src/services/mailOauth.ts` (built 2026-10-13, "L4"). Whether it is configured in production
(`MS_OAUTH_CLIENT_ID` etc.) is the survey's job, not this file's.

---

## A. Ahrefs (free tools, API, terms)

### Facts
- **Ahrefs Webmaster Tools is now "Ahrefs Free".** "Free website analytics, technical audit & SEO metrics for your verified websites";
  "You can use Ahrefs Free on an unlimited number of verified websites"; Site Explorer shows "up to 1000 backlinks at once"; Site Audit
  5,000 crawl credits per verified project per month. https://ahrefs.com/webmaster-tools
- **Export from Ahrefs Free: not confirmed on an Ahrefs page.** The Ahrefs Free page does not mention export
  (https://ahrefs.com/webmaster-tools). Ahrefs' help says every plan has a per-export row cap and a monthly export-row allowance
  (https://help.ahrefs.com/en/articles/2116997-why-can-t-i-export-my-ahrefs-data-out-to-csv,
  https://help.ahrefs.com/en/articles/4934988-how-can-we-export-an-ahrefs-report). An older third-party write-up gives 1,000 rows per
  report and 10,000 a month for the free tier (https://www.searchenginejournal.com/ahrefs-webmaster-tools/381755/): treat as dated.
- **Export column names: not found in Ahrefs documentation.** Oncrawl's integration guide mentions columns such as Domain Rating, URL
  Rating, Keywords, Traffic (https://www.oncrawl.com/data-driven-seo/integrate-ahrefs-backlinks-with-oncrawl/). The Looker Studio field
  list is the closest official schema (https://docs.ahrefs.com/docs/looker-studio/reference/site-explorer-fields). The importer must
  therefore read headers by name, tolerate variants, and be tested on a real export file.
- **Plans and prices today:** Starter $29, Lite $129, Standard $249, Advanced $449 a month, Enterprise on request; Lite, Standard and
  Advanced include "API and MCP access"; Enterprise adds "Uncapped API access" and "Custom API endpoints". https://ahrefs.com/pricing
- **API v3:** "Using API v3 ... is possible for Lite and higher subscription plans." Monthly API units: Lite 200,000, Standard 800,000,
  Advanced 2,000,000, Enterprise custom; rows per request Lite 100, Standard 250, Advanced 500; "The minimum cost for any request is 50
  units." "All new applications require a Lite or higher subscription for activation."
  https://help.ahrefs.com/en/articles/6559232-about-api-v3
- **Third-party apps go through Ahrefs Connect (OAuth on API v3).** Integrations are available to users on paid plans (Lite, Standard,
  Advanced, Enterprise); each call "uses API units from your subscription" (the end user's, not the developer's).
  https://docs.ahrefs.com/ahrefs-connect/docs/introduction.md ; "There is no subscription plan requirement for developers joining
  Ahrefs Connect"; the app must be a public product with a user base and must not "directly compete with Ahrefs or copy our
  functionality". https://docs.ahrefs.com/ahrefs-connect/docs/how-it-works.md . Apply with a product description, website and how the
  data is used. https://docs.ahrefs.com/ahrefs-connect/docs/how-to-apply.md . A third-party summary still says production activation needs
  Enterprise (https://developers.frontegg.com/agen-for-work/connectors/marketplace/ahrefs.md); the Ahrefs pages read here say Lite or
  higher. Conflicting: confirm in writing with Ahrefs.
- **Legacy API v2 and the old integrations programme were deprecated on 2025-11-01** (search summary of Ahrefs help; the Ahrefs page itself
  was not opened, so treat as secondary).
- **Ahrefs Connect terms:** no "scrape, mine, or bulk export Ahrefs Data"; no "resell, redistribute or provide Ahrefs Data to any party
  other than the End User"; no "substitute or competing features"; caching only "for as long as necessary for the End User's use", no
  "shadow databases of Ahrefs Data". https://docs.ahrefs.com/ahrefs-connect/docs/terms-of-service.md
- **Main Ahrefs terms:** licence "solely for the purposes of your internal business operations" (12.4); no commercial exploitation
  without consent (12.7a); no scraping (4.4i) or automated use except through the API (4.4j); no use "to develop a product or service which
  competes with us" (4.4l). https://ahrefs.com/legal/terms
- **Free public backlink checker:** the page states no numeric limit. https://ahrefs.com/backlink-checker

### Where the documents are right or wrong
- Right: "Ahrefs only shows links, it never creates them"; prices Lite $129 / Standard $249 / Advanced $449; Ahrefs Free is verified
  sites only, unlimited sites, 1,000 backlinks at once; "never scrape Ahrefs' public pages" (also a terms breach, 4.4i).
- Partly wrong: "Ahrefs help pages say new third-party apps may need Enterprise". The current Ahrefs pages say Lite or higher activates an
  app, and units are drawn from the connecting user's plan. Only a third-party page still says Enterprise.
- Unconfirmed: "Standard or higher is needed for Link Intersect and broken backlinks" (not checked on an Ahrefs page in this run).
- Unconfirmed: CSV export from Ahrefs Free. The spec is right to say "check first".
- Risk the spec misses: an "Ahrefs API key" field where the customer pastes their own key is direct API use under their plan; storing
  that data in our ledger and merging it into a product that has backlink features is exactly what the Connect terms restrict
  (no shadow databases, no competing features). The sanctioned route for a SaaS is Ahrefs Connect (OAuth), not pasted keys.

### Recommendation for us
1. Build "Import from Ahrefs" as a **CSV upload of the customer's own verified site**, using the existing link-import path
   (`seo_link_imports`), header-tolerant parsing, labelled source "Ahrefs", dedupe against the ledger. Test with a real export before
   promising columns in the UI.
2. Do **not** build a pasted "Ahrefs API key" field at launch. If customers ask for it, apply to Ahrefs Connect (OAuth, the customer's
   own units), get written confirmation of the plan needed for activation and of whether storing results in a link ledger is allowed.
3. Never scrape ahrefs.com or the free checker.
4. Keep DR as an optional label only where the customer brings it; our own value scores stay primary.

---

## B. Microsoft 365 and Gmail mailboxes

### Facts
- **SMTP AUTH Basic authentication timeline (Exchange Team, updated 2026-01-27):** unchanged to December 2026; at the **end of December
  2026 it is disabled by default for existing tenants** (admins can re-enable); unavailable by default for tenants created after December
  2026; the final removal date will be announced in the second half of 2027.
  https://techcommunity.microsoft.com/blog/Exchange/updated-exchange-online-smtp-auth-basic-authentication-deprecation-timeline/4489835
  (the older 2026-03-01 / 2026-04-30 dates in
  https://techcommunity.microsoft.com/blog/exchange/exchange-online-to-retire-basic-auth-for-client-submission-smtp/4114750 are superseded).
- **535 5.7.139** = "Authentication unsuccessful, SmtpClientAuthentication is disabled for the Tenant" (or for the mailbox), or basic
  authentication is disabled / blocked by security defaults; fixed only by an admin (`Set-TransportConfig` / `Set-CASMailbox`).
  https://learn.microsoft.com/en-us/answers/questions/512954/535-5-7-139-authentication-unsuccessful ,
  https://learn.microsoft.com/en-us/exchange/clients-and-mobile-in-exchange-online/authenticated-client-smtp-submission
- **SMTP AUTH must be enabled for OAuth SMTP too.** Microsoft "highly recommend[s] that you disable SMTP AUTH" and enable it per mailbox
  only where needed; with security defaults on, SMTP AUTH is already disabled. The setting is the protocol switch, independent of
  basic vs OAuth. https://learn.microsoft.com/en-us/exchange/clients-and-mobile-in-exchange-online/authenticated-client-smtp-submission
- **OAuth SMTP / IMAP:** scopes `https://outlook.office.com/SMTP.Send`, `https://outlook.office.com/IMAP.AccessAsUser.All`, SASL XOAUTH2;
  app-only (client credentials) needs tenant admin consent, an Exchange service principal (`New-ServicePrincipal`) and mailbox
  permissions set in PowerShell. https://learn.microsoft.com/en-us/exchange/client-developer/legacy-protocols/how-to-authenticate-an-imap-pop-smtp-application-by-using-oauth
- **Graph sendMail:** delegated `Mail.Send` (work/school and personal), JSON or base64 MIME, saved to Sent Items, returns 202.
  https://learn.microsoft.com/en-us/graph/api/user-sendmail?view=graph-rest-1.0 . Graph does not use the SMTP AUTH protocol, so it works
  in tenants where SMTP AUTH is off (inference from the two pages above).
- **Publisher verification:** for multitenant apps registered after 2020-11-08, where risk-based step-up consent is on, "users can't consent
  to most newly registered multitenant apps that aren't publisher verified" for permissions beyond sign-in; verification is free, needs a
  verified Microsoft AI Cloud Partner Program (Partner One) account and a custom publisher domain.
  https://learn.microsoft.com/en-us/entra/identity-platform/publisher-verification-overview
- **Gmail scopes:** `gmail.send` is **Sensitive**; `gmail.readonly`, `gmail.modify`, `gmail.metadata` and `https://mail.google.com/` are
  **Restricted**; "If you store restricted scope data on servers (or transmit), then you must go through a security assessment."
  https://developers.google.com/workspace/gmail/api/auth/scopes
- **Restricted scope assessment:** annual CASA assessment (AL1 or AL2 by risk), Letter of Validation, revalidated yearly.
  https://support.google.com/cloud/answer/13465431 . Unverified apps are capped at 100 new users; internal Workspace apps and personal-use
  apps are exempt. https://support.google.com/cloud/answer/7454865

### Where the documents are right or wrong
- Right: techand's error 535 5.7.139 means SMTP AUTH is disabled for the tenant; "Sign in with Microsoft" is the right customer experience.
- Wrong in an important detail: "OAuth so Microsoft 365 mailboxes connect without SMTP AUTH". **OAuth over SMTP (XOAUTH2) still needs SMTP
  AUTH enabled** on the mailbox, so it would fail on techand's tenant the same way. Only **Microsoft Graph** (Mail.Send + Mail.Read) avoids
  it. Our code already uses Graph for this path.
- Missing: the end of December 2026 change means many more customer tenants will start failing on app-password SMTP from now on, so the
  SMTP + app-password path should stop being the default for Microsoft 365.
- Missing: Gmail reply reading needs a Restricted scope (annual CASA). Today Gmail is send-only, so replies must be read some other way.

### Recommendation for us
1. Make **"Sign in with Microsoft" (Graph, delegated Mail.Send + Mail.Read + offline_access, multitenant app)** the default for any
   Microsoft 365 domain (detect by MX `*.mail.protection.outlook.com`). Do not build OAuth SMTP for Microsoft.
2. Owner steps before launch: register the multitenant Entra app, set the publisher domain to alaventra.com and complete **publisher
   verification** (free, needs a Partner One account). Without it, many tenants will show "unverified" or block user consent; ship an
   "ask your admin" link (admin consent URL) and a guide.
3. Keep SMTP + app password only as a fallback for other hosts; when a Microsoft host returns 5.7.139, show "your company turned off this
   sign-in method; use Sign in with Microsoft".
4. Gmail: keep `gmail.send` (Sensitive: needs Google's sensitive-scope verification, no CASA). For replies either ask for IMAP with an app
   password, or plan CASA for `gmail.readonly` later. Do not request a Restricted scope at launch.

---

## C. Disavow and "toxic links"

### Facts
- Google: disavow "only if" you have many spammy links and they caused, or will likely cause, a manual action; "In most cases, Google can
  assess which links to trust without additional guidance"; "an advanced feature and should only be used with caution"; not supported for
  Domain properties; file .txt, UTF-8 or 7-bit ASCII, max 100,000 lines and 2 MB, URLs up to 2,048 characters.
  https://support.google.com/webmasters/answer/2648487
- John Mueller (Google), 2025-04-08, Search Central NYC: "internally we don't have a notion of toxic backlinks"; "I would mostly use the
  disavow tool for situations where you've been actually buying links"; "not something that you need to do on a regular basis."
  https://www.searchenginejournal.com/google-says-disavow-tool-not-part-of-normal-site-maintenance/543861/
- Mueller, 2026-09-02 (Reddit): the tool "does have effects", "has its place & time"; revise the file to contain only what's needed,
  "which might be empty". https://seroundtable.com/google-disavow-tool-effects-42004.html
- Mueller, May 2024: the concept of toxic links is made up by SEO tools (Reddit, later edited).
  https://www.seroundtable.com/google-again-blasts-the-concept-of-toxic-links-37453.html
- Ahrefs' own test: blindly disavowing tool-flagged "toxic backlinks" is unlikely to help. https://ahrefs.com/blog/toxic-backlinks
- Semrush still ships an "Overall Toxicity Score" (45+ toxic markers, 0-100). https://www.semrush.com/kb/1090-backlink-audit-overview ,
  https://www.semrush.com/kb/965-toxic-markers-description . No evidence found that Semrush removed it.

### Where the documents are right or wrong
- Wrong: "Gap: no toxicity score ... Improve: toxicity score and disavow export" (gap doc section 11). Google says it has no notion of
  toxic links and disavow is for bought links / manual actions. A score would push customers to disavow for nothing, and a wrong disavow
  can hurt (Mueller 2026).
- Partly right: the backlinks spec item 6 ("spam rows kept out of the real link count, spam domains exportable as a disavow file") is the
  right shape if the export is gated.

### Recommendation for us
1. **No toxicity score.** Keep the existing spam / link-farm labels (they already keep junk out of counts and alerts) and say in the UI
   that Google ignores such links by itself.
2. **Disavow export only behind a gate:** offered when the customer says they have a manual action for unnatural links (Search Console
   Manual actions) or they bought links. Domain-level lines, the file limits above, a warning that it is for URL-prefix properties, and a
   "review every line" step. Never a one-click "disavow all spam".
3. Marketing copy: "We label spam links and keep them out of your numbers. You almost never need to disavow." That is the honest
   differentiator against Semrush's score.

---

## D. IndexNow and Google indexing

### Facts
- IndexNow participants (searchengines.json): Bing, Yandex, Seznam, Naver, Yep, Internet Archive, Amazonbot.
  https://www.indexnow.org/searchengines.json . Submissions are shared across all participants; max 10,000 URLs per request; each engine
  sets its own daily thresholds per site; "Do not resubmit unchanged URLs." https://www.indexnow.org/faq
- Google is not a participant (absent from both pages above).
- Bing: submit only URLs "changing (added, updated, or deleted)"; key file at the site root (or `keyLocation`); 200 OK, 400, 403 key
  invalid, 422 URL not on host, 429 "Too Many Requests (potential Spam)". https://www.bing.com/indexnow/getstarted
- Bing helps the Internet Archive push discovered URLs (2026-04-20).
  https://www.seroundtable.com/microsoft-indexnow-support-internet-archive-41180.html
- Google Indexing API: "can only be used to crawl pages with either `JobPosting` or `BroadcastEvent` embedded in a `VideoObject`"; abuse
  can revoke access. https://developers.google.com/search/apis/indexing-api/v3/quickstart
- Google uses `<lastmod>` "if it's consistently and verifiably accurate"; ignores priority and changefreq.
  https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap . The sitemap ping endpoint is gone
  (https://developers.google.com/search/blog/2023/06/sitemaps-lastmod-ping).

### Where the documents are right or wrong
- Right: "ping IndexNow automatically for every new or changed page" is best practice, with the rule "changed only".
- Right (implicitly): there is no API to make Google index a normal page; the documents do not claim one.
- Missing: IndexNow now also reaches Amazonbot and the Internet Archive, not only Bing; and it needs the key file on the customer's site
  (an existing site task).
- Gap doc section 7 "Beyond: apply internal links from indexed pages" is the right Google lever (discovery through links + accurate
  lastmod), since Google has no ping.

### Recommendation for us
1. Send IndexNow on publish, on a detected content change (content hash, not only a date), on 301 / 404 / 410; batch per host, at most once
   per URL per change, back off on 429; never resubmit unchanged URLs; never submit the whole sitemap repeatedly.
2. Make accurate sitemap `lastmod` part of the indexing to-dos (already a site task) and use internal links from indexed pages for Google.
3. Do not use the Google Indexing API for normal pages (policy breach; access can be revoked).

---

## E. AI crawler and log analytics

### Facts
- **Cloudflare AI Crawl Control** (formerly AI Audit): manage AI crawlers, analyse AI traffic, robots.txt compliance, Pay Per Crawl
  (private beta); "Available on all plans". https://developers.cloudflare.com/ai-crawl-control/
- The same analytics are queryable through the **GraphQL Analytics API** (`httpRequestsAdaptiveGroups`, filter by user agent or bot
  detection IDs; detection IDs need Bot Management; data kept at least 31 days on every plan; referrer filter paid plans only).
  https://developers.cloudflare.com/ai-crawl-control/reference/graphql-api
- **Cloudflare Logpush is now on all self-serve plans** (blog 2026-10-02): 25 GB a month included per export type, then $0.03/GB to
  Cloudflare destinations, $0.10/GB external. https://blog.cloudflare.com/one-observability-platform/ ,
  https://developers.cloudflare.com/logs/logpush/ . HTTP request logs became an account-scoped dataset on 2026-10-21.
  https://developers.cloudflare.com/changelog/post/2026-10-21-account-scoped-http-requests/
- **Vercel Drains:** Pro and Enterprise only (not Hobby), $0.50 per GB on Pro; log drains carry `proxy.userAgent`, `proxy.path`,
  `proxy.statusCode`, `proxy.clientIp`, source `static` for static files and `proxy.vercelCache`; sampling rules and OData filters such as
  `contains(log/userAgent, 'Googlebot')`. https://vercel.com/docs/drains , https://vercel.com/docs/drains/reference/logs
- **Netlify log drains:** Enterprise plans only (Netlify announcements; current reference page not found).
  https://www.netlify.com/blog/2021/09/08/announcing-netlify-log-drains-for-datadog/
- **Fastly** real-time log streaming to third-party endpoints (https://docs.fastly.com/en/guides/setting-up-remote-log-streaming); plan
  limits not found. **CloudFront** real-time logs go to Kinesis Data Streams (and on to HTTP through Firehose).
  https://aws.amazon.com/about-aws/whats-new/2020/08/cloudfront-realtimelogs
- **JS snippets do not see AI crawlers:** the Vercel / MERJ study found "none of the major AI crawlers currently render JavaScript" (GPTBot,
  OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot, Bytespider, Meta-ExternalAgent); Gemini (Googlebot) and AppleBot do render.
  https://vercel.com/blog/the-rise-of-the-ai-crawler (December 2024; no later replication found). A tag that runs in the browser therefore
  misses almost all AI crawler hits; it can still measure AI *referral* visits by humans.
- **Leaders:** Profound Agent Analytics uses server logs "rather than JavaScript trackers", connectors for Cloudflare, Vercel, Akamai,
  Fastly, Netlify, WordPress, Shopify, AWS, Google Cloud, Adobe, spoof detection. https://www.tryprofound.com/features/agent-analytics .
  Scrunch: Akamai, CloudFront, Cloudflare (a Worker on the free Workers tier, about 100,000 requests a day, or Logpush), Fastly, Vercel (Pro
  or higher), WordPress. https://helpcenter.scrunchai.com/en/articles/12845473-supported-cdn-integrations-for-agent-traffic ,
  https://intercom.help/scrunchai/en/articles/12274783-connecting-your-website-to-agent-traffic-using-cloudflare-workers .
  Botify LogAnalyzer: daily CDN log upload, 18 months kept. https://www.botify.com/platform/botify-analytics/loganalyzer .
  **Microsoft Clarity** (free) added bot activity through CDN connections (Fastly, CloudFront, Cloudflare incl. free / pro / business,
  Azure Front Door, Akamai), 2026-05-26. https://clarity.microsoft.com/blog/updates-to-bot-activity-in-clarity/

### Where the documents are right or wrong
- Right: one-click Cloudflare and Vercel connections are the leaders' pattern.
- Wrong: "a simple tracking snippet" for crawlers. A JavaScript tag cannot see GPTBot, ClaudeBot or PerplexityBot. A snippet is only useful
  as a server-side snippet (WordPress plugin / PHP / Next.js middleware that posts the request line) or for human AI-referral visits.
- Right and valuable: "show which AI crawlers fetch a page next to whether AI answers cite it" (we have both data sets).

### Recommendation for us
1. **Cloudflare first, no customer upload:** customer gives a scoped API token (Analytics Read on the zone); we query the GraphQL API daily
   for AI user agents (works on the Free plan, 31 days kept). Optional Logpush to our HTTPS endpoint for exact lines.
2. **Vercel:** create the drain through Vercel's integration / REST API with an OData filter on AI user agents and sampling, so the
   customer's $0.50/GB bill stays tiny; say that it needs Vercel Pro.
3. **Server-side snippets** for WordPress (plugin) and Next.js / Node middleware, posting only bot-matching requests. No browser JS for
   crawlers.
4. Verify bots by reverse DNS or the vendors' published IP ranges before counting them (spoofing is common; leaders all do it).
5. Netlify: Enterprise only, so offer the upload path. Clarity is a free competitor for basic bot counts: our edge is joining crawls with
   citations and pages.

---

## F. Competitor "moved" alerts and Reddit / community monitoring

### Facts
- **Ahrefs Alerts:** new and lost backlinks for any domain or URL (watch competitors' top pages), New Keywords (a domain starts ranking
  for new keywords), Mentions (new content matching a query); plus Rank Tracker and Site Audit alerts.
  https://ahrefs.com/academy/how-to-use-ahrefs/alerts/backlinks , https://ahrefs.com/academy/how-to-use-ahrefs/alerts/new-keywords ,
  https://help.ahrefs.com/en/articles/2349079-how-to-set-up-new-mentions-in-ahrefs-alerts
- **Semrush EyeOn:** weekly updates on competitors' Google ads, blog posts, social profiles and new pages, up to 20 domains per list,
  free for all Semrush customers. https://www.semrush.com/kb/1206-traffic-and-market-competitor-monitoring (a notice says read-only until a
  July migration; current status not confirmed).
- **Similarweb / SE Ranking:** alert features not confirmed on pages found in this run.
- **Reddit Data API:** since 2025-11-11 every new client needs Reddit's approval (Responsible Builder Policy); commercial use runs through a
  negotiated contract; Reddit publishes no commercial rate card (the "$0.24 per 1,000 calls" figure is from 2023 reporting).
  https://www.cpomagazine.com/digital/reddits-2026-api-changes-what-enterprise-data-and-privacy-teams-need-to-know/ ,
  https://techcrunch.com/2024/05/09/reddit-locks-down-its-public-data-in-new-content-policy-says-use-now-requires-a-contract .
  Reports that new public API requests stopped on 2026-10-31 come from secondary sources only (CPO Magazine): unverified.
- **Alternatives:** DataForSEO's Reddit endpoint returns Reddit posts that shared a given URL (subreddit, author, title, members), not a
  search. https://docs.dataforseo.com/v3/business_data-social_media-reddit-live . Google SERP results restricted to reddit.com through
  the SERP API we already pay for (inference: a normal organic query with `site:reddit.com`; docs
  https://docs.dataforseo.com/v3/serp/google/organic/overview/). F5Bot-style free alerts exist for Reddit / HN (not opened in this run).
- **Why it matters:** Reddit is consistently among the most cited domains in AI answers, mostly on Google surfaces and Perplexity, much less
  in ChatGPT and Claude: Ahrefs AI Mode study, reddit.com 17.9% of citations (https://ahrefs.com/blog/ja/most-cited-domains-ai-mode/);
  Semrush 325,000 prompts, Reddit top cited domain across ChatGPT Search, AI Mode, Perplexity
  (https://www.emarketer.com/chart/c/368764/reddit-top-cited-domain-across-chatgpt-search-google-ai-mode-perplexity-368764); Marketing
  Week: Claude cited Reddit zero times, ChatGPT rarely (https://marketingweek.com/reddit-ai-search-complicated). Figures are not comparable
  across studies.

### Where the documents are right or wrong
- Right: a weekly "competitor moved" alert is table stakes (Ahrefs, Semrush both have one). The three triggers in the gap doc (new page,
  new link, new AI citation) match Ahrefs' backlinks + new-keywords alerts and Semrush's new pages, and the AI-citation trigger is ahead
  of both.
- Right: Reddit / community monitoring matters for AI answers, especially on Google AI surfaces and Perplexity.
- Risk not mentioned: building on the Reddit Data API needs Reddit's approval and a commercial contract.

### Recommendation for us
1. Weekly competitor digest per site (up to 5 competitors): new pages (sitemap diff, free), new referring domains (DataForSEO
   backlinks new/lost, already paid in the monitor), new top-20 keywords (ranked keywords diff), new AI citations (our own panel). Each
   item with one suggested response (pitch the same site, write the missing page, add to AI targets). Alert only on changes above a floor.
2. Community: do **not** build on the Reddit API at launch. Use the SERP API with reddit.com / quora.com restriction for the site's AI
   questions and target keywords, weekly, and list threads that rank or that AI cites (we already store cited URLs). Approval-first
   suggestions to answer as the brand, disclosed; never automated posting.

---

## G. Link building practice in 2026 vs the spec

### Facts
- **Google link spam policy** lists: "Buying or selling links for ranking purposes"; "Excessive link exchanges ... or partner pages
  exclusively for the sake of cross-linking"; "Using automated programs or services to create links to your site"; "links with optimized
  anchor text in articles, guest posts, or press releases distributed on other sites"; "Low-quality directory or bookmark site links";
  "Widely distributed links in the footers or templates of various sites"; "Forum comments with optimized links". Paid links are fine if
  "qualified with a rel="nofollow" or rel="sponsored"". Site reputation abuse: third-party content "published on a host site mainly because
  of that host's already-established ranking signals." https://developers.google.com/search/docs/essentials/spam-policies
- **Paid placements:** mark them `sponsored` ("advertisements or paid placements").
  https://developers.google.com/search/docs/crawling-indexing/qualify-outbound-links
- **Guest posts:** Google's stated position (Mueller) is that guest-post links should be nofollow, paid or not.
  https://www.seroundtable.com/google-guests-posts-nofollow-links-29605.html ,
  https://www.seroundtable.com/guest-post-links-nofollow-google-34472.html . No 2025-2026 Google update found.
- **Lists and AI citations:** Ahrefs, 26,283 source URLs from 750 prompts: "best X" lists were 43.8% of page types ChatGPT cited
  (https://ahrefs.com/blog/best-lists-research/). Seer: listicles 16.6% of ~2M ChatGPT citations, but listicle citations fell 30% from
  Dec 2025 to Jan 2026, generic "best of" pages first
  (https://www.seerinteractive.com/insights/the-listicle-window-is-closing-in-ai-search-30-decline-mom). SE Ranking: for "best X" questions
  listicles are 59.1% of ChatGPT sources, 33.5% of AI Mode's (https://visible.seranking.com/blog/content-formats-in-ai-search/). Peec:
  self-promotional lists only about 3.6% of ChatGPT citations, about 10% in AI Mode and Perplexity
  (https://docs.peec.ai/research/self-promotional-listicles.md).
- **Review platforms in AI answers:** G2 and its brands (Capterra, Software Advice, GetApp, acquired Jan 2026) hold most review-site
  citations for software in ChatGPT (figures mostly from G2 and vendors).
  https://learn.g2.com/tech-signals-does-g2-get-ranked-in-ai-llm-search ,
  https://www.digitalauthority.me/?p=89585 . No source found on Clutch's share.
- **Contact finders (prices read 2026-12-16):** Hunter Free 50 credits, Starter $49 (2,000), Growth $149 (10,000), Scale $299 (25,000) a
  month (https://hunter.io/pricing); Snov Starter $49 (1,500), Pro S $119 (5,000), API on paid plans (https://snov.io/pricing); Apollo
  publishes no plan prices on its page, API "available on Custom plans" (https://www.apollo.io/pricing).
- **B2B e-mail law (UK, ICO):** corporate subscribers (companies, LLPs) can get marketing e-mail without consent under PECR; **sole traders
  and some partnerships are individuals** and need consent or soft opt-in; UK GDPR still applies where the address names a person; keep a
  do-not-email list. https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/business-to-business-marketing/
- **Outreach tools:** Respona now sells done-for-you placements, paid per placement, "You control anchors" (no mention of
  `rel="sponsored"`). https://respona.com/ . Pitchbox advertises an "AI Reply Agent" that will "negotiate and build links on autopilot".
  https://pitchbox.com/ . BuzzStream: AI list building (ListIQ) and contact discovery; no AI reply drafting on its home page.
  https://www.buzzstream.com/

### Where the documents are right or wrong
- Right: approval first, no paid links, no exchanges, no mass directories, label follow / nofollow on every link, re-check won links
  weekly (spec "Rules").
- Right: unlinked mentions, lost-link reclaim (ask back or 301) and broken-link replacement are the safest, highest-yield tactics; the
  spec's recheck rule (real 404 / 410 or dead domain, follow redirects, skip 5xx, recheck before sending) is correct practice.
- Risky: spec item 1(c) "Articles on our topic that do not link to us, with one suggested sentence and our link" is **link insertion**.
  Asking an editor to add a useful resource is fine; offering anything in return (money, a link back, a free service) makes it a paid link
  under the policy above. The pitch template must never offer value for the link.
- Wrong in framing: spec item 4 "Guest article agent" measures success as "a won link". Google says guest-post links should be nofollow
  and lists keyword-anchored guest posts as spam. The value of guest articles is reach, brand mentions and AI citations, not PageRank.
- Partly wrong: "Free links Google accepts: profiles and directories (Clutch, G2, Capterra, Crunchbase, LinkedIn, GitHub)". Most of these
  links are nofollow; their value is the profile itself being cited by AI and used by buyers. The spec's own "Label dofollow or nofollow"
  rule fixes the reporting, but the copy should not promise ranking links.
- Right with evidence: "best X in the UAE" list inclusion (spec item 3) is the strongest AI lever measured (Ahrefs 43.8%), with the caveat
  that generic lists are losing share (Seer) and self-promotional lists count little in ChatGPT (Peec).
- Missing: sole traders and EU recipients need consent, and the AI reply feature should draft, never negotiate (Pitchbox's "negotiate
  links on autopilot" is exactly the paid-link path).

### Recommendation for us
1. Build quick wins in this order: unlinked mentions, lost links (reclaim or 301), broken links with the double recheck, then resource /
   list inclusion. Templates never offer payment, a link back or a service.
2. Guest articles: keep as an approval-first option, but the brief asks for a branded or plain URL anchor, accepts nofollow, and the
   report counts "published + mentions + AI citations", not "link won".
3. Lists: prioritise "best X" lists that AI already cites for the customer's questions (we store cited URLs) and review profiles on the
   platforms that AI cites for that category (G2 group for software). Curate directories per country / category, max ~20, with the
   follow / nofollow label and "why it matters" (buyers + AI), never bulk submission.
4. Contacts: keep "contacts on the prospect's own domain" first (free); add Hunter as an optional connector with the customer's own key
   (API on its plans) rather than reselling credits. Store the lawful basis per contact; block sole traders and consent countries by
   default (the consent gate exists).
5. AI reply drafting: draft only, in the inbox, human sends. No auto-negotiation.

---

## H. Auto-fix / apply

### Facts
- **Ahrefs Patches:** JavaScript snippet, or a **Cloudflare Worker** that applies patches server-side; titles, meta descriptions,
  canonicals, redirects, noindex / nofollow, alt text, internal links; review AI drafts first; "Publish, unpublish, or roll back any patch";
  part of a paid add-on. https://ahrefs.com/patches
- **Search Atlas OTTO:** pixel in the header or Cloudflare DNS / Worker install; CMS connectors (WordPress, Shopify, Webflow); titles,
  descriptions, schema, canonicals, internal links, redirects, broken links, alt text, OG / Twitter tags; autopilot or approval mode;
  "Review, approve, or roll back changes anytime"; "every optimization stays live even after cancellation".
  https://searchatlas.com/otto-seo/
- **Google on JavaScript changes:** titles and descriptions set by JS are supported; a JS canonical is possible but "we don't recommend"
  it and it must not change the canonical to something else; JSON-LD by JS is supported; injected links must be real `<a href>`;
  "When Google encounters the `noindex` tag, it may skip rendering and JavaScript execution", so removing noindex by JS is unreliable;
  rendering can be delayed. https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics
- **AI crawlers do not run JavaScript** (section E, https://vercel.com/blog/the-rise-of-the-ai-crawler). A fix applied by a browser
  snippet is invisible to GPTBot, ClaudeBot and PerplexityBot.

### Where the documents are right or wrong
- Right: an "Apply" button wherever a fix exists, delivered as a CMS draft, a pull request or a redirect file, then re-checked with
  before / after proof. This is safer than a pixel and matches what the leaders added (CMS connectors, edge workers).
- Missing: a JavaScript-snippet approach (the OTTO / Patches pixel) would not reach AI crawlers, conflicts with our AEO / GEO promise, and
  puts our script on customer sites (security review). Edge worker or CMS / Git writes change the HTML everyone receives.

### Recommendation for us
1. Ship "Apply" in three forms: (a) CMS draft through the existing WordPress / Webflow / Contentful connectors (never auto-publish), (b) a
   GitHub pull request (GitHub App with contents + pull_requests write on chosen repos) carrying the fix-pack files (redirects, robots.txt,
   llms.txt only if asked, JSON-LD), (c) a download.
2. Every applied fix stores the before value, the change, who approved it and a one-click revert (a revert PR or a CMS revision), and the
   next crawl confirms it ("fixed / still broken"), as Patches and OTTO advertise.
3. No browser pixel at launch. A Cloudflare Worker option is the roadmap item (GAPS G-4), with a security review.
4. Never let a fix change canonicals or noindex without explicit approval per URL.

---

## I. Content refresh loops

### Facts
- New pages are slow: of 1M URLs first seen in September 2023, 1.74% reached the top 10 within a year (6.11% for non-empty English pages);
  of pages that did, 40.82% got there within a month. https://ahrefs.com/blog/how-long-does-it-take-to-rank/
- Google warns against "changing the date of pages to make them seem fresh when the content has not substantially changed".
  https://developers.google.com/search/docs/fundamentals/creating-helpful-content
- Decay detection in tools is Search Console based: SEOTesting Content Decay Report (https://seotesting.com/blog/content-decay-tools/),
  Wellows (impressions drop + predicted score, https://wellows.com/tools/content-decay/), Search Atlas page pruning
  (https://searchatlas.com/blog/content-decay/); Ahrefs suggests checking for intent shifts in SERP Overview (lots of lost / new rankings,
  low SERP similarity) (https://ahrefs.com/blog/content-decay/). One guide uses a 20%+ drop over a 90-day baseline
  (https://discoveredlabs.com/blog/claude-code-content-refresh-decay.md). No leader page found that fixes "4 to 8 weeks" as a rule.

### Where the documents are right or wrong
- Right: a visible refresh queue fed by Search Console queries per page; a closed loop write, publish, link, track, refresh, report.
- Too early as stated: "after 4 to 8 weeks, refresh stalled pages". Ahrefs' data says most pages that reach the top 10 do so within a
  month, but most pages never do in a year; refreshing a new page at 4 weeks often means rewriting before Google has settled it. Use two
  separate rules: "stalled new page" and "decaying old page".

### Recommendation for us
1. **New page (stalled):** from week 4 check indexing first (not indexed = an indexing task, not a rewrite); from week 8, if indexed with
   impressions but average position worse than 20 for its main search, suggest additions built from the page's own Search Console queries
   (queries it gets impressions for but does not answer), plus internal links. Rewrite only after 12 weeks with no progress.
2. **Older page (decay):** compare 28 days against the same 28 days a year ago and the previous 90 days (seasonality aware, we already
   have a Poisson test); trigger on a significant click / impression drop or on lost queries; check the SERP for an intent change before
   rewriting.
3. Refresh only with substantial changes; update the visible "Updated" date and sitemap `lastmod` only then (Google's warning), then send
   IndexNow.
4. One page per search: refresh the existing page, never a new one (existing rule).

---

## J. Client-ready reports

### Facts
- AgencyAnalytics: automated scheduled reports, white label, goals ("Set, track, and report on marketing goals"), custom comments to
  "tell the story behind the metrics", client portals, AI reporting tools. https://agencyanalytics.com/features/seo-reports
- Semrush My Reports: scheduled e-mail reports, PDF export, white label on Pro, "AI Summary" (Short, Detailed, Bullet List) with auto
  updates. https://www.semrush.com/kb/34-my-reports , https://www.semrush.com/features/reports/
- Whatagraph: not opened in this run.

### Where the documents are right or wrong
- Right: one shareable monthly page per site, and a "what we did and what it won" framing. The leaders' pattern is goals + narrative
  comments + an AI summary on a schedule.

### Recommendation for us
1. One monthly report per site, on a schedule, through the existing delivery path (e-mail, share link, agency portal, white label):
   (1) a three-line summary written from the numbers; (2) **what we did** (pages written / refreshed / published, fixes applied, links
   pitched and won, AI targets worked); (3) **what it won** (clicks, impressions, keywords into the top 10 / top 3, referring domains,
   AI "Named" count with its range), each tied to the action where our impact rules allow, otherwise said plainly ("too early to tell");
   (4) next month's plan; (5) credits used.
2. Use Search Console's new AI clicks / impression share (section L) as soon as the data can be read.
3. Same honesty rules as the product: ranges, no deltas across changed panels, "likely helped" never "caused".

---

## K. Credits, top-ups and budgets

### Facts
- Stripe: save a card for later with `setup_future_usage` (Checkout or PaymentIntent); charge later with `off_session=true`; if the bank
  asks for authentication the charge fails with `authentication_required` and the customer must confirm the declined PaymentIntent.
  https://docs.stripe.com/payments/save-and-reuse
- Stripe billing credits (credit grants) in basic usage-based billing are burned down only when the invoice is created; real-time burn-down
  is in Metronome, which Stripe now calls its primary usage-based billing platform; a credit grant can be funded by a one-off invoice and
  granted on `invoice.paid`. https://docs.stripe.com/billing/subscriptions/usage-based/use-cases/credits-based-pricing-model
- The common auto top-up pattern (threshold, top-up amount, saved card) as shipped by other products: e.g. Metronome prepaid balance
  thresholds (https://docs.metronome.com/guides/customers-billing/optimize-customer-experience/prepaid-balance-thresholds.md), Playcode
  (https://playcode.io/help/auto-recharge).

### Where the documents are right or wrong
- Right: auto top-up, a budget per automation and a forecast before a run fails are the standard pattern. GAPS.md G-1 (self-serve
  Checkout) is the prerequisite: there is no saved card to top up without it.
- "Free refresh for core data" is a pricing decision for the owner, not a fact to check.

### Recommendation for us
1. Keep our own credit ledger as the source of truth (it already burns in real time); use Stripe only for payment: Checkout with
   `setup_future_usage=off_session` on the first purchase.
2. Auto top-up settings per company: off by default, threshold, pack, monthly cap; charge off-session; on `authentication_required` or a
   decline, e-mail a payment link and pause only non-essential automations. Grant once per PaymentIntent id (idempotent, the refKey pattern
   in GAPS.md).
3. Budget per automation (writing, AI visibility, backlinks, link building) as a monthly credit cap shown on the pipeline; the scheduler
   skips work over the cap and says so.
4. Forecast: next 14 days of scheduled runs x their measured cost vs balance; warn at 7 days and 2 days before the first run that would
   fail (the gap doc's "fix before launch" item).

---

## L. Other launch items with evidence

1. **Search Console now reports AI features.** Generative AI performance reports (impressions for AI Overviews, AI Mode and Discover AI
   features, pages, countries, devices, dates; data from 2026-05-18; global since 2026-08-31)
   https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports ; clicks, CTR, query groups and an "AI impression share"
   range added 2026-12-01 https://seroundtable.com/google-search-console-generative-ai-data-42650.html . Reported as not in the Search
   Analytics API or BigQuery export (https://www.searchenginejournal.com/google-search-console-ai-overviews-ai-mode-clicks/599500/).
   **For us:** show it (owner upload or a guided "copy these numbers" step until an API exists); it is Google's first-party AI number and
   customers will compare ours to it.
2. **Search generative AI opt-out control** in Search Console (Settings > Search generative AI), global since 2026-08-31, "will not be used
   as a ranking signal" outside the AI features. https://blog.google/products-and-platforms/products/search/new-controls-website-owners/ ,
   https://support.google.com/webmasters/answer/16908024 . **For us:** read nothing from it via API (none found), but add it to the site
   check list: a customer who switched it off cannot appear in AI Overviews / AI Mode, and our AI plan must say so.
3. **Bing Webmaster Tools AI Performance** (public preview 2026-02-10): citations in Copilot, Bing AI summaries and partners, grounding
   queries, cited pages; June 2026 added intents, topics, citation share and compare.
   https://blogs.bing.com/webmaster/February-2026/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview ,
   https://blogs.bing.com/search/June-2026/New-AI-Visibility-Insights-in-Bing-Webmaster-Tools-Intents-Topics-Citation-Share-Compare .
   **For us:** we already hold a Bing Webmaster key per site; check whether the API exposes it and, if so, pull it into AI visibility as
   first-party citation data (this also answers GAPS.md's open Copilot question).
4. **llms.txt:** Google says no AI system uses it and Google Search does not need it
   (https://www.seroundtable.com/google-llms-txt-39607.html , https://www.seroundtable.com/google-does-not-endorse-llms-txt-40789.html).
   **For us:** keep it optional in the fix pack, never scored, never sold as a ranking lever.
5. **Schema and AI citations:** Ahrefs' controlled test (1,885 pages that added JSON-LD vs 4,000 controls) found no citation lift on any
   platform. https://ahrefs.com/blog/schema-ai-citations/ . **For us:** keep schema for Google rich results and entity clarity; do not
   claim it raises AI citations.
6. **ChatGPT ads:** self-serve Ads Manager beta since May 2026 (https://www.axios.com/2026/05/05/openai-self-serve-ad-platform); over 40
   countries and product feeds by 2026-08-31 (https://openai.com/index/new-ways-to-buy-chatgpt-ads). **For us:** paid AI ads stay out of
   scope (GAPS.md G-10), but AI visibility reports should not count sponsored placements as organic mentions.
7. **Reddit and review platforms** dominate many AI answers (sections F and G): the "AI citation seeding" plan should list them as
   source types with their own playbooks (answer as the brand, disclosed; claim and complete review profiles).

---

## Summary: claims in the documents that are wrong or need changing

1. "Sign in with Microsoft (OAuth) so mailboxes connect without SMTP AUTH": only true through Microsoft Graph. OAuth over SMTP still needs
   SMTP AUTH enabled and fails with the same 5.7.139. (B)
2. "Toxicity score + disavow export" as a gap: Google has no notion of toxic links; disavow is for bought links and manual actions. (C)
3. "A simple tracking snippet" for AI crawlers: browser JS does not see GPTBot / ClaudeBot / PerplexityBot. (E)
4. "Ahrefs help pages say new third-party apps may need Enterprise": current Ahrefs pages say Lite or higher, units from the user's plan;
   only a third-party page says Enterprise. (A)
5. "Optional Ahrefs API key field to pull weekly": conflicts with Ahrefs Connect terms (no shadow databases, no competing features); the
   sanctioned route is Ahrefs Connect OAuth. (A)
6. Guest article success measured as "a won link": Google says guest-post links should be nofollow. (G)
7. "Articles that do not link to us, with one suggested sentence": acceptable only with nothing offered in return; otherwise a paid link. (G)
8. "Free links Google accepts: profiles and directories (Clutch, G2, ...)": mostly nofollow; valuable for buyers and AI citations, not
   PageRank. (G)
9. "Refresh stalled pages after 4 to 8 weeks": too early as a rewrite rule for new pages; separate stalled-new from decaying-old. (I)
