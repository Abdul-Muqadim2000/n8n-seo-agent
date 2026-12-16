// The release history, in product language (newest first). /changelog and the About page render it by version only: no date is shown
// anywhere on the site. `date` is the real date of the newest change in the release, kept for ordering and internal use; never backdate
// it. Add a release (or extend the newest one) with every shipped change: real capabilities only, in customer words.

export interface ChangelogEntry {
  /** ISO date of the newest change in the release (internal: ordering only, never rendered) */
  date: string;
  /** semantic version shown to readers, e.g. "4.2" */
  version?: string;
  title: string;
  summary: string;
  highlights: string[];
  /** feature slugs this release touched (links to /platform/<slug>) */
  features: string[];
  /** extra categories for releases that are not about one capability (e.g. "Security", "Billing"); shown and filtered like features */
  labels?: string[];
  /** a milestone release: rendered as a featured block on /changelog and listed in the milestones strip */
  major?: boolean;
  /** one line under a major release's title */
  tagline?: string;
  /** a major release's highlights under 2-4 short sub-headings (its `highlights` are these items, in order) */
  sections?: ChangelogSection[];
}

export interface ChangelogSection {
  heading: string;
  items: string[];
}

/** a major release lists its highlights once, in sections; the flat list (About page, plain readers) is derived from them */
function grouped(sections: ChangelogSection[]): Pick<ChangelogEntry, 'sections' | 'highlights'> {
  return { sections, highlights: sections.flatMap((s) => s.items) };
}

export const changelog: ChangelogEntry[] = [
  {
    date: '2026-12-16',
    version: '4.30',
    title: 'Rank protection: a fall is confirmed, explained and yours to decide',
    summary:
      'Every search that ranked shows how it holds. When one falls, you get one card with how we know and your choices, and nothing on that page is rewritten until you choose, unless you switched on Look after for its ladder. Our team switches it on per website.',
    highlights: [
      'Each search that ranked shows how it holds on its keyword ladder and on Rankings: New page, Climbing, Holding, Top 3, Unsettled, Slipping or No longer found, with How we know beside it (Google\'s own position and impressions for your market, where it ranked before, our latest check).',
      'A fall is called only when two of our checks on different days agree, or when Google\'s own figures show it; a search Google shows too rarely to confirm is said to be so.',
      'When a search that ranked falls, you get one card in Needs you with your choices: leave it, refresh the page (priced in credits before you confirm, with a copy of the page kept first), plan it again, stop working on it, or be reminded in 2 weeks or on a date. A ladder whose main keyword fell writes nothing until you choose.',
      'When the page has a problem Google can see, or another page of yours shows for the search, the card says so and offers the fix first instead of a rewrite.',
      'Look after this ladder, off until an owner or admin switches it on: when the main keyword falls and other pages moved above yours, we may plan a refresh of its page, at most as often a month as you set. A planned refresh shows 2 days before it starts, on the ladder, on Rankings and in Coming up on the Pipeline, and can be skipped; it is never planned during a Google update, while the page settles, or over changes you made on the page yourself, and it pauses after two refreshes that did not bring the page back. Switching it off cancels a planned refresh at once. On a main keyword Google shows too rarely in your market, the ladder says Look after does not act by itself and a fall always comes to you as a choice.',
      'A refresh rewrites the whole page, keeping every true fact on it, and the card says so before you choose.',
      'The guide answers "I searched and my page is #1": why your own search differs from what your buyers see, and where Google\'s own figures for your market are shown.',
      'Before any refresh we keep a copy of the page as it was, and you can download it from the search\'s card.',
      'Rank protection ships switched off and is switched on per website by our team.',
    ],
    features: ['keyword-ladders', 'site-tracking'],
  },
  {
    date: '2026-12-15',
    version: '4.29',
    title: 'A drop is a drop only when a second check confirms it',
    summary:
      'A single weekly reading no longer shows as a drop: we wait for a second reading. A fall counts once two checks in a row find your page lower.',
    highlights: [
      'A single weekly reading no longer shows as a drop: we wait for a second reading. A search that was not found once reads "Not found in this week\'s check (one reading)".',
      'A fall counts as a drop when two checks on different days both find the page clearly lower than where it held in earlier checks (one lucky or unlucky check is never the measure): the line depends on where the page stood, so a top 3 page is watched more closely than a page on page two.',
      'When Google\'s own Search Console figures still show the page holding its place, a lower check is not counted as a drop.',
      'When the whole results page changed between two checks, the fall is not counted as a drop of your page.',
      'Rankings, recommendations, the keyword ladder card and its timeline, and the "Ranking moved" notification all use this one rule. Gains are shown as before.',
      'Won ladders are checked every 4 weeks, and a won ladder whose main keyword is out of the top 3 in the last two checks says so.',
    ],
    features: ['keyword-ladders', 'site-tracking', 'integrations'],
  },
  {
    date: '2026-12-11',
    version: '4.28',
    title: 'Lost links you can win back, what each link did, and a monthly data report',
    summary:
      'Every lost link says why and offers one action, each new link shows what happened to its page in Google, and a monthly report from your own data gives writers a number to quote.',
    highlights: [
      'Lost links: each one says why (page removed, link taken out, their page moved, site down) and offers one action: ask for it back, ask where it moved, add the redirect, or dismiss. Lost links are checked again on every weekly run.',
      'When your own page behind a link is gone, the 301 redirect to add is in one Redirects to add list, together with old addresses of yours that other sites still use.',
      'A pitch about a dead link on their page is written only when one of your pages covers the same subject, and it names both the dead link and your page.',
      'What your new links did: impressions, clicks and position of the page for 28 days before and after the link. A link is marked as likely helped only when impressions rose and nothing else changed on that page.',
      'Anchor mix: the words other sites use to link to you, grouped into your brand, your address, page titles, generic words and exact keywords, with a warning when one keyword passes the share you set.',
      'Every link shows dofollow or nofollow, and a weekly scorecard follows linking sites, impressions of your linked pages, links won and how often AI answers name you.',
      'Monthly data report: a draft page, five charts and a press summary from your own search and AI answer data, with the method and the sample sizes. Nothing is published until you approve it, and pitches that quote one number wait for you in Link building.',
      'Free tool plan: one tool idea from what your buyers search, with the monthly searches, an outline, a code draft with the figures left for you to fill in, and the sites likely to link to it.',
      'A pitch you ask for with Make a pitch, and every pitch about a lost link, a mention, links to competitors, a data report or a free tool, waits for your Approve, also in automatic mode. A website can ask for up to 10 pitches a day, one at a time.',
      'Redirects to add follows the same plan as your Pipeline steps: it never asks for a redirect that would send visitors in a circle, or for one your website already has.',
    ],
    features: ['link-building', 'backlinks'],
  },
  {
    date: '2026-12-11',
    version: '4.27',
    title: 'Brand links and journalist requests with deadlines',
    summary:
      'Your profiles on platforms people and AI assistants read are now their own group, Brand links, and journalist requests on your topics show their deadline with a countdown.',
    highlights: [
      'Brand links: GitHub, Medium, Hashnode, Substack, Linktree, G2, Capterra, Product Hunt, Crunchbase and LinkedIn in one group with its own count. A browser extension store is shown only when you have an extension.',
      'Each profile is marked dofollow or nofollow. Brand links help trust and AI answers, not your rankings.',
      'Your tagline (up to 80 characters), description (up to 300) and bio are ready to copy, so every profile uses the same words. Add the first two in the business profile.',
      'Press I\'m listed and give the profile address: we read it every week and mark it linked once it links to your website. The share of AI answers that name you is noted before the profile and four weeks after it linked.',
      'Journalist requests on your topics show the deadline as a date and a countdown, past deadlines are dropped, and a new request raises an alert. Choose the topics in the Link building settings.',
      'A request on Bluesky with no e-mail gets a short reply drafted in your name. You copy it and post it yourself; nothing is posted for you.',
      'While your business profile disagrees with itself, your profile texts, listings that show your address and pitches that quote your address or phone wait, with the one step to fix it. Other pitches go on as usual.',
    ],
    features: ['link-building'],
  },
  {
    date: '2026-12-11',
    version: '4.26',
    title: 'Pass the value of your links to the pages that sell',
    summary:
      'The Backlinks page shows the pages other websites link to, and suggests links from them to your service pages, each with the link text and a sentence to add.',
    highlights: [
      'Pages your links land on: your pages ranked by the real websites that link to them, counting only live links we found on their pages, without link farms. Your home page counts too, as a page to link from.',
      'For the top pages, 3 to 5 suggested links to the pages that sell, on the same subject, each with plain link text and a short sentence you can copy.',
      'Each page is also a step in Recommendations, ticked off once our own check finds one of the suggested links in the page content. A link in the menu or footer does not count.',
      'When a new page is written, the list of pages to link to it from now starts with your pages that other websites link to.',
    ],
    features: ['backlinks'],
  },
  {
    date: '2026-12-10',
    version: '4.25',
    title: 'Link building shows where it stops',
    summary:
      'The Link building page now shows every kind of opening from found to a live link, says in one sentence where the work stops, and lists the steps you do yourself on other sites.',
    highlights: [
      'A funnel per kind of opening and in total: found, worth a pitch, ready for you, sent, replied, link won, and live and counted. A link is live only when our own check finds it on their page, it passes value and the page can be indexed.',
      'When the funnel stops, one plain reason is shown, for example how many pitches wait for your edit, or what your mailbox still needs.',
      'A Do it yourself list for directories and lists that take a profile or a form instead of an e-mail, with the address and the steps for each.',
      'Recommendations now also tell you when pitches wait for your edit and when there are steps you can do yourself.',
      'Directories and top company lists that name your competitors become steps you can do yourself, free listings only.',
      'Every real link to your site is checked on its page at least once every four weeks, and the backlinks report counts the brand mentions found in the last 30 days.',
      'When no competitor page proves what kind of page earns links in your market, ideas from your own services are shown and marked as not yet proven.',
      'Make a pitch: any unlinked mention or link gap site on the Backlinks page gets a pitch on request. We read their page and write the pitch for your review; nothing is sent until you approve it.',
      'Unlinked mentions also find pages that name your founder, leave out job boards, spam and link farms, and the pitch asks for a link to the page of yours the mention is about. Each row shows their page, the sentence, the opening lines of the pitch and an Approve button.',
      'The link gap lists only sites that link to two or more of your competitors and not to you, with the page that links to them, and says why a site was not pitched.',
    ],
    features: ['link-building', 'backlinks'],
  },
  {
    date: '2026-12-02',
    version: '4.24',
    title: 'Pages Google does not have, named with the reason, and AI advice you can act on',
    summary:
      'Recommendations about pages not in Google list only the pages Google really does not have, each with its reason and the one next step. What AI assistants say about you is checked against your facts, and your AI questions show which topics they cover and what you can change.',
    highlights: [
      'Pages not in Google: the recommendation lists only pages Google does not have today, each with the reason Google gives, and See the pages opens them on the Indexing page with the one next step for each. Old addresses that redirect are shown apart, as nothing to do.',
      'The Indexing page lists the pages under each reason Google gives, and pages Google has not visited yet are shown, not hidden behind a button.',
      'What AI says about you is checked against your facts every time you look: something true, or simply not in your facts, is never listed as a mistake.',
      'For a real mistake, we check your own website for the old words and tell you on which page they still are. Once they are gone, the item waits for the AI assistant to read your site again and says when it is asked next.',
      'Your AI questions show the topics they cover, with their questions, and the topics they do not cover yet. For each one you can measure it instead of another topic, write your own questions about it, leave it out, or add questions, and you see exactly which questions change before you choose.',
    ],
    features: ['index-coverage', 'ai-visibility', 'guided-setup'],
  },
  {
    date: '2026-12-01',
    version: '4.23',
    title: 'Calmer screens, and the last figures that disagreed now agree',
    summary:
      'Pages lead with what to do: one main button per page card, one Download menu, short recommendation cards with the details one click away, and plain verdicts such as "No real change". The remaining places where two screens showed different figures now read the same numbers.',
    highlights: [
      'One Download menu replaces the row of PDF, Word, HTML and Markdown buttons, and each page card has one main button for its next step, with the rest under "More actions".',
      'Recommendation cards show one line and their buttons; the why, how and how we check it are under "Details". Long lists show the first items and "Show all".',
      'Changes read in words, such as "Up 22.4%" and "Moved down 1.4 places", and an AI change that is within the normal ups and downs says "No real change", with the range and the answers counted one tap away.',
      'Tracked keywords, searches close to page 1 of Google, AI questions, backlinks and pitches waiting for you now show the same figure on every page, and the monthly credit estimate in your settings matches the Pipeline and Credits.',
      'Weekly report alerts and steps say the date of their report and leave out what has changed since, such as a page that is now in Google or an address that now redirects.',
      'A missing ranking says why, the same way everywhere; dates are in words and in your own time zone; counts use the right singular or plural; and a business profile that names two countries shows a message before you save.',
    ],
    features: ['site-tracking', 'ai-visibility', 'backlinks', 'link-building', 'keyword-research', 'keyword-ladders', 'reports', 'content'],
  },
  {
    date: '2026-11-28',
    version: '4.22',
    title: 'The same numbers on every page, and advice that never contradicts itself',
    summary:
      'Every page now shows the same figure for the same thing, from tracked keywords and positions to pages in Google, backlinks and AI visibility. Redirect advice is checked as one plan, so two steps can never send a page in a circle, and credits match what you get.',
    highlights: [
      'One figure everywhere: tracked keywords, ranking moves, searches close to page one, new searches, percent changes and the number of things to do are the same on the Overview, Rankings, Search and traffic, Recommendations, the Pipeline and your reports. Reports say which day their figures are from.',
      'Pages in Google is one number with one percentage on the Overview, Technical health, Indexing and reports. A page that Google already shows in its results is counted as in Google, even while Google\'s own check is catching up.',
      'Redirect advice is one plan for your website: every step is checked against the others and against the redirects you already have, so we never suggest two redirects that would send a page in a circle.',
      'Credits match the work: a page run that ends without a page no longer keeps its page price, the Pipeline\'s monthly credit figures match the Credits page, and finished runs show what they really cost.',
      'AI visibility counts your business once, so share of voice always adds up to 100%, and "names you" means an answer that says your name. Headings such as "Fixed-price" are no longer shown as competitors, and the Competitors page says how old its reading is.',
      'Backlinks and Link building count the same sites on every screen, pitch texts never show leftover web code, a contact appears once, and quotes are real sentences from the page.',
      'Website settings ask each question about your business once and use your newest answer. Your business profile must describe one office, and saving settings never drops a competitor you chose.',
      'Keyword research shows one search volume per search and one topic count, a search for your own name is never suggested as a page, and a search best answered by getting listed goes to Link building instead of a new page.',
      'Clearer wording across the app: times say "yesterday" when it was yesterday, counts use the right singular or plural, internal codes are no longer shown, and screen readers read each figure once.',
    ],
    features: ['site-tracking', 'index-coverage', 'ai-visibility', 'competitors', 'backlinks', 'link-building', 'keyword-research', 'keyword-ladders', 'reports'],
    labels: ['Billing'],
  },
  {
    date: '2026-11-28',
    version: '4.21',
    title: 'Links chosen for each page, and updates that are never stopped halfway',
    summary:
      'Every page now gets its own internal links on its own topic, an update of one of your pages stays on the page Google shows for that search, and the Pipeline says what is running right now. Team invitations and API keys are safer.',
    highlights: [
      'Internal link suggestions are now chosen for each page. Pages of the same keyword ladder get different links on their own topic, and we never suggest a link to the page itself, a copy of it, a page that redirects or no longer exists, or pages like security or careers. A link to a page that moved points at its new address. After you publish a page, the pages we suggest linking from share that page\'s topic',
      'An update of one of your pages is no longer stopped because another page of yours uses the same words: the page Google shows most stays the page for that search, and the other page is suggested as a link. When a page still waits for your choice, the report offers to make it the new version of the page it was written for, with nothing written again',
      'AI answer pages now follow your AI question list: a question you took off the list is still measured, but no page is written for it on its own. Questions are never pointed at your home page; they use the page that already answers the search, and a page that moved stays marked as moved',
      'The Pipeline says what is running right now and what runs next, each once: a check that is running is never shown as the next run, its card says Running now, and a website that has not started tracking or is paused says so instead of showing its checks as off. On the Overview, the setup steps your autopilot does by itself are one line, so the steps only you can do come first',
      'Safer team invitations: a person you invite now confirms their own e-mail address after signing up. Setting a first password on an account that signs in with Google now asks you to sign in again first, and API keys stop working as soon as the person who created them leaves the company or is switched off',
    ],
    features: ['content', 'keyword-ladders', 'ai-visibility', 'autopilot'],
    labels: ['Security'],
  },
  {
    date: '2026-11-26',
    version: '4.20',
    title: 'A clearer home, and advice that fits each page',
    summary:
      'Each website now opens on what we do for you and your most important next steps, with every other feature one click away. A page we rewrite arrives as a new version of your existing page, a page that changed recently gets time in Google before anything new is suggested for it, and we no longer suggest approaching competitors or regulators.',
    highlights: [
      'A clearer home for each website: the menu shows Overview, Pipeline, Recommendations and Content first, with search, site health and AI and links one click away, and anything switched off marked Off. The Overview opens with what we do for you and your most important next steps, the Pipeline puts your to-dos and pages first and folds the weekly checks into one line, and Recommendations shows the ten most important steps and groups steps of the same kind',
      'A page we rewrite is shown everywhere as a new version of your existing page: the Content card, the report and the page package say which page it replaces and that its address and its search stay. Publishing it at a copy address such as one ending in -2 is refused with the step to fix it, and putting it anywhere else asks you to choose: on the existing page, or as a separate page after a short confirmation. The Content card, the report and the publish form give the same instruction. Pages sent to WordPress, Webflow or Contentful update the existing page instead of creating a new one',
      'Pages we publish or improve now get time to settle: for four weeks, and until Google has read the change, we no longer suggest improving that page again. The card says why (in Google or not, when Google last read it, impressions, position, links to it) and the date to wait for, and starting an improvement by hand warns you first',
      'Keyword ladders plan one page for searches that are the same in other words, such as "ai app development" and "ai app development companies"',
      'AI visibility no longer suggests getting featured on a competitor\'s site, a competitor\'s own list of top companies, the platform you build on or a regulator\'s page. With link building on, the sites to approach are checked and pitched there, and official lists of approved providers are kept',
    ],
    features: ['autopilot', 'content', 'keyword-ladders', 'ai-visibility', 'link-building'],
  },
  {
    date: '2026-11-24',
    version: '4.19',
    title: 'One search, one page, on every path',
    summary:
      'When a page on your website already answers a search, every way of writing (Write now, the weekly autopilot, AI answer pages) improves that page instead of starting a second one. Two pages for one search are found and made one, keyword ladders say honestly when they have run out of pages, and nothing planned goes missing without a reason.',
    highlights: [
      'One page for each search: when a page on your website already answers a search, every writing path (your Write now, the weekly autopilot, AI answer pages) improves that page instead of writing a second one, and pages we wrote for you count from the day they go live',
      'A search with or without your country\'s name (for example with "UAE") is the same search, so we warn before a second page is written for it, and an AI question your ladder already covers improves that ladder\'s page',
      'Keyword ladder pages now improve the page they say they improve: Write now on such a step rewrites that page at its own address. You can still choose a separate page; we tell you first that two pages for one search compete',
      'A refresh never rewrites a page that belongs to another search: a page your keyword ladder holds is only improved for its own search, and a different search gets its own page or waits for your OK',
      'When you report a page as published, we check it against every page of your website, including the pages we wrote for you, and tell you at once if another page already answers the same search, which page to keep and what to redirect',
      'An improved page published at a new address no longer replaces the page it improves in your plan without a word: we keep both addresses on record and give you the redirect step to check, and the publish form shows which page a draft was written to improve',
      'When two pages of your website answer the same search (including a copy such as an address ending in -2), the Pipeline says so, names the page to keep and the one to redirect, and checks the redirect every day. The page Google already shows is never redirected into a newer one',
      'Keyword ladders never say every page is written when pages were left out: a ladder with nothing left to write names each page that was left out and why, and offers ways forward: add supporting pages from your keyword research, improve the main page, plan the ladder again, or stop here',
      'Nothing goes missing without a word: when a planned page is not written in a weekly run, Coming up and the run\'s report say which one and why, and a page run that stops before it writes is closed by itself and its AI question goes back in line',
      'Each AI question is answered by a page of its own search, and two questions of one search share one page',
    ],
    features: ['keyword-ladders', 'content', 'index-coverage', 'ai-growth', 'autopilot'],
  },
  {
    date: '2026-11-17',
    version: '4.18',
    title: 'Recommendations you can finish, and one number for each thing',
    summary: 'Recommendations now say why, how and how we check each one, and move to Resolved when our checks confirm it. Pages in Google sits beside Technical health, alerts close themselves, a link counts as won only when we find it, competitors are one list, and credits are forecast from what your work really used.',
    highlights: [
      'Recommendations you can finish: each one says why it matters, how to do it and how we check it is done. When our checks confirm a step it moves to Resolved with the date and what we saw, steps waiting for Google have their own tab, and you can dismiss one with a reason',
      'For agencies: the note you write when you dismiss a recommendation stays with your team. Clients on your portal see that it was dismissed and the reason, never the note',
      'One card per issue: a page Google has not indexed yet is one recommendation, not one per report, and AI ranking steps say in plain words why each one matters',
      'Technical health and Pages in Google, side by side: the audit score is now called Technical health (what our crawl found on your site), and Pages in Google shows how many of the pages that should be in Google are in it, the same number on the Overview, Technical health and Indexing pages',
      'Indexing shows why Google left pages out, grouped like Search Console, with what to do now, a validation state for each page (waiting for Google, passed, failed) and a Resolved recently list. Old addresses that now redirect are no longer counted or advised on',
      'Page alerts follow what Google does: a missing robots.txt, a redirect you made on purpose and a canonical you fixed are no longer urgent, a redirect to a broken page is. Each alert closes by itself when the problem is gone, with the reason, and you can mark an alert as seen',
      'The daily page watch re-checks pages that redirect: if the page a redirect points to breaks later, you hear about it the same day, a redirect you remove is noticed within a week, and country or language redirects are no longer read as moves',
      'When a page moves to a new address, your keyword plan, written pages and AI questions follow it, and new pages are suggested in the folder where your website keeps that kind of page, such as /services/ or /insights/',
      'AI visibility shows one answer per question: when a page that answers it goes live, the question says Answered by that page at once, and the write form agrees. Page reports list the questions each page was written to answer',
      'A question answered by the main page of one of your keyword ladders shows that page, AI visibility and the Pipeline name the same date for the next AI check, and Write now writes a ladder page in the folder your website uses for that kind of page',
      'Competitors you can trust: directories, social platforms and software makers are no longer called competitors. Mark any site as not a competitor from AI visibility or Rankings, and the competitors you choose are used everywhere: AI visibility, backlinks and link building',
      'Keyword research shows which of your services each search belongs to and keeps your recommended picks balanced across them',
      'Link building: a link counts as won only when you wrote to the site and our own check finds your link on their page. Each pitch shows the real link text and aims at the page of yours that covers their topic',
      'No mailbox connected? Copy a pitch or open it in your own e-mail, then press I sent it myself: we remind you of the follow-ups and check their page for your link',
      'When you mark a link won, or say they linked, we show it as claimed until our check finds your link on their page, and your own notes on a site are never overwritten. A link that comes back after it was removed counts as won again. Pitches you send yourself follow the same rules as the ones we send: consent where the law asks for it, sites that asked not to be contacted, and a rest after a sequence without a reply',
      'Credits are forecast from what your work really used, with two runways (your automatic work alone, and with your own analyses at last month\'s pace) and what each kind of work typically costs you',
      'When credits run low, we can send a top-up request for the pack you choose, and our team confirms it as usual. The low-balance warning now comes two weeks ahead',
      'Tracked keywords are counted the same way everywhere: your keyword ladders\' searches plus your own list, each once, and a keyword you remove is really removed',
      'Removing all competitors or brand names in Track my site now clears them everywhere we watch them',
      'Delete your account yourself from your Account page. A company only you belong to goes with it, and when you delete a website or a company, the history we kept for it (rankings, Search Console data, AI answers, link prospects and contacts, audits) is deleted too',
      'Sign-up now asks you to agree to the Terms and the Privacy Policy, and our e-mails link to both',
      'Every page of this website now arrives complete, so search engines and AI assistants can read it without running code',
      'New Subprocessors and Data retention pages, and a Security page that says where your data is hosted, how backups are kept and what is not in place yet, with the date the facts were checked',
    ],
    features: ['reports', 'technical-audits', 'index-coverage', 'site-tracking', 'ai-visibility', 'ai-growth', 'competitors', 'keyword-research', 'keyword-ladders', 'content', 'backlinks', 'link-building', 'enterprise'],
    labels: ['Security', 'Billing'],
  },
  {
    date: '2026-11-16',
    version: '4.17',
    title: 'Pages you approve come first',
    summary: 'A page you approve in Coming up is now written before the pages the autopilot picks on its own, within your pages a week, and one that does not fit moves to your next plan by itself.',
    highlights: [
      'Approved pages take the week first, in the order you approved them, then your keyword ladders and the other automatic pages',
      'Before the run, Coming up says what an approval moves: "Approving it uses one of this week\'s pages" and which automatic page then moves to next week',
      'An approved page that does not fit this week is carried to your next plan by itself and written there first, for up to four weeks; you never approve it twice',
      'Approving never raises your pages a week or your credits for the week, and every safety rule still applies: a page of your website is changed only once a week',
      'The weekly Coming up e-mail lists the pages carried over and the pages moved to next week',
    ],
    features: ['autopilot'],
  },
  {
    date: '2026-11-16',
    version: '4.16',
    title: 'Coming up follows each page after the weekly run',
    summary: 'Once a weekly run is done, Coming up now says what became of each page: written by the run or by you, and whether it is live on your website.',
    highlights: [
      'A page you approved and then had written yourself shows as yours, with its report, instead of "Not written in that run"',
      'Every page of the plan says when it went live and at which address, once you report it published',
      'When one page of the week is held because another page already changes the same page of your website, the next page in line takes its place, so the week keeps the pages it has room for',
      'When an approved page waits for that reason, Coming up says so in plain words and names the page of your website it would change',
    ],
    features: ['autopilot'],
  },
  {
    date: '2026-11-16',
    version: '4.15',
    title: 'AI answer pages written for the question itself',
    summary: 'A page written to win an AI answer now targets the question\'s own search, never a second copy of a page you already have, and the AI visibility page says where each question stands in plain words.',
    highlights: [
      'Write the page, on any lost AI question, now uses the search behind that question, so the new page is an answer page for it and not another version of your service page',
      'When a page of yours already owns that search in your market, we offer to improve it for the question instead of writing a second page that would compete with it',
      'A question whose page is written, being written or live shows Report it published, See the page or nothing to do, never another Write the page',
      'Questions to win show a plain status that follows your page: Queued, Being written, Published, Later or Not for this website, each with one sentence that says why',
      'What do you sell? asks for the names of what you sell and turns away sentences, so questions and pages are built from real services',
    ],
    features: ['ai-visibility', 'ai-growth'],
  },
  {
    date: '2026-11-16',
    version: '4.14',
    title: 'Live page grades that explain themselves',
    summary: 'When a page you published grades lower than the version we delivered, the Content page now says why: how much of our text is on the live page, which parts lost points and what to change on your website.',
    highlights: [
      'Each live page grade says how much of the text we delivered is on the page, compares every part with the version we delivered (with its exact grade, not "95+"), says what to change on your website and lists the longest sentences to shorten',
      'Our check no longer takes points from a live page for the way we read it: a direct answer at the top counts without a "Quick answer" label, a questions section your site template adds after the article is not counted as the last section, a table on your page counts as a table, and the site name your website adds to the title is not counted in its length. The card lists what was not counted',
      'The live check reads the images in your article, not the related articles cards or small pictures around it: a page with no images gets one clear item instead of six, an image loaded from Google Images or another service is named, and the images we made for the page are looked for and pointed to when they are missing',
      'The final version keeps the width and height of every image, and its top image loads first',
    ],
    features: ['content'],
  },
  {
    date: '2026-11-12',
    version: '4.13',
    title: 'A daily to-do for pages Google has not visited',
    summary: 'Pages Google has not visited yet are now a to-do, most important first, instead of a list to wait on. We tell Bing about them at once, and you can mark a page as important or as fine to leave out.',
    highlights: [
      'A daily to-do for pages Google has not visited: one sentence says what to do today (pages to ask Google about, dates for your sitemap, links from your home page), the five pages that matter most are marked Do first, and each page shows what we checked: that it opens, can be in search, is allowed by robots.txt, is in your sitemap, who links to it and how long it is. Anything we could not check says so',
      'After 3 weeks without a visit from Google a page moves to Needs you, with the likely reasons as steps in order and a guide for each. A short page waits until a Google update has finished before we suggest changing it',
      'We tell Bing and the other IndexNow search engines about your pages at once, and again when they change, once your IndexNow file is in place. Each page shows the day we did',
      'Mark a page as important, and policy pages such as privacy or cookies are no longer filed as fine to leave out. Mark any other page as fine to leave out, and it stops counting as missing. Undo either at any time',
      'A new step on your website when your sitemap gives no date for when each page last changed, with a guide for WordPress, website builders and Next.js, and our check that the dates are there',
      'The weekly index report adds pages waiting for a first visit, pages that need you after 3 weeks, pages you asked Google to read and whether Google came, pages sent to Bing, and the five to do first',
    ],
    features: ['index-coverage'],
  },
  {
    date: '2026-11-12',
    version: '4.12',
    title: 'Keyword ladders that climb the right way',
    summary: 'A keyword ladder now keeps one page for each search, steps from reading to choosing a provider, stays in your market, and stops a page our check advised against.',
    highlights: [
      'One search, one page: two pages of a ladder never share an address, a page that already answers a search is improved instead of written twice, and the main page is never a blog post or a copy of a page you have',
      'Every ladder steps towards your main keyword, with a page for people comparing or choosing a provider before the main page',
      'A ladder is measured in your website\'s market, or in the market your keyword names (GCC or Dubai means the UAE), and the New keyword ladder screen says so before it starts',
      'A page our check advises against is stopped, with the reason, and is written only when you choose Write it anyway',
      'A page whose writing stopped without a result is closed with the reason and nothing is charged, so the next page goes on',
      'Pages are written two at a time, so each one has the time it needs to finish: a page started while two others are being written waits its turn, the run page says "Waiting for a writing slot" with about how long, and nothing is charged while it waits',
      'Each page of a ladder shows its address, why it sits there and who searches it',
      'Clearer readings once a page is live: the Content page shows what our check found on your live page beside the grade of the version we delivered and says "Moved" once the old address redirects to the new one, Steps on your website never ask you to redirect your home page and count a page that redirects to its main version as fixed, and a ladder says how we check its main keyword, shows each live page\'s own Search Console figures and leaves out checks taken before the page went live',
      'More of what you see now follows your live website: each content card grades the page as it is live, the indexing finding on the Technical page follows the daily index check, the Backlinks page says what each linking site is, explains the spam score and checks Bing for you at once (also from the Bing step on your website), a ladder page shows what Google showed for its search with a link to open that search on Google, "Write it anyway" works on a ladder page, a final version is marked as one in your list of pages, and a final version graded before our checks improved can be made again once for free',
      'Choose keywords with the numbers in front of you: every keyword you can pick for a ladder shows how many people search it a month and how hard it is for your website, a keyword very few people search carries a warning (you can still choose it), and the Write a page form can check a keyword before you spend on the page',
    ],
    features: ['keyword-ladders', 'content', 'technical-audits', 'backlinks'],
  },
  {
    date: '2026-11-08',
    version: '4.11',
    title: 'Competitors and Keyword research, rolling out',
    summary: 'Two new pages are rolling out to selected websites, on request: Competitors, with who you really compete with in Google and why, and Keyword research, with what buyers search to hire a service like yours and which searches you can win. Each website starts with a private trial run by our team, at no cost to you; ask us if you would like them for yours.',
    highlights: [
      'Competitors: the companies in Google\'s results for your services in your market, each with the reason it is on your list. Directories, "best of" lists and platforms are kept apart as places to be listed on. Choose up to five to follow, keep others on a watchlist, and see where they are ahead of you, with the step that would close each gap and a button that opens the tool for it',
      'Keyword research: searches from your Search Console, Google\'s own questions and suggestions and your competitors, grouped into topics. Each topic gets one verdict ("Go", "Takes a few months", "Hard for your website now" or "Not for you" with the reason, and "Not judged yet" while the evidence is thin) and a score with its likely range, and every number says how we know it',
      'The searches just off page one, buyer questions you can add to your AI questions, a plan of up to 10 steps, and filters and a CSV for every search',
      'Keyword discovery no longer offers to write a page for the best keyword, which it never did, and its price no longer includes one',
    ],
    features: ['competitors', 'keyword-research'],
  },
  {
    date: '2026-11-08',
    version: '4.10',
    title: 'Rank checks read correctly again after a change in Google results',
    summary: 'Google started showing its results with redirect links instead of the website addresses. Our rank checks now read the real website behind each result again, so your positions, the websites above you and your keyword groups are right again.',
    highlights: [
      'Your position is found by your website again, even when Google hides the exact page address. Where Google hides the address, the Rankings page shows the website without a link instead of a page address that does not exist',
      'When a result Google hid could be yours, the keyword says so in plain words instead of reporting a drop. It never counts as a fall out of the top 50 and never raises a lost alert. After three weeks it reads "not found among the results we could read"',
      'Search results Google hid are no longer stored as if google.com were your competitor, and two different pages are never grouped as the same page',
    ],
    features: ['site-tracking', 'keyword-ladders', 'keyword-research'],
  },
  {
    date: '2026-11-06',
    version: '4.9',
    title: 'AI ranking, rolling out: a weekly plan to get you named in AI answers',
    summary: 'AI ranking is rolling out to selected websites, on request. It works out, every week, the few steps most likely to get your business named in AI answers. Each website starts with a private trial run by our team that changes nothing; once our team switches it on, it acts through the rest of the platform and checks what each step changed. Ask us if you would like it for your website.',
    highlights: [
      'Our team turns it on for one website at a time, after a private trial in which nothing on your website, in your reports or in your plan changes. Website settings shows whether it is on for yours',
      'On, the plan acts: an answer page in a reserved slot if you turn it on, within your AI answer pages a month; placements on the lists and directories AI answers cite in Link building; and the steps only you can take under Steps on your website, each with a guide. For a step you take elsewhere, such as an article or a profile, you paste its address on the step and we open it to check that it names your business',
      'Your AI growth report and the AI visibility page get a weekly note: what changed and why, what can be detected with your number of questions, what is waiting and on whom, and the cost per question won once there is one',
      'A page AI answers already cite is not rewritten for another keyword on its own while AI ranking is on',
      'A monthly reminder to upload the two AI reports from Bing Webmaster Tools and Search Console, ticked off once both are in',
    ],
    features: ['ai-growth', 'ai-visibility', 'guided-setup'],
  },
  {
    date: '2026-11-05',
    version: '4.8',
    title: 'Improved pages followed until Google reads them, and stopped runs closed within minutes',
    summary: 'Index coverage now records the pages you improved and published and follows them until Google has read the new version. Runs that stop on our side are closed and started again within minutes, and the Pipeline and AI visibility pages say exactly what happened.',
    highlights: [
      'When you improve a page Google left out and report it as published, Index coverage shows it as improved and waiting for Google the same day, instead of offering "Improve this page" again. It stays in the list of pages you already had, we look up Google\'s reading of it again in the days after, and it is among the pages worth asking Google to read again in Search Console. We never call it indexed ourselves: once Google reads the new version, the page is in search, or it shows that Google read your improved version and still left it out, with what to look at next',
      'When an improved page goes live at a new address while the old address still opens, the two pages compete for the same search. The old page then shows as improved at another address instead of offering "Improve this page" again, and a step on your Pipeline asks for a permanent (301) redirect from the old address to the new one, with a guide for your website platform. We open the old address every day and tick the step off once it redirects, or once you put the improved text back on the old address and remove the new one. The publish check says this before you confirm a different address, and again after',
      'A run that stops on our side no longer leaves you waiting for hours. When a run takes far longer than it should, we check whether it is still working: if it stopped, it is closed within minutes with the reason, and a free check such as "I published a page" is started again for you. A run that stopped before it did any work is started again too, and no credits are charged for a run that stopped. The run page says plainly that we are checking, instead of only "taking longer than usual"',
      'A page that was never written, because our check advised against it or the run stopped, is no longer listed in Needs you as a written page waiting to be published, and a keyword waiting for your OK is no longer offered as a draft in the "I published a page" form',
      'When one AI engine does not answer one of your questions on a run, the AI visibility page shows a short note in plain words, says the question is asked again on the next run and that your rates count only real answers, instead of a warning with the engine\'s raw error message. A warning is kept for when many answers are missing',
    ],
    features: ['index-coverage', 'ai-visibility', 'autopilot'],
  },
  {
    date: '2026-10-31',
    version: '4.7',
    title: 'Written pages you can publish with confidence',
    summary:
      'Fixes to how written pages are checked and finished, so a page we call ready to publish is ready in every part, including what people see in search results.',
    highlights: [
      'Every written page has a real search description, the text under your title in search results: when a draft has none, a short one or a broken one, we write it from your brief or from the page\'s quick answer, and it never names a price, a promise or a number that your business details and the page do not back. A page whose description we cannot write is not marked ready to publish, and pages written earlier with a broken description get a new one when you make the final version',
      'We ask before writing a page that is unlikely to pay off: when our verdict scores the keyword under 40 out of 100, or under 50 when few people search for it, or when your website already has a page for the same search, the page waits for your OK in Needs you. Choose "Write it anyway", the search we recommend instead, or "Improve the existing page". Nothing is written and only the check is used, about 9 credits instead of about 114 for a written page, and the run shows that price. Pages your autopilot writes are only checked for now, and a keyword that waited is not picked again for 90 days',
      'A page is written onto an address of your website only when that page is really about the search: we check its own title, its main heading or the searches it already appears for in Search Console, never its address alone. When we are not sure, the new page gets its own address, your other page stays as it is, and the report says which page we looked at and why we left it alone',
      'When your website already has a page for the search, we ask before changing it: improve that page at its own address, improve the page Google already shows for the search, or write a separate new page. The search we recommend instead is always one people type, never a headline',
      'After you choose "Write it anyway", the page keeps the score you agreed to, the form no longer warns that a page for that keyword was already written, and a keyword that waited for your OK is not counted among the pages waiting to be published',
      'When you choose "Write it anyway" next to a page your website already has, the new page gets an address of its own, so publishing it never replaces your existing page. The choices say exactly what each one does: improve the existing page at its own address, or write a separate new page at a new one',
      'A separate page written next to one you already have also gets a title and a main heading of its own, never your existing page\'s, so the two pages do not compete for the same search. It links to your existing page once, where that helps the reader, and no part of our advice tells you to put it on your existing page\'s address, merge the two or redirect one to the other',
      'A page that could not be written no longer shows up as written: after a run stops, the form does not warn that a page for that keyword was already written, the keyword is not counted among the pages waiting to be published, and starting it again writes the page as usual',
      'A complete page is no longer stopped because it ends on a short call to action on a line of its own, such as "Book a consultation". A page that really stops half-way is still caught and written again',
      'The final version keeps every problem the first check found until it is solved. When your website already has a page for the same search, the final version is not marked ready to publish until you choose: have us rewrite your existing page as an update, which keeps its address and what it has already earned, or tell us how the new page differs, which we keep with the page and show on it. The final version is also checked against the research of the first draft (the length of the pages that rank, their topic terms and the sources), never against itself; for pages written before this release, what could not be checked again is listed as advice',
      'Pages on a regulated topic carry the current local dates: when a page touches a rule in your market (UAE e-invoicing, VAT and corporate tax, with Saudi Arabia and Pakistan too), we read the government\'s own published text that day, use the newest decision when a date was moved, write a deadline that has passed as passed, and link the source. If no official text can be read, a date is used only when two independent sources agree, and the page says who reported it; otherwise it gives no date. If one of your own posts still shows an old date, we tell you',
      'Your answers are worked into the sentence they change, never added as a loose line: what your first consultation includes goes into your call to action, a credential into the sentence that names your business, a client result into the section where a reader decides. A statement you confirm goes back exactly where it stood. An answer that fits no sentence is listed as not placed, so you can tell us where it belongs',
      'Suggested answers are only ever real sentences that answer the question: a client result has to name a project, a client or a sector with an outcome, and a certification has to name one. Taglines, menu text and blog list snippets are never offered. Accept all suggestions confirms the yes-or-no questions it can and leaves each question that needs your own words general on that page, so you can always make the final version; a question that needs your words says why, and a later page asks it again',
      'A page asks you at most eight questions, the most useful first, with near-duplicates left out',
      'Making the final version keeps the page in shape: a list keeps its bullets, a heading stays a heading, a line from a list or a heading is never put into a paragraph, a full sentence is never swapped for a shorter fragment, and a second "get in touch" line is never added to a page that already invites the reader',
      'The final version of a page has its own downloads, like the first draft: the page as a Word file and a PDF, as HTML and Markdown with its meta.json, and the images of the first version. Before, it had no files to download',
      'Pages are planned without padding: a "People also ask" question becomes part of your page only when it is about the same search and adds something new, each point is explained once in the section where it belongs, and your keyword goes in the title, the opening sentence and the closing section rather than into extra headings. A guide can still answer up to eight of the questions people ask, each in its own words',
      'A market, adoption, cost or compliance figure that only a vendor or agency blog backs is rewritten without the number, or taken out if it cannot be, before you get the page. A figure that its own linked source states, such as a company\'s own survey, is kept exactly as written and the page names who measured it: a sourced number is never turned into a vague word like "sharply"',
      'Pages no longer gain headings that only say why a topic matters, and lines about your own services stay in your call to action instead of inside a technical how-to section',
      'The grade of a written page now measures what an expert reviewer looks for: besides structure, topic coverage, readability, specificity and plain language, it counts where the facts and figures come from, whether the search is worth a page of its own, and whether the page makes the same point again and again or gives two lists the same name. Length no longer earns points; it is advice only. A page that scores under half in any part is marked "Needs work" with what to improve, instead of "Ready to publish", and you can still approve and publish it. A top grade shows as 95+, never 100, and the Word and PDF files print the same grade',
      'Every written page is read once more, as finished, by a reviewer that has not seen the earlier drafts. Only a factual error it quotes from the page keeps a page you asked for from being called ready to publish until it is fixed: a number that does not match its own list, a claim about your business that nothing on file supports, a statement its own source contradicts, or a fact or local rule that is wrong or out of date. On pages your autopilot writes it is shown as advice for now. Everything else it finds, such as a figure that needs a source or a law with no link, is shown as something to fix before publishing and lowers that part of the grade a little, never the whole page. When the read cannot be done the page says so instead of passing it',
      'Dates on a written page follow your market\'s own calendar: the "Updated" date, the deadlines in it and the check of the finished page all use the day it is in your country, so a page for a business in the UAE carries the UAE date even when it is written late at night elsewhere',
      'Every written page has one byline, from your business profile, with no second "Written by" line added in the text. The page speaks about your business directly, never "its website states" or "according to its website" as if someone else wrote it',
      'Every source a page cites is the real page it points to: a search-engine redirect is followed to the page behind it and cited by that address, and a link we cannot follow to a real page is never cited',
      'The final version of a page keeps its linked contents list: a renamed section renames its entry, a removed section drops out, and every entry still jumps to its section, also in the Word file and the PDF',
      'Websites that load their text with scripts are now read after the page has loaded, so your services and your key pages are found when a page is written for you, even when your website\'s first response is nearly empty',
      'A phone number, opening hours or an address in your call to action is no longer counted as a figure that needs a source, so it does not lower the grade of your page',
      'When our verdict says to leave a topic out of a page, only the sections that are really about that topic are removed: the heading has to name it, or the section has to keep talking about it, and short names such as "GP" or "AI" count as part of the topic. Otherwise at most one short section is removed, never a large part of the page, and we keep a record of each section removed or kept, and why. A page that lost several of its sections is marked "Needs work", never "Ready to publish", and a page that makes the same point four or more times in different places loses a little of its structure grade',
      'When the service we use to read web pages stops answering, we read your pages and the pages that rank another way. If they still cannot be read, nothing is decided on guesses: no verdict, no score, no question about an existing page and no written page, only the check is used, and the report says which pages could not be read so you can run it again later',
    ],
    features: ['content'],
  },
  {
    date: '2026-10-30',
    version: '4.6',
    title: 'Index coverage: the right step for each page, and every step checked',
    summary:
      'Index coverage now tells apart the pages Google has not visited yet from the pages that need a link, finds pages that name another page as their main version, and leaves policy pages alone. Every step it asks of you can be marked done and is checked, and you can let us submit your sitemap.',
    highlights: [
      'Pages your website already links to that Google has not visited yet are shown apart, with what helps, instead of a request to add links you already have',
      'Internal links to add are one step on your website: each page to link to, the page of yours to add the link on, and our check that each link is there',
      'Pages with a title of their own that name another page as their main version are found, with a step to let them stand on their own',
      'Privacy, cookie, terms and login pages are shown as fine to leave out, never as pages to improve',
      'The pages worth asking Google to read again put your most valuable pages first; press I asked Google and the page shows when Google read it again',
      'Optional sitemap submission: switch it on and give us Full access in Search Console, and we submit your sitemap when it is missing or has changed, and nothing else',
    ],
    features: ['index-coverage'],
  },
  {
    date: '2026-10-29',
    version: '4.5',
    title: 'Index coverage',
    summary:
      'A new page for every website with Search Console connected: which of your pages Google has left out of its index, why, and what to do. We look every day at the pages Google left out, each page is read again on its own schedule, and it is free to run.',
    highlights: [
      'Every day, which of your pages Google has left out of its index, your older pages as well as the new ones we write',
      'Why each page was left out, in plain words, with the pages grouped by the reason so one fix covers the whole group',
      'What to do for each group: steps on your website that we then check for you, internal links to add, pages worth improving one at a time with your approval, and pages that are fine to leave out',
      'You hear when a page we saw in Google\'s index drops out of it, the day our check notices',
      'A page you fixed shows as fixed while Google catches up, and we look up Google\'s reading of it again within a day or two',
      'A short list of the pages worth asking Google to read again in Search Console, which you do yourself in a few clicks',
      'A step on your website when Search Console has no sitemap for it, or reports errors in one',
      'Google\'s announced ranking updates followed for you: suggestions to change pages wait while an update rolls out, and after it finishes you see which of your pages lost, held or gained',
      'New pages and existing pages on their own tabs, with each page\'s last check and history',
      'Free to run on your connected Search Console: no credits',
    ],
    features: ['index-coverage'],
  },
  {
    date: '2026-10-28',
    version: '4.4',
    title: 'Video tutorials',
    summary:
      'A free course on the website: short tutorials in numbered series that show how to set up Alaventra and use it, one job at a time: 85 short videos, each with its steps written out.',
    highlights: [
      'The tutorials page: the whole course in 11 numbered series, from creating your account to running client work as an agency',
      'Start here: the Getting started series in order, every one ready to watch',
      'Every tutorial has its steps written out under the video, so you can follow it without sound or at your own pace',
      'Chapters you can click to jump straight to a step, subtitles in every video and the full transcript to read beside it',
      'Search the course, or filter it by series, by level, by who it is for (business owners, marketers or agencies)',
      'Next and previous through the whole course, and the rest of the series beside every tutorial',
      'When you tell us a page is published, we now check that the live page is the page we wrote before marking it: a wrong address or an update not yet live gets a warning showing what we found, and you can send the right address or confirm it is the right page',
      'Your market, checked before you start: a keyword about another country, a run for a market your website does not target, or weekly checks still measuring an old country are flagged in plain words, and you choose to accept the correction or continue anyway (your choice is recorded)',
      'Starting a suggested keyword now asks first: you see that it adds a new keyword ladder, writes its first page now, what that costs in credits and which of your ladders it overlaps, and you can plan it without a page, add the keyword to a ladder you already have, or cancel. The same check catches a page your website already has, a keyword watched twice, weekly pages that would write nothing, settings your credits cannot pay for, and a publishing or outreach connection of another website',
      'Your AI questions now follow the keywords you work on, in your own market: a new keyword gets its questions the week it starts, questions about topics you left are retired with their history kept, the daily check can ask only the questions about your keywords for fewer credits, and trends compare the questions asked both weeks',
      'Written pages are always whole: every page is checked to the last line before it reaches you. If the writing stops part way, it is written again, and an edit that stops part way never replaces your complete page. A page cut off at the end is named as such and never marked ready to publish',
      'Fewer false "please confirm" notes on written pages: advice to your readers and invitations to contact you are no longer treated as claims about your business, and what your own service pages say counts as on file. Your brand name and your legal name are now two separate fields, so titles and headings use your brand, and a keyword plan never rewrites a page you already published for another keyword',
      'Pages you can finish in the app: each written page says where it stands in plain words, asks only what you can answer (ranked, most of it one click, never blocking), keeps your answers for every later page, makes the final version for you, lets you edit it yourself with a preview and a comparison, and goes live after one click to approve',
      'Written pages arrive ready to publish more often: we fix what we can ourselves first (keyword placement, title and description length, links to your live pages, no brackets in the text), edit only the sections that need it and keep the best version we wrote, so an edit never makes your page worse. Figures are cited only from pages we read that day. Each page now says Ready to publish, Ready with optional questions, or Not ready with the exact reason, and its grade describes the page you receive. Anything we could not confirm about your business is written in general terms and asked as a question you can answer yes, edit or remove, saved for later pages',
      'Recommendations and your overview no longer ask you to run what your autopilot runs on its own (the first technical audit, the first AI check and backlink check now show as scheduled), and Google Analytics shows as connected as soon as you choose your property, instead of after the next weekly report',
      'Steps on your website, checked by us: the changes only you can make on your own site (the IndexNow file, letting AI search crawlers read your pages, redirecting a broken page other websites link to) are listed on your Pipeline, to do highlighted and done ticked. Press "I\'ve done it, check now" and we check your website at once; we also look every day, so a step finished quietly turns Done and a step undone comes back',
    ],
    features: ['guided-setup', 'content', 'ai-visibility'],
    labels: ['Learning'],
  },
  {
    date: '2026-10-23',
    version: '4.3',
    title: 'AI visibility you can open up',
    summary:
      'Every AI answer can now be read in full, every question compared across assistants and over time, and the whole AI visibility page filtered, downloaded and watched with your own alert rules.',
    highlights: [
      'Open any answer: the whole answer when it was kept, the brands in the order named with yours marked, every source cited in order, the pages the assistant read but did not cite, and the searches it ran first',
      'Open any question: every assistant side by side, and how often it named you across your past checks, with the range',
      'One filter for the whole AI visibility page (engine, topic, buyer role, market, stage, dates), kept in the link',
      'Each assistant and each competitor over time; lines stop where a check asked different questions or other assistants, and say why',
      'CSV downloads of answers, questions, sources, competitors over time and your pages',
      'Select many questions to switch off, pin, give a topic or delete; import a keyword with each question',
      'Your own alert rules with a preview on past checks, firing only on like-for-like changes beyond normal variation',
      'Upload Bing\'s AI Performance export and Search Console\'s AI figures; shown as your exports, never mixed into measured rates',
      'Answers load a page at a time, so a large question panel opens quickly',
      'Ranges now allow for the answers to one question moving together, so a small panel no longer looks more precise than it is',
      'Share of voice against a fixed set of brands you choose, with every other brand counted as "others"',
      'Rates per topic, buyer role and market over the last 28 days',
      'Did it work: each page you published or question you targeted, before and after, against similar questions nothing touched, with a range; never called the cause',
      'Optional checks, priced before you switch them on: Claude every week, more assistants in the daily check, and your Google rank for the searches assistants run before answering',
      'A one-off repeat test of how much each assistant\'s answer changes when asked again, priced first and run only when you confirm',
      'A check you start yourself is quoted for your whole question panel with the options you switched on, and that quote is what your credits are checked against',
      'How AI describes you is labelled an early reading until the reader behind it has been checked against answers labelled by people',
      'A check started while the weekly run is going, or after this week was already measured, is shown as such with that run\'s report, is not charged and is never reported as failed',
      'Uploaded reports: dates are read for the whole file, a file that could be read either way round asks you which, and a later file replaces only the rows it repeats',
    ],
    features: ['ai-visibility', 'integrations'],
  },
  {
    date: '2026-10-23',
    version: '4.2',
    title: 'Accuracy and reliability',
    summary:
      'Every part of the product now gives the same answer for the same keyword on the same day, keyword plans build on the pages you already have, and drafts never promise anything your business facts do not support.',
    highlights: [
      'One answer per keyword: research, the quick keyword check, keyword plans and the full SEO report read the same search results and the same rules, Arabic included',
      'Keyword plans read your existing pages first: they improve the page you already have instead of planning a new one, put searches Google answers with the same pages on one page, and never plan a second page for a search another plan covers',
      'Keyword suggestions start from the services you listed; a short service name counts, and searches for jobs, courses, other companies or other industries are left out with the reason',
      'Competitors are businesses that rank for several of your keywords, never job boards, directories, marketplaces, news sites or government bodies, and each one comes with the reason it was chosen',
      'A draft never promises something about your business that your facts do not say; such a sentence is marked for you to confirm or delete, and a page that is not ready names exactly what to fill in, without charging for a new page',
      'Pages Google still shows that no longer open are one clear finding at the top of your reports, with a suggested new address for each and ready redirect files in the fix pack',
      'Reliability and billing accuracy: saving one setting no longer resets the others, starting tracking uses no credits, and a retried search request is no longer charged twice',
      'Search Console shows the same status on every screen: once we can read your property, the overview, recommendations and pipeline stop asking you to connect it, and proving you own the website is labelled apart from connecting its Google data',
      'AI visibility compares like with like: a change is shown only against an earlier check that asked the same questions on the same assistants, and only called a change when it is beyond normal answer-to-answer variation; a check run on demand is priced for your own question panel, the credits shown per check are the ones charged, and questions beyond your panel size are marked as not asked',
      'A draft you finished yourself is easy to report: press "I published it" on its report, its card or its ladder page, or choose it in the form, and that draft is marked published with your edits; the live check now names any bracket still left on the published page',
    ],
    features: ['keyword-research', 'keyword-ladders', 'content', 'technical-audits', 'site-tracking', 'autopilot', 'ai-visibility'],
    labels: ['Reliability', 'Billing'],
  },
  {
    date: '2026-10-20',
    version: '4.1',
    title: 'Credits, invoicing and keyword-first autopilot',
    summary:
      'All work is now priced in credits from one company balance, with invoices by e-mail, and the weekly autopilot writes only for the keywords you choose, on a weekly cycle that starts the day you finish setup.',
    highlights: [
      'Credits: every analysis shows its price before it starts, holds it while it runs and is charged what it really used, never more and nothing if it fails; the Credits page shows the balance, holds, a forecast per website, expiry dates and all activity with CSV export',
      'Spending controls: separate monthly limits for the analyses people start and for automatic work, "Keep credits for autopilot", and e-mails to owners and admins when credits run low, run out and when work resumes',
      'Plans include the credits their own automatic work uses: Starter at $39 a month with 780 credits, Growth at $299 a month with 5,980 credits; packs from 500 credits for $25 to 20,000 for $1,000 at the same price per credit, valid 12 months',
      'Invoices: a numbered PDF invoice e-mailed to every owner and admin when a payment is confirmed, and every invoice kept on the Credits page to download again',
      'Keyword-first autopilot: pages are written automatically only for the keywords you choose, and three levels set how much else runs on its own: Only my keywords, My keywords and keep my pages healthy (the default), or Full autopilot',
      'A weekly cycle of your own, from the day you finish setup, with a "Coming up" plan two days before each week\'s work: every page, why it is planned and its credits, with Approve and Skip',
      'The first page waits for your author profile and business facts so it arrives ready to publish, and a plain guide sits beside every choice the autopilot asks of you',
    ],
    features: ['autopilot', 'keyword-research', 'keyword-ladders', 'content', 'guided-setup'],
    labels: ['Billing'],
  },
  {
    date: '2026-10-18',
    version: '4.0',
    major: true,
    title: 'Enterprise platform',
    tagline: 'Security, integrations, agency workspaces, CMS publishing and AI visibility at scale for larger teams.',
    summary:
      'Single sign-on and an audit log for your security review, integrations with the tools your team already uses, a white-label portal for agencies, publishing to your CMS, crawler analytics, and an AI question panel that scales to 500 questions.',
    ...grouped([
      {
        heading: 'Security and identity',
        items: [
          'Single sign-on with SAML 2.0 or OIDC (Okta, Microsoft Entra ID, Google Workspace) on e-mail domains you prove with a DNS record: test a sign-in, switch it on, then require it',
          'SCIM 2.0 provisioning: your identity provider creates, updates and switches off people, and its groups set their roles',
          'Two-step verification with an authenticator app, passkeys or a security key, recovery codes, and a company setting that requires it for everyone',
          'An audit log nobody can edit, covering sign-ins, team and roles, websites, settings, API keys and sharing, with CSV export and the retention you choose; signed-in devices you can sign out one by one or all at once',
        ],
      },
      {
        heading: 'Integrations and API',
        items: [
          'Alerts and finished work to the Slack or Microsoft Teams channels you pick, or to your own systems as signed JSON, retried and logged',
          'One ticket per audit finding or recommendation in Jira, Linear or Asana, with the evidence, example pages and the fix',
          'Daily or weekly export to BigQuery, Amazon S3, Google Cloud Storage or Cloudflare R2 in one documented schema, with a Looker Studio connector',
          'API keys that can start analyses, with the same validation, budget, duplicate warnings and limits as the app, and AI assistants connected over MCP',
        ],
      },
      {
        heading: 'Agencies and publishing',
        items: [
          'Agency portal: a workspace per client, one table of every client website, client logins as viewer or approver, and sign-off before a page is published or an e-mail is sent',
          'White-label: your name, logo and colour on the portal, reports, documents and e-mails, on your own verified address and mailbox',
          'CMS publishing to WordPress, Webflow or Contentful, or to any stack through a signed webhook, as drafts by default; only an owner or admin can publish live',
          'Before a page is offered, every outbound link is opened and anything left for you to fill in is counted and named; a page that still holds one waits in the app',
        ],
      },
      {
        heading: 'Crawlers and AI visibility',
        items: [
          'Crawler analytics: upload a server log or connect Cloudflare, Vercel, Fastly or Akamai to see what Googlebot and the AI crawlers actually requested, each crawler verified against its company\'s published addresses, with impostors counted apart',
          'Up to 500 buyer questions per website, written for each buyer role and market, with rates per topic, role, market and engine and their 95% ranges',
          'Microsoft Copilot, the ChatGPT API and the Gemini API as optional engines, and the cost and precision of a panel shown before you save',
        ],
      },
    ]),
    features: ['enterprise', 'integrations', 'agency-portal', 'content', 'crawler-analytics', 'ai-visibility'],
    labels: ['Security', 'Platform', 'API'],
  },
  {
    date: '2026-10-17',
    version: '3.3',
    title: 'Data API, publish checks and schedule recovery',
    summary:
      'Read your data from scripts, BI tools and AI assistants, check any page before you publish it, and count on scheduled work running even after downtime.',
    highlights: [
      'A read-only API over your websites, audits and findings with their evidence, runs and reports, plus an MCP endpoint for AI assistants; keys per company, shown once, with an expiry and revocable at any time',
      'Check any page before you publish it, written here or elsewhere: the same verdict our own pages must pass, every reason named, in the app or from your build',
      'Missed schedules still run: weekly, writing and monthly work that was due during downtime starts once the system is back, and its report opens with "Ran late" so a late figure is never taken for an on-time one',
      'Audits add hreflang checks, a before-and-after-JavaScript comparison across the crawl, and GA4 key events in the order of the fix list',
      'Rank tracking flags pages competing for one search, names who outranked you and separates your own moves from page-wide reshuffles',
      'Site tracking adds Discover, Google News, content groups and your notes as chart marks; AI visibility adds a change test per assistant with one multiple-comparison correction per report',
      'AI growth turns wrong AI claims about your business into correction drafts and checks key pages as the AI fetchers see them',
    ],
    features: ['enterprise', 'content', 'technical-audits', 'keyword-ladders', 'site-tracking', 'ai-visibility', 'ai-growth', 'autopilot'],
    labels: ['API', 'Reliability'],
  },
  {
    date: '2026-10-15',
    version: '3.2',
    title: 'Guided setup, report delivery and a ranked to-do list',
    summary:
      'A step-by-step guide beside everything we ask you for, reports delivered to your inbox or your team\'s channels, and one list of next steps ordered by what each is worth.',
    highlights: [
      'Guided setup: a "Show me how" guide beside every ask (Search Console and Analytics access, proving your domain, mailboxes and their SPF, DKIM and DMARC records, publishing a page), with your own values ready to copy, tabs for your provider and "Send to a colleague"',
      'Report delivery: each report as it arrives, or a daily, weekly or monthly summary, by e-mail with its PDF or to a signed webhook that reads in Slack, Teams and Discord; a report marked not ready is held back with the reason, and a delivery log shows what went out',
      'Shared reports carry your business name and logo, and a report the run marked unfinished says so before the first figure',
      'One to-do list across audits, search, rankings, AI answers and links, ordered by impact, confidence and effort, each step showing the figure that put it there',
      'Pages losing traffic get a refresh written for them, but only when the fall is beyond normal variation and worse than the same weeks a year earlier; a seasonal dip is named and left alone',
      'Rank tracking follows every keyword you named, not only keyword ladder pages, and keyword ladders put searches that share Google\'s top results on one page',
      'Billing accuracy: cost estimates now match what runs really cost, and a finished run counts against your budget at its actual cost, not at what was reserved for it',
    ],
    features: ['guided-setup', 'report-delivery', 'reports', 'autopilot', 'site-tracking', 'keyword-ladders', 'content'],
    labels: ['Billing'],
  },
  {
    date: '2026-10-13',
    version: '3.1',
    title: 'Daily page monitoring, original content and shareable reports',
    summary:
      'Your key pages are checked every morning, every page is tested for originality before it reaches you, keyword research starts from your own Search Console data, and a report can be shared with a link that expires.',
    highlights: [
      'Daily checks of your key pages (status, redirects, noindex, canonical, title and robots.txt) with same-day alerts, and a fix you mark done is re-checked the next morning',
      'Originality check: a page that matches more than 15% of one competitor page word for word goes back to the editor, and two of your own pages saying the same thing are flagged',
      'Every page arrives with its three images made, and with a coverage target read from the best page in the results, listing the subtopics your draft still misses',
      'Keyword research seeded from the searches you already appear for, with traffic marked measured or modelled, searches that share the same results grouped onto one page, and your topic radius in every plan',
      'Share links: one report, read-only, no account needed, expiring on the day you choose and revocable at any time; and a pre-release check your build can call to stop a release that would take a page out of Google',
      'Charts marked with the pages you published, your fixes and Google\'s updates, and every figure labelled with its source, period and sample size',
      'A style guide for your brand name, spelling and banned words, applied to every page, and Microsoft 365 or Gmail connected for outreach without storing a password',
    ],
    features: ['technical-audits', 'content', 'keyword-research', 'site-tracking', 'reports', 'link-building'],
  },
  {
    date: '2026-10-12',
    version: '3.0',
    major: true,
    title: 'Accuracy release',
    tagline: 'Pages, rank checks, audits and outreach checked against the live web before they reach you.',
    summary:
      'Pages, rank checks, audits and outreach are now checked against the live web before they reach you, and a data source that fails is named in the report instead of quietly lowering a number.',
    ...grouped([
      {
        heading: 'Content',
        items: [
          'A weekly list of the pages your website already has, so a search one of them answers gets a refresh instead of a competing second page',
          'Every figure in a written page is looked up in the source it cites, and links point only to pages that are live; anything unverified is handed to you to confirm',
          'The pile-up guard counts every page waiting to be published, keyword ladder pages included, and names them when writing pauses',
        ],
      },
      {
        heading: 'Rankings and audits',
        items: [
          'Rank checks record the whole results page: AI Overviews and whether they cite you, featured snippets, the sites on page one, share of voice, and your main keywords on a phone as well as a desktop',
          'Audits report Core Web Vitals from real Chrome visitors per page type, on phone and desktop, and rank every finding by the traffic it puts at risk',
        ],
      },
      {
        heading: 'Outreach and reliability',
        items: [
          'Outreach refuses prospects that could never link to you and checks every draft before it reaches your approval queue: no unsupported claims, nothing left in brackets, one clear ask',
          'Every outside request is retried, a provider error disguised as a success is sent again, what still fails is named in the report, and failure alerts reach a second channel that does not depend on e-mail',
        ],
      },
    ]),
    features: ['content', 'keyword-ladders', 'keyword-research', 'site-tracking', 'technical-audits', 'link-building', 'ai-visibility', 'autopilot'],
    labels: ['Reliability'],
  },
  {
    date: '2026-10-11',
    version: '2.2',
    title: 'AI growth and link building',
    summary:
      'Two weekly loops that act on what the monitors find: AI growth works to get you named in AI answers, and link building turns openings into pitches sent from your own mailbox once you approve them.',
    highlights: [
      'New and updated pages sent to Bing Webmaster Tools every week, and through IndexNow once your key file is up',
      'An AI-readiness score for your key pages, and every question you lose in AI answers turned into one action: a new answer page, a refresh, or the keyword ladder page for the same search',
      'The exact pages AI cites without naming you, the competitors they name and a drafted pitch for each, plus a monthly Wikidata check',
      'New link openings every week: journalist requests, resource pages, broken links, your own old addresses that now fail, and a checklist of the directories worth being on',
      'Up to three contacts per prospect on its own domain, the page of yours to point to and the link text to ask for, with a first e-mail and two follow-ups sent on weekdays from your mailbox after approval',
      'Replies read for you: the sequence stops, an out-of-office moves the next step, a "no" is honoured for good, and a suggested answer states only what is on file',
      'Link farms recognised as networks and set aside together as spam, with no alerts and every one listed for your disavow review',
    ],
    features: ['ai-growth', 'ai-visibility', 'link-building', 'backlinks'],
  },
  {
    date: '2026-10-08',
    version: '2.1',
    title: 'AI search visibility and backlinks from every source',
    summary:
      'AI visibility measured with sound statistics and tied to revenue, and one backlink ledger built from many sources, with every link checked by us before it counts as lost.',
    highlights: [
      'A panel of up to 50 buyer questions built from real AI-answer data and your Search Console queries, with mention and citation rates, 95% ranges, share of voice and a visibility score',
      'A daily AI Pulse that alerts only on statistically real changes',
      'Visits, key events and revenue from AI referrals in GA4, and the sentiment and wrong claims about your business in AI answers',
      'A weekly check that the AI crawlers can reach your site, including llms.txt',
      'One link ledger from nine sources, including Bing Webmaster Tools, Search Console links, GA4 referrals, the Common Crawl web graph and a commercial link index',
      'Our own check of every link (rel, placement, noindex and canonical); a link counts as lost only after two misses, with the reason',
      'SEO, referral and brand value per link, scored prospects with follow-ups, uploads of link exports from other tools, and a free-sources mode that costs nothing to run',
    ],
    features: ['ai-visibility', 'backlinks'],
  },
  {
    date: '2026-10-03',
    version: '2.0',
    major: true,
    title: 'Web app and multi-ladder pipeline',
    tagline: 'One web app for your whole company, and a pipeline that runs several keyword ladders at once.',
    summary:
      'Every analysis, dashboard and report in one web app for your whole company, with a pipeline that runs several keyword ladders at once.',
    ...grouped([
      {
        heading: 'Workspace',
        items: [
          'Companies with owner, admin, member and viewer roles, and invitations',
          'Sign-up with e-mail or Google, and a seven-step onboarding with website ownership verification',
          'The cost of every run shown before it starts',
        ],
      },
      {
        heading: 'Dashboards',
        items: ['Dashboards per website: overview, search, rankings, content, technical health, AI visibility, backlinks and alerts'],
      },
      {
        heading: 'Pipeline',
        items: [
          'Several keyword ladders at once, each on Auto or Manual, paused or reordered as you choose, with a four-week calendar and a "Needs you" list',
          'Difficulty for your site with Direct, Short and Full plans, no keyword overlap between ladders, and a guard against unpublished pages piling up',
        ],
      },
    ]),
    features: ['enterprise', 'reports', 'autopilot', 'keyword-ladders', 'keyword-research'],
    labels: ['Platform'],
  },
  {
    date: '2026-10-02',
    version: '1.2',
    title: 'Site tracking, content cadence and growth monitors',
    summary:
      'Weekly tracking of search and traffic, blog posts on a schedule, author profiles that show real expertise, and monitors that watch AI visibility, backlinks and site health between reports.',
    highlights: [
      'Weekly Search Console, GA4, Google Trends and rank checks per website, with Search Console alerts and a monthly check-in',
      'Blog posts on a weekly schedule, picked from ladder pages, striking-distance keywords and rising trends, each delivered as HTML, Markdown and metadata with a three-image plan',
      'A business profile with author, expert reviewer and business details, shown as a byline, an author box and Person schema on every page',
      'Hub pages, case studies, local pages and video pages, with a proof library of case studies that later pages can cite',
      'Weekly buyer questions across AI engines with mention rate, citation rate and share of voice, and a weekly lost-link watch with a monthly backlink report',
      'Monthly audits with a brand and entity check, what changed since the last audit, and a fix pack: robots.txt, llms.txt, redirects, schema and internal links',
      'No repeated paid work: results that cannot have changed are reused, with a full audit at least every 60 days',
    ],
    features: ['site-tracking', 'autopilot', 'content', 'ai-visibility', 'backlinks', 'technical-audits', 'reports'],
  },
  {
    date: '2026-10-01',
    version: '1.1',
    title: 'Keyword ladders',
    summary: 'Rank for a hard keyword by climbing to it one supporting page at a time.',
    highlights: [
      'A plan of supporting pages that link up to the head term',
      'Weekly rank tracking for every rung',
      'WordPress drafts for each page',
    ],
    features: ['keyword-ladders'],
  },
  {
    date: '2026-09-30',
    version: '1.0',
    major: true,
    title: 'Core SEO engine',
    tagline: 'Research, writing, audits and reports as one system.',
    summary: 'Research, writing, audits and reports as one system, each step checked before it moves on.',
    ...grouped([
      {
        heading: 'Research and writing',
        items: ['Keyword research with a verdict per keyword', 'Long-form articles written, critiqued and edited by AI, then checked by SEO quality assurance'],
      },
      {
        heading: 'Audits and reports',
        items: ['Technical site audits with page speed and site structure', 'A full SEO report as PDF or Word'],
      },
    ]),
    features: ['keyword-research', 'content', 'technical-audits', 'reports'],
  },
];
