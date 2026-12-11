// ---- LADDER PACKAGE (2026-11-09, docs/keyword-intel-2026-11-08/fixes/LADDER.md): the five ladder rules, ONE copy ----
// Production (2026-10-22 .. 11-08, R3_PROD_OUTPUTS.md F1 F6 F7 F9): three rungs of techand.ai's ERP ladder, the main page included, were written onto
// ONE blog address (/insights/is-microsoft-dynamics-365-an-erp-system); the CRM ladder's main page pointed at "/dynamics-365-crm-uae-2", a copy
// of the live CRM page; a rung the verdict called AVOID was written and published because ladder page runs carry force_content; a rung sat
// in "writing" for days after its run died; devaicon.com's "ai automation solutions gcc" was measured in Pakistan. The rules:
//   1. one search, one address: two rungs never share a target, a rung whose address already answers its search improves that page, and the
//      main page is never a blog / insights address or a "-2" / "-copy" variant of a live page (addresses compared without scheme / www);
//   2. the rungs step towards the main keyword (stage: problem, solution, compare, hire); a plan with no compare / hire rung before the main
//      page is re-planned from its own pool, and a pure definition ("what is a crm company") is a rung only when its results page is
//      informational (guides) and it links to the main page;
//   3. the market is the website's market, or the market the keyword names ("gcc", "uae", "dubai" -> AE); never another country;
//   4. an AVOID verdict, or a score clearly under the line (40), stops the rung: no page is written until the client says "Write it anyway";
//   5. a rung "writing" for longer than three times its expected time (at least 60 minutes) with nothing of its run still alive is closed as
//      failed with its reason, so the next rung can go.
// Inlined into Ladder Plan, Ladder Duplicate (Words), Parse Verdict's ladder stop (Ladder Row Written), Cadence Plan, Publish Candidates and
// Publish Check (through _publish_rows.js); the app runs the same source (app/shared/src/ladder-rules.generated.js, ladder_rules_app.py) for
// its warnings, its rung reasons and its stuck-rung watcher. Pure: no clock (pass `now`), no table, no network. Needs fitPlaces
// (_fit_gate.js) only for the market rule; everything else stands alone.
const LRU = (() => {
  const S = (v) => String(v == null ? '' : v).trim();
  const low = (v) => S(v).toLowerCase();
  const CFG = {
    stuck_min_minutes: 60, stuck_eta_factor: 3, page_eta_minutes: 20,   // page runs take 15-19 minutes on production (2026-11-08)
    clear_score: 40,                                                    // Parse Verdict's "clearly low" line (HOLD CFG.clear)
    rank_keep_position: 30, rank_keep_impressions: 10,                  // review H5: a page that ranks for the main keyword keeps it
    blog_dirs: ['blog', 'blogs', 'insights', 'insight', 'articles', 'article', 'news', 'resources', 'resource', 'posts', 'post', 'learn', 'guides', 'guide', 'knowledge', 'academy', 'stories', 'magazine'],
    // the measurable markets (Normalize Input COUNTRIES): ISO-2 -> the country name the engine and the app use
    countries: { US: 'United States', GB: 'United Kingdom', CA: 'Canada', AU: 'Australia', NZ: 'New Zealand', IE: 'Ireland', PK: 'Pakistan', IN: 'India',
      AE: 'United Arab Emirates', SA: 'Saudi Arabia', SG: 'Singapore', ZA: 'South Africa', DE: 'Germany', FR: 'France', ES: 'Spain', IT: 'Italy',
      NL: 'Netherlands', BR: 'Brazil', MX: 'Mexico' },
  };
  const STAGES = ['problem', 'solution', 'compare', 'hire', 'info'];
  const COMMERCIAL = ['compare', 'hire'];

  // ---- addresses (rule 1) ----
  /** the comparable form of an address: no scheme, no www., no query / fragment, no trailing slash, lower case ('' for nothing) */
  const urlKey = (u) => low(u).replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const pathOf = (u) => { const k = urlKey(u); const i = k.indexOf('/'); return i < 0 ? '' : k.slice(i); };
  const segs = (u) => pathOf(u).split('/').filter(Boolean);
  // a language prefix (/en/, /ar-ae/) is not the first folder that says what the page is
  const LOCALE = /^[a-z]{2}(?:-[a-z]{2})?$/;
  /** a blog / insights / news ... address: its first folder (after a language prefix) is one of CFG.blog_dirs */
  const isBlog = (u) => { let s = segs(u); if (s.length > 2 && LOCALE.test(s[0])) s = s.slice(1); return s.length > 1 && CFG.blog_dirs.includes(s[0]); };
  // review L1 (2026-11-10): only suffixes that mean "another copy of the same page"; -new, -v9, a bare word like /windows-11 are not copies
  const COPY_RE = /^(.+?)-(copy(?:-\d+)?|\d|old|draft|backup|bak)$/;
  // a page title's own words: the brand after "|" / " - " dropped, joining words out, plurals folded (re-review N3: production's "-2" copy of
  // "Dynamics 365 CRM in Dubai & UAE: Sales and Service | Tech&" is titled "Dynamics 365 CRM Services UAE | Tech")
  const titleWords = (t) => { const x = low(t).split(/\s[|\u2013\u2014]\s|\s-\s/)[0] || ''; return wordsKey(x).split(' ').filter(Boolean); };
  const sameTitle = (a, b) => { const A = titleWords(a), Bw = new Set(titleWords(b)); if (!A.length || !Bw.size) return true;
    const short = A.length <= Bw.size ? A : [...Bw]; const long = A.length <= Bw.size ? Bw : new Set(A); return short.filter(w => long.has(w)).length >= Math.ceil(0.6 * short.length); };
  /** a "-2" / "-copy" / "-old" variant of another address of the site: -> the original's address, or ''. `known`: the site's pages, as
   *  addresses or { url, title }. A one-digit suffix counts only when the address without it is a page the site has AND, when both titles
   *  are known, they are the same page title (so /step-2 beside a different /step is not a copy); "-copy" always counts. */
  const copyOf = (u, known) => {
    const s = segs(u); if (!s.length) return '';
    const m = s[s.length - 1].match(COPY_RE); if (!m) return '';
    const base = urlKey(u).replace(/[^/]+$/, m[1]);
    const list = (Array.isArray(known) ? known : []).map(x => x && typeof x === 'object' ? { k: urlKey(x.url), url: S(x.url), title: S(x.title) } : { k: urlKey(x), url: S(x), title: '' }).filter(x => x.k);
    const orig = list.find(x => x.k === base), self = list.find(x => x.k === urlKey(u));
    // a one-digit suffix is a copy unless both titles are known and share under 60% of the shorter title's words (a different page)
    if (orig) { if (/^\d$/.test(m[2]) && orig.title && self && self.title && !sameTitle(orig.title, self.title)) return ''; return orig.url || base; }
    return /^copy/.test(m[2]) ? base : '';
  };
  // the same search in other words: every word kept, joining words dropped, a plural folded (the H2 target_guard rule of Ladder_Plan.js)
  const JOIN = new Set(['in', 'the', 'a', 'an', 'of', 'for', 'to', 'on', 'at', 'and', 'with', 'by', 'from']);
  const wordsKey = (kw) => [...new Set(low(kw).split(/[^a-z0-9؀-ۿ]+/).filter(t => t && !JOIN.has(t)).map(t => t.length > 3 ? t.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : t))].sort().join(' ');
  // CR23 (D2, 2026-11-23, techand.ai: "crm service provider" and "crm service provider in uae" were two searches, so two guides and the service
  // page they were meant to improve went live for one search): with a `market` (ISO-2 or country name), the words naming that market's OWN
  // country ("uae", "the emirates", "united arab emirates" for AE; never a bare "emirates") are dropped from both sides first. A city stays a word ("crm dubai" is not "crm")
  // and another country is another search ("crm service provider saudi arabia"). No market: every word kept, as before.
  const exactSame = (a, b, market) => { const x = low(a), y = low(b); if (!x || !y) return false; if (x === y) return true;
    if (S(market)) { const ka = marketKey(x, market); return !!ka && ka === marketKey(y, market); }
    const wa = wordsKey(x); return !!wa && wa === wordsKey(y); };
  // ---- CR26 U1 (client report 2026-11-26, devaicon.com I1; PLAN O2): ONE same-search decision, the three old rules are its parts ----
  // Three rules disagreed on "ai app development" vs "ai app development companies" (devaicon ladder lad_mw28vc20jc4w rungs 52 / 53): the words
  // rule of other ladders (LDUP.sameWords, 75% of the folded words: same), the exact rule (LRU.sameSearch: different) and the stored results
  // pages (SP.serpSame: unknown, the readings were Google's redirect links). The plan kept two rungs, the client got two pages for one search.
  // searchSame() is the one call; the old names are wrappers that keep their own answers exactly:
  //   exact   the same words (joining words out, plurals folded), with a market the words naming its own country ignored (LRU.sameSearch);
  //   results both searches read with 3+ results and 3 or more of their top 7 shared (SP.serpSame, the ladder's 40% cluster rule);
  //   words   (o.near only: a near form inside ONE plan, PLAN O2) 75% of the folded words shared (LDUP.sameWords) UNLESS both results pages
  //           were read with 5 or more real results each and share fewer than 2 of their top 7 (then Google answers them with other pages),
  //           or the words that differ name another kind of page (CFG.near_kind_words: calculator, template, jobs, course ...) or a number.
  // o: { market, near, exact (false: skip the words-equal test), serps ({ wordsKey: [top url keys] }, SP.serpIndex), urls_of ({ keyword:
  //      [urls] }, today's readings of Ladder Clusters), top (7) } -> { same, by: 'exact' | 'results' | 'words' | '', shared, of, known: [a, b], differ }
  // CR26 fix round (REVIEW_ENGINE M1, owner decision): near words alone join only when no stored results pages contradict them: two readings of
  // 5+ real results each that do not share 3 of their top 7 (the `results` rule's own bar) keep the searches apart (2 shared was "same by words")
  CFG.near_words = 0.75; CFG.serp_same_shared = 3; CFG.serp_split_shared = 3; CFG.serp_known_min = 5;
  CFG.word_families = [[/^consult/, 'consult'], [/^compan/, 'company'], [/^agenc/, 'agency'], [/^servic/, 'service'], [/^provid/, 'provider'], [/^firm/, 'firm'],
    [/^solution/, 'solution'], [/^develop/, 'develop'], [/^automat/, 'automat'], [/^implement/, 'implement'], [/^integrat/, 'integrat'], [/^special/, 'special']];
  // the words of _reach.js overlapTokens (one-letter and stop words out, a light stem), then the word families folded (LDUP.fam): the same tokens
  const NEAR_STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'for', 'to', 'in', 'on', 'with', 'by', 'at', 'from', 'near', 'me', 'vs', 'is', 'are', 'what', 'how', 'best', 'top', 'your', 'my']);
  const nearTokens = (s) => { const out = []; for (const t of String(s || '').toLowerCase().split(/[^a-z0-9]+/)) { if (t.length <= 1 || NEAR_STOP.has(t)) continue;
    const w = t.replace(/ies$/, 'y').replace(/(ing|ed|es|s)$/, '').replace(/[^a-z0-9]/g, ''); if (w && !out.includes(w)) out.push(w); } return out; };
  const famOf = (s) => [...new Set(nearTokens(s).map(t => { for (const [re, f] of CFG.word_families) if (re.test(t)) return f; return t; }))];
  const jaccard = (a, b) => { if (!a.length || !b.length) return 0; const sb = new Set(b); const c = a.filter(t => sb.has(t)).length; return c / (a.length + b.length - c); };
  /** LDUP.sameWords, the same answer: the same keyword, or 75% of the folded words shared */
  const wordsNear = (a, b) => { const ka = low(a), kb = low(b); if (!ka || !kb) return false; return ka === kb || jaccard(famOf(ka), famOf(kb)) >= CFG.near_words; };
  /** the top results two readings share: lists of address keys (or urls) -> { shared, of, known: [na, nb] } (Google's own links never count) */
  const serpShared = (A, B, top) => { const n = Math.min(7, Number(top) || 7);
    const clean = (l) => [...new Set((Array.isArray(l) ? l : []).map(u => urlKey(u)).filter(k => k && !/(^|\.)google\./.test(k.split('/')[0])))].slice(0, n);
    const a = clean(A), b = clean(B); const sb = new Set(b); return { shared: a.filter(k => sb.has(k)).length, of: n, known: [a.length, b.length] }; };
  // a near form whose extra words name ANOTHER KIND of page (a calculator, a template, jobs, a course ...) is another search: the words rule
  // joins "ai app development" with "ai app development companies", never "uae e invoicing penalties" with "e invoicing penalty calculator uae"
  CFG.near_kind_words = ['calculator', 'calculators', 'template', 'templates', 'checklist', 'checklists', 'generator', 'tool', 'tools', 'example', 'examples',
    'sample', 'samples', 'pdf', 'download', 'free', 'course', 'courses', 'training', 'certification', 'certificate', 'jobs', 'job', 'salary', 'salaries', 'career',
    'careers', 'vs', 'versus', 'alternative', 'alternatives', 'login', 'definition', 'meaning', 'news',
    // CR26 fix round (M1): words that change the intent ("erp software price uae" is not "erp software uae")
    'price', 'prices', 'pricing', 'cost', 'costs', 'fee', 'fees', 'quote', 'quotes', 'rate', 'rates', 'cheap', 'cheapest'];
  // a phrase that changes the intent ("near me": both words are stop words of the near rule)
  CFG.near_kind_phrases = [/\bnear me\b/];
  const kindApart = (a, b) => { const A = new Set(low(a).split(/[^a-z0-9]+/).filter(Boolean)), B = new Set(low(b).split(/[^a-z0-9]+/).filter(Boolean));
    const extra = [...A].filter(w => !B.has(w)).concat([...B].filter(w => !A.has(w)));
    // a number that differs is another search too ("e invoicing phase 1 uae" / "phase 2 e invoicing in uae"): the words rule drops one-letter tokens
    if (CFG.near_kind_phrases.some(re => re.test(low(a)) !== re.test(low(b)))) return true;
    return extra.some(w => CFG.near_kind_words.includes(w) || /\d/.test(w)); };
  const listOf = (kw, x) => { const s = (x.serps || {})[wordsKey(kw)]; if (Array.isArray(s)) return s; const u = (x.urls_of || {})[low(kw)]; return Array.isArray(u) ? u : null; };
  const searchSame = (a, b, o) => {
    const x = o || {}; const none = { same: false, by: '', shared: null, of: null, known: null, differ: false };
    if (!low(a) || !low(b)) return none;
    if (x.exact !== false && exactSame(a, b, x.market)) return { ...none, same: true, by: 'exact' };
    const A = listOf(a, x), B = listOf(b, x); const sh = A && B ? serpShared(A, B, x.top) : null;
    if (sh && sh.known[0] >= 3 && sh.known[1] >= 3 && sh.shared >= CFG.serp_same_shared) return { ...none, same: true, by: 'results', shared: sh.shared, of: sh.of, known: sh.known };
    if (x.near && wordsNear(a, b) && !kindApart(a, b)) {
      const differ = !!sh && sh.known[0] >= CFG.serp_known_min && sh.known[1] >= CFG.serp_known_min && sh.shared < CFG.serp_split_shared;
      return differ ? { ...none, differ: true, shared: sh.shared, of: sh.of, known: sh.known } : { ...none, same: true, by: 'words', shared: sh ? sh.shared : null, of: sh ? sh.of : null, known: sh ? sh.known : null };
    }
    return sh ? { ...none, shared: sh.shared, of: sh.of, known: sh.known } : none; };
  /** the exact rule (CR23 D2, market-aware): a wrapper of searchSame, the same answer as before */
  const sameSearch = (a, b, market) => searchSame(a, b, { market }).by === 'exact';
  /** why two keywords are one page, in plain words (the plan's notes) */
  const sameText = (m, a, b) => !m || !m.same ? '' : m.by === 'exact' ? '"' + a + '" is the same search as "' + b + '"'
    : m.by === 'results' ? 'Google shows ' + m.shared + ' of the same top ' + m.of + ' pages for "' + a + '" and "' + b + '"'
    : '"' + a + '" and "' + b + '" are the same search in other words' + (!m.known || Math.min(m.known[0], m.known[1]) < CFG.serp_known_min ? ' (their results pages could not tell them apart)' : '');
  /** who already holds an address: owners [{ url, keyword, supporting?: [..], ladder_id?, by? }] -> the owner of `url` whose search is NOT
   *  `keyword` (nor one of its supporting keywords), or null. The same search may always improve its own page. */
  const ownerOf = (url, keyword, owners, mine, market) => {   // CR23 (D2): `market` makes the same search market-aware
    const k = urlKey(url); if (!k) return null;
    const kws = [keyword, ...(Array.isArray(mine) ? mine : [])].map(low).filter(Boolean);
    for (const o of (Array.isArray(owners) ? owners : [])) {
      if (!o || urlKey(o.url) !== k || !S(o.keyword)) continue;
      const theirs = [o.keyword, ...(Array.isArray(o.supporting) ? o.supporting : String(o.supporting || '').split(','))].map(low).filter(Boolean);
      if (kws.some(a => theirs.some(b => sameSearch(a, b, market)))) continue;   // the same search: its own page (another owner may still hold it)
      return o;
    }
    return null;
  };
  /** the address a new page gets on the site: home + folder + slug(keyword), with the site's trailing-slash form. `folder` (client report
   *  2026-11-17 F4): the site's folder for this kind of page (folderFor(...).folder, e.g. '/services/'); none or '/' = the root, as before */
  const plannedUrl = (home, keyword, slash, folder) => { const h = S(home).replace(/\/+$/, ''); const sl = low(keyword).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const f = S(folder && typeof folder === 'object' ? folder.folder : folder).replace(/^\/*/, '/').replace(/\/+$/, '');
    return h && sl ? h + (f && f !== '/' ? f : '') + '/' + sl + (slash ? '/' : '') : ''; };

  // ---- client report 2026-11-17 (F4, devaicon.com): the address of a new page follows the site ----
  // Every address our ladders planned for devaicon.com was at the root (/ai-app-development) while its service pages live under /services/ and
  // its articles under /insights/: the client published five of six elsewhere and moved its own pages into /services/ with 301s. A new page
  // now goes where the site puts that kind of page. Two kinds: `service` (service, product, landing, local, category and pillar pages, the
  // main page of a ladder) and `article` (guides, blog posts, comparisons, case studies, FAQ and AI answer pages). Evidence, newest habit first:
  //   1. where the client published the pages WE wrote of that kind (the content log's live address, after a permanent redirect the client
  //      made) and where it moved its own pages (its 301s, the target's folder): the client's own choice;
  //   2. else the live inventory (sitemap / seo_pages, pages answering): articles = the blog folder holding most of them, services = the
  //      folder (or the root) holding most pages that are neither articles nor company pages (about, contact, careers, legal ...).
  // A folder is used only with at least 3 pages behind it and 60% of them; else the root, as before (no change for a site we cannot read).
  // A service page is never planned in a blog folder (rule 1). Pure: callers pass what they have read.
  CFG.folder_min = 3; CFG.folder_share = 0.6;
  CFG.company_segs = ['about', 'about-us', 'company', 'contact', 'contact-us', 'careers', 'career', 'jobs', 'team', 'people', 'privacy', 'privacy-policy', 'cookies',
    'cookie-policy', 'terms', 'terms-of-service', 'terms-and-conditions', 'legal', 'policies', 'imprint', 'impressum', 'disclaimer', 'accessibility', 'sitemap',
    'login', 'signin', 'sign-in', 'register', 'signup', 'account', 'cart', 'checkout', 'search', 'thank-you', 'thanks', 'security', 'author', 'authors', 'tag', 'tags', 'category'];
  // CR17 review R5 (M2): only a folder whose name says it holds what the business sells is a folder of SERVICE pages. Every other folder
  // (case studies, portfolio, work, projects, clients, industries, docs, help, locations, events, press, careers ...) is neither kind, so it
  // never decides where a new service page goes (9 /case-studies/ pages beside 3 /services/ pages planned "/case-studies/ai-app-development").
  // The root still counts for service pages (techand.ai keeps them there). Evidence of 17 Nov 2026: devaicon.com /services/ (its service
  // pages), /capabilities/ (its service groups), /industries/ (industry pages, not services); techand.ai /whatwedo/ and /capabilities/.
  CFG.service_dirs = ['services', 'service', 'our-services', 'solutions', 'solution', 'products', 'product', 'capabilities', 'capability', 'offerings', 'offering',
    'what-we-do', 'whatwedo', 'expertise', 'practice-areas'];
  const ARTICLE_TYPE = /guide|blog|post|article|compar|case stud|faq|answer|news|how.?to|review/;
  /** the kind of a page type: 'article' (guides, posts, comparisons, case studies, FAQ, AI answers) or 'service' (everything else) */
  const classOf = (pageType) => (ARTICLE_TYPE.test(low(pageType)) ? 'article' : 'service');
  /** the folder of an address: '/services/' for /services/x, '/' for /x ('' for no address or the home page) */
  const folderOf = (u) => { const s = segs(u); if (!s.length) return ''; return '/' + s.slice(0, -1).map(x => x + '/').join(''); };
  const blogFolder = (f) => { let s = S(f).split('/').filter(Boolean); if (s.length > 1 && LOCALE.test(s[0])) s = s.slice(1); return s.length > 0 && CFG.blog_dirs.includes(s[0]); };
  const companyPage = (u) => { const s = segs(u); if (!s.length) return true; let a = s; if (a.length > 1 && LOCALE.test(a[0])) a = a.slice(1);
    return CFG.company_segs.includes(a[0]) || /^(?:about|contact)-/.test(a[0]); };
  const gone = (st) => Number(st) >= 300;   // 0 / empty = never read (a sitemap page): it counts as live
  /** the kind of page a folder holds: 'article' (a blog folder), 'service' (the root, or a folder of CFG.service_dirs), '' (neither: case
   *  studies, industries, docs ... never decide where a new page goes). A language prefix is skipped. */
  // a language root (/en/x beside /ar/x) is the root of that language: service pages there count as at the root (a two-letter folder that is
  // not a common language, such as /ai/ or /hr/, is a folder like any other)
  const LANG_ROOT = /^(?:en|ar|fr|de|es|it|nl|pt|ur|hi|zh|ja|ko|ru|tr)(?:-[a-z]{2})?$/;
  const folderKind = (f) => { let s = S(f).split('/').filter(Boolean); if (!s.length || (s.length === 1 && LANG_ROOT.test(s[0]))) return 'service'; if (s.length > 1 && LOCALE.test(s[0])) s = s.slice(1);
    return CFG.blog_dirs.includes(s[0]) ? 'article' : CFG.service_dirs.includes(s[0]) ? 'service' : ''; };
  // review R5 (L5): a dated or category blog path (/blog/2024/05/x, /blog/news/x) votes for the blog folder itself, so the site's habit is
  // not split by month or category; a language prefix stays (/en/blog/)
  const voteFolder = (f) => { const s = S(f).split('/').filter(Boolean); if (!blogFolder(f)) return f; const n = s.length > 1 && LOCALE.test(s[0]) ? 2 : 1; return '/' + s.slice(0, n).join('/') + '/'; };
  /** pageType: the new page's type; ev: { published: [{ url, page_type }] (our pages the client published: content log / published ladder rows),
   *  moves: [{ from, to }] (the client's permanent redirects), pages: [{ url, http_status? } | url] (the live inventory) }
   *  -> { folder ('/' = the root), kind ('service' | 'article'), basis ('published' | 'inventory' | 'default'), votes, of, why ('' at the root) } */
  const folderFor = (pageType, ev) => {
    const x = ev || {}; const kind = classOf(pageType);
    const pages = (Array.isArray(x.pages) ? x.pages : []).map(p => p && typeof p === 'object' ? { url: S(p.url), st: p.http_status } : { url: S(p), st: null }).filter(p => p.url);
    const bad = new Set(pages.filter(p => gone(p.st)).map(p => urlKey(p.url)));
    const moveTo = new Map();
    // review R5 (L4): only the site's own permanent moves (301 / 308 on the same host; a move with no status given is taken as read): a
    // redirect to another website or a temporary one says nothing about where this site keeps its pages
    const hostK = (k) => k.split('/')[0];
    for (const m of (Array.isArray(x.moves) ? x.moves : [])) { const a = urlKey(m && m.from), b = urlKey(m && m.to); const st = m && m.status != null && S(m.status) !== '' ? Number(m.status) : 0;
      if (a && b && hostK(a) === hostK(b) && pathOf(a) !== pathOf(b) && pathOf(b) && (!st || st === 301 || st === 308)) moveTo.set(a, S(m.to)); }
    const fits = (f) => kind === 'article' || !blogFolder(f);
    const pick = (votes, basis) => {   // votes: Map(url key -> folder)
      const by = new Map(); for (const f of votes.values()) by.set(f, (by.get(f) || 0) + 1);
      const of = votes.size; const top = [...by.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
      if (!top || of < CFG.folder_min || top[1] < CFG.folder_share * of) return null;
      const what = kind === 'article' ? 'guides and articles' : 'service pages';
      const where = top[0] === '/' ? 'at the top level of the site' : 'under ' + top[0];
      return { folder: top[0], kind, basis, votes: top[1], of,
        why: top[0] === '/' ? '' : 'your ' + what + ' live ' + where + ' (' + top[1] + ' of the ' + of + (basis === 'published' ? ' you published or moved' : ' on your website') + ')' };
    };
    // 1. the client's own choices: our pages it published (at the address they answer now) and its own moves
    const direct = new Map();
    for (const p of (Array.isArray(x.published) ? x.published : [])) {
      if (!p || classOf(p.page_type) !== kind) continue;
      const k0 = urlKey(p.url); if (!k0) continue;
      const u = moveTo.get(k0) || S(p.url); const k = urlKey(u);
      if (!pathOf(u) || (bad.has(k) && !moveTo.has(k0))) continue;   // a page that no longer answers (and was not moved) says nothing
      const f = folderOf(u); if (f && fits(f)) direct.set(k, voteFolder(f));
    }
    for (const [from, to] of moveTo) { const f = folderOf(to); if (!f || companyPage(to) || folderOf(from) === f) continue;
      if (folderKind(f) !== kind) continue; direct.set(urlKey(to), voteFolder(f)); }
    const d = pick(direct, 'published'); if (d) return d;
    // 2. the live inventory: a folder index page (/insights beside /insights/x) and company pages are not pages of either kind
    const live = pages.filter(p => !gone(p.st) && pathOf(p.url));
    const dirs = new Set(live.map(p => folderOf(p.url)).filter(f => f && f !== '/'));
    const inv = new Map();
    for (const p of live) { const k = urlKey(p.url); if (inv.has(k) || companyPage(p.url) || dirs.has(pathOf(p.url) + '/')) continue;
      const f = folderOf(p.url); if (!f || folderKind(f) !== kind) continue; inv.set(k, voteFolder(f)); }
    const i = pick(inv, 'inventory'); if (i) return i;
    return { folder: '/', kind, basis: 'default', votes: 0, of: direct.size || inv.size, why: '' };
  };
  /** review R5 (M1): the evidence folderFor reads, built ONE way by every caller (Cadence Plan, the app's cadence mirror and its Write now):
   *  logs: the website's content-log rows, ladders: its ladder rows, pages: its page inventory (seo_pages rows). Ladder Plan adds the moves. */
  const folderEvidence = (logs, ladders, pages) => ({
    published: [...(Array.isArray(logs) ? logs : []).filter(l => l && S(l.status) === 'published' && S(l.published_url)).map(l => ({ url: S(l.published_url), page_type: S(l.page_type) })),
      ...(Array.isArray(ladders) ? ladders : []).filter(r => r && S(r.status) === 'published' && S(r.target_url)).map(r => ({ url: S(r.target_url), page_type: S(r.page_type) }))],
    pages: (Array.isArray(pages) ? pages : []).filter(p => p && S(p.url)).map(p => ({ url: S(p.url), http_status: p.http_status })) });
  /** the page type a ladder row is placed by: its main page (rung 4) is the page people choose a provider on, a service page */
  const rowType = (r) => (Number((r || {}).rung) === 4 ? 'Service Page' : S((r || {}).page_type) || 'Service Page');
  /** review R5 (M1): a rung planned at the ROOT (its address is the root address of its keyword) before the folder rule, not written, not
   *  published, not merged, on a site that keeps that kind of page in a folder: -> its folder address (`fo`: folderFor for its kind), or ''
   *  when it keeps its address. The one rule for the weekly pages, their hub and sibling links, "Write now" and "Coming up". */
  const folderAddress = (row, fo) => { const r = row || {}; const was = S(r.target_url); const exists = r.page_exists === true || r.page_exists === 'true';
    const f = S(fo && typeof fo === 'object' ? fo.folder : fo);
    if (!was || exists || !f || f === '/' || ['published', 'merged'].includes(S(r.status))) return '';
    const home = (was.match(/^https?:\/\/[^\/?#]+/i) || [''])[0]; const slash = /\/$/.test(was);
    if (!home || urlKey(was) !== urlKey(plannedUrl(home, r.keyword, slash))) return '';
    const nu = plannedUrl(home, r.keyword, slash, f); return nu && urlKey(nu) !== urlKey(was) ? nu : ''; };
  /** review H5: does this address already rank for the main keyword? o: { rank: { position, url } (the rank check or the ranked pull),
   *  pages: [{ url, queries: [{ query, impressions, position }] }] (Search Console per page) } -> true when the rank reading puts this
   *  address at position <= 30, or Search Console shows it for a search holding every word of the keyword at position <= 30 or with
   *  10+ impressions. A page that ranks is improved, never left for a competing new page. */
  const ranksFor = (url, keyword, o) => {
    const x = o || {}; const k = urlKey(url); if (!k) return false;
    const r = x.rank || null; const rp = r ? Number(r.position) : NaN;
    if (r && Number.isFinite(rp) && rp >= 1 && rp <= CFG.rank_keep_position && (!S(r.url) || urlKey(r.url) === k)) return true;
    const want = wordsKey(keyword).split(' ').filter(Boolean); if (!want.length) return false;
    for (const p of (Array.isArray(x.pages) ? x.pages : [])) {
      if (!p || urlKey(p.url) !== k) continue;
      for (const q of (Array.isArray(p.queries) ? p.queries : [])) {
        const have = new Set(wordsKey((q || {}).query || (q || {}).keyword).split(' '));
        if (!want.every(w => have.has(w))) continue;
        const pos = Number((q || {}).position), imp = Number((q || {}).impressions) || 0;
        if ((Number.isFinite(pos) && pos >= 1 && pos <= CFG.rank_keep_position) || imp >= CFG.rank_keep_impressions) return true;
      }
    }
    return false;
  };
  /** rule 1 for the MAIN page: a blog address, or a copy of a live page, is never its target. -> null (fine) or { reason, was, to, exists }:
   *  a copy points back to the original page (improve it); a blog address gets the commercial page the site has (`commercial`, a URL
   *  found by the caller among non-blog pages), else a new page at `planned`. */
  const headTarget = (url, o) => {
    const opt = o || {}; const u = S(url); if (!u) return null;
    // production review 2026-11-12 (F-05): the home page is never a ladder's main page (it would be rewritten): a new page at `planned`
    if (/^(?:\/[a-z]{2}(?:-[a-z]{2})?)?$/.test(pathOf(u))) return { reason: 'home', was: u, to: S(opt.planned), exists: false, text: 'the home page is never rewritten as the main page of a ladder: it gets its own page at ' + S(opt.planned).replace(/^https?:\/\/[^\/]+/i, '') };
    const orig = copyOf(u, opt.known || []);
    if (orig) return { reason: 'copy', was: u, to: S(orig).startsWith('http') ? S(orig) : (S(opt.home).replace(/\/+$/, '') + pathOf(orig)), exists: true,
      text: u.replace(/^https?:\/\/[^\/]+/i, '') + ' is a copy of ' + pathOf(orig) + ', a page your website already has: the main page improves that page instead of a second copy' };
    if (isBlog(u)) { const c = S(opt.commercial);
      return c ? { reason: 'blog', was: u, to: c, exists: true, text: 'the main page is a page people choose a provider on, not a blog post: ' + c.replace(/^https?:\/\/[^\/]+/i, '') + ' improves instead of ' + u.replace(/^https?:\/\/[^\/]+/i, '') }
        : { reason: 'blog', was: u, to: S(opt.planned), exists: false, text: 'the main page is a page people choose a provider on, not a blog post (' + u.replace(/^https?:\/\/[^\/]+/i, '') + '): it gets its own page at ' + S(opt.planned).replace(/^https?:\/\/[^\/]+/i, '') }; }
    return null;
  };
  /** rule 1 inside one plan: pages [{ keyword, target_url, exists, rung, supporting }] in plan order (the main page first) -> { pages, moved }.
   *  Two pages on one address: the first keeps it; a later page of the SAME search joins it as a supporting keyword, any other gets its own
   *  new address (`planned(keyword)`). */
  const oneUrl = (pages, planned, market, same) => {   // CR23 (D2): `market` makes the same search market-aware
    // CR26 U1 (PLAN O2): `same` (a, b) -> searchSame's answer, when the plan joins near forms of one search (the caller's own rule, one decision)
    const isSame = (a, b) => { if (typeof same !== 'function') return { same: sameSearch(a, b, market), by: 'exact' }; const m = same(a, b); return m && typeof m === 'object' ? m : { same: !!m, by: 'exact' }; };
    const seen = new Map(); const out = []; const moved = [];
    for (const p of (Array.isArray(pages) ? pages : [])) {
      const k = urlKey(p && p.target_url); if (!p || !k) { out.push(p); continue; }
      const o = seen.get(k);
      if (!o) { seen.set(k, p); out.push(p); continue; }
      const sm = isSame(o.keyword, p.keyword);
      if (sm.same) { o.supporting = [...new Set([...(o.supporting || []), p.keyword, ...(p.supporting || [])])]; moved.push({ keyword: p.keyword, to: o.keyword, url: o.target_url, how: 'joined', by: sm.by || 'exact',
        text: (sm.by && sm.by !== 'exact' ? sameText(sm, p.keyword, o.keyword) : '"' + p.keyword + '" is the same search as "' + o.keyword + '"') + ', so it is a supporting keyword of that page' }); continue; }
      const nu = typeof planned === 'function' ? S(planned(p.keyword)) : '';
      if (!nu || seen.has(urlKey(nu))) { moved.push({ keyword: p.keyword, to: o.keyword, url: o.target_url, how: 'dropped', text: '"' + p.keyword + '" had the same address as "' + o.keyword + '" and no address of its own could be made, so it waits' }); continue; }
      moved.push({ keyword: p.keyword, from: p.target_url, url: nu, how: 'own address', text: '"' + p.keyword + '" had the same address as "' + o.keyword + '" (' + pathOf(p.target_url) + '): one search, one page, so it gets its own page at ' + pathOf(nu) });
      Object.assign(p, { target_url: nu, exists: false, status: 'new', existing_source: null, existing_confidence: null, existing_evidence: '' });
      seen.set(urlKey(nu), p); out.push(p);
    }
    return { pages: out, moved };
  };

  // ---- the buyer's stage (rule 2) ----
  const Q_START = /^(?:what|who|why|when|where|which|is|are|does|do|can|should|will|how)\b/;
  const W_COMPARE = /\b(?:best|top|vs|versus|alternatives?|compare|comparison|comparing|pricing|prices?|costs?|fees?|quotes?|reviews?|rated|cheapest|affordable|rankings?|list of)\b/;
  const W_HIRE = /\b(?:compan(?:y|ies)|agenc(?:y|ies)|firms?|providers?|partners?|consultants?|consultanc(?:y|ies)|contractors?|developers?|vendors?|integrators?|resellers?|specialists?|experts?|freelancers?|hire|hiring|near me|services|consulting)\b|\b(?:consulting|implementation|development|support|migration|integration|outsourcing) services?\b/;
  const W_PROBLEM = /\b(?:deadlines?|penalt(?:y|ies)|fines?|mandate|mandatory|requirements?|compliance|compliant|regulations?|law|laws|problems?|issues?|errors?|not working|fix|risks?|challenges?|obligations?)\b/;
  const W_SOLUTION = /\b(?:software|system|systems|platform|platforms|tools?|solutions?|apps?|applications?|modules?|features?|implementation|migration|integration|upgrade|automation|development|hosting|cloud|erp|crm|hrms|lms|setup|service)\b/;
  const W_DEFINE = /^(?:what (?:is|are|does)|what's|whats|define|definition of|meaning of)\b/;
  const W_SELLER_NOUN = /\b(?:compan(?:y|ies)|agenc(?:y|ies)|firms?|providers?|partners?|consultants?|consultanc(?:y|ies)|vendors?|integrators?|specialists?)\b/;
  /** the stage of a search: a stored KI stage when there is one, else the words, else the intent the research gave -> one of STAGES */
  const stageOf = (keyword, intent, stored) => {
    const st = low(stored); if (STAGES.includes(st)) return st;
    const k = low(keyword).replace(/[^a-z0-9؀-ۿ&]+/g, ' ').trim();
    if (!k) return 'info';
    if (W_COMPARE.test(k)) return 'compare';
    if (Q_START.test(k)) return W_PROBLEM.test(k) ? 'problem' : 'info';
    if (W_HIRE.test(k)) return 'hire';
    if (W_PROBLEM.test(k)) return 'problem';
    if (W_SOLUTION.test(k)) return 'solution';
    const i = low(intent);
    return i === 'commercial' || i === 'transactional' ? 'solution' : 'info';
  };
  const isCommercial = (stage) => COMMERCIAL.includes(low(stage));
  /** a pure definition of a seller ("what is a crm company", "meaning of erp partner"): a page for people learning a word, not buyers */
  const isDefinitional = (keyword) => { const k = low(keyword); return W_DEFINE.test(k) && W_SELLER_NOUN.test(k); };
  /** rule 2: may a definitional rung stay? only when its results page was read and is informational (guides lead) and it links to the main page */
  const definitionalOk = (o) => { const x = o || {}; return !!x.serp_informational && !!x.links_up; };
  const STAGE_WORDS = { problem: 'people with a problem to solve', solution: 'people looking for a solution', compare: 'people comparing providers or options', hire: 'people ready to choose a provider', info: 'people learning about the topic' };
  const stageText = (stage) => STAGE_WORDS[low(stage)] || STAGE_WORDS.info;

  // ---- the market (rule 3) ----
  // review 2026-11-16 (L2): a node that inlines the duplicate rule (DUP) but not the fit gate (Parse Verdict) reads places through DUP's copy of
  // the same gazetteer, so the market rules of an AI question hold there too
  const placesOf = (s) => { try { return typeof fitPlaces === 'function' ? fitPlaces(s) : (typeof DUP === 'object' && DUP && typeof DUP.placesIn === 'function') ? DUP.placesIn(s) : []; } catch (e) { return []; } };
  const countryName = (iso) => CFG.countries[S(iso).toUpperCase()] || '';
  /** -> { iso, country, source: 'keyword' | 'site' | 'request', named: [place words], keyword_iso, ok (the request market is the lock), changed,
   *  measurable, note }. o: { keyword, site_iso (the website's market), request_iso (what the run was sent with) }.
   *  A keyword that names places stands for those places: the website's market when it is among them ("gcc" for a UAE website), else the
   *  first measurable country it names (a region: its first country, "gcc" -> AE); a keyword that names no place is the website's market.
   *  Never a third country: the request's market is used only when there is neither a place in the keyword nor a website market. */
  const market = (o) => {
    const x = o || {}; const site = S(x.site_iso).toUpperCase(), req = S(x.request_iso).toUpperCase();
    const places = placesOf(x.keyword); const named = places.map(p => p.word);
    let iso = '', source = '', keyword_iso = '';
    if (places.length) {
      const isos = [...new Set(places.flatMap(p => p.iso || []))];
      keyword_iso = site && isos.includes(site) ? site : (isos.find(i => CFG.countries[i]) || isos[0] || '');
      iso = keyword_iso; source = site && iso === site ? 'site' : 'keyword';
    } else if (site) { iso = site; source = 'site'; }
    else { iso = req; source = 'request'; }
    const unmeasured = !CFG.countries[iso] && !!site;
    if (unmeasured) { iso = site; source = 'site'; }   // a named market we cannot measure (Qatar): the website's own, said so
    // review M1: a request for a measurable country INSIDE the places the keyword names is that market ("erp software gcc" sent with Saudi Arabia)
    const namedIsos = [...new Set(places.flatMap(p => p.iso || []))];
    if (req && req !== iso && namedIsos.includes(req) && CFG.countries[req]) { iso = req; source = 'keyword'; }
    const ok = !req || req === iso;
    const nm = (i) => countryName(i) || i;
    const note = !iso ? '' : source === 'keyword'
      ? 'The keyword names ' + named.join(', ') + ', so this ladder is measured in ' + nm(iso) + (site ? ', not in your website\'s market (' + nm(site) + ')' : '') + '.'
      : places.length && keyword_iso && keyword_iso !== iso ? 'The keyword names ' + named.join(', ') + ', which we cannot measure, so this ladder is measured in your website\'s market (' + nm(iso) + ').'
      : places.length ? 'The keyword names ' + named.join(', ') + ', which includes your website\'s market (' + nm(iso) + '), so it is measured there.'
      : source === 'site' ? 'Measured in your website\'s market (' + nm(iso) + ').' : '';
    return { iso, country: nm(iso), source, named, keyword_iso, request_iso: req, ok, changed: !!req && req !== iso, measurable: !!CFG.countries[iso], note };
  };
  /** the sentence a refused run carries when its market contradicts the lock (Ladder Duplicate (Words), before anything is paid) */
  const marketRefusal = (m, keyword) => !m || m.ok ? '' : 'This ladder was sent to be measured in ' + (countryName(m.request_iso) || m.request_iso) + ', but "' + S(keyword) + '" '
    + (m.source === 'keyword' ? 'names ' + m.named.join(', ') + ' (' + m.country + ')' : 'names no place and your website\'s market is ' + m.country)
    + '. A ladder is measured in one market, so nothing was planned and nothing was charged: start it again in ' + m.country
    + (m.source === 'site' && !m.named.length ? ', or confirm that you want it measured in ' + (countryName(m.request_iso) || m.request_iso) + ' on purpose.' : '.');

  // ---- an AI question beside a page planned for another keyword (client reports 2026-11-16, devaicon.com, INV1 F7) ----
  // The cadence folded "agentic ai development companies uae" into the rung "ai app development companies": it stripped every word of every
  // ladder head and then called one shared word ("companies") the same search, in either direction. Now a question is folded into a page only
  // when it IS that page's search: the same words once the question's own scaffolding ("best", "top", "which") and joining words are out,
  // plurals folded and places read as their market ("dubai" and "uae" are both the UAE). `coversHead`: the question carries every word of a
  // ladder's main keyword (two words or more), so the main page is the page that answers it ("agentic ai development companies uae" and the
  // main keyword "agentic ai development in uae"). Nothing is stripped because a ladder head holds it.
  const Q_MOD = new Set(['best', 'top', 'leading', 'trusted', 'recommended', 'recommend', 'recommendation', 'recommendations', 'which', 'who', 'what', 'how', 'list', 'guide', 'is', 'are']);
  const qWords = (kw) => {
    let t = ' ' + low(kw).replace(/\./g, '').replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim() + ' '; const tags = [];
    for (const p of placesOf(kw)) { const w = ' ' + low(p.word) + ' '; if (t.indexOf(w) >= 0) { t = t.split(w).join(' '); tags.push('in:' + [...(p.iso || [])].sort().join('+')); } }
    const ws = t.split(' ').filter(x => x && !JOIN.has(x) && !Q_MOD.has(x)).map(x => x.length > 3 ? x.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : x);
    return [...new Set([...ws, ...tags])].sort();
  };
  /** the same search for a question and a page keyword: the same words (scaffolding out, plurals folded, places as their market) */
  const sameQuestion = (a, b) => { const A = qWords(a), B = qWords(b); return A.length > 0 && A.join(' ') === B.join(' '); };
  // review 2026-11-16 (L2 / L3): a place tag is not a topic word ("crm dubai" is ONE topic word, so it covers nothing), and a main keyword with no
  // place covers a question only in the website's own market ("crm service provider" does not take "best crm service provider saudi arabia" for
  // a UAE website). `market`: ISO-2 or a country name; with none given a question that names a place is not covered by a head that names none.
  const isoOfM = (m) => { const x = S(m).trim(); if (/^[A-Za-z]{2}$/.test(x)) return x.toUpperCase(); const k = Object.keys(CFG.countries).find(c => low(CFG.countries[c]) === low(x)); return k || ''; };
  // CR23 (D2): the words that name a market's own country (the usual short forms too); "us" alone is not one (contact us)
  // CR23 integration (owner decision 2026-11-24): no bare "emirates" (an airline's brand: "emirates airline crm" is not "airline crm"); the
  // phrases "united arab emirates" / "the emirates" are removed as a whole
  CFG.market_words = { AE: ['united arab emirates', 'the emirates', 'uae'], SA: ['kingdom of saudi arabia', 'saudi arabia', 'saudi', 'ksa'],
    US: ['united states of america', 'united states', 'usa', 'america'], GB: ['united kingdom', 'great britain', 'britain', 'uk'], CA: ['canada'], AU: ['australia'],
    NZ: ['new zealand', 'nz'], IE: ['ireland'], PK: ['pakistan'], IN: ['india'], SG: ['singapore'], ZA: ['south africa'], DE: ['germany', 'deutschland'], FR: ['france'],
    ES: ['spain'], IT: ['italy'], NL: ['netherlands', 'holland'], BR: ['brazil'], MX: ['mexico'] };
  /** the search without the words naming the market's own country (then wordsKey): the one form LRU.sameSearch compares with a market */
  // CR23 fix round (REVIEW_ENGINE L1): a country word right after "of" is part of a name ("bank of america", "university of pakistan"): kept
  const marketKey = (kw, market) => { const words = CFG.market_words[isoOfM(market)] || [];
    const toks = low(kw).replace(/\./g, '').replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim().split(' ').filter(Boolean);
    for (const w of words) { const ph = w.split(' ');
      for (let i = 0; i + ph.length <= toks.length;) { if (ph.every((x, j) => toks[i + j] === x) && toks[i - 1] !== 'of') toks.splice(i, ph.length); else i++; } }
    return wordsKey(toks.join(' ')); };
  const inMarket = (tags, market) => { const iso = isoOfM(market); return !!iso && tags.every(t => t.slice(3).split('+').includes(iso)); };
  /** the question carries every word of the ladder's main keyword: at least two topic words (place tags do not count), and the question's
   *  places are the head's own, or the website's market when the head names none */
  const coversHead = (q, head, market) => { const H = qWords(head), Q = qWords(q), QS = new Set(Q);
    if (H.filter(w => !/^in:/.test(w)).length < 2 || !H.every(w => QS.has(w))) return false;
    const qTags = Q.filter(w => /^in:/.test(w)), hTags = H.filter(w => /^in:/.test(w));
    return !qTags.length || qTags.every(t => hTags.includes(t)) || (!hTags.length && inMarket(qTags, market)); };
  /** review 2026-11-16 (L5): ONE rule for "this ladder page is the question's page", shared by Cadence Plan, AI Growth, AI Target Settle,
   *  Parse Verdict and the app's cadence.ts: the page's keyword IS the question's search, or the page is its ladder's MAIN page (rung 4, or
   *  its keyword is the main keyword, or part 'head') and the question carries all of it (coversHead, in the market). row: { keyword,
   *  head_keyword?, rung?, part? } (a ladder row, an own-coverage entry or a content-log row of a ladder page). */
  const isHeadRow = (r) => { const x = r || {}; return S(x.part) === 'head' || Number(x.rung) === 4 || (!!S(x.head_keyword) && wordsKey(x.keyword) === wordsKey(x.head_keyword)); };
  const questionPage = (q, row, market) => { const x = row || {}; return !!S(x.keyword) && (sameQuestion(q, x.keyword) || (isHeadRow(x) && coversHead(q, x.keyword, market))); };

  // ---- verdicts (rule 4) ----
  /** o: { verdict: 'GO' | 'GO_WITH_CHANGES' | 'AVOID' | ..., score: 0-100 | null, ack: the client said "Write it anyway" } -> { stop, reason, band } */
  const verdictStop = (o) => {
    const x = o || {}; const v = S(x.verdict).toUpperCase(); const sc = x.score === '' || x.score == null || !Number.isFinite(Number(x.score)) ? null : Math.round(Number(x.score));
    const band = v === 'AVOID' ? 'avoid' : sc != null && sc < CFG.clear_score ? 'clearly_low' : '';
    if (!band) return { stop: false, reason: '', band: '' };
    if (x.ack) return { stop: false, reason: 'you chose to write it anyway', band, overridden: true };
    return { stop: true, band, score: sc,
      reason: band === 'avoid' ? 'our check advised against this page (AVOID' + (sc != null ? ', score ' + sc : '') + ')' : 'our check scored it ' + sc + ' out of 100, clearly under the ' + CFG.clear_score + ' we write without asking' };
  };

  // ---- stuck rungs (rule 5) ----
  /** o: { status, since (ISO: when it went to writing / was started), eta_minutes, live: true | false | null (null = could not be asked), now (ISO or ms) }
   *  -> { stuck, minutes, limit, reason } */
  const stuck = (o) => {
    const x = o || {}; const st = low(x.status);
    const eta = Number.isFinite(Number(x.eta_minutes)) && Number(x.eta_minutes) > 0 ? Number(x.eta_minutes) : CFG.page_eta_minutes;
    const limit = Math.max(CFG.stuck_min_minutes, CFG.stuck_eta_factor * eta);
    const t = Date.parse(S(x.since)); const now = typeof x.now === 'number' ? x.now : Date.parse(S(x.now));
    if (!['writing', 'started'].includes(st) || !Number.isFinite(t) || !Number.isFinite(now)) return { stuck: false, minutes: null, limit, reason: '' };
    const minutes = Math.max(0, Math.round((now - t) / 60000));
    if (minutes < limit) return { stuck: false, minutes, limit, reason: '' };
    if (x.live !== false) return { stuck: false, minutes, limit, reason: x.live === true ? 'still running' : 'the engine could not be asked whether it is still running' };
    return { stuck: true, minutes, limit, reason: 'the page run stopped without a result: it was being written for ' + minutes + ' minutes (more than ' + limit + ') and nothing of it is still running' };
  };

  // ---- what a rung row tells the client (the app's ladder page) ----
  /** row: a seo_ladders row; o: { next: the keyword the ladder writes next, now } -> { state, label, why, url } */
  const rungState = (row, o) => {
    const r = row || {}; const st = low(r.status || 'planned'); const url = S(r.target_url); const note = S(r.status_note);
    const exists = r.page_exists === true || r.page_exists === 'true';
    const path = url.replace(/^https?:\/\/[^\/]+/i, '') || '/';
    const tw = S(r.target_why);
    if (st === 'stopped') return { state: 'stopped', label: 'Stopped', why: note.replace(/^stopped:\s*/i, '') || 'our check advised against this page', url };
    if (st === 'failed') return { state: 'failed', label: 'Stopped without a result', why: note.replace(/^failed:\s*/i, '') || 'the page run stopped without a result', url };
    if (st === 'merged') return { state: 'merged', label: 'Part of another page', why: note.replace(/^merged:\s*/i, '') || 'it is a section of another page of this ladder', url };
    if (st === 'set_aside') return { state: 'set_aside', label: 'Set aside', why: note || 'it is not a search for this website', url };
    if (st === 'published') return { state: 'published', label: 'Live', why: 'published at ' + path, url };
    if (st === 'written' || st === 'not_ready') return { state: st, label: st === 'written' ? 'Written, waiting to be published' : 'Written, needs a fix', why: note || (exists ? 'improves ' + path : 'a new page at ' + path), url };
    if (st === 'writing') return { state: 'writing', label: 'Being written', why: exists ? 'improves ' + path : 'a new page at ' + path, url };
    const nxt = (o || {}).next ? sameSearch((o || {}).next, r.keyword) : false;
    return { state: exists ? 'improve' : 'new', label: exists ? 'Improves an existing page' : 'New page', why: (tw || (exists ? 'your page ' + path + ' already answers this search, so it is improved, not written twice' : 'a page you do not have yet, at ' + path))
      + (nxt ? '' : note ? ' (' + note + ')' : ''), url, waiting: !nxt };
  };

  // ---- rule 6: keyword intelligence as the ladder's pool ----
  /** o: { mode (seo_monitors.ki_mode), killed (true | false | null = unread: counts as killed), rows (seo_ki_keywords of the site), runs
   *  (seo_ki_runs of the site), market ('AE-en'), min (default 3) } -> { used, reason, run_id, rows (one head per cluster, gate pass, not
   *  gated), avoid (keywords the client's checks advised against), note }. Read only when the site's mode is exactly 'on' and the kill
   *  switch reads off (fails closed, KI.readable's rule); only the rows of the latest finished keyword-research run of this market
   *  (CONTRACTS KI_ROW_CURRENT). Fewer than `min` usable heads: not used, and the ladder keeps its own research, said so. */
  const kiPool = (o) => {
    const x = o || {}; const mode = low(x.mode); const mk = S(x.market);
    const off = (reason, note) => ({ used: false, reason, run_id: '', rows: [], avoid: [], note: note || '' });
    if (mode !== 'on') return off(mode ? 'ki_' + mode : 'ki_off');
    if (x.killed !== false) return off('killed', 'Keyword intelligence is paused for every website, so this ladder used its own keyword research.');
    const runs = (Array.isArray(x.runs) ? x.runs : []).filter(r => r && low(r.kind) === 'keyword_research' && ['ok', 'partial'].includes(low(r.status)) && (!mk || S(r.market) === mk))
      .sort((a, b) => S(b.finished_at || b.started_at).localeCompare(S(a.finished_at || a.started_at)));
    const cur = runs[0] ? S(runs[0].run_id) : '';
    if (!cur) return off('no_run', 'Keyword intelligence is on, but no finished keyword research is on file for ' + (mk || 'this market') + ', so this ladder used its own keyword research.');
    const all = (Array.isArray(x.rows) ? x.rows : []).filter(r => r && S(r.keyword) && S(r.run_id) === cur && (!mk || S(r.market) === mk));
    const yes = (v) => v === true || v === 'true';
    const pass = all.filter(r => low(r.gate) === 'pass' && low(r.verdict) !== 'gated');
    const anyHead = pass.some(r => yes(r.is_head));
    // TR28 H20: a search the research answers with "get onto the lists that rank" (page_action list) is never a page to write
    const hd = pass.filter(r => !anyHead || yes(r.is_head)); const heads = hd.filter(r => low(r.page_action) !== 'list');
    const listed = hd.filter(r => low(r.page_action) === 'list').map(r => S(r.keyword));   // also kept out of the ladder's own research
    const nl = listed.length; const lt = nl ? ' ' + nl + ' search' + (nl === 1 ? ' is' : 'es are') + ' answered by getting listed, so they went to Link building.' : '';
    const avoid = all.filter(r => low(r.gate_reason) === 'avoid').map(r => S(r.keyword));
    const min = Number(x.min) > 0 ? Number(x.min) : 3;
    if (heads.length < min) return { ...off('too_few', 'Keyword intelligence holds only ' + heads.length + ' usable search' + (heads.length === 1 ? '' : 'es') + ' for ' + (mk || 'this market') + ' (at least ' + min + ' are needed), so this ladder used its own keyword research.' + lt), run_id: cur, avoid, listed };
    return { used: true, reason: '', run_id: cur, rows: heads, avoid, listed,
      note: 'The supporting pages come from keyword intelligence: ' + heads.length + ' search groups of its last keyword research (' + cur + '), one search per group, with its verdict, page action and Search Console position.' + lt };
  };

  return { CFG, STAGES, COMMERCIAL, kiPool, ranksFor, urlKey, pathOf, isBlog, copyOf, wordsKey, marketKey, sameSearch, searchSame, wordsNear, serpShared, sameText, ownerOf, plannedUrl, classOf, folderOf, folderFor, folderKind, folderEvidence, rowType, folderAddress, headTarget, oneUrl,
    stageOf, isCommercial, isDefinitional, definitionalOk, stageText, countryName, market, marketRefusal, verdictStop, stuck, rungState, qWords, sameQuestion, coversHead, isHeadRow, questionPage };
})();
// ---- CR23-L (client report 2026-11-23, techand.ai "the CRM ladder is stuck"): what is left of a ladder, ONE rule ----
// The CRM ladder had 2 pages live, 1 stopped by our check (AVOID) and 2 set aside by a repair; nothing was planned, and the app said "climbing"
// and "Every page is written: next rank check" while 3 of its 5 pages were never written. A ladder with nothing open (planned / gated) and
// nothing on its way (writing / written / not ready), with at least one page left out (stopped, set aside, failed), is EXHAUSTED: the Content
// Cadence reports it (ladders_exhausted), the Rank Tracker says so instead of "improve the main page", and the app shows "No pages left" with
// its ways forward. rows: the ladder's seo_ladders rows (the app passes its pages with their states as statuses); o: { won }
// -> { total, open, waiting, live (keywords), closed: { stopped, set_aside, failed } ([{ keyword, rung, reason }]), left_out, exhausted, main }
LRU.ladderState = (rows, o) => {
  const S = (v) => String(v == null ? '' : v).trim(); const low = (v) => S(v).toLowerCase();
  const list = (Array.isArray(rows) ? rows : []).filter(r => r && S(r.keyword));
  const out = { total: list.length, open: [], waiting: [], live: [], closed: { stopped: [], set_aside: [], failed: [] }, left_out: 0, exhausted: false, main: '' };
  const why = (r, st) => S(r.status_note || r.reason).replace(/^(?:stopped|failed|set aside):\s*/i, '').replace(/[;,.]?\s*it is re-planned from keyword research\.?$/i, '')
    || (st === 'stopped' ? 'our check advised against this page' : st === 'failed' ? 'its writing stopped without a result' : 'not a search for this ladder');
  for (const r of list) {
    const st = low(r.status || 'planned'); const rung = Number(r.rung) || 0; let at;
    if (st === 'stopped' || st === 'set_aside' || st === 'failed') { out.closed[st].push({ keyword: S(r.keyword), rung, reason: why(r, st) }); at = 'closed'; }
    else if (st === 'published' || st === 'merged' || /^live\b/.test(st)) { out.live.push(S(r.keyword)); at = 'live'; }
    else if (['writing', 'written', 'not_ready', 'waiting'].includes(st)) { out.waiting.push(S(r.keyword)); at = 'waiting'; }
    else { out.open.push(S(r.keyword)); at = 'open'; }   // planned, gated and anything unknown are still to write
    if (rung === 4) out.main = at;
  }
  out.left_out = out.closed.stopped.length + out.closed.set_aside.length + out.closed.failed.length;
  out.exhausted = !(o || {}).won && !out.open.length && !out.waiting.length && out.left_out > 0;
  return out;
};
// ---- CR26 U1 (client report 2026-11-26, PLAN O3): does a title / main heading keep a search? The search's words (joining words out, plurals folded, the words naming the market's own country
// left out) as a phrase in one part of the text (parts split at ? ! : | and spaced dashes), or all of them inside one short part: the rule the
// publish check reads the live page with (_publish_verify.js carriedOf), here before delivery. -> true | false ('' search: true)
LRU.keepsSearch = (text, search, market) => {
  const STOP = new Set(['a', 'an', 'the', 'in', 'of', 'for', 'to', 'and', 'on', 'at', 'by', 'with', 'is', 'are', 'vs', 'versus', 'or', 'from', 'into', 'about', 'your', 'our', 'its']);
  const stem = (t) => (t.length > 4 && /ies$/.test(t)) ? t.slice(0, -3) + 'y' : (t.length > 4 && /(sses|shes|ches|xes|zes)$/.test(t)) ? t.slice(0, -2) : (t.length > 3 && /s$/.test(t) && !/(ss|us|is)$/.test(t)) ? t.slice(0, -1) : t;
  const toks = (s) => String(s || '').toLowerCase().replace(/&amp;/g, '&').replace(/'s\b/g, '').replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').split(' ').filter(t => t && !STOP.has(t)).map(stem);
  const iso = (() => { const m = String(market || '').trim(); if (/^[A-Za-z]{2}$/.test(m)) return m.toUpperCase(); return Object.keys(LRU.CFG.countries).find(c => LRU.CFG.countries[c].toLowerCase() === m.toLowerCase()) || ''; })();
  let q = ' ' + String(search || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ') + ' ';
  for (const w of ((LRU.CFG.market_words || {})[iso] || [])) q = q.split(' ' + w + ' ').join(' ');
  const want = toks(q); if (!want.length) return true;
  const parts = String(text || '').split(/[?!|:;\u00b7\u2022\u2013\u2014]|\.(?=\s|$)|\s-\s/).map(toks).filter(p => p.length);
  const phraseIn = (p) => { for (let i = 0; i + want.length <= p.length; i++) { let ok = true; for (let j = 0; j < want.length; j++) if (p[i + j] !== want[j]) { ok = false; break; } if (ok) return true; } return false; };
  return parts.some(p => phraseIn(p) || (p.length <= want.length + 6 && want.every(t => p.includes(t))));
};
// ---- LR28-L (2026-11-28, build section 213): the internal links a page suggests are its own (LP) ----
// devaicon.com's two rung-2 pages of one ladder ("ai development companies", "ai app development companies") went out with 5 of 6 link
// targets the same; two unrelated service pages had the very same six; /security sat on 18 of 20 pages; 7 pages linked an address that
// 301s; one page linked itself (an improve run), one its "-2" copy. The list the brief chose from was ranked by URL words only. One rule:
// LP.pick ranks the site's pages for THIS page (words of the address and the page title, weighted so a word every page carries counts
// little), leaves out the page itself, its copies, pages that redirect or are gone and pages with no topic (legal, security, careers),
// hands a page that is closer to a sibling page's search to that sibling (at most CFG.shared_cap kept), keeps one contact page as the
// call to action, and orders the rest by a per-page key so two pages with nothing closer never get the same list. LP.filter applies the
// same rule to the brief's own picks (no excluded target, no target or anchor twice, the shared cap). Pure, deterministic.
const LP = (() => {
  const CFG = { max: 40, shared_cap: 2, status_days: 14 };   // status_days: DUP's freshness rule, for redirects (a 3xx reading older than 14 days is not trusted; a 404 / 410 is)
  const S = (v) => String(v == null ? '' : v).trim();
  const pathOf = (u) => { let p = S(u); if (/^https?:\/\//i.test(p)) p = p.replace(/^https?:\/\/[^\/?#]+/i, ''); p = p.split('#')[0].split('?')[0].replace(/\/+$/, '').toLowerCase(); return p || '/'; };
  const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'for', 'to', 'in', 'on', 'with', 'by', 'at', 'from', 'your', 'our', 'is', 'are', 'how', 'what', 'why', 'vs', 'best', 'top', 'page', 'html', 'php', 'index', 'home', 'www', 'com']);
  const stem = (t) => t.length > 4 && /ies$/.test(t) ? t.slice(0, -3) + 'y' : t.length > 3 && /[^s]s$/.test(t) ? t.slice(0, -1) : t;
  const toks = (s) => [...new Set(S(s).toLowerCase().replace(/\.(html?|php|aspx?)$/g, '').split(/[^a-z0-9]+/).filter(t => t.length > 1 && !STOP.has(t)).map(stem))];
  const slugify = (t) => S(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const lastSeg = (p) => p.split('/').filter(Boolean).pop() || '';
  // pages with no topic of their own: never a contextual link (the contact page is the call to action, kept once)
  // review L2 (LR28): only the exact legal / account pages (a security or law firm's /security/... or /legal/... service pages stay), the
  // careers / jobs folder (job posts) and the blog's tag / author / category lists; and never a page whose word is in this page's own search
  // ("security" for a page about security)
  const UTILITY = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:(?:privacy(?:-policy)?|terms(?:-[a-z-]+)?|cookies?(?:-policy)?|legal|security|login|log-in|signin|sign-in|signup|register|cart|checkout|account|search|feed|sitemap|imprint|disclaimer|accessibility|thank-you)$|(?:careers?|jobs)(?:\/|$))|\/(?:tag|tags|author|category)\/|\/wp-/i;
  const JOBS = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:careers?|jobs|vacancies)(?:\/|$)/i;
  const CTA = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:contact(?:-us)?|get-in-touch|book(?:-a-call|-a-demo)?|request-a-quote|quote)$/i;
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
  // LR28-L follow-up: a 3xx is a MOVE only when it goes to another page. An address on the site's twin host (bare vs www) that redirects is
  // the same page (techand.ai/x 308 -> www.techand.ai/x): kept, linked at the canonical address. A redirect from the canonical host itself
  // goes elsewhere (live 2026-11-28: www.techand.ai/dynamics-365-business-central-uae 308 -> /business-central-implementation-uae; devaicon
  // /engagement-models 301 -> /services/engagement-models, /industries/bfsi -> /services/industries-bfsi): the page it moved to is offered
  // instead. seo_pages stores only the status, so the target is the stored location / final_url when a caller has one, else the live page
  // of the site that carries most of the old page's address and title words (at least 60%); none found: not offered.
  const rawPath = (u) => S(u).replace(/^https?:\/\/[^\/?#]+/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '') || '/';
  /**
   * pick({ keyword, own: [url], siblings: [keyword], pages: [{ url, title?, h1?, http_status? }], home, max?, shared_cap? })
   *  -> { candidates: [{ url, path, page_title?, relevance, shared_with? , role? }], excluded: [{ url, path, why }] }
   * own = this page's addresses (the page it improves, the ladder's planned address, where it was published); the keyword's own slug and
   * any "-N" copy of an own address count as own too. why: self | copy | moved (with moved_to) | gone | no_topic | closer_to_sibling.
   * canonical_host (the site model's) gives the address a page that only redirects to its own twin host is linked at.
   */
  const pick = (o) => {
    const x = o || {}; const kw = S(x.keyword); const max = Number(x.max) || CFG.max; const cap = x.shared_cap == null ? CFG.shared_cap : Number(x.shared_cap);
    const ownP = new Set((x.own || []).map(pathOf).filter(p => p && p !== '/'));
    // review M2 (LR28): ONE row per address before anything is judged (the inventory holds techand's bare-host 404 rows of 10-22 beside the
    // live www rows): the newest reading with a status wins (GONE.latest's rule), a title / H1 is kept from any row; a 3xx / 404 reading
    // older than CFG.status_days (or undated) is not trusted (DUP's freshness rule) and reads as unknown
    const nowT = Number.isFinite(Date.parse(S(x.now))) ? Date.parse(S(x.now)) : Date.now();
    const freshAt = (at) => { const t = Date.parse(S(at)); return Number.isFinite(t) && (nowT - t) / 864e5 <= CFG.status_days; };
    const byPath = new Map();
    for (const p of x.pages || []) { const u = S(p && p.url); if (!/^https?:\/\//i.test(u)) continue; const k = pathOf(u); const o = byPath.get(k);
      const st = Number(p.http_status) || 0, ost = o ? Number(o.http_status) || 0 : 0;
      const n = !o ? { ...p } : (st && (!ost || S(p.status_at) > S(o.status_at))) ? { ...o, ...p } : { ...o };
      if (o) { if (!S(n.title)) n.title = S(p.title) || S(o.title); if (!S(n.h1)) n.h1 = S(p.h1) || S(o.h1); }
      byPath.set(k, n); }
    // re-review N2: the 14-day rule applies to redirects only (the page watch re-reads them); a 404 / 410 stays gone at any age (the inventory
    // does not re-read it) unless the sitemap dates the page AFTER that reading (republished)
    const after = (a, b) => { const x = Date.parse(S(a)), y = Date.parse(S(b)); return Number.isFinite(x) && Number.isFinite(y) && x > y; };
    const rows = [...byPath.values()].map(p => { const n = Number(p.http_status) || 0;
      if (n >= 300 && n < 400 && !freshAt(p.status_at)) return { ...p, http_status: 0, status_note: 'stale' };
      if ((n === 404 || n === 410) && after(p.lastmod, p.status_at)) return { ...p, http_status: 0, status_note: 'republished' };
      return p; });
    // review L1 (LR28): the shared copy rule (LRU.copyOf: "-2" / "-copy" / "-old" ... of a page the site has, titles checked), inlined beside LP
    const known = rows.map(p => ({ url: S(p.url), title: S(p.title) }));
    const copyOf = (u) => (typeof LRU !== 'undefined' && LRU.copyOf) ? LRU.copyOf(u, known) : '';
    const ownBase = new Set([...ownP].map(lastSeg).filter(Boolean)); const kwSlug = slugify(kw); if (kwSlug) ownBase.add(kwSlug);
    for (const o of (x.own || [])) { const orig = copyOf(o); if (orig) ownBase.add(lastSeg(pathOf(orig))); }   // this page is itself a copy: the original is "self" too
    const kwTok = toks(kw);
    const sibs = [...new Set((x.siblings || []).map(S).filter(s => s && s.toLowerCase() !== kw.toLowerCase()))];
    const homeP = '/';
    const seen = new Set(); const docs = []; const excluded = [];
    const allP = new Set(rows.map(p => pathOf(p.url)));
    const hostOfU = (u) => ((S(u).match(/^https?:\/\/([^\/?#]+)/i) || [])[1] || '').toLowerCase();
    const canon = S(x.canonical_host).toLowerCase().replace(/^https?:\/\//, '').replace(/[\/?#].*$/, '') || (() => {   // else the host most pages use
      const c = new Map(); for (const p of rows) { const h = hostOfU(p && p.url); if (h) c.set(h, (c.get(h) || 0) + 1); } return [...c].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(e => e[0])[0] || ''; })();
    const isLive = (p) => { const n = Number((p || {}).http_status) || 0; return !(n >= 300 && n < 500); };
    const brandless = (t) => S(t).split(/\s+[|\u2013\u2014-]\s+/)[0];
    const liveT = rows.filter(p => p && /^https?:\/\//i.test(S(p.url)) && isLive(p) && pathOf(p.url) !== '/').map(p => ({ url: S(p.url), path: pathOf(p.url), t: new Set([...toks(pathOf(p.url)), ...toks(brandless(p.title)), ...toks(p.h1)]) }));
    const dfL = new Map(); for (const c of liveT) for (const t of c.t) dfL.set(t, (dfL.get(t) || 0) + 1);
    const wL = (t) => Math.log((liveT.length + 1) / ((dfL.get(t) || 0) + 1)) + 1;   // a word most pages carry ("dynamics", "uae") decides little
    // the old page's title words count most (70%), its address words the rest; words weighted by rarity across the live pages
    const shareW = (want, set) => { const all = want.reduce((a, t) => a + wL(t), 0); return all ? want.filter(t => set.has(t)).reduce((a, t) => a + wL(t), 0) / all : 0; };
    const movedTarget = (p, path) => { const tT = toks(brandless(p.title)), pT = toks(path); if (!tT.length && !pT.length) return '';
      let best = null; for (const c of liveT) { if (c.path === path) continue; const sc = tT.length ? 0.7 * shareW(tT, c.t) + 0.3 * shareW(pT, c.t) : shareW(pT, c.t);
        if (!best || sc > best.sc + 1e-9 || (Math.abs(sc - best.sc) <= 1e-9 && c.path.length < best.path.length)) best = { ...c, sc }; }
      return best && best.sc >= 0.6 ? best.url : ''; };
    const queue = [...rows];
    for (let qi = 0; qi < queue.length; qi++) { const p = queue[qi];
      let url = S(p && p.url); if (!/^https?:\/\//i.test(url)) continue; const path = pathOf(url);
      if (seen.has(path) || path === homeP) continue; seen.add(path);
      const out = (why) => excluded.push({ url, path, why });
      if (ownP.has(path)) { out('self'); continue; }
      const origC = copyOf(url);
      if (origC && (ownP.has(pathOf(origC)) || ownBase.has(lastSeg(pathOf(origC))))) { out('copy'); continue; }   // a copy of this page
      if (ownBase.has(lastSeg(path))) { out('self'); continue; }   // the keyword's own slug, or an own address in another folder
      if (origC) { out('copy'); continue; }   // a copy of another page of the site
      const n = Number(p.http_status) || 0;
      if (n === 404 || n === 410) { out('gone'); continue; }
      if (n >= 300 && n < 400) {
        const loc = S(p.location || p.final_url || p.moved_to); const locAbs = loc ? (/^https?:\/\//i.test(loc) ? loc : 'https://' + hostOfU(url) + (loc.startsWith('/') ? '' : '/') + loc) : '';
        const twin = locAbs ? pathOf(locAbs) === path : !!canon && hostOfU(url) !== canon && hostOfU(url).replace(/^www\./, '') === canon.replace(/^www\./, '');
        if (!twin) { const to = locAbs || movedTarget(p, path);
          excluded.push({ url, path, why: 'moved', ...(to ? { moved_to: to } : {}) });
          if (to && !allP.has(pathOf(to))) { allP.add(pathOf(to)); queue.push({ url: to, title: p.title, h1: p.h1, http_status: 200 }); }
          continue; }
        url = canon ? 'https://' + canon + rawPath(url) : url;   // the same page on its twin host: kept, at the canonical address
      }
      if (JOBS.test(path) || (UTILITY.test(path) && !toks(path).some(t => kwTok.includes(t)))) { out('no_topic'); continue; }   // re-review N3: a job post is never a link target, whatever its words
      const title = S(p.title || p.h1).split(/\s+[|\u2013\u2014-]\s+/)[0];
      docs.push({ url, path, title, t: new Set([...toks(path), ...toks(title)]), cta: CTA.test(path) });
    }
    const df = new Map(); for (const d of docs) for (const t of d.t) df.set(t, (df.get(t) || 0) + 1);
    const N = docs.length || 1; const idf = (t) => Math.log((N + 1) / ((df.get(t) || 0) + 1)) + 1;
    const rel = (d, q) => { const qt = toks(q); const all = qt.reduce((s, t) => s + idf(t), 0); return all ? qt.filter(t => d.t.has(t)).reduce((s, t) => s + idf(t), 0) / all : 0; };
    // One share-out for the whole group (this page and its siblings), the same on every page of it: a page of the site goes to the search
    // whose words it carries most (raw weight, so a short search does not win every page by being short), a tie to a per-page draw. A
    // sibling's own page (its slug is the sibling's search) stays linkable from every page of the group.
    const group = [kw, ...sibs]; const raw = (d, q) => toks(q).filter(t => d.t.has(t)).reduce((s, t) => s + idf(t), 0);
    const sibSlug = new Set(sibs.map(slugify));
    const ownerOf = (d) => { let best = null; for (const q of group) { const r = raw(d, q); if (r <= 0) continue; const h = hash(q + '|' + d.path);
      if (!best || r > best.r + 1e-9 || (Math.abs(r - best.r) <= 1e-9 && h < best.h)) best = { q, r, h }; } return best ? best.q : ''; };
    const own = [], shared = [], rest = []; let cta = null;
    for (const d of docs) {
      if (d.cta) { if (!cta || d.path.length < cta.path.length) cta = d; continue; }
      d.r = +rel(d, kw).toFixed(3);
      const owner = sibSlug.has(lastSeg(d.path)) ? kw : ownerOf(d);
      if (owner && owner !== kw) { d.shared_with = owner; shared.push(d); } else if (d.r > 0) own.push(d); else rest.push(d);
    }
    const byRel = (a, b) => b.r - a.r || hash(kw + '|' + a.path) - hash(kw + '|' + b.path) || (a.path < b.path ? -1 : 1);   // equal weight: a per-page draw
    own.sort(byRel); shared.sort(byRel);
    rest.sort((a, b) => hash(kw + '|' + a.path) - hash(kw + '|' + b.path) || (a.path < b.path ? -1 : 1));   // nothing closer: a per-page order, never one list for every page
    for (const d of shared.slice(cap)) excluded.push({ url: d.url, path: d.path, why: 'closer_to_sibling', sibling: d.shared_with });
    const view = (d, extra) => ({ url: d.url, path: d.path, ...(d.title ? { page_title: d.title } : {}), relevance: d.r || 0, ...(d.shared_with ? { shared_with: d.shared_with } : {}), ...(extra || {}) });
    const candidates = [...own.map(d => view(d)), ...shared.slice(0, cap).map(d => view(d)), ...(cta ? [view(cta, { role: 'call_to_action' })] : []), ...rest.map(d => view(d))].slice(0, max);
    return { candidates, excluded };
  };
  /**
   * filter(links, { excluded, candidates, own, max? }) -> { links, dropped: [{ url, why }] }: the brief's picks under the same rule. A target
   * the rule left out is dropped (the ladder's own pages and the page the client kept are never in `excluded`), a target or an anchor used
   * twice is dropped, and at most CFG.shared_cap picks may be pages closer to a sibling page's search.
   */
  const filter = (links, o) => {
    const x = o || {}; const mv = new Map((x.excluded || []).filter(e => e && e.why === 'moved' && e.moved_to).map(e => [pathOf(e.url || e.path), S(e.moved_to)]));
    const ex = new Map((x.excluded || []).filter(e => e && !(e.why === 'moved' && e.moved_to)).map(e => [pathOf(e.url || e.path), e.why]));
    const ownP = new Set((x.own || []).map(pathOf).filter(p => p && p !== '/'));
    const sharedP = new Set((x.candidates || []).filter(c => c && c.shared_with).map(c => pathOf(c.url)));
    const cap = x.shared_cap == null ? CFG.shared_cap : Number(x.shared_cap);
    const out = [], dropped = [], seenP = new Set(), seenA = new Set(); let nShared = 0;
    for (let l of Array.isArray(links) ? links : []) {
      if (!l || !S(l.url)) continue; if (mv.has(pathOf(l.url))) l = { ...l, url: mv.get(pathOf(l.url)) };   // a moved page: link the page it moved to
      const p = pathOf(l.url); const a = S(l.anchor).toLowerCase();
      const why = ownP.has(p) ? 'self' : ex.get(p) || (seenP.has(p) ? 'same_target_twice' : a && seenA.has(a) ? 'same_anchor_twice' : sharedP.has(p) && nShared >= cap ? 'closer_to_sibling' : '');
      if (why) { dropped.push({ url: S(l.url), why }); continue; }
      if (sharedP.has(p)) nShared++;
      seenP.add(p); if (a) seenA.add(a); out.push(l);
    }
    if (x.max && out.length > x.max) for (const l of out.splice(x.max)) dropped.push({ url: S(l.url), why: 'too_many' });
    return { links: out, dropped };
  };
  // the addresses a link may never point at in this page's text (Content QA): the page itself, its copies, redirects and gone pages
  const blocked = (excluded) => (excluded || []).filter(e => e && /^(self|copy|moved|redirects|gone)$/.test(e.why)).map(e => e.path || pathOf(e.url));
  // the moved addresses and where they went (Content QA re-points a link to the old address)
  const moves = (excluded) => (excluded || []).filter(e => e && e.why === 'moved' && e.moved_to).map(e => ({ path: e.path || pathOf(e.url), to: S(e.moved_to) }));
  return { CFG, pick, filter, blocked, moves, pathOf, toks };
})();
// "I published a page": verifies the live page (HTTP status, noindex, title, meta description, H1, canonical, JSON-LD, length, keyword use,
// images; v4.4: author byline + Person schema and date for articles, TOC and cluster links for hubs, LocalBusiness + visible phone, VideoObject + transcript),
// resolves it to the content-log row and/or the ladder row for that keyword, prepares the rows to store, and suggests pages to link from
// (pages of the site with impressions whose path shares a word with the keyword, plus the other ladder pages).
const d = $('Normalize Input').first().json;
// The fetch result is read explicitly: the input item here is the last Data Table load, not the HTTP response (live finding 2026-10-02).
let r = {}; try { r = (($('Fetch Published Page').first() || {}).json) || {}; } catch (e) { r = { error: { message: 'fetch step did not run: ' + String(e.message || e).slice(0, 120) } }; }
const rowsOf = (name) => { try { return $(name).all().map(i => i.json).filter(x => x && typeof x === 'object' && !x.error); } catch (e) { return []; } };
const logs = rowsOf('Load Content Log (Published)'), ladders = rowsOf('Load Ladders (Published)'), qh = rowsOf('Load Query History (Published)');
const now = new Date().toISOString(); const url = String(d.published_url || '').trim();
const normD = (x) => String(x || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '');
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const domain = normD(d.domain); const site_id = 'site_' + domain.replace(/[^a-z0-9]+/g, '-');
let kw = norm(d.keyword);
const rid = String(d.content_request_id || '').trim();
let log = (rid ? logs.find(l => normD(l.domain) === domain && String(l.request_id) === rid) : null) || (kw ? logs.find(l => normD(l.domain) === domain && norm(l.keyword) === kw) : null) || null;
if (!kw && log) kw = norm(log.keyword);
// The ladder row follows the draft that was found, not the words typed (techand.ai on production, 2026-10-23: the draft was found by its
// request id, the typed "microsoft dynamics 365 erp system" matched no rung, so the rung "is microsoft dynamics 365 an erp system" stayed
// not_ready with page_exists false while its content-log row said published). Order: the draft's ladder id + keyword, the draft's keyword,
// then the typed keyword (the older path).
const onSite = ladders.filter(l => normD(l.domain) === domain);
const logKw = log ? norm(log.keyword) : '';
const ladder = (log && log.ladder_id && logKw ? onSite.find(l => l.ladder_id === log.ladder_id && norm(l.keyword) === logKw) : null)
  || (logKw ? onSite.find(l => norm(l.keyword) === logKw) : null)
  || (kw ? onSite.find(l => norm(l.keyword) === kw) : null) || null;
// ---- live checks ----
const bodyOf = (r) => { const b = r && (r.body != null ? r.body : r.data); return typeof b === 'string' ? b : (b ? JSON.stringify(b) : ''); };   // the HTTP node puts text responses under `data` (live finding 2026-10-02)
const status = Number(r.statusCode) || 0; const body = bodyOf(r);
const fetchErr = r.error ? String(r.error.message || r.error.description || r.error).slice(0, 160) : null;
// production 2026-11-10 (devaicon.com): a title tag is HTML, so "Banking &amp; Financial Services Technology | Devaicon" failed "Title tag uses
// the keyword" for "banking & financial services technology" (norm() read "amp" as a word). Entities are decoded before any check reads them.
const decodeEnt = (t) => String(t || '').replace(/&#x([0-9a-f]{1,6});/gi, (m, h) => { const n = parseInt(h, 16); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' '; })
  .replace(/&#(\d{1,7});/g, (m, n) => (Number(n) > 0 && Number(n) < 0x110000 ? String.fromCodePoint(Number(n)) : ' '))
  .replace(/&(?:amp|AMP);/g, '&').replace(/&quot;/gi, '"').replace(/&apos;/gi, "'").replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
  .replace(/&(?:rsquo|lsquo);/gi, "'").replace(/&(?:rdquo|ldquo);/gi, '"').replace(/&(?:ndash|mdash);/gi, '-');
const pick1 = (re) => { const x = body.match(re); return x ? decodeEnt(x[1]).replace(/\s+/g, ' ').trim() : ''; };
const title = pick1(/<title[^>]*>([\s\S]*?)<\/title>/i);
const h1 = pick1(/<h1[^>]*>([\s\S]*?)<\/h1>/i).replace(/<[^>]+>/g, '').trim();
const metaDesc = pick1(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i) || pick1(/<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["']/i);
const canonical = pick1(/<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i) || pick1(/<link[^>]+href=["']([^"']+)["'][^>]*rel=["']canonical["']/i);
const robotsMeta = pick1(/<meta[^>]+name=["']robots["'][^>]*content=["']([^"']*)["']/i); const hdrs = r.headers || {}; const xRobots = String(hdrs['x-robots-tag'] || '');
const noindex = /noindex/i.test(robotsMeta) || /noindex/i.test(xRobots);
const jsonld = (body.match(/application\/ld\+json/gi) || []).length;
const text = decodeEnt(body.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
const words = text.split(' ').filter(Boolean).length;
const kwIn = (s) => !!kw && norm(s).includes(kw);
const live = status === 200 && !fetchErr;
const same = (a, b) => String(a || '').replace(/\/$/, '').toLowerCase() === String(b || '').replace(/\/$/, '').toLowerCase();
const checks = [
  { name: 'Page is live (HTTP 200)', ok: live, detail: fetchErr ? fetchErr : 'HTTP ' + (status || 'no response') },
  { name: 'Not blocked from indexing', ok: !noindex, detail: noindex ? 'noindex found (' + (robotsMeta || xRobots) + ')' : 'no noindex directive' },
  { name: 'Title tag uses the keyword', ok: !!title && kwIn(title), detail: title ? title.slice(0, 120) : 'no <title> found' },
  { name: 'Meta description present (50-160 characters)', ok: metaDesc.length >= 50 && metaDesc.length <= 160, detail: metaDesc ? metaDesc.length + ' characters' : 'missing' },
  { name: 'One H1 heading', ok: !!h1, detail: h1 ? h1.slice(0, 120) : 'no <h1> found' },
  { name: 'Canonical points to this URL', ok: !canonical || same(canonical, url), detail: canonical || 'no canonical tag (acceptable)' },
  { name: 'Structured data (JSON-LD) present', ok: jsonld > 0, detail: jsonld + ' block(s)' },
  { name: 'Enough content on the page', ok: words >= 600, detail: words + ' words on the whole page, menus included' }   // section 191: the article's own count is added below
];
// ---- images on the live page (content images only: no icons, logos, pixels, SVG) ----
// Section 191 (client reports 2026-11-16, devaicon.com): the images were read from the WHOLE page, so the "related articles" cards and the
// avatar of a "book a session" box counted as content images (one page passed "at least 2 images" with one real image and failed "alt text"
// on decorative alt="" thumbnails), and a page with no image at all failed six image checks for one reason. Now:
//   * the article is read: its <article>, else its <main>, else the page from its H1; a <footer>, <aside> or <nav> inside it is page chrome;
//   * an image with an empty alt inside a link, or sized under 64 pixels by its classes, is decorative (counted apart, never "without alt");
//   * no content image = ONE failed check, "Images in the article", that says what the page shows instead (a background picture, the
//     images we delivered that are not on it); the other image checks only apply to a page that has images;
//   * an image loaded from a service that serves other people's pictures (Google Images thumbnails, LinkedIn, Facebook, Instagram,
//     Pinterest, X, Bing) fails "Images hosted on your website": the client may not have the right to it and it can disappear;
//   * the images we delivered (request `delivered_images`, file names, sent by the app) are looked for on the page by file name.
// Review M1 (2026-11-16): the FIRST <article> of a page is often a card (an insight, a testimonial) on a page whose content sits in <main>. The
// region is the <article> that holds the page's H1, else the longest article (150+ words) that starts after the H1 (read from the H1, so a
// hero image between the H1 and the article counts), else the <main> that holds the H1, else the page from its H1 to "Related ..." /
// <footer>. Articles of under 150 words inside the region are cards and are left out. A hero <img> in <main> just above the article (6,000
// characters at most) is kept.
const tagWords = (x) => String(x || '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
const articlesOf = (h) => { const out = [], st = []; for (const m of h.matchAll(/<\/?article\b[^>]*>/gi)) { if (m[0][1] !== '/') st.push(m.index); else if (st.length) { const a = st.pop(); out.push({ start: a, end: m.index + m[0].length, inner: h.slice(h.indexOf('>', a) + 1, m.index) }); } } return out; };
const dropCards = (x) => { let y = x; for (const a of articlesOf(x).filter(a => tagWords(a.inner) < 150).sort((p, q) => q.start - p.start)) y = y.slice(0, a.start) + ' ' + y.slice(a.end); return y; };
const regionOf = (h) => {
  const h1At = h.search(/<h1\b/i); const arts = articlesOf(h);
  const mainM = h.match(/<main\b[^>]*>/i); const mainAt = mainM ? mainM.index : -1; const mainEnd = mainAt >= 0 ? (h.indexOf('</main>', mainAt) >= 0 ? h.indexOf('</main>', mainAt) : h.length) : -1;
  const lead = (at) => (mainAt >= 0 && mainAt < at && at - mainAt <= 6000 && at <= mainEnd ? mainAt + mainM[0].length : at);
  const own = h1At >= 0 ? arts.filter(a => a.start < h1At && h1At < a.end).sort((p, q) => (p.end - p.start) - (q.end - q.start))[0] : null;
  if (own) return { html: dropCards(h.slice(lead(own.start), own.end)), from: 'article' };
  const big = arts.filter(a => (h1At < 0 || a.start > h1At) && tagWords(a.inner) >= 150).sort((p, q) => tagWords(q.inner) - tagWords(p.inner))[0];
  if (big) return { html: dropCards(h.slice(h1At >= 0 ? lead(h1At) : lead(big.start), big.end)), from: 'article' };
  if (mainAt >= 0 && (h1At < 0 || (h1At > mainAt && h1At < mainEnd))) return { html: dropCards(h.slice(mainAt + mainM[0].length, mainEnd)), from: 'main' };
  const rest = h1At >= 0 ? h.slice(h1At) : h; const f = rest.search(/<footer\b|<h[23][^>]*>\s*(?:related (?:articles|posts|capabilities|guides|reading)|you may also like|read more)\b/i);
  return { html: dropCards(f > 0 ? rest.slice(0, f) : rest), from: h1At >= 0 ? 'h1' : 'body' }; };
const REG = regionOf(body);
const articleHtml = REG.html.replace(/<(footer|aside|nav)\b[\s\S]*?<\/\1>/gi, ' ');
const attrOf = (tag, a) => { const m = tag.match(new RegExp('\\s' + a + '\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i')); return m ? (m[2] != null ? m[2] : (m[3] != null ? m[3] : (m[4] || ''))) : null; };
// the opening <a ...> tag an image sits in ('' when it is in no link)
const linkOf = (h, at) => { const pre = h.slice(Math.max(0, at - 4000), at); const lo = pre.toLowerCase(); const o = lo.lastIndexOf('<a '); if (o < 0 || o < lo.lastIndexOf('</a>')) return ''; const e = pre.indexOf('>', o); return e > o ? pre.slice(o, e + 1) : pre.slice(o); };
// review L3: an empty-alt image in a link is decorative only as a card or thumbnail (its class, the link's class or the file name say so, or it
// is small); a content image linked to its own file or a lightbox (the link points at an image) is a content image without alt text
const CARDISH = /card|thumb|teaser|related|tile|excerpt|post-?image|preview/i;
const smallByClass = (cls) => { const sz = String(cls || '').split(/\s+/).map(t => (t.match(/^(?:w|h|size)-(\d+(?:\.5)?)$/) || [])[1]).filter(Boolean).map(Number); return sz.length > 0 && Math.max(...sz) <= 16; };
const imgAll = [...articleHtml.matchAll(/<img\b[^>]*>/gi)].map(m => { const t = m[0]; return { src: decodeEnt(attrOf(t, 'src') || attrOf(t, 'data-src') || ''), alt: attrOf(t, 'alt'), w: attrOf(t, 'width'), h: attrOf(t, 'height'), loading: attrOf(t, 'loading'), cls: attrOf(t, 'class') || '', at: m.index }; })
  .filter(i => i.src && !/^data:/i.test(i.src) && !/\.svg(\?|$)/i.test(i.src) && !/logo|icon|avatar|sprite|pixel|tracking|badge|flag|emoji|author|headshot|gravatar/i.test(i.src + ' ' + (i.alt || '')) && !(i.w && Number(i.w) <= 64) && !(i.h && Number(i.h) <= 64));
const decorative = imgAll.filter(i => { if (smallByClass(i.cls)) return true; if (i.alt == null || String(i.alt).trim()) return false;
  const a = linkOf(articleHtml, i.at); if (!a) return false; const href = attrOf(a, 'href') || '';
  if (/\.(?:jpe?g|png|webp|avif|gif)(?:[?#]|$)/i.test(href) || /lightbox|fancybox|data-lightbox|glightbox/i.test(a)) return false;
  return CARDISH.test(i.cls + ' ' + (attrOf(a, 'class') || '') + ' ' + i.src) || (Number(i.w) > 0 && Number(i.w) <= 400) || (Number(i.h) > 0 && Number(i.h) <= 300); });
const imgs = imgAll.filter(i => !decorative.includes(i));
const kwTok = new Set(kw.split(' ').filter(t => t.length > 2));
const noAlt = imgs.filter(i => !i.alt || !String(i.alt).trim());
const topicAlt = imgs.some(i => i.alt && (norm(i.alt).includes(kw) || norm(i.alt).split(' ').filter(t => kwTok.has(t)).length >= Math.min(2, kwTok.size)));
const generic = imgs.filter(i => /(^|\/)(img|dsc|dcim|image|photo|screenshot|screen shot|untitled|unnamed|download|[0-9a-f]{16,})[-_ ]?[0-9a-z]*\.(jpe?g|png|webp|avif|gif)(\?|$)/i.test(i.src));
const noDims = imgs.filter(i => !i.w || !i.h);
const modern = imgs.filter(i => /\.(webp|avif)(\?|$)/i.test(i.src));
const ogImage = pick1(/<meta[^>]+property=["']og:image["'][^>]*content=["']([^"']+)["']/i) || pick1(/<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:image["']/i);
const imgHost = (u) => (String(u || '').match(/^(?:https?:)?\/\/(?:[^@\/?#]*@)?([^\/?#:]+)/i) || [])[1] || '';
const BORROWED = [[/(^|\.)(gstatic\.com|googleusercontent\.com|ggpht\.com)$/i, 'Google Images'], [/(^|\.)licdn\.com$/i, 'LinkedIn'], [/(^|\.)(fbcdn\.net|fbsbx\.com)$/i, 'Facebook'], [/(^|\.)cdninstagram\.com$/i, 'Instagram'], [/(^|\.)pinimg\.com$/i, 'Pinterest'], [/(^|\.)twimg\.com$/i, 'X (Twitter)'], [/(^|\.)(bing\.net|bing\.com)$/i, 'Bing images']];
// review L9: a website hosted on Blogger / Google Sites (or one that keeps its own pictures on LinkedIn) serves its own images from those hosts:
// only a Google Images thumbnail (encrypted-tbn*.gstatic.com) is always someone else's; any other service is "borrowed" unless the site
// itself is built there (its generator, its domain) or most of the page's own images, logo included, come from it
const allHosts = [...body.matchAll(/<img[^>]*>/gi)].map(m => imgHost(decodeEnt(attrOf(m[0], 'src') || '')).toLowerCase()).filter(Boolean);
const generator = pick1(/<meta[^>]+name=["']generator["'][^>]*content=["']([^"']+)["']/i);
const hostedOn = (re) => /blogger|google sites/i.test(generator) && re.test('googleusercontent.com') || /\.blogspot\.com$/.test(domain) && re.test('googleusercontent.com') || (allHosts.length >= 3 && allHosts.filter(h => re.test(h)).length * 2 >= allHosts.length);
const borrowedOf = (u) => { const h = imgHost(u).toLowerCase(); if (!h || h === domain || h.endsWith('.' + domain)) return null; if (/^encrypted-tbn\d*\.gstatic\.com$/.test(h)) return { host: h, source: 'Google Images' }; const b0 = BORROWED.find(([re]) => re.test(h)); if (b0 && hostedOn(b0[0])) return null; const b = BORROWED.find(([re]) => re.test(h)); return b ? { host: h, source: b[1] } : null; };
const borrowed = imgs.map(i => ({ i, b: borrowedOf(i.src) })).filter(x => x.b);
// the hero a theme paints as a CSS background (style="background-image:url(...)") in the page's main part, before the article text
const bgZone = (() => { const h1At = body.search(/<h1\b/i); if (h1At < 0) return ''; const m0 = body.search(/<main\b/i); return body.slice(m0 >= 0 && m0 < h1At ? m0 : Math.max(0, h1At - 6000), h1At + 1500); })();
const bgUrl = ([...bgZone.matchAll(/background-image\s*:\s*url\(\s*(?:&quot;|["'])?([^"')&]+(?:&amp;[^"')&]+)*)(?:&quot;|["'])?\s*\)/gi)].map(m => decodeEnt(m[1]).trim()).find(u => u && !/^data:/i.test(u) && !/\.svg(\?|$)/i.test(u)) || '');
const bgBorrowed = bgUrl ? borrowedOf(bgUrl) : null;
// the images we delivered with the page, by file name
const fileOf = (u) => decodeEnt(String(u || '')).replace(/[?#].*$/, '').split('/').pop().toLowerCase();
const sentImgs = (Array.isArray(d.delivered_images) ? d.delivered_images : []).map(x => fileOf(x)).filter(x => /\.[a-z0-9]{3,4}$/.test(x)).slice(0, 10);
// review L8: a CMS renames uploads (WordPress "name-1024x576.webp", "-scaled", "-e1699999999", "-1"; hash suffixes), so a file is matched by
// its stem: equal stems = on the page; one stem inside the other, or 80% of their words shared = "probably ours"
const stemOf = (f) => String(f || '').toLowerCase().replace(/\.[a-z0-9]{2,5}$/, '').replace(/-\d{2,5}x\d{2,5}$/, '').replace(/-(?:scaled|e\d{6,}|\d{1,2})$/, '').replace(/[-_.][0-9a-f]{6,}$/, '').replace(/-\d{2,5}x\d{2,5}$/, '');
const pageStems = [...new Set([...body.matchAll(/(?:src|srcset|data-src|href|content)\s*=\s*["']([^"']+)["']/gi)].flatMap(m => m[1].split(',').map(x => fileOf(x.trim().split(/\s+/)[0]))).filter(f => /\.(?:jpe?g|png|webp|avif|gif)$/.test(f)).map(stemOf).filter(x => x.length >= 4))];
const near = (a, b) => { if (a.length >= 8 && b.length >= 8 && (a.includes(b) || b.includes(a))) return true; const A = a.split(/[-_]+/).filter(Boolean), B = new Set(b.split(/[-_]+/).filter(Boolean)); return A.length >= 3 && A.filter(w => B.has(w)).length / Math.max(A.length, B.size) >= 0.8; };
const sentOnPage = sentImgs.filter(f => pageStems.includes(stemOf(f)));
const sentProbably = sentImgs.filter(f => !sentOnPage.includes(f) && pageStems.some(p => near(stemOf(f), p)));
const delivered = { sent: sentImgs.length, on_page: sentOnPage.length, probably: sentProbably.length, missing: sentImgs.filter(f => !sentOnPage.includes(f) && !sentProbably.includes(f)) };
const advice = [];
if (bgUrl) advice.push('The top picture of the page is a background set by the page style' + (bgBorrowed ? ', loaded from ' + bgBorrowed.source + ' (' + bgBorrowed.host + ')' : '') + ': search engines do not read it as an image and it cannot carry alt text');
if (delivered.sent && delivered.missing.length === delivered.sent) advice.push('We could not find any of the ' + delivered.sent + ' images we made for this page on it: they are ready to upload, with their alt text, in the page\'s report');
else if (delivered.sent && delivered.missing.length) advice.push('We found ' + (delivered.sent - delivered.missing.length) + ' of the ' + delivered.sent + ' images we made for this page on it' + (delivered.probably ? ' (' + delivered.probably + ' under another file name, probably ours)' : ''));
const images = { count: imgs.length, decorative: decorative.length, without_alt: noAlt.length, topic_in_alt: topicAlt, generic_names: generic.map(i => i.src.split('/').pop()).slice(0, 5), without_dimensions: noDims.length, modern_format: modern.length, og_image: ogImage || '',
  read_from: REG.from, background: bgUrl ? { url: bgUrl.slice(0, 300), ...(bgBorrowed || {}) } : null, borrowed: borrowed.map(x => ({ src: x.i.src.slice(0, 300), host: x.b.host, source: x.b.source })).slice(0, 5), delivered, advice };
if (!imgs.length) {
  checks.push({ name: 'Images in the article', ok: false, detail: 'No images in the article' + (decorative.length ? ' (' + decorative.length + ' small or decorative picture' + (decorative.length === 1 ? '' : 's') + ' not counted)' : '') + (advice.length ? '. ' + advice.join('. ') : '') });
} else {
  checks.push(
    { name: 'At least 2 content images', ok: imgs.length >= 2, detail: imgs.length + ' content image(s) in the article' + (decorative.length ? ' (' + decorative.length + ' decorative not counted)' : '') + (delivered.sent && delivered.missing.length ? '. ' + advice[advice.length - 1] : '') },
    { name: 'Every image has alt text', ok: !noAlt.length, detail: noAlt.length ? noAlt.length + ' image(s) without alt text' : 'all ' + imgs.length + ' have alt text' },
    { name: 'An image alt text names the topic', ok: topicAlt, detail: topicAlt ? 'yes' : 'none of the alt texts mentions "' + kw + '"' },
    { name: 'Descriptive image file names', ok: !generic.length, detail: generic.length ? generic.map(i => i.src.split('/').pop()).slice(0, 3).join(', ') : 'ok' },
    { name: 'Images carry width and height', ok: !noDims.length, detail: noDims.length ? noDims.length + ' image(s) without width/height (layout shift)' : 'ok' },
    { name: 'Modern image format (WebP / AVIF)', ok: modern.length >= Math.ceil(imgs.length / 2), detail: modern.length + ' of ' + imgs.length + ' in WebP/AVIF' });
  if (borrowed.length) checks.push({ name: 'Images hosted on your website', ok: false, detail: borrowed.length + ' image(s) loaded from ' + [...new Set(borrowed.map(x => x.b.source))].join(', ') + ' (' + [...new Set(borrowed.map(x => x.b.host))].slice(0, 2).join(', ') + '): use your own image, which you have the right to publish' });
}
checks.push({ name: 'Open Graph image for sharing', ok: /^https?:\/\//i.test(ogImage), detail: ogImage ? ogImage.slice(0, 100) : 'no og:image tag' });
// ---- v4.4: E-E-A-T, hub, local and video checks — only where they apply to this page ----
const ld = []; for (const m of body.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { const j = JSON.parse(m[1].trim()); const arr = Array.isArray(j) ? j : (j['@graph'] ? j['@graph'] : [j]); ld.push(...arr.filter(x => x && typeof x === 'object')); } catch (e) {} }
const typesOf = (x) => [].concat(x['@type'] || []).map(String);
const ldTypes = ld.flatMap(typesOf);
const findLd = (re) => ld.find(x => typesOf(x).some(y => re.test(y)));
const pageType = String((log || {}).page_type || (ladder || {}).page_type || '').toLowerCase();
const isArticle = /blog|guide|article|pillar|hub|case stud/.test(pageType) || ldTypes.some(y => /^(Article|BlogPosting|NewsArticle|TechArticle)$/.test(y));
const extra = [];
if (isArticle) {
  const art = findLd(/^(Article|BlogPosting|NewsArticle|TechArticle)$/) || {};
  const authorLd = [].concat(art.author || []).map(a => (a && a.name) || '').filter(n => n && !/^\[/.test(n));
  const person = findLd(/^Person$/);
  const bylineHtml = /rel=["']author["']|class=["'][^"']*\b(author|byline)\b/i.test(body);
  const byText = text.slice(0, 4000).match(/\bBy\s+([A-Z][a-z]+(?:\s+[A-Z][a-z'-]+){1,3})/);
  const authorName = authorLd[0] || (person && person.name && !/^\[/.test(person.name) ? person.name : '') || (byText ? byText[1] : '');
  extra.push({ name: 'Author named (byline and Person schema)', ok: !!authorName && (bylineHtml || !!byText) && (!!person || authorLd.length > 0), detail: authorName ? authorName + (person ? ' · Person schema' : authorLd.length ? ' · author in Article schema' : ' · no author in the schema') + (bylineHtml || byText ? ' · byline' : ' · no visible byline') : 'no author on the page (add the byline, author box and Person schema from the blog package)' });
  const dated = /<time\b/i.test(body) || !!(art.dateModified || art.datePublished) || /\b(updated|published|last reviewed)\b[^.]{0,20}\d{4}/i.test(text.slice(0, 5000));
  extra.push({ name: 'Date shown (published or updated)', ok: dated, detail: art.dateModified ? 'dateModified ' + String(art.dateModified).slice(0, 10) : art.datePublished ? 'datePublished ' + String(art.datePublished).slice(0, 10) : dated ? 'date on the page' : 'no date found' });
  const insight = (text.match(/\[Author insight:[^\]]*\]/gi) || []).length + (text.match(/\[(Author Name|Job title|Two-sentence bio)[^\]]*\]/gi) || []).length;
  if (insight) extra.push({ name: 'No author placeholders left', ok: false, detail: insight + ' [bracketed] author line(s) still on the page' });
}
const isHub = /pillar|hub/.test(pageType) || Number((ladder || {}).rung) === 4;
if (isHub) {
  const jump = (body.match(/href=["']#[a-z0-9][^"']*["']/gi) || []).length;
  extra.push({ name: 'Table of contents with jump links', ok: jump >= 3, detail: jump + ' in-page link(s)' });
  if (ladder) { const sibs = ladders.filter(l => normD(l.domain) === domain && l.ladder_id === ladder.ladder_id && l.keyword !== ladder.keyword && l.target_url);
    const linked = sibs.filter(l => { const p = String(l.target_url).replace(/^https?:\/\/[^\/]+/i, '').replace(/\/$/, ''); return p && new RegExp('href=["\'](https?:\\/\\/[^"\']*)?' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\/?["\'#?]', 'i').test(body); });
    const liveSibs = sibs.filter(l => l.status === 'published' || l.page_exists === true || l.page_exists === 'true');
    extra.push({ name: 'Links down to the cluster pages', ok: liveSibs.every(l => linked.includes(l)) && linked.length >= Math.min(3, sibs.length), detail: 'links to ' + linked.length + ' of ' + sibs.length + ' ladder pages (' + liveSibs.length + ' live)' + (liveSibs.filter(l => !linked.includes(l)).length ? '; missing: ' + liveSibs.filter(l => !linked.includes(l)).map(l => l.keyword).slice(0, 4).join(', ') : '') }); }
}
const lbLocal = ld.find(x => typesOf(x).some(y => y !== 'Service' && /(LocalBusiness|Store|Restaurant|AccountingService|LegalService|FinancialService|MedicalBusiness|RealEstateAgent|HomeAndConstructionBusiness|ProfessionalService|FoodEstablishment)$/.test(y)));
if (/local/.test(pageType) || lbLocal) {
  const L = lbLocal || {}; const ad = L.address || {}; const tel = String(L.telephone || '');
  const filled = (v) => !!String(v || '').trim() && !/^\[/.test(String(v).trim());
  extra.push({ name: 'LocalBusiness schema with address and phone', ok: !!lbLocal && filled(tel) && filled(ad.streetAddress) && filled(ad.addressLocality), detail: lbLocal ? typesOf(L).join('/') + ' · phone ' + (filled(tel) ? tel : 'missing') + ' · address ' + (filled(ad.streetAddress) ? [ad.streetAddress, ad.addressLocality].filter(Boolean).join(', ') : 'missing') : 'no LocalBusiness schema' });
  const digits = tel.replace(/\D/g, '').slice(-8); const pageDigits = text.replace(/\D/g, '');
  extra.push({ name: 'Phone number visible on the page', ok: digits.length >= 7 && pageDigits.includes(digits), detail: digits.length >= 7 ? (pageDigits.includes(digits) ? 'the schema phone appears in the text' : 'the schema phone ' + tel + ' is not in the page text (NAP must match)') : 'no phone in the schema to compare' });
}
const hasVideo = /<iframe[^>]+(youtube(-nocookie)?\.com|youtu\.be|player\.vimeo\.com)/i.test(body) || /<video\b/i.test(body);
if (hasVideo) {
  const vo = findLd(/^VideoObject$/) || {};
  const okV = !!vo.name && [].concat(vo.thumbnailUrl || []).some(u => /^https?:\/\//.test(String(u))) && /^\d{4}-\d{2}-\d{2}/.test(String(vo.uploadDate || ''));
  extra.push({ name: 'VideoObject schema (name, thumbnail, upload date)', ok: okV, detail: findLd(/^VideoObject$/) ? ('thumbnail ' + ([].concat(vo.thumbnailUrl || []).length ? 'yes' : 'missing') + ' · upload date ' + (vo.uploadDate || 'missing') + (vo.duration ? ' · duration ' + vo.duration : '')) : 'video embedded but no VideoObject schema' });
  extra.push({ name: 'Video transcript on the page', ok: /transcript/i.test(text) && text.length > 3000, detail: /transcript/i.test(text) ? 'transcript section found' : 'no transcript found (add it under the video)' });
}
checks.push(...extra);
// 2026-10-23 (techand.ai on production): a draft the quality check refused is finished by hand, published, then reported here. The
// author check above sees only author brackets, so a live page still showing "[Price]" or "[Confirm: ...]" passed. The page's own
// content (its <article>, else <main>, else the body) is read with the one placeholder detector that Content QA and the app use (PH).
// ---- placeholder kit (A-13, 2026-10-17; inlined through the PLACEHOLDERS marker) ----
// ONE answer to "what in this page is still a bracket somebody has to fill in or confirm?", shared by Content QA (the count, the gate,
// the reasons), the app's article view and its delivery rule (app/shared/src/placeholders.ts carries the same two patterns, and the
// build asserts they are byte-identical). Live (exec 771) the delivered body said "a fixed [Price band: typical Assess & Envision fee in
// AED]" while QA reported `placeholder_count 0`, `open_brackets []`: the pattern counted a bracket only when it held no colon, and the
// colon form was assumed to be one of OUR review notes — but a writer invents its own labels. Now:
//   * a bracket that is a Markdown link or image (`[text](url)`, `![alt](src)`), a checkbox (`[ ]`, `[x]`), a footnote (`[^1]`) or a
//     number (`[1]`) is not a gap;
//   * a review note is one of the CLOSED list of labels the prompts and QA themselves emit — `[Confirm: …]`, `[Owner: …]`,
//     `[Author insight: …]`, `[Image: …]` — and is reported as a note;
//   * every other bracket that starts with a letter is a placeholder, whatever its case or punctuation: `[Price]`, `[name, role]`,
//     `[date]`, `[Price band: typical … fee in AED]`, `[Insert client logo]`.
// Regex only (the n8n Code sandbox has no URL constructor).
const PH = (() => {
  const BRACKET_SRC = "(?<![!\\\\])\\[(\\p{L}[^\\[\\]\\n]{0,399})\\](?![(:])";
  const NOTE_SRC = "^(?:confirm|owner|author insight|image)\\s*:";
  // CT-FIX (review item 11, 2026-10-22): code is read as code ("`labels[sensitivity]`" is an index, not a gap); a bracket starts with a
  // letter of any script ("[السعر]" is a placeholder, it passed before); an edit or date label and an editor's "[sic]" are not gaps.
  const CODE_SRC = "```[\\s\\S]*?```|~~~[\\s\\S]*?~~~|`[^`\\n]+`";
  const NOT_GAP_SRC = "^(?:sic!?|emphasis (?:added|mine|ours)|(?:last )?(?:updated|revised|edited|reviewed|published)\\b[^\\]]*\\d{4}|(?:19|20)\\d\\d)$";
  const bracketRe = () => new RegExp(BRACKET_SRC, 'gu');
  const NOTE_RE = new RegExp(NOTE_SRC, 'i');
  const NOT_GAP_RE = new RegExp(NOT_GAP_SRC, 'i');
  const noCode = (t) => t.replace(new RegExp(CODE_SRC, 'g'), ' ');
  // one pass over the text: { placeholders: [{token, count}], notes: [{token, count}], placeholder_count, note_count, items: [...] }
  const scan = (text) => {
    const t = noCode(String(text == null ? '' : text));
    const ph = new Map(), nt = new Map();
    for (const m of t.matchAll(bracketRe())) {
      const inner = m[1].trim(); if (!inner) continue;
      if (/^x$/i.test(inner) || NOT_GAP_RE.test(inner)) continue;   // a ticked checkbox, [sic], [Updated 2026]
      const tok = '[' + m[1] + ']';
      const into = NOTE_RE.test(inner) ? nt : ph;
      into.set(tok, (into.get(tok) || 0) + 1);
    }
    const list = (mp) => [...mp.entries()].map(x => ({ token: x[0], count: x[1] })).sort((a, b) => b.count - a.count);
    const placeholders = list(ph), notes = list(nt);
    return { placeholders, notes, placeholder_count: placeholders.reduce((s, x) => s + x.count, 0), note_count: notes.reduce((s, x) => s + x.count, 0),
      items: placeholders.map(p => ({ ...p, kind: 'placeholder' })).concat(notes.map(n => ({ ...n, kind: 'review_note' }))) };
  };
  return { BRACKET_SRC, NOTE_SRC, CODE_SRC, NOT_GAP_SRC, bracketRe, NOTE_RE, scan };
})();
const mainHtml = (body.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i) || body.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || [null, body])[1];
const mainText = mainHtml.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;|&#xa0;/gi, ' ').replace(/\s+/g, ' ');
const AUTHOR_TOK = /^\[(?:author insight:|author name|job title|two-sentence bio)/i;   // counted by the author check above
const NOT_A_GAP = /^\[email\s+protected\]$/i;   // Cloudflare's e-mail obfuscation, on many live sites
const leftover = PH.scan(mainText).items.filter(x => !NOT_A_GAP.test(x.token) && !(isArticle && AUTHOR_TOK.test(x.token)));
const leftoverN = leftover.reduce((n, x) => n + x.count, 0);
checks.push({ name: 'No brackets left to fill in', ok: leftoverN === 0, detail: leftoverN ? leftoverN + ' still on the page: ' + leftover.slice(0, 5).map(x => (x.token.length > 60 ? x.token.slice(0, 56) + '...]' : x.token)).join(', ') : 'none found' });
// section 191: the article's own words (one count a person can compare with the grade's), and its tables: how many and the text of each row
// (the live grade puts back as a table a row the page reader flattened into a line)
const articleWords = articleHtml.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').split(/\s+/).filter(Boolean).length;
{ const c0 = checks.find(c => c.name === 'Enough content on the page'); if (c0 && REG.from !== 'body') c0.detail = articleWords + ' words in the article (' + c0.detail + ')'; }
const tableHtml = [...REG.html.matchAll(/<table\b[\s\S]*?<\/table>/gi)].map(m => m[0]);
const tableRows = tableHtml.flatMap(t => [...t.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)].map(r => decodeEnt(r[0].replace(/<\/t[dh]>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()).filter(x => x.split(' ').length >= 3)).slice(0, 60).map(x => x.slice(0, 160));
const page_signals = { article: isArticle, hub: isHub, local: !!(/local/.test(pageType) || lbLocal), video: hasVideo, schema_types: [...new Set(ldTypes)].slice(0, 15), article_words: articleWords, tables: tableHtml.length, table_rows: tableRows };
const checksOut = checks.map((c, i) => ({ ...c, ok: live ? c.ok : (i === 0 ? false : null) }));
// ---- link suggestions ----
const kwTokens = new Set(kw.split(' ').filter(t => t.length > 2));
const sq = qh.filter(q => normD(q.domain) === domain && q.page); const latest = sq.reduce((m, q) => String(q.period_end) > m ? String(q.period_end) : m, '');
const pageScore = new Map();
for (const q of sq) { if (String(q.period_end) !== latest) continue; const p = String(q.page); if (same(p, url)) continue;
  const toks = norm(p.replace(/^https?:\/\/[^\/]+/, '')).split(' ').filter(Boolean); const overlap = toks.filter(t => kwTokens.has(t)).length;
  const s = pageScore.get(p) || { page: p, impressions: 0, overlap: 0 }; s.impressions += Number(q.impressions) || 0; s.overlap = Math.max(s.overlap, overlap); pageScore.set(p, s); }
// LR28-L (section 213): the pages to link FROM are chosen for THIS page by the one link rule (LP.pick, v5/code/_link_pick.js): related to its
// topic, never the page itself, a copy, an address that redirects or is gone, or a page with no topic; shared out across the ladder's pages.
// Before, every page got the pages with the most impressions (devaicon: the same customer-service article on 17 of 18 pages).
const ladderSibsPC = ladder ? ladders.filter(l => normD(l.domain) === domain && l.ladder_id === ladder.ladder_id && l.keyword !== ladder.keyword) : [];
const imprPC = new Map([...pageScore.values()].map(s => [LP.pathOf(s.page), s.impressions]));
const pagesPC = [...rowsOf('Load Pages (Published)').filter(p => p && p.url && (!p.site_id || p.site_id === site_id)).map(p => ({ url: String(p.url), title: String(p.title || p.h1 || ''), h1: String(p.h1 || ''), http_status: Number(p.http_status) || 0, status_at: String(p.status_at || ''), lastmod: String(p.lastmod || '') })),   // LP merges rows per address (newest reading wins, review M2)
  ...[...pageScore.values()].map(s => ({ url: s.page, title: '' })), ...ladderSibsPC.filter(l => l.target_url).map(l => ({ url: l.target_url, title: '' }))];   // LP keeps the first row of an address (the inventory's, with its title and status)
const LPF = LP.pick({ keyword: kw, own: [url, (log && log.existing_page_url) || ''], siblings: ladderSibsPC.map(l => l.keyword), pages: pagesPC, max: 40 });
const blockedPC = new Set(LP.blocked(LPF.excluded));
const ladderPC = new Set(ladderSibsPC.map(l => LP.pathOf(l.target_url)));
const blPC = (() => { try { const r = rowsOf('Load BL Pages (Published)').find(x => String(x.key || '') === 'bl_pages:' + site_id); return new Map(((r ? JSON.parse(String(r.value || '{}')) : {}).pages || []).map(p => [LP.pathOf(p.path || p.url), Number(p.domains) || 0])); } catch (e) { return new Map(); } })();   // R3-P3 (section 225): pages other websites link to
const relPC = LPF.candidates.filter(c => c.relevance > 0 && c.role !== 'call_to_action');
const link_from = [...relPC.slice(0, 5), ...relPC.slice(5, 8).filter(c => blPC.get(c.path) > 0)].map((c, i) => ({ page: c.url, impressions: imprPC.get(c.path) || 0, related: true, ladder: ladderPC.has(c.path), i, ...(blPC.get(c.path) > 0 ? { linked_sites: blPC.get(c.path), reason: 'Other websites link to this page (' + blPC.get(c.path) + '), so a link from it passes on the most value.' } : {}) }))
  .sort((x, y) => (y.ladder ? 1 : 0) - (x.ladder ? 1 : 0) || (y.linked_sites || 0) - (x.linked_sites || 0) || x.i - y.i).slice(0, 5).map(({ i, ...x }) => x);   // the ladder's own pages first, then pages other websites link to, then by relevance
if (ladder) for (const l of ladderSibsPC.filter(l => l.target_url && (l.status === 'published' || l.page_exists) && !blockedPC.has(LP.pathOf(l.target_url))).slice(0, 3)) if (!link_from.some(x => LP.pathOf(x.page) === LP.pathOf(l.target_url))) link_from.unshift({ page: l.target_url, impressions: 0, related: true, ladder: true });
// ---- rows (v4.8: the same builder as the Site Tracker's publish detection, so reported and detected pages are stored alike) ----
// ---- the rows a published page leaves (v4.8, PIPELINE_FEATURE_SPEC §6.5). ONE copy, inlined by the build into Publish Check ("I published a
// page", main workflow) and Detect Published (Site Tracker, publish detection), so a reported page and a detected page are stored identically.
//   log_row    seo_content_log, upsert by site_id + keyword, exactly the table columns: the written page's row (source, page type, rung, ladder,
//              request id and start date kept) with status published, the live URL and now; without a written row, a new one (source ladder / manual)
//   ladder_row seo_ladders, update by ladder_id + keyword: status published, target_url = the live URL, page_exists true (null when no ladder row)
// INVARIANTS rule 4 (2026-10-15, state_lint.py): `o.live` is what PROVED the page is there, and the builder refuses to advance the state
// without it. *Detect Published* only ever called this for a page that had answered 200 (or that the site's own sitemap declares), but
// *Publish Check* called it unconditionally: an owner clicking "I published a page" for a URL that answered 404 still got
// `status: 'published'`, a `published_url` and `page_exists: true` written into seo_content_log and seo_ladders -- while the very same run
// told them, in words, that the page could not be fetched. Every reader of those two tables (the ladder plan, the Rank Tracker, the Content
// Cadence's pile-up guard, the Site Tracker, the app) then treated a page nobody could reach as live. A record says a thing exists only
// when the thing exists.
// Without the proof the row keeps the state it already had, records no URL and no date -- there is nothing to claim -- and the ladder row is
// left alone entirely rather than being moved backwards. The run still answers the owner (the page could not be fetched; the Site Tracker
// looks again on Monday), and Monday's publish detection, which does prove it, is what closes the row.
// o: { site_id, domain, keyword, url, live (what proved the page is there), log (content-log row or null), ladder (ladder row or null), request_id, now (ISO),
//      owners (optional: [{ url, keyword, supporting?, ladder_id? }], the addresses other searches of the site hold; needs LRU inlined),
//      improves (CR23: the page this one improves, SP.improvesOf(log, ladder); '' = a new page), moved_here (CR23: that page answers with a
//      permanent redirect to `url`), title / h1 (CR23: the live page's own <title> and main heading, read by whoever proved it live),
//      consolidate (CR23: [{ from, to, kind: 'copy' | 'same_search' }] other pages of the site for this search, found at publish time),
//      known (CR23 D12: the site's pages, addresses or { url, title }, to tell a "-2" / "-copy" / "-old" copy address; needs LRU),
//      site (CR23 fix round: { pages, logs, ladders, settings, market, index } the site's rows; with SP inlined, the pairs and the page kept come
//      from SP.consolidation, the one rule of ADDENDUM 3), market (the site's market: every same-search question is market-aware, H5) }
// CR23 fix round (PLAN ADDENDUM 2 R1 / ADDENDUM 3, REVIEW_ENGINE H1 / H5): the page kept for a search, the direction of every pair and the
// row's target come from SP.consolidation over the WHOLE group of the search's pages, with this publish applied: an improvement live at
// another address follows the client's move unless that address is itself merged into a stronger page of the search (techand.ai: our 0-
// impression /crm-service-provider-uae goes into the guide Google shows, the service page stays); consolidate_json is recomputed (never
// appended in the other direction); a done pair stays done; the row's target_url follows the page kept; a rung-4 row is never `merged`.
// CR23 D12 (production 2026-11-23, devaicon.com ladder row 53, publish check 17668): a copy address of another page of the site never becomes a
// ladder row's target. The row keeps its target, status and page_exists; it gets the consolidate step copy -> original; the content log still
// records where the page went live (that is what happened).
// CR23 (build section 203, production 2026-11-18 exec 15695, techand.ai ladder row 50): a publish never silently overwrites what the row knew
// about the page it improves. The row's `improves_url` is kept (set at plan / run time; filled here only when it was empty and the page
// improves one); when the improvement went live at ANOTHER address (accepted: the owner confirmed it, or the old address redirects there),
// target_url follows the live page, `moved_from` names the old one and `consolidate_json` carries the step ({ from, to, kind
// 'improved_elsewhere', raised_at, done_at: when we saw the permanent redirect }), and the content-log row records the page it improved
// (existing_page_url), so Index coverage and the app's "Steps on your website" pair the two addresses from structured fields, not prose.
// The content-log row also keeps the live page's own title and heading (published_title / published_h1): every later duplicate check can
// then compare a search with OUR page the day it went live, not a week later when the sitemap read gives it a title.
function publishedRows(o) {
  const log = o.log || null, ladder = o.ladder || null, now = o.now;
  const live = o.live === true;
  const s0 = (v) => String(v == null ? '' : v).trim();
  const ukey = (u) => s0(u).toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const improves = /^https?:\/\//i.test(s0(o.improves)) ? s0(o.improves) : '';
  const elsewhere = !!improves && ukey(improves) !== ukey(o.url);
  const market = s0(o.market) || s0((o.site || {}).market) || s0((ladder || {}).country);
  // our own rung page reported again at its own address is not an improvement of an older page (no record of one: Index coverage would read
  // it as "improved" and move our new page out of its lane); the same page published at ANOTHER address still is a move
  const ownAgain = !elsewhere && !!ladder && s0(ladder.status).toLowerCase() === 'published' && !s0((log || {}).existing_page_url) && !s0(ladder.improves_url) && ukey(ladder.target_url) === ukey(improves);
  const recImp = ownAgain ? '' : improves;
  const log_row = { site_id: o.site_id, domain: o.domain, keyword: o.keyword, source: (log || {}).source || (ladder ? 'ladder' : 'manual'), page_type: (log || {}).page_type || (ladder ? (ladder.page_type || '') : ''), existing_page_url: (log || {}).existing_page_url || recImp || '', rung: Number((log || ladder || {}).rung) || 0,
    ladder_id: (log || ladder || {}).ladder_id || '', request_id: (log || {}).request_id || o.request_id || '', started_at: (log || {}).started_at || now,
    status: live ? 'published' : ((log || {}).status || 'reported'),
    published_url: live ? o.url : ((log || {}).published_url || ''),
    published_at: live ? now : ((log || {}).published_at || ''),
    week: live ? now.slice(0, 10) : ((log || {}).week || now.slice(0, 10)),
    published_title: live ? (s0(o.title).slice(0, 300) || s0((log || {}).published_title)) : s0((log || {}).published_title),
    published_h1: live ? (s0(o.h1).slice(0, 300) || s0((log || {}).published_h1)) : s0((log || {}).published_h1) };
  const priorList = (() => { try { const j = JSON.parse(s0((ladder || {}).consolidate_json) || '[]'); return Array.isArray(j) ? j.filter(x => x && typeof x === 'object' && s0(x.from) && s0(x.to)) : []; } catch (e) { return []; } })();
  // ---- the one consolidation, with this publish applied (SP.consolidation, ADDENDUM 3) ----
  // (named siteR: the site's ROWS, not a monitor's site settings)
  const siteR = (o.site && typeof o.site === 'object' && typeof SP !== 'undefined') ? o.site : null;
  const cons = (siteR && live) ? (() => {
    const kwK = s0(o.keyword).toLowerCase();
    const logsA = [...(Array.isArray(siteR.logs) ? siteR.logs : []).filter(l => l && s0(l.keyword).toLowerCase() !== kwK), log_row];
    const ladsA = (Array.isArray(siteR.ladders) ? siteR.ladders : []).filter(r => r && typeof r === 'object').map(r => (ladder && s0(r.ladder_id) === s0(ladder.ladder_id) && s0(r.keyword).toLowerCase() === s0(ladder.keyword).toLowerCase())
      ? { ...r, status: 'published', target_url: o.url, page_exists: true, consolidate_json: '[]' } : r);
    const done = [...priorList.filter(x => s0(x.done_at)), ...(o.moved_here === true && elsewhere ? [{ from: improves, to: o.url, kind: 'improved_elsewhere', at: now }] : [])];
    return SP.consolidation({ pages: siteR.pages, logs: logsA, ladders: ladsA, settings: siteR.settings, index: siteR.index, market, domain: o.domain, done, involve: [o.url, improves].filter(Boolean),
      also: (Array.isArray(o.also) ? o.also : []).filter(a => a && a.url) });
  })() : null;
  // a copy address (D12): the original it copies (the consolidation's K1 pair, else LRU's copy rule on the known pages)
  const copyOrig = !(live && ladder) ? '' : cons ? (() => { const p = cons.pairs.find(x => ukey(x.from) === ukey(o.url) && x.kind === 'copy'); return p ? s0(p.to) : ''; })()
    : (typeof LRU !== 'undefined' ? LRU.copyOf(o.url, [...(Array.isArray(o.known) ? o.known : []), ...(Array.isArray(o.owners) ? o.owners : []).map(x => x && x.url), (ladder || {}).target_url, improves].filter(Boolean)) : '');
  // the page the search keeps (this page, or the stronger page of its search this one goes into)
  const kept = cons ? s0(cons.final(o.url)) || o.url : o.url;
  // the ladder row's steps: the consolidation's pairs that concern its page, recomputed every time; a done pair stays done
  const consolidateOf = () => {
    if (!live) return JSON.stringify(priorList.slice(0, 20));
    const doneP = priorList.filter(x => s0(x.done_at)); const doneK = new Set(doneP.map(x => ukey(x.from)));
    const list = [...doneP];
    const add = (from, to, kind, done) => { if (!s0(from) || !s0(to) || ukey(from) === ukey(to) || doneK.has(ukey(from)) || list.some(x => ukey(x.from) === ukey(from))) return;
      const was = priorList.find(x => ukey(x.from) === ukey(from) && ukey(x.to) === ukey(to)); list.push({ from: s0(from), to: s0(to), kind, raised_at: (was && was.raised_at) || now, done_at: done ? now : '' }); };
    if (cons) { const keepK = ukey(kept);
      for (const d0 of cons.done) if (ukey(d0.from) === ukey(improves) || ukey(d0.to) === keepK || ukey(d0.to) === ukey(o.url)) add(d0.from, d0.to, d0.kind, true);
      for (const p of cons.pairs) if (ukey(p.to) === keepK || ukey(p.from) === ukey(o.url) || ukey(p.from) === ukey(improves)) add(p.from, p.to, p.kind, false); }
    else { if (copyOrig) add(o.url, copyOrig, 'copy', false); else if (elsewhere) add(improves, o.url, 'improved_elsewhere', o.moved_here === true);
      for (const c of (Array.isArray(o.consolidate) ? o.consolidate : [])) if (c && ['copy', 'same_search'].includes(s0(c.kind))) add(c.from, c.to, s0(c.kind), false); }
    return JSON.stringify(list.slice(0, 20));
  };
  const followsMove = !!cons && elsewhere && (cons.pairs.some(p => ukey(p.from) === ukey(improves) && p.kind === 'improved_elsewhere') || cons.done.some(p => ukey(p.from) === ukey(improves)));
  const known = () => ({ improves_url: s0((ladder || {}).improves_url) || recImp,
    moved_from: (live && elsewhere && !copyOrig && (!cons || followsMove)) ? improves : (live && ukey(kept) !== ukey(o.url) && !copyOrig) ? o.url : s0((ladder || {}).moved_from), consolidate_json: consolidateOf() });
  // LADDER PACKAGE (2026-11-09, rule 1 at publish time, v5/code/_ladder_rules.js): a rung row is never moved onto an address that another search
  // of this website already holds (o.owners: the published / existing ladder pages and the published content-log pages). Production
  // 2026-10-29: three rungs of techand.ai's ERP ladder came to point at one blog address; every later write and check then treated three
  // searches as one page. The content-log row still records where the page went live (that is what happened); the ladder row keeps its own
  // address and the conflict is said (`url_conflict`), so the ladder and the Rank Tracker never call two searches one page.
  // CR23 fix round (REVIEW_ENGINE H5): the same search is market-aware here too ("crm service provider in uae" IS "crm service provider" on a
  // UAE website), so our own guide for the main page's search is never "another search's address"
  const conflict = (ladder && live && Array.isArray(o.owners) && typeof LRU !== 'undefined')
    ? LRU.ownerOf(o.url, ladder.keyword, o.owners, String(ladder.supporting || '').split(',').map(x => x.trim()).filter(Boolean), market) : null;
  const url_conflict = conflict ? { url: o.url, keyword: String(conflict.keyword || ''), ladder_id: String(conflict.ladder_id || ''),
    text: o.url.replace(/^https?:\/\/[^\/]+/i, '') + ' is already the page for "' + String(conflict.keyword || '') + '": one search, one page, so the ladder page for "' + String(ladder.keyword || '') + '" ' + ((log && typeof LRU !== 'undefined' && LRU.urlKey(log.existing_page_url) === LRU.urlKey(o.url) && Number(ladder.rung) !== 4) ? 'is recorded as part of that page (merged), not as a second page' : 'was not moved to it') } : null;
  // a page run that DELIBERATELY refreshed that page (its content-log row names it as the page it improves: the client's "Improve the existing
  // page") joins it: the rung is `merged` into that page, never a second rung published on it; anything else leaves the rung where it was.
  // REVIEW_ENGINE H5: never the ladder's main page (rung 4): a main page is never `merged` away (the ladder would have no head)
  const deliberate = !!conflict && !!log && typeof LRU !== 'undefined' && Number(ladder.rung) !== 4 && LRU.urlKey(log.existing_page_url) !== '' && LRU.urlKey(log.existing_page_url) === LRU.urlKey(o.url);
  const ladder_row = (ladder && live && copyOrig) ? { ladder_id: ladder.ladder_id, keyword: ladder.keyword, status: s0(ladder.status) || 'planned', target_url: s0(ladder.target_url),
      page_exists: ladder.page_exists === true || ladder.page_exists === 'true', ...known() }
    : ((ladder && live) && !conflict) ? { ladder_id: ladder.ladder_id, keyword: ladder.keyword, status: 'published', target_url: kept, page_exists: true, ...known() }
    : (ladder && live && deliberate) ? { ladder_id: ladder.ladder_id, keyword: ladder.keyword, status: 'merged', target_url: o.url, page_exists: true, ...known() } : null;
  return { log_row, ladder_row, live, url_conflict, copy_of: copyOrig || '', kept: live ? kept : '', consolidation: cons ? { pairs: cons.pairs, done: cons.done } : null,
    not_live_reason: live ? '' : 'nothing confirmed the page is there, so no row says it is' };
}
const keyword = (log || ladder || {}).keyword || String(d.keyword || '').trim() || kw;
// 2026-10-27 (techand.ai on production): HTTP 200 proves the address answers, not that the draft is on it. A new draft reported at an
// older, different page, and a refresh reported before it was applied, were both marked published, and one address became the page of
// two keywords. The live page must be shown to BE the draft (its keyword in the title / main heading, the draft's own title, or for a
// new page the keyword in its text) and the address must not be another keyword's published page (v5/code/_publish_verify.js).
// ---- is the live page the draft? (2026-10-27, techand.ai and devaicon.com on production) ----
// "I published it" marked a draft published whenever the address answered HTTP 200: a NEW page for "ms 365 erp" reported at an older,
// different page (/dynamics-365-business-central-uae, "Business Central ERP Solutions in UAE"); a REFRESH of
// /insights/is-microsoft-dynamics-365-an-erp-system reported before the refresh was applied (the old title, no "erp systems in uae");
// and so one address became the published page of two keywords from two ladders. HTTP 200 proves an address answers, not that the
// draft is on it. INVARIANTS rule 4: a record says a thing exists only when the thing exists, so the draft's page must be shown to BE
// the draft before any state moves. One copy, inlined by the build into Publish Check (no model call, deterministic).
//
// Evidence that the live page is the draft, any one of:
//   a) the keyword in the live title or main heading: the keyword's words (stop words dropped, simple plurals folded) as a phrase in
//      one part of the title / heading (parts split at ? ! : | and spaced dashes, so "ERP System? UAE Buyers Guide" is two parts), or
//      all of them inside one short part ("Accounting Software Pricing in Dubai" for "dubai accounting software pricing");
//   b) the live title / heading matches the draft's own title / heading (sent by the app from the draft's report): 80% of the
//      draft's words there and half of all words shared;
//   c) a NEW page only: the keyword phrase in 3 or more sentences of the page's own content. A planned REFRESH never passes on the
//      text alone: the old page was already about the topic, so only (a) or (b) shows that the update is live.
// Outcomes (verify): 'ok' | 'not_the_draft' | 'refresh_not_live' | 'refresh_other_address' | 'refresh_copy_address' (CR26, never confirmable) | 'address_used_by_other_keyword'.
// A refused outcome writes nothing: the row keeps its state (Publish Check passes `live: recorded_live` to publishedRows). The owner
// may re-send with confirm_mismatch: true after reading the evidence; the page is then recorded with verified false and the reason
// kept (publish_note). An address that is already the published page of ANOTHER keyword is never accepted on a confirmation: it is
// only accepted for a draft planned as a refresh of exactly that page, which then carries both keywords.
// o: { keyword, url, title, h1, text (the page's own content), draft: { title, h1 }, log (content-log row or null), ladder (ladder
//      row or null), logs, ladders (all rows), domain, confirm }
function verifyPublished(o) {
  const STOP = new Set(['a', 'an', 'the', 'in', 'of', 'for', 'to', 'and', 'on', 'at', 'by', 'with', 'is', 'are', 'vs', 'versus', 'or', 'from', 'into', 'about', 'your', 'our', 'its']);
  const ent = (s) => String(s == null ? '' : s).replace(/&amp;/gi, '&').replace(/&#0?39;|&apos;|&#8217;|&rsquo;/gi, "'").replace(/&nbsp;|&#160;|&#xa0;/gi, ' ').replace(/&quot;|&#34;/gi, '"').replace(/&[a-z]+;|&#\d+;/gi, ' ');
  const stem = (t) => (t.length > 4 && /ies$/.test(t)) ? t.slice(0, -3) + 'y'
    : (t.length > 4 && /(sses|shes|ches|xes|zes)$/.test(t)) ? t.slice(0, -2)
    : (t.length > 3 && /s$/.test(t) && !/(ss|us|is)$/.test(t)) ? t.slice(0, -1) : t;
  const toks = (s) => ent(s).toLowerCase().replace(/'s\b/g, '').replace(/[^a-z0-9؀-ۿ]+/g, ' ').split(' ').filter(t => t && !STOP.has(t)).map(stem);
  const parts = (s) => ent(s).split(/[?!|:;·•–—]|\.(?=\s|$)|\s-\s/).map(toks).filter(p => p.length);
  const phraseIn = (k, p) => { if (!k.length || p.length < k.length) return false; for (let i = 0; i + k.length <= p.length; i++) { let ok = true; for (let j = 0; j < k.length; j++) if (p[i + j] !== k[j]) { ok = false; break; } if (ok) return true; } return false; };
  const bagIn = (k, p) => k.length > 0 && p.length <= k.length + 6 && k.every(t => p.includes(t));
  const hostless = (u) => String(u || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const normK = (s) => toks(s).join(' ');
  const clip = (s, n) => { const x = ent(s).replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n - 3).trim() + '...' : x; };
  const kwT = toks(o.keyword);
  const title = clip(o.title, 160), h1 = clip(o.h1, 160);
  // a) the keyword in the title or the main heading
  const inTitle = parts(o.title).some(p => phraseIn(kwT, p) || bagIn(kwT, p));
  const inH1 = parts(o.h1).some(p => phraseIn(kwT, p) || bagIn(kwT, p));
  // c) the keyword phrase in the page's own sentences
  const textHits = ent(o.text).split(/[.?!]\s+|\n+/).reduce((n, s) => n + (phraseIn(kwT, toks(s)) ? 1 : 0), 0);
  // b) the draft's own title / heading
  const head = (s) => toks(String(s || '').split(/\s[|–—-]\s(?=[^|–—-]*$)/)[0]);   // the part before a trailing " | Brand"
  const sim = (a, b) => { const A = head(a), B = head(b); if (A.length < 3 || !B.length) return 0; const SB = new Set(B), SA = new Set(A); const inB = A.filter(t => SB.has(t)).length / A.length; const uni = new Set([...SA, ...SB]).size; const shared = [...SA].filter(t => SB.has(t)).length / (uni || 1); return inB >= 0.8 && shared >= 0.5 ? Math.min(inB, 1) : 0; };
  const draft = o.draft || {};
  const draftMatch = [draft.title, draft.h1].filter(Boolean).some(dt => sim(dt, o.title) > 0 || sim(dt, o.h1) > 0);
  const log = o.log || null, ladder = o.ladder || null;
  // CR23 (build section 203, production 2026-11-18 exec 15695): the page this draft improves is SP.improvesOf (v5/code/_site_pages.js): the
  // content log's existing_page_url, else the ladder row's own knowledge (improves_url, or page_exists at its target). The ladder's main page
  // "crm service provider" was planned as an improvement of /dynamics-365-crm-uae, its content-log row said nothing, and a publish at
  // /crm-service-provider-uae passed as a NEW page while the old one still answered 200: two pages for one search, accepted in silence.
  const refreshOf = String((typeof SP !== 'undefined' ? SP.improvesOf(log, ladder) : (log || {}).existing_page_url) || '').trim();
  const refresh = !!refreshOf;
  const here = hostless(o.url);
  const kwKey = normK(o.keyword);
  // the address already recorded as the published page of ANOTHER keyword of this site (content log or ladder)
  const onSite = (r) => hostless(r.domain) === hostless(o.domain);
  const sameRow = (r) => (log && r === log) || (log && log.request_id && String(r.request_id || '') === String(log.request_id) && normK(r.keyword) === normK(log.keyword));
  const owners = [];
  for (const r of (o.logs || [])) if (r && onSite(r) && !sameRow(r) && String(r.status) === 'published' && hostless(r.published_url) === here && normK(r.keyword) && normK(r.keyword) !== kwKey) owners.push(String(r.keyword));
  for (const r of (o.ladders || [])) if (r && onSite(r) && !(ladder && r.ladder_id === ladder.ladder_id && r.keyword === ladder.keyword) && (String(r.status) === 'published' || r.page_exists === true || r.page_exists === 'true') && hostless(r.target_url) === here && normK(r.keyword) && normK(r.keyword) !== kwKey) owners.push(String(r.keyword));
  const others = [...new Set(owners.map(k => String(k).trim()))];
  // CR23 D9 (production 2026-11-19, techand.ai publish check 16189): a refresh for "evergreen erp cloud dynamics 365" of the ERP ladder's main
  // page passed with "the page now carries both keywords" while the ladder's three searches appeared 0 times in the new title, heading and
  // text. The owner's search is READ on the live page: carried when it is in the title or the main heading, or in 2 or more sentences.
  const textHitsOf = (k) => { const t = toks(k); return ent(o.text).split(/[.?!]\s+|\n+/).reduce((n, s) => n + (phraseIn(t, toks(s)) ? 1 : 0), 0); };
  const carriedOf = (k) => { const t = toks(k); const inT = parts(o.title).some(p => phraseIn(t, p) || bagIn(t, p)), inH = parts(o.h1).some(p => phraseIn(t, p) || bagIn(t, p)); const n = textHitsOf(k);
    return { keyword: k, in_title: inT, in_heading: inH, in_text: n, carried: inT || inH || n >= 2 }; };
  // CR23 fix round (REVIEW_ENGINE M4): the search the page BELONGS to is read (SP.ownerOf: its ladder row's search, else the search it was
  // first published for), never every keyword a refresh ever published there: one old refresh word in the new title must not hide that the
  // page no longer targets its own search
  const ownerV = (typeof SP !== 'undefined') ? SP.ownerOf(o.url, { ladders: (o.ladders || []).filter(r => r && onSite(r)), logs: (o.logs || []).filter(r => r && onSite(r)), market: String(o.market || (ladder || {}).country || '') }) : null;
  const ownerKws = ownerV ? (SP.same(o.keyword, ownerV.search, { market: String(ownerV.market || o.market || '') }) ? [] : [ownerV.search]) : others;
  const ownersRead = ownerKws.map(carriedOf);
  const ownersLost = ownersRead.length > 0 && ownersRead.every(x => !x.carried);
  // production 2026-11-10 (devaicon.com): the client published four updates at new /services/ addresses, then redirected every old address
  // there with a permanent (301) redirect, as we had asked; "Re-check page" still answered "sent at another address than the page it
  // updates", because nothing here looked at the old address. A permanent redirect (301 / 308) from the page the draft updates to the
  // address sent IS the move done right: Google treats them as one page. o.redirect = { status, location } of the old address, read
  // without following redirects (Fetch Updated Address); a temporary redirect (302 / 307) is not a move.
  const R0 = o.redirect && typeof o.redirect === 'object' ? o.redirect : null;
  const absLoc = (loc) => { const l = String(loc || '').trim(); if (!l) return ''; if (/^https?:\/\//i.test(l)) return l; if (/^\/\//.test(l)) return 'https:' + l; const h = (String(refreshOf).match(/^(https?:\/\/[^\/?#]+)/i) || [])[1] || ''; return h && /^\//.test(l) ? h + l : l; };
  const movedHere = !!(refresh && R0 && [301, 308].includes(Number(R0.status)) && hostless(absLoc(R0.location)) === here);
  // a page planned as an update of the HOME page and published at its own address is a page of its own: a home page is never redirected
  const homeOf = refresh && /^[^\/]+$/.test(hostless(refreshOf));
  const refreshHere = refresh && (hostless(refreshOf) === here || movedHere);
  // CR26 U1 (PLAN O4): the address sent is a "-2" / "-copy" / "-old" of the page the draft updates (the one copy rule, LRU.copyOf)
  const copyHere = refresh && !refreshHere && typeof LRU !== 'undefined' && !!LRU.copyOf(o.url, [{ url: refreshOf }]) && hostless(LRU.copyOf(o.url, [{ url: refreshOf }])) === hostless(refreshOf);
  const byWords = inTitle || inH1 || draftMatch;
  const asNew = !refresh || (homeOf && !refreshHere);   // a home-page update published at its own address is judged as a new page
  const matched = byWords || (asNew && textHits >= 3);
  const evidence = { title, h1, keyword_in_title: inTitle, keyword_in_heading: inH1, keyword_in_text: textHits, draft_title: clip(draft.title, 160), draft_heading: clip(draft.h1, 160), draft_match: draftMatch,
    refresh_of: refreshOf, used_by: others.slice(0, 3), owners_read: ownersRead.slice(0, 5), ...(R0 ? { old_address: { status: Number(R0.status) || 0, location: absLoc(R0.location).slice(0, 300), moved_here: movedHere } } : {}) };
  const kwq = '"' + String(o.keyword || '').trim() + '"';
  const seen = 'Its title is "' + (title || 'none') + '" and its main heading is "' + (h1 || 'none') + '".';
  let verify = 'ok', message = '', missing = [], note = '';
  if (others.length && !refreshHere) {
    verify = 'address_used_by_other_keyword';
    message = 'This address is already the published page for "' + others[0] + '"' + (others.length > 1 ? ' (and ' + (others.length - 1) + ' more)' : '') + '. One page can only be recorded for one keyword here, so nothing was marked published. Send the address of the page written for ' + kwq + '. If one page should now cover both searches, write this draft as an update of that page first.';
    missing = ['an address that is not already recorded for another keyword'];
  } else if (refresh && !refreshHere && !homeOf && copyHere) {
    // CR26 U1 (client report 2026-11-26, PLAN O4; devaicon.com publish checks 17658 / 17664 / 17668): a "-2" / "-copy" of the page the draft
    // updates is a new page made by mistake in the CMS. Never accepted, also not on a confirmation: the text belongs on the original.
    verify = 'refresh_copy_address';
    message = 'This draft is a new version of ' + refreshOf + ', but you sent ' + o.url + ', a copy of that page. Nothing was marked published, and this cannot be confirmed. '
      + 'Paste the new text into ' + refreshOf + ' and keep its address, then delete ' + o.url + ' or redirect it to ' + refreshOf + ' with a permanent (301) redirect. Then check ' + refreshOf + ' again.';
    missing = ['the address of the page this draft updates'];
  } else if (refresh && !refreshHere && !homeOf) {
    verify = 'refresh_other_address';
    // CR26 U1 (PLAN O4): two explicit choices, no direction guessed here (the publish check says the one direction of SP.consolidation)
    message = 'This draft is a new version of ' + refreshOf + ', but you sent ' + o.url + '. Nothing was marked published. Put the new text on ' + refreshOf + ' and keep its address, then check that address. '
      + 'Or, if ' + o.url + ' should stay a separate page, confirm that: the two pages then compete for the same search until one of them points to the other with a permanent (301) redirect.';
    missing = ['the address of the page this draft updates'];
  } else if (!matched) {
    verify = !asNew ? 'refresh_not_live' : 'not_the_draft';
    missing = [!asNew ? 'the keyword ' + kwq + ' in the title or main heading' : 'the keyword ' + kwq + ' in the title, the main heading or the text']
      .concat((draft.title || draft.h1) ? ['the title of the page that was written ("' + clip(draft.title || draft.h1, 120) + '")'] : []);
    message = !asNew
      ? 'This draft is an update of this page, but the update does not look live yet. ' + seen + ' Neither uses ' + kwq + (draft.title ? ' or the new title "' + clip(draft.title, 120) + '"' : '') + '. Nothing was marked published. Put the update on the page, then check again. If the update is live, confirm it.'
      : 'This page does not look like the page written for ' + kwq + '. ' + seen + ' Neither uses the keyword' + (draft.title ? ' or the written title "' + clip(draft.title, 120) + '"' : '') + ', and the text uses it ' + (textHits === 1 ? 'once' : textHits ? textHits + ' times' : 'nowhere') + '. Nothing was marked published. Check the address and send it again. If this is the right page, confirm it.';
  }
  if (verify === 'ok' && movedHere) note = 'The page this draft updates, ' + refreshOf + ', now redirects here permanently, so Google treats the two addresses as one page.';
  if (verify === 'ok' && homeOf && !refreshHere) note = 'This draft was planned as an update of your home page. You published it as a page of its own, so it is recorded at this address and your home page stays as it is.';
  if (verify === 'ok' && refreshHere && others.length && !ownersLost) note = (note ? note + ' ' : '') + 'This page was already the published page for "' + others[0] + '". This draft is its planned update, and the page still uses "' + (ownersRead.find(x => x.carried) || {}).keyword + '", so it now carries both keywords.';
  // D9: the page no longer targets the search it was the page for: the check says so with the step (Publish Check adds it to the checks)
  const owner_lost = (verify === 'ok' && refreshHere && ownersLost) ? { keywords: ownerKws.slice(0, 3),
    text: 'This page was your page for "' + ownerKws[0] + '"' + (ownerKws.length > 1 ? ' (and ' + (ownerKws.length - 1) + ' more search' + (ownerKws.length > 2 ? 'es' : '') + ')' : '') + ', and its new title, main heading and text no longer use "' + ownerKws[0] + '". '
      + 'Put the earlier text back on this address, or publish the new text at an address of its own and keep this page for "' + ownerKws[0] + '": one page answers one search.' } : null;
  if (owner_lost) note = (note ? note + ' ' : '') + owner_lost.text;
  const confirmable = verify !== 'ok' && verify !== 'address_used_by_other_keyword' && verify !== 'refresh_copy_address';
  const confirmed = confirmable && o.confirm === true;
  // production 2026-11-05 (devaicon.com): an update confirmed at ANOTHER address leaves two pages for one search; the step is a redirect,
  // which the app's Steps on your website checks every day (site task indexing:merge, from this content-log row)
  // CR26 U1 (PLAN O4): the direction is not decided here: the publish check replaces this note with the one direction of SP.consolidation
  if (confirmed && verify === 'refresh_other_address') note = 'The page this draft updates, ' + refreshOf + ', still opens, so your site has two pages for one search. We check the step under Steps on your website every day.';
  const accepted = verify === 'ok' || confirmed;
  const reasonShort = verify === 'ok' ? '' : verify === 'refresh_not_live' ? 'the update was not seen on the page' : verify === 'refresh_other_address' ? 'sent at another address than the page it updates' : verify === 'refresh_copy_address' ? 'sent at a copy of the page it updates' : verify === 'not_the_draft' ? 'the page did not match the draft (keyword not in the title, heading or text)' : 'the address is the published page of another keyword';
  return { verified: verify === 'ok', verify, accepted, confirmed, confirmable, message, missing, note, evidence, owner_lost,
    publish_note: confirmed ? 'Marked published by you after a warning: ' + reasonShort + ' (checked ' + String(o.now || '').slice(0, 10) + ')' : '' };
}

// CR23 (build section 203): the site's pages with ours in them (SP, v5/code/_site_pages.js) and the duplicate rule of the page run (DUP)
// ---- CR23 (2026-11-23, techand.ai "the CRM ladder is stuck"): ONE page action for every path, and our own pages are pages of the site ----
// Production: the ladder's "Write now" for the main page "crm service provider" (run 14918 / exec 14919) wrote a NEW guide although the ladder
// row said the live service page /dynamics-365-crm-uae "already answers this search, so it is improved": the caller sent no existing page,
// the engine took the ladder's planned address to mean "a new page" and read its "-2" copy as a related page; four days earlier an AI-answer
// run for "crm service provider in uae" had produced a guide of ours for the same search, which the duplicate check could not see because our
// own published pages reach the page inventory (seo_pages) only with the weekly sitemap read. Three pages for one search went live.
// The rule, ONE copy for the engine and the app (app/shared/src/site-pages.generated.js, site_pages_app.py; parity test in app/shared):
//   1. the caller named the page to improve: improve it (a "-2" / "-copy" copy is never improved: its original is);
//   2. a ladder page whose planned address is a live page of the site (or the row says the page exists and nothing says it is gone): improve
//      that page; a copy of a live page improves the original; a fresh permanent move improves its destination;
//   3. ADOPT: our own published page of the same search (market words of the site's own country ignored, LRU.sameSearch) and nothing else to
//      improve: improve that page (the ladder's target first, else the most recent); the others become consolidation steps;
//   4. else a new page (at the ladder's planned address, which is not live); the run's own inventory match then still applies.
// Only `choice: 'new'` (a person who chose a separate page on purpose) gives a second page, and the advice to consolidate is kept.
// ADDENDUM 1 (D9 / D10 / D11, INV_1 T2 + D1): a page a ladder row holds (or that we published for a search) belongs to that search. techand.ai's
// ERP main page was rewritten on 2026-11-19 by a striking-distance refresh for "evergreen erp cloud dynamics 365"; devaicon.com's rung "ai app
// development" was written onto rung 52's page "ai app development companies". ownerOf() names the search a page belongs to, mayRefresh() says
// whether a run for another keyword may rewrite it: only for the same search (words first, the market's own country words ignored, then a
// stored results-page reading: 3 or more of the top 7 shared, never a paid call), a keyword the ladder row lists as supporting or merged into
// the page, or an AI question on the main page's own search. "ai app development" is not "ai app development companies" (devaicon rung 53).
// Our pages count from the minute we see them published: ownPages() turns the content log and the ladder rows into pages (address, title,
// heading, the search they were written for), sitePages() merges them with the inventory by path. Pure: no clock, no table, no network, no
// URL constructor. Needs LRU (_ladder_rules.js) inlined before it; siteModel() also uses SM (_site_model.js) when it is there.
const SP = (() => {
  const S = (v) => String(v == null ? '' : v).trim();
  const low = (v) => S(v).toLowerCase();
  const arr = (v) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object');
  const yes = (v) => v === true || v === 'true';
  const key = (u) => LRU.urlKey(u);
  const pk = (u) => S(u).replace(/^https?:\/\/[^\/?#]*/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();   // the path, as SM.withPages merges
  const hostOf = (u) => (S(u).match(/^https?:\/\/[^\/?#]+/i) || [''])[0];
  const bare = (d) => low(d).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#:].*$/, '');
  const pathText = (u) => LRU.pathOf(u) || '/';
  const isHome = (u) => /^(?:\/[a-z]{2}(?:-[a-z]{2})?)?$/.test(LRU.pathOf(u));
  const status = (p) => Number((p || {}).http_status) || 0;
  const goneSt = (n) => n >= 300;   // 3xx (moved), 404 / 410 (gone): what SM.isMoved / SM.isGone call not a page
  const abs = (u, like) => (/^https?:\/\//i.test(S(u)) ? S(u) : (hostOf(like) ? hostOf(like) + LRU.pathOf(u) : S(u)));
  const homeOf = (o, rows) => { const h = S((o || {}).home).replace(/\/+$/, ''); if (h) return h;
    const d = bare((o || {}).domain); const u = rows.map(r => S(r.published_url || r.target_url)).find(x => x && (!d || bare(hostOf(x)) === d));
    return u ? hostOf(u) : ''; };   // no address of the site at hand: no home is made up (the canonical host is the site model's)
  const onSite = (u, d) => !d || !hostOf(u) || bare(hostOf(u)) === d;
  // the market of a row (REVIEW_A1 M1 / coordinator 2026-11-23): a ladder row's own country; two known markets that differ are two searches
  const isoM = (m) => { const x = S(m); if (/^[A-Za-z]{2}$/.test(x)) return x.toUpperCase(); const k = Object.keys(LRU.CFG.countries).find(c => low(LRU.CFG.countries[c]) === low(x)); return k || ''; };
  const otherMarket = (a, b) => !!isoM(a) && !!isoM(b) && isoM(a) !== isoM(b);
  /** D4 / D12 (REVIEW_A1 M3): the page a ladder row improves: its improves_url, else (a row written before the column) the page its target_why
   *  names ("your page /x already answers this search"), on the row's own host; '' when it improves nothing */
  const improvesRow = (r) => { const x = r || {}; const iu = S(x.improves_url); if (iu) return iu; if (!yes(x.page_exists)) return '';
    const m = S(x.target_why).match(/your page (\/[^\s,;:"]*) already answers this search/i); const h = hostOf(x.target_url);
    return m && h ? h + m[1] : ''; };
  /** the ladder ids the client archived (seo_ladder_settings status archived): their rows own no page */
  const archivedOf = (settings) => new Set(arr(settings).filter(r => low(r.status) === 'archived').map(r => S(r.ladder_id)).filter(Boolean));

  /** an own publish of an address: a content-log row published there that was not an in-place refresh of it (its existing_page_url is empty,
   *  the home page (K0: an "improvement" of the home page published elsewhere is a page of its own) or another address) */
  const ownPublish = (l) => { const ex = S((l || {}).existing_page_url); return !ex || isHome(ex) || key(ex) !== key((l || {}).published_url); };
  const BAD_ROW = ['merged', 'set_aside', 'stopped', 'failed', 'refused', 'deleted', 'archived'];
  /** our own pages: content-log rows published (url = published_url, title = published_title || planned_title, status 200 at published_at,
   *  the reading our publish check made) and ladder rows published at their target; `written`: pages written and not published yet (a
   *  reserved address = home + planned_slug), never inventory, only a list. -> [{ url, title, h1, source: 'ours', keyword, kind, ladder_id,
   *  rung, ai, http_status, status_at, improves }] newest first, one per address (a published row wins over a written one).
   *  CR23 fix round (REVIEW_ENGINE H2 a): a published page's `keyword` is the search it belongs to: its ladder row's (the main page first), else
   *  the search it was FIRST published for (an own publish, never a later refresh's keyword); a page we only refreshed in place has none. */
  const ownPages = (logs, ladders, o) => {
    const d = bare((o || {}).domain); const L = arr(logs), R = arr(ladders); const home = homeOf(o, [...L, ...R]);
    const out = new Map();
    const put = (p) => { const k = key(p.url); if (!k || !onSite(p.url, d)) return; const was = out.get(k);
      if (!was || (was.kind !== 'published' && p.kind === 'published') || (was.kind === p.kind && S(p.status_at) > S(was.status_at))) out.set(k, { ...p, title: p.title || (was && was.title) || '', h1: p.h1 || (was && was.h1) || '' });
      else if (was && !was.title && p.title) was.title = p.title; };
    for (const l of L) {
      const st = low(l.status); const kw = S(l.keyword); if (!kw) continue;
      const ai = /^ai_/.test(low(l.source));
      if (st === 'published' && S(l.published_url)) put({ url: S(l.published_url), title: S(l.published_title) || S(l.planned_title), h1: S(l.published_h1) || S(l.planned_h1), source: 'ours', keyword: kw,
        kind: 'published', ladder_id: S(l.ladder_id), rung: Number(l.rung) || 0, ai, http_status: 200, status_at: S(l.published_at), improves: S(l.existing_page_url) });
      // CR26 U1 (INV_B #14): a new version of a page is written for that page's own address, never "home + slug" (which had no folder)
      else if (['written', 'not_ready', 'started', 'writing'].includes(st) && (S(l.planned_slug) || /^https?:\/\//i.test(S(l.existing_page_url))) && (home || /^https?:\/\//i.test(S(l.existing_page_url)))) put({ url: /^https?:\/\//i.test(S(l.existing_page_url)) && !isHome(l.existing_page_url) ? S(l.existing_page_url) : home + '/' + S(l.planned_slug).replace(/^\/+/, ''), title: S(l.planned_title), h1: S(l.planned_h1),
        source: 'ours', keyword: kw, kind: 'written', ladder_id: S(l.ladder_id), rung: Number(l.rung) || 0, ai, http_status: 0, status_at: S(l.started_at), improves: S(l.existing_page_url) });
    }
    for (const r of R) if (low(r.status) === 'published' && S(r.target_url) && S(r.keyword))
      put({ url: S(r.target_url), title: '', h1: '', source: 'ours', keyword: S(r.keyword), kind: 'published', ladder_id: S(r.ladder_id), rung: Number(r.rung) || 0, ai: false,
        http_status: 0, status_at: '', improves: improvesRow(r), market: S(r.country) });
    // the search each published address belongs to (H2 a): the ladder row that holds it (rung 4 first), else its first own publish
    for (const p of out.values()) { if (p.kind !== 'published') continue; const k = key(p.url);
      const hold = R.filter(r => S(r.keyword) && key(r.target_url) === k && !BAD_ROW.includes(low(r.status)) && (low(r.status) === 'published' || yes(r.page_exists)))
        .sort((a, b) => (Number(b.rung) === 4) - (Number(a.rung) === 4) || (Number(a.page_no) || 99) - (Number(b.page_no) || 99))[0];
      if (hold) { p.keyword = S(hold.keyword); p.ladder_id = S(hold.ladder_id); p.rung = Number(hold.rung) || 0; if (S(hold.country)) p.market = S(hold.country); continue; }
      const first = L.filter(l => low(l.status) === 'published' && key(l.published_url) === k && S(l.keyword) && ownPublish(l)).sort((a, b) => S(a.published_at).localeCompare(S(b.published_at)))[0];
      p.keyword = first ? S(first.keyword) : ''; p.refresh_only = !first; }
    return [...out.values()].sort((a, b) => S(b.status_at).localeCompare(S(a.status_at)));
  };

  /** the site's pages: the inventory (seo_pages rows, any extra fields kept) merged by path with our published pages (title / heading filled
   *  where the inventory has none, the newest status reading wins, as SM.withPages). Works on a plain array (the app); the engine wraps a
   *  model with siteModel(). */
  const sitePages = (pages, logs, ladders, o) => {
    const own = ownPages(logs, ladders, o).filter(p => p.kind === 'published');
    const out = []; const at = new Map();
    for (const p of arr(pages)) { const k = pk(p.url); if (!S(p.url) || at.has(k)) continue; at.set(k, out.length); out.push({ ...p }); }
    for (const p of own) { const k = pk(p.url); const i = at.get(k);
      if (i == null) { at.set(k, out.length); out.push({ url: p.url, title: p.title, h1: p.h1, source: 'ours', http_status: p.http_status, status_at: p.status_at, ours: true, keyword: p.keyword, ladder_id: p.ladder_id, ai: !!p.ai }); continue; }
      // an inventory page that is ours carries the search we wrote it for (Publish Check's same-search advice reads it, CR23E2-4)
      const x = out[i]; x.ours = true; if (!S(x.title) && p.title) x.title = p.title; if (!S(x.h1) && p.h1) x.h1 = p.h1;
      if (!S(x.keyword) && p.keyword) x.keyword = p.keyword; if (!S(x.ladder_id) && p.ladder_id) x.ladder_id = p.ladder_id; if (x.ai == null) x.ai = !!p.ai;   // REVIEW_ENGINE M6
      if (p.http_status && S(p.status_at) > S(x.status_at)) { x.http_status = p.http_status; x.status_at = p.status_at; } }
    return out;
  };
  /** the engine's form: the site model with our published pages in it (SM.withPages); marked so a second call adds nothing new */
  const siteModel = (model, logs, ladders, o) => {
    if (!model || typeof model !== 'object') return model;
    const own = ownPages(logs, ladders, { domain: model.domain, ...(o || {}) }).filter(p => p.kind === 'published');
    const more = own.map(p => ({ url: p.url, title: p.title, h1: p.h1, source: 'ours', http_status: p.http_status, status_at: p.status_at }));
    const merged = (typeof SM === 'object' && SM && typeof SM.withPages === 'function') ? SM.withPages(model, more) : { ...model, pages: sitePages(model.pages, logs, ladders, o) };
    return { ...merged, site_pages: 'inventory+ours', own_pages_n: Math.max(Number(model.own_pages_n) || 0, own.length) };
  };

  /** is this address a live page of the site? ctx: { pages, logs, ladders } -> { live: true | false | null, ok, by, http_status, status_at }.
   *  true: the inventory read it 2xx, or our publish is newer than any other reading; false: its last reading is a redirect or gone (404 /
   *  410) and nothing of ours is newer; null: never read (a sitemap page: ok, it counts as live), or nothing knows it (ok false). */
  const liveOf = (url, ctx) => {
    const c = ctx || {}; const k = key(url); const none = { live: null, ok: false, by: '', http_status: 0, status_at: '' };
    if (!k) return none;
    const inv = arr(c.pages).find(p => key(p.url) === k) || null;
    let oursAt = '', oursBy = '';
    for (const l of arr(c.logs)) if (low(l.status) === 'published' && key(l.published_url) === k && S(l.published_at) >= oursAt) { oursAt = S(l.published_at); oursBy = 'content_log'; }
    if (!oursBy) for (const r of arr(c.ladders)) if (low(r.status) === 'published' && key(r.target_url) === k) { oursBy = 'ladder'; break; }
    const st = inv ? status(inv) : 0; const sa = inv ? S(inv.status_at) : '';
    if (inv && goneSt(st)) return oursBy && oursAt && oursAt > sa ? { live: true, ok: true, by: oursBy, http_status: 200, status_at: oursAt } : { live: false, ok: false, by: 'inventory', http_status: st, status_at: sa };
    if (inv && st >= 200 && st < 300) return { live: true, ok: true, by: oursBy && !(sa > oursAt) ? oursBy : 'inventory', http_status: st, status_at: sa };
    if (oursBy) return { live: true, ok: true, by: oursBy, http_status: 200, status_at: oursAt };
    if (inv) return { live: null, ok: true, by: S(inv.source) || 'sitemap', http_status: 0, status_at: sa };
    return none;
  };
  /** a "-2" / "-copy" / "-old" copy of another LIVE page of the site -> the original's full address, or '' */
  const copyOf = (url, pages) => { const known = (Array.isArray(pages) ? pages : []).map(p => (typeof p === 'string' ? { url: p } : p)).filter(p => p && typeof p === 'object' && !goneSt(status(p))).map(p => ({ url: S(p.url), title: S(p.title || p.h1) }));
    const c = LRU.copyOf(url, known); return c ? abs(c, url) : ''; };
  /** the page an improvement was meant for (the publish side, E2): the content log's existing page, the ladder row's improves_url (or, on a row
   *  from before the column, the page its target_why names), else the address of a ladder row that says the page exists. A merged row improves
   *  nothing; the two ladder answers apply only when the run did not plan the page at ANOTHER address (its planned_slug, kept since 11-16,
   *  is not the address's last segment): a page the person deliberately wrote as a separate page (PLAN D1 choice 'new') is never "an update
   *  of" the ladder page (CR23 integration: E1's improvesRow + E2's guards, HANDOFF_E2 "SP merge") */
  const isUrl = (u) => /^https?:\/\/[^\s]+$/i.test(S(u));
  const lastSeg = (u) => { const p = S(u).replace(/^https?:\/\/[^\/]+/i, '').replace(/[?#].*$/, '').split('/').filter(Boolean); return p.length ? low(p[p.length - 1]) : ''; };
  const plannedElsewhere = (log, url) => { const ps = lastSeg('/' + S((log || {}).planned_slug)); return !!ps && !!lastSeg(url) && ps !== lastSeg(url); };
  const improvesOf = (log, ladder) => {
    const l = log || {}, r = ladder || {};
    const named = S(l.existing_page_url); if (isUrl(named)) return named;
    if (!ladder || low(r.status) === 'merged') return '';
    const imp = improvesRow(r); if (isUrl(imp) && !plannedElsewhere(log, imp)) return imp;
    const tgt = S(r.target_url); if (yes(r.page_exists) && isUrl(tgt) && !plannedElsewhere(log, tgt)) return tgt;
    return '';
  };
  /** the ladder row of a run: ladder id + keyword (the same search in the row's own market, else the website's: REVIEW_ENGINE H5), else ladder
   *  id + rung 4 for a main-page run */
  const rowFor = (ladders, ladder_id, keyword, rung, market) => { const id = S(ladder_id); if (!id) return null; const rows = arr(ladders).filter(r => S(r.ladder_id) === id);
    return rows.find(r => low(r.keyword) === low(keyword)) || rows.find(r => LRU.sameSearch(r.keyword, keyword, S(r.country) || S(market))) || (Number(rung) === 4 ? rows.find(r => Number(r.rung) === 4) : null) || null; };
  /** our own live published pages of the same search (newest first), the addresses in `skip` left out */
  const sameSearchOwn = (keyword, o) => { const x = o || {}; const skip = new Set((Array.isArray(x.skip) ? x.skip : []).map(key).filter(Boolean)); const ctx = { pages: x.pages, logs: x.logs, ladders: x.ladders };
    return ownPages(x.logs, x.ladders, x).filter(p => p.kind === 'published' && !skip.has(key(p.url)) && !isHome(p.url) && !otherMarket(p.market, x.market)
      && same(keyword, p.keyword, { ...x, market: p.market || x.market }) && liveOf(p.url, ctx).live !== false && !copyOf(p.url, x.pages)); };
  /** a new page's own address when the ladder's planned one is a live page (a person chose a separate page) */
  const newAddress = (home, keyword, near, pages) => { const h = S(home) || hostOf(near); const slash = /\/$/.test(S(near)); const f = LRU.folderOf(near) || '';
    const taken = new Set(arr(pages).map(p => key(p.url))); for (const k of [keyword, keyword + ' guide', keyword + ' overview']) { const u = LRU.plannedUrl(h, k, slash, f); if (u && !taken.has(key(u))) return u; } return ''; };

  // ---- D11: the same search, second signal (stored results pages only) ----
  /** rows: stored readings { keyword, checked_at, top: [url | { p, u }] } (the caller reads the Rank Tracker's stored top 10 through its own
   *  kit, which refuses a reading stored with Google's redirect links); o.since: ISO, older readings are ignored (the caller passes 30
   *  days back) -> { '<words key>': [top 7 address keys] }, the newest reading of each search */
  const serpIndex = (rows, o) => { const since = S((o || {}).since); const best = {};
    for (const r of arr(rows)) { const k = LRU.wordsKey(r.keyword); if (!k || !Array.isArray(r.top) || (since && S(r.checked_at) && S(r.checked_at) < since)) continue;
      const urls = r.top.map((t, i) => (t && typeof t === 'object') ? { p: Number(t.p) || i + 1, k: key(t.u) } : { p: i + 1, k: key(t) })
        .filter(t => t.k && !/(^|\.)google\./.test(t.k.split('/')[0])).sort((a, b) => a.p - b.p).slice(0, 7).map(t => t.k);
      if (urls.length < 3) continue;
      if (!best[k] || S(r.checked_at) > best[k].at) best[k] = { at: S(r.checked_at), urls }; }
    const out = {}; for (const k of Object.keys(best)) out[k] = best[k].urls; return out; };
  /** both searches were read and share 3 or more of their top 7 results (the ladder's own 40% cluster rule) */
  // CR26 U1 (PLAN O2): the results part of the one same-search decision (LRU.searchSame), the same answer as before
  const serpSame = (a, b, idx) => LRU.searchSame(a, b, { serps: idx || {}, exact: false }).by === 'results';
  /** one search: the words (market words of the site's own country ignored), else the stored results pages. o: { market, serps } */
  const same = (a, b, o) => LRU.sameSearch(a, b, (o || {}).market) || serpSame(a, b, (o || {}).serps);
  const splitList = (v) => (Array.isArray(v) ? v : S(v).split(',')).map(S).filter(Boolean);
  /** D9: the search a page belongs to. o: { ladders, logs, market } -> { search, also: [keywords that may refresh it too], ladder_id, rung, source:
   *  'ladder' | 'content_log', url } | null. A ladder row holds its target (published, or the page exists) unless merged away; the main page
   *  (rung 4) first; the rows merged into it and the supporting keywords count as its searches. Else the content-log page FIRST published
   *  there for a search of its own (a later refresh does not make the page that keyword's). */
  const ownerOf = (url, o) => { const x = o || {}; const k = key(url); if (!k || isHome(url)) return null; const arch = archivedOf(x.settings);   // REVIEW_ENGINE L2: the home page belongs to no one search
    // a row holds its address, and the page it improves while that improvement is still to be written (CR23 fix round, ADDENDUM 3 K3: once
    // the row's page is live at its own address, the page it was meant to improve is either merged into it or kept as a page of its own by
    // SP.consolidation, never still "the ladder's page"); an archived ladder holds nothing
    const rows = arr(x.ladders).filter(r => S(r.keyword) && !arch.has(S(r.ladder_id)) && (key(r.target_url) === k || (low(r.status) !== 'published' && key(improvesRow(r)) === k)));
    const holders = rows.filter(r => !BAD_ROW.includes(low(r.status)) && (low(r.status) === 'published' || yes(r.page_exists)))
      .sort((a, b) => (Number(b.rung) === 4) - (Number(a.rung) === 4) || (Number(a.page_no) || 99) - (Number(b.page_no) || 99));
    if (holders.length) { const h = holders[0];
      const also = [...new Set([...rows.filter(r => r !== h && !['set_aside', 'stopped', 'failed', 'refused', 'deleted'].includes(low(r.status))).map(r => S(r.keyword)), ...rows.flatMap(r => splitList(r.supporting))])].filter(w => low(w) !== low(h.keyword));
      return { url: S(url), search: S(h.keyword), also, supporting: splitList(h.supporting), ladder_id: S(h.ladder_id), rung: Number(h.rung) || 0, source: 'ladder', market: S(h.country) }; }
    const first = arr(x.logs).filter(l => low(l.status) === 'published' && key(l.published_url) === k && ownPublish(l) && S(l.keyword)).sort((a, b) => S(a.published_at).localeCompare(S(b.published_at)))[0];
    return first ? { url: S(first.published_url), search: S(first.keyword), also: [], supporting: [], ladder_id: S(first.ladder_id), rung: Number(first.rung) || 0, source: 'content_log', market: '' } : null; };
  /** the sources whose keyword is a question asked ABOUT a page's subject (AI answers, AI refreshes, AI ranking): only they may use the
   *  question rule below (REVIEW_ENGINE H3: a striking / decay / trend query that merely contains the head words is another search) */
  const isAiSource = (src) => /^(ai|ai_answer|ai_refresh|air|ai_rank|question)$/.test(low(src));
  /** D9 (CR23 fix round R2: the ONE ownership check, called by every writer): may a run for `keyword` rewrite `url`? o: { ladders, logs,
   *  market, serps, settings, source ('ai' / 'ai_answer' / 'ai_refresh' / 'air' for an AI question; anything else is a search) }
   *  -> { ok, owner, why, how } */
  const mayRefresh = (url, keyword, o) => { const x = { ...(o || {}) }; const ow = ownerOf(url, x);
    if (!ow) return { ok: true, owner: null, why: '', how: 'no_owner' };
    if (otherMarket(ow.market, x.market)) return { ok: false, owner: ow, how: 'other_market',
      why: 'it would rewrite your page ' + pathText(url) + ' for "' + ow.search + '" in ' + (LRU.countryName(isoM(ow.market)) || S(ow.market)) + ', another market, so "' + S(keyword) + '" gets a page of its own instead' };
    if (ow.market) x.market = ow.market;   // the row's own market decides its search words
    if (same(keyword, ow.search, x)) return { ok: true, owner: ow, why: '', how: 'same_search' };
    if (ow.also.some(w => same(keyword, w, x))) return { ok: true, owner: ow, why: '', how: 'supporting' };
    // a search (an AI question) that carries every word of the owner's search (two topic words or more), in the owner's market: it is asked
    // ABOUT the page's own subject ("ai project engagement models" on the page for "engagement models"); "evergreen erp cloud dynamics 365"
    // lacks "system" of "dynamics 365 erp system", so it is another search
    if (isAiSource(x.source) && (LRU.questionPage(keyword, { keyword: ow.search, rung: ow.rung }, x.market) || LRU.coversHead(keyword, ow.search, x.market))) return { ok: true, owner: ow, why: '', how: 'question' };
    return { ok: false, owner: ow, how: 'other_search',
      why: 'it would rewrite your page ' + pathText(url) + ' for "' + ow.search + '"' + (ow.source === 'ladder' ? ' (' + (ow.rung === 4 ? 'the main page' : 'a page') + ' of your keyword ladder)' : '') + ', so "' + S(keyword) + '" gets a page of its own instead' }; };

  // ---- CR23 fix round (PLAN ADDENDUM 3, K0-K4): ONE kept-page rule and ONE consolidation, for the engine and the app ----
  // Production 2026-11-24: the engine kept the page an improvement was MEANT for (E1) while the publish check kept the address it landed on
  // (E2) and the app turned every improvement round because the new page had no impressions yet (A2): three directions for one pair of
  // pages, a step that flipped every cycle, and once a redirect loop. Now every reader asks this function, and it decides over the WHOLE group
  // of a search's pages at once (never pair by pair, never appended to an earlier answer), so the same rows give the same answer every cycle:
  //   K0 the home page is never redirected and never receives another page's text; an "improvement of the home page" published at another
  //      address is a page of its own (no pair);
  //   K1 a copy (-2 / -copy / -old of a live page) always goes into its original (which takes the improved text when the copy holds it);
  //   K2 our pages and the client's pages that answer ONE search (D2 words, D11 stored results pages) keep ONE: the page Google shows most
  //      (impressions in 28 days), then an indexed page over one that is not, then the ladder's planned / improved page, then the older page;
  //      every other page of the group goes into it. Pages of different searches are never paired. A page answers a search when a ladder row
  //      holds it for that search (published, or the page exists) or we published it for that search; the page an improvement was MEANT for
  //      is not thereby in the improvement's group (that is K3);
  //   K3 an improvement published at another address (X meant, Y live) follows the client's move X -> Y unless Y is itself a page merged into a
  //      stronger page of its search (then the K2 answer wins and X -> Y is dropped: never into a page that is itself being redirected, never a
  //      chain), Y is a copy (K1), or X is the page kept for a search of its own;
  //   K4 a pair already done (our check found the 301, a row's done_at, a redirect a publish check read) stays done: its old address is no page
  //      any more, so stale inventory data never reverses or reopens it.
  const jsonArr = (v) => { if (Array.isArray(v)) return v; try { const a = JSON.parse(S(v) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  /** the measures of each address: impressions in 28 days (null: not measured) and indexed (true / false / null), from the inventory rows
   *  (impressions; indexed when a row says), index rows (impressions_28d, state) and o.metrics [{ url, impressions, indexed }] */
  const measuresOf = (o) => { const m = new Map();
    const put = (u, imp, idx) => { const k = key(u); if (!k) return; const was = m.get(k) || { imp: null, indexed: null };
      const n = (imp === '' || imp == null || !Number.isFinite(Number(imp))) ? null : Number(imp);
      m.set(k, { imp: n == null ? was.imp : Math.max(was.imp == null ? 0 : was.imp, n), indexed: idx == null ? was.indexed : (was.indexed === true || idx === true) }); };
    // a site-model page carries its Search Console queries, not the page's total: their impressions add up to it
    const qImp = (p) => { const q = Array.isArray(p.queries) ? p.queries : jsonArr(p.queries_json); return q.length ? q.reduce((n, z) => n + (Number((z || {}).impressions) || 0), 0) : null; };
    for (const p of arr(o.pages)) put(p.url, p.impressions != null && p.impressions !== '' ? p.impressions : qImp(p), p.indexed == null || p.indexed === '' ? null : yes(p.indexed));
    for (const r of arr(o.index)) put(r.url, r.impressions_28d, S(r.state) ? S(r.state) === 'indexed' : null);
    for (const r of arr(o.metrics)) put(r.url, r.impressions, r.indexed == null || r.indexed === '' ? null : yes(r.indexed));
    return m; };
  /** "your page /x already answers this search" (Ladder_Plan.js target_why) on a row from before improves_url */
  const ANSWERS_RE = /your page (\/[^\s,;:"]*) already answers this search/i;
  /** o: { pages (the inventory: url, title, http_status, impressions), logs (content log), ladders (ladder rows), settings (archived ladders own
   *  nothing), market, serps, index (seo_index_pages rows), metrics, done ([{ from, to }] pairs our own check found done), involve (addresses
   *  whose copies count too), domain, home }
   *  -> { pairs: [{ from, to, kind: 'copy' | 'same_search' | 'improved_elsewhere' | 'moved', keyword, at, why, also?, improved? }] (open, newest first),
   *       done: [{ from, to, kind, keyword, at, done: true }], kept: [addresses kept for a search of several pages], final(url) (where an
   *       address ends up: itself when it is kept or paired with nothing) } */
  const consolidation = (o) => {
    const x = o || {}; const mk = S(x.market); const dom = bare(x.domain); const arch = archivedOf(x.settings);
    const lads = arr(x.ladders).filter(r => !arch.has(S(r.ladder_id))); const logs = arr(x.logs);
    const pages = sitePages(arr(x.pages), logs, lads, x); const ctx = { pages, logs, ladders: lads };
    const M = measuresOf({ pages: arr(x.pages), index: x.index, metrics: x.metrics });
    // K4: done pairs (the step's own check, a ladder row's done_at)
    const done = []; const doneFrom = new Set();
    const addDone = (d, kw) => { const f = S(d.from), t = S(d.to); if (!f || !t || key(f) === key(t) || doneFrom.has(key(f))) return; doneFrom.add(key(f)); done.push({ from: f, to: t, kind: S(d.kind) || 'improved_elsewhere', keyword: S(d.keyword) || S(kw), at: S(d.at || d.done_at), done: true }); };
    for (const d of arr(x.done)) addDone(d, '');
    for (const r of lads) for (const c of jsonArr(r.consolidate_json)) if (c && typeof c === 'object' && S(c.done_at)) addDone(c, r.keyword);
    const live = (u) => { const k = key(u); return !!k && !doneFrom.has(k) && !isHome(u) && onSite(u, dom) && liveOf(u, ctx).live !== false; };
    const known = pages.filter(p => !goneSt(status(p))).map(p => ({ url: S(p.url), title: S(p.title || p.h1) }));
    const origOf = (u) => { const c = LRU.copyOf(u, known); const a = c ? abs(c, u) : ''; return a && key(a) !== key(u) && live(a) ? a : ''; };
    // the searches each address answers by our records
    const F = new Map();
    const fact = (u) => { const k = key(u); let f = F.get(k); if (!f) { f = { url: S(u), k, searches: [], ours: false, at: '' }; F.set(k, f); } return f; };
    const addSearch = (f, kw, market, byLadder) => { if (!S(kw)) return; const was = f.searches.find(z => low(z.kw) === low(kw) && z.market === S(market));
      if (was) { was.ladder = was.ladder || !!byLadder; return; } f.searches.push({ kw: S(kw), market: S(market), ladder: !!byLadder }); };
    // a content-log page's market: its ladder's own country (a Pakistan ladder's page is a Pakistan search), else the website's
    const ladMarket = new Map(); for (const r of lads) if (S(r.ladder_id) && S(r.country) && !ladMarket.has(S(r.ladder_id))) ladMarket.set(S(r.ladder_id), S(r.country));
    for (const l of logs) if (low(l.status) === 'published' && S(l.published_url) && S(l.keyword)) { const f = fact(l.published_url); f.ours = true; addSearch(f, l.keyword, ladMarket.get(S(l.ladder_id)) || mk, false);
      const t = S(l.published_at); if (t && (!f.at || t < f.at)) f.at = t; }
    for (const r of lads) if (S(r.target_url) && S(r.keyword) && !BAD_ROW.includes(low(r.status)) && (low(r.status) === 'published' || yes(r.page_exists))) {
      const f = fact(r.target_url); if (low(r.status) === 'published') f.ours = true; addSearch(f, r.keyword, S(r.country) || mk, true); }
    // a pair a ladder row stored as "the same search" (a page a publish check found by its title, say) keeps both pages in the row's search, so
    // every reader that has the rows sees the same group; o.also: [{ url, keyword }] pages a caller found answer a search (the same use)
    for (const r of lads) for (const c of jsonArr(r.consolidate_json)) if (c && S(c.kind) === 'same_search' && !S(c.done_at) && S(r.keyword)) for (const u of [c.from, c.to]) if (isUrl(u)) addSearch(fact(u), r.keyword, S(r.country) || mk, true);
    for (const a0 of arr(x.also)) if (isUrl(a0.url) && S(a0.keyword)) addSearch(fact(a0.url), a0.keyword, S(a0.market) || mk, false);
    // CR26 final round (REVIEW_VERIFY N3, owner decision L9): a pair the client chose to keep as two pages ("Keep it as a separate page" on the
    // publish check: the content-log row of the new page records kept_separate_from = the page it stands beside) is never paired by this rule,
    // now or later: no same-search step and no "improved elsewhere" move between the two (a copy address can never be kept: it is refused)
    const sepPair = new Set(); for (const l of logs) { const a = S(l.published_url), b = S(l.kept_separate_from); if (isUrl(a) && isUrl(b) && key(a) !== key(b)) { sepPair.add(key(a) + '|' + key(b)); sepPair.add(key(b) + '|' + key(a)); } }
    const keptApart = (u, v) => sepPair.has(key(u) + '|' + key(v));
    const sameS = (a, b) => !otherMarket(a.market, b.market) && same(a.kw, b.kw, { market: S(a.market) || S(b.market) || mk, serps: x.serps });
    const shares = (f, g) => f.searches.some(a => g.searches.some(b => sameS(a, b)));
    // the ladder's planned / improved pages (K2's third criterion) and every address the decision touches (K1's copies)
    const planned = new Set(); for (const r of lads) if (!BAD_ROW.includes(low(r.status))) { if (S(r.target_url)) planned.add(key(r.target_url)); const iu = improvesRow(r); if (iu) planned.add(key(iu)); }
    const impOf = (u) => { const v = (M.get(key(u)) || {}).imp; return v == null ? 0 : v; };
    const idxOf = (u) => ((M.get(key(u)) || {}).indexed === true ? 1 : 0);
    const ageOf = (u) => { const f = F.get(key(u)); return f && f.ours ? (f.at || '9') : ''; };   // a page that is not ours was there before ours
    /** why `keep` is kept over `other`, in plain words (the first criterion of K2 that tells them apart) */
    const reasonOf = (keep, other) => impOf(keep.url) !== impOf(other.url) ? 'Google shows it more (' + impOf(keep.url) + ' impressions in 28 days, ' + impOf(other.url) + ' for ' + pathText(other.url) + ')'
      : idxOf(keep.url) !== idxOf(other.url) ? 'Google has it in search and not ' + pathText(other.url)
      : planned.has(key(keep.url)) !== planned.has(key(other.url)) ? 'it is the page your keyword ladder plans for this search' : 'it is the older page';
    const order = (a, b) => (impOf(b.url) - impOf(a.url)) || (idxOf(b.url) - idxOf(a.url)) || ((planned.has(key(b.url)) ? 1 : 0) - (planned.has(key(a.url)) ? 1 : 0)) || cmp(ageOf(a.url), ageOf(b.url)) || cmp(key(a.url), key(b.url));
    // K3's facts: improvements published at another address than the page they were meant for
    const events = [];
    const ev = (from, to, kw, at, kind) => { const f = abs(from, to); if (!S(f) || !S(to) || key(f) === key(to) || isHome(f) || isHome(to)) return; events.push({ from: f, to: S(to), kw: S(kw), at: S(at), kind: kind || 'improved_elsewhere' }); };
    for (const l of logs) if (low(l.status) === 'published' && S(l.published_url)) { const pub = S(l.published_url); const ex = S(l.existing_page_url);
      if (isUrl(ex)) { if (key(ex) !== key(pub)) ev(ex, pub, l.keyword, l.published_at); continue; }
      const slug = low(l.planned_slug).replace(/^\/+|\/+$/g, ''); if (!slug || slug.indexOf('/') >= 0 || lastSeg(pub) === slug) continue;
      const host = hostOf(pub); const fo = (LRU.pathOf(pub) || '').replace(/\/+$/, '').replace(/\/[^\/]*$/, '');
      const opts = [...new Set([fo ? host + fo + '/' + slug : '', host + '/' + slug].filter(Boolean))];
      const xa = opts.find(u => arr(x.pages).some(p => key(p.url) === key(u)) && live(u)); if (xa) ev(xa, pub, l.keyword, l.published_at); }
    for (const r of lads) if (low(r.status) === 'published' && !S(r.improves_url) && yes(r.page_exists) && isUrl(r.target_url)) { const m = S(r.target_why).match(ANSWERS_RE); if (m) ev(hostOf(r.target_url) + m[1], S(r.target_url), r.keyword, ''); }
    // the structured form a publish writes when it followed the client's move: improves_url = moved_from = the page meant, target = where it went live
    for (const r of lads) if (low(r.status) === 'published' && isUrl(r.improves_url) && key(r.improves_url) === key(r.moved_from) && isUrl(r.target_url)) ev(S(r.improves_url), S(r.target_url), r.keyword, S(r.updatedAt));
    for (const r of lads) for (const c of jsonArr(r.consolidate_json)) if (c && S(c.kind) === 'improved_elsewhere' && !S(c.done_at)) ev(S(c.from), S(c.to), r.keyword, S(c.raised_at));
    // a ladder's main page that moved off an address (Ladder_Rows.js "moved from <old>:", a blog address or a copy): the old address still opening is a move to make
    for (const r of lads) if (low(r.status) === 'published' && isUrl(r.target_url)) { const m = S(r.target_why).match(/^moved from (https?:\/\/[^\s:]+(?::\d+)?[^\s:]*):/i); if (m) ev(m[1], S(r.target_url), r.keyword, S(r.updatedAt), 'moved'); }
    events.sort((a, b) => cmp(b.at, a.at) || cmp(key(a.from), key(b.from)));
    const pairs = []; const pairOf = new Map(); const kept = new Set();
    const add = (p) => { if (pairOf.has(key(p.from))) return false; pairOf.set(key(p.from), p); pairs.push(p); return true; };
    // K2: the groups of one search (connected through shared searches), one kept page each; the rest of a group that shares no search with
    // the kept page is grouped again on its own
    const members = [...F.values()].filter(f => f.searches.length && live(f.url) && !origOf(f.url)).sort((a, b) => cmp(a.k, b.k));
    const comps = (list) => { const out = []; const seen = new Set();
      for (const f of list) { if (seen.has(f.k)) continue; const c = [f]; seen.add(f.k);
        for (let i = 0; i < c.length; i++) for (const g of list) if (!seen.has(g.k) && shares(c[i], g)) { seen.add(g.k); c.push(g); } out.push(c); }
      return out; };
    const work = comps(members);
    while (work.length) { const c = work.shift(); if (c.length < 2) continue;
      const keep = c.slice().sort(order)[0]; kept.add(keep.k);
      const into = c.filter(g => g !== keep && shares(g, keep) && !keptApart(g.url, keep.url));
      for (const g of into) { const sh = [...keep.searches.filter(a => g.searches.some(b => sameS(a, b))), ...g.searches.filter(a => keep.searches.some(b => sameS(a, b)))];
        const kw = (sh.find(z => z.ladder) || sh[0] || keep.searches[0]).kw;   // the ladder's words name the search
        add({ from: g.url, to: keep.url, kind: 'same_search', keyword: kw, at: [g.at, keep.at].sort().pop() || '', why: pathText(keep.url) + ' is kept: ' + reasonOf(keep, g) }); }
      const rest = c.filter(g => g !== keep && into.indexOf(g) < 0); if (rest.length > 1) work.push(...comps(rest)); }
    // K1: copies of the addresses this decision touches go into their originals
    const involved = new Set([...F.keys(), ...events.flatMap(e => [key(e.from), key(e.to)]), ...[...planned], ...arr(x.involve).map(u => key(typeof u === 'string' ? u : (u || {}).url))].filter(Boolean));
    for (const p of pages.slice().sort((a, b) => cmp(key(a.url), key(b.url)))) { const u = S(p.url); if (!live(u)) continue; const og = origOf(u); if (!og) continue;
      if (!involved.has(key(og)) && !involved.has(key(u))) continue;
      const fo = F.get(key(og)), fc = F.get(key(u)); const evK = events.find(e => [key(e.from), key(e.to)].some(k => k === key(og) || k === key(u)));
      const kw = ((fo && fo.searches[0]) || (fc && fc.searches[0]) || {}).kw || (evK ? evK.kw : '');
      const holds = !!(fc && fc.ours) || events.some(e => key(e.to) === key(u));
      // CR26 U1 (INV_B #6, devaicon.com 2026-11-26): the copy's text goes onto the original only when it was written for the original's OWN
      // search (SP.mayRefresh's same-search answer). devaicon's "-2" holds text written for "ai app development" (a new title and heading)
      // while /services/ai-app-development-companies is the page for "ai app development companies": putting that text there rewrites the
      // page for another search. Then the copy is only redirected, the original keeps its own title and heading, and only the sections that
      // fit its search move (other_text: the copy's search, keep_search: the original's).
      const copyKw = (() => { const ls = logs.filter(l => low(l.status) === 'published' && key(l.published_url) === key(u) && S(l.keyword)).sort((a, b) => S(b.published_at).localeCompare(S(a.published_at)));
        if (ls.length) return S(ls[0].keyword); const r0 = lads.find(r => key(r.target_url) === key(u) && S(r.keyword)); return r0 ? S(r0.keyword) : ''; })();
      const ow = holds && copyKw ? ownerOf(og, { ladders: lads, logs, market: mk, serps: x.serps, settings: x.settings }) : null;
      const forOrig = !ow || same(copyKw, ow.search, { market: S(ow.market) || mk, serps: x.serps });
      add({ from: u, to: og, kind: 'copy', keyword: kw, at: (fc && fc.at) || '', why: pathText(u) + ' is a copy of ' + pathText(og),
        ...(holds && forOrig ? { improved: true } : {}), ...(holds && !forOrig ? { other_text: copyKw, keep_search: ow.search } : {}) }); }
    // K3: an improvement published elsewhere follows the client's move, unless the K2 / K1 answer says otherwise
    for (const e of events) {
      if (pairOf.has(key(e.from)) || !live(e.from) || !live(e.to) || origOf(e.to) || kept.has(key(e.from)) || pairOf.has(key(e.to)) || keptApart(e.from, e.to)) continue;
      const fx = F.get(key(e.from)), fy = F.get(key(e.to));
      // the page meant answers a search of its own (another ladder row's page, our page for another search): never redirected for this one
      if (fx && fx.searches.length && !(fy && shares(fx, fy)) && !fx.searches.some(z => sameS(z, { kw: e.kw, market: '' }))) continue;
      add({ from: e.from, to: e.to, kind: e.kind, keyword: e.kw, at: e.at, why: e.kind === 'moved' ? 'the page moved from ' + pathText(e.from) + ' to ' + pathText(e.to) : 'the improved version of ' + pathText(e.from) + ' went live at ' + pathText(e.to) }); }
    // every old address points at the page finally kept (a copy whose original is itself merged goes straight to the kept page)
    const final = (u) => { let k = key(u), out = S(u); for (let i = 0; i < 10 && pairOf.has(k); i++) { const p = pairOf.get(k); out = p.to; k = key(p.to); } return out; };
    const open = pairs.map(p => { const to = final(p.to); return key(to) !== key(p.to) ? { ...p, to, also: [p.to] } : p; }).filter(p => key(p.from) !== key(p.to))
      .sort((a, b) => cmp(b.at, a.at) || cmp(key(a.from), key(b.from)));
    return { pairs: open, done, kept: [...kept].map(k => F.get(k).url), final };
  };
  /** K1 + K2 over addresses a caller already knows answer one search -> { keep, redirect: [{ from, why }], why } */
  const keptPage = (urls, o) => { const x = o || {}; const list = [...new Set(arr((urls || []).map(u => ({ url: S(typeof u === 'string' ? u : (u || {}).url) }))).map(u => u.url).filter(Boolean))];
    if (!list.length) return { keep: '', redirect: [], why: '' };
    const kw = S(x.keyword) || '__one_search__';
    const c = consolidation({ ...x, ladders: arr(x.ladders), logs: [...arr(x.logs), ...list.map(u => ({ keyword: kw, status: 'published', published_url: u, published_at: '' }))], involve: list });
    const fin = list.map(u => c.final(u)); const keep = fin.find((u, i) => key(u) === key(list[i])) || fin[0];
    const redirect = list.filter(u => key(u) !== key(keep)).map(u => { const p = c.pairs.find(q => key(q.from) === key(u)); return { from: u, why: p && p.kind === 'copy' ? 'a copy of ' + pathText(p.to) : 'the same search as ' + pathText(keep) }; });
    return { keep, redirect, why: list.length > 1 ? pathText(keep) + ' is kept: ' + (impKept(keep, x) ? 'Google shows it most' : 'the page this search keeps by our rule') : '' }; };
  const impKept = (u, o) => { const v = (measuresOf(o || {}).get(key(u)) || {}).imp; return v != null && v > 0; };

  /** THE page action. o: { keyword, market, home, domain, ladder_id, ladder_rung, ladder_target_url, existing_page_url, ladder_row, pages
   *  (the inventory, or SP.sitePages / SM.pages of siteModel), logs (content log), ladders (ladder rows), choice ('new' = a separate page
   *  chosen on purpose), moves ([{ from, to }], the site's permanent redirects), source ('ai' for an AI question run), settings, serps, index,
   *  metrics, done, automatic (true: a run no person started; only then may the page move to one stronger for this search, LR28 E) }
   *  -> { action: 'improve' | 'new', url (where the page is written), existing_url ('' for new), source ('named' | 'ladder' | 'own_page' | ''),
   *       live (liveOf of the address decided on), copies [{ url, of }], moved { from, to, why } | null, adopted { url, keyword, why } | null,
   *       consolidate [{ from, to, kind: 'copy' | 'same_search' | 'improved_elsewhere' }] (SP.consolidation's pairs that concern this page),
   *       owner_refused { url, search, why } | null, ladder_row (found or given), why (plain words) }
   *  CR23 fix round: the page decided on is the one SP.consolidation keeps for the search (ADDENDUM 3), and every candidate (named, the
   *  ladder's, adopted) goes through SP.mayRefresh (REVIEW_ENGINE H2): a page another search owns is never rewritten, the run writes a page of
   *  its own and says why. */
  const pageAction = (o) => {
    const x = o || {}; const kw = S(x.keyword); const mk = S(x.market);
    const logs = arr(x.logs), lads = arr(x.ladders);
    const pages = sitePages(arr(x.pages), logs, lads, x);
    const ctx = { pages, logs, ladders: lads };
    const row = (x.ladder_row && typeof x.ladder_row === 'object') ? x.ladder_row : rowFor(lads, x.ladder_id, kw, x.ladder_rung, mk);
    const T = S(x.ladder_target_url) || S(row && row.target_url);
    const named = S(x.existing_page_url); const choiceNew = low(x.choice) === 'new';
    const X0 = !named && row ? improvesRow(row) : '';
    const cons = consolidation({ ...x, pages: arr(x.pages), logs, ladders: lads, involve: [named, T, X0].filter(Boolean) });
    const ownO = { ladders: lads, logs, market: mk, serps: x.serps, settings: x.settings, source: S(x.source) };
    const origOf = (u) => { const c = copyOf(u, pages); return c && liveOf(c, ctx).live !== false ? c : ''; };
    let improve = '', source = '', moved = null, why = '';
    if (named) {
      const orig = origOf(named); improve = orig || named; source = 'named';
      if (orig) moved = { from: named, to: orig, why: pathText(named) + ' is a copy of ' + pathText(orig) + ': the original page is improved and the copy should point to it' };
      why = moved ? moved.why : 'the page you named, ' + pathText(named) + ', is improved';
    } else if (T && !isHome(T)) {
      // the ladder's page: its own address when it is a live page (or the row says it exists); a copy improves its original; a page that moved
      // permanently improves its destination; else (its address is not live) the page the row was planned to improve, when that is live
      const lv = liveOf(T, ctx); const exists = !!row && yes(row.page_exists) && key(row.target_url) === key(T);
      const orig = origOf(T);
      const mv = lv.live === false ? arr(x.moves).find(m => key(m.from) === key(T) && hostOf(m.to) && bare(hostOf(m.to)) === bare(hostOf(T)) && liveOf(m.to, ctx).live !== false) : null;
      if (orig) { improve = orig; source = 'ladder'; moved = { from: T, to: orig, why: pathText(T) + ' is a copy of ' + pathText(orig) + ', a page your website already has: the original is improved, never the copy' }; why = moved.why; }
      else if (lv.live === true || (lv.live === null && (lv.ok || exists))) { improve = T; source = 'ladder'; why = 'your page ' + pathText(T) + ' already answers this search, so it is improved, not written again'; }
      else if (mv) { improve = S(mv.to); source = 'ladder'; moved = { from: T, to: improve, why: pathText(T) + ' now redirects to ' + pathText(improve) + ': that page is improved' }; why = moved.why; }
      else if (X0 && !isHome(X0) && key(X0) !== key(T) && liveOf(X0, ctx).live !== false) { const o2 = origOf(X0); improve = o2 || X0; source = 'ladder'; why = 'your page ' + pathText(improve) + ' already answers this search, so it is improved, not written again'; }
    } else if (X0 && !isHome(X0) && liveOf(X0, ctx).live !== false) { const o2 = origOf(X0); improve = o2 || X0; source = 'ladder'; why = 'your page ' + pathText(improve) + ' already answers this search, so it is improved, not written again'; }
    // rule 3 (ADOPT): our own published pages of the same search (the search each page belongs to, never a refresh's keyword: H2 a)
    const own = sameSearchOwn(kw, { ...x, pages, logs, ladders: lads, skip: [improve, T, X0] });
    let adopted = null;
    if (!improve && own.length) { const best = own.map(p => p.url).map(u => cons.final(u)).find(u => liveOf(u, ctx).live !== false) || own[0].url; const p = own.find(q => key(q.url) === key(best)) || own[0];
      adopted = { url: best, keyword: p.keyword, why: 'your page ' + pathText(best) + ' (written for "' + p.keyword + '") already answers this search, so it is improved rather than a second page written' }; }
    if (adopted && !choiceNew) { improve = adopted.url; source = 'own_page'; why = adopted.why; }
    // ADDENDUM 3: a page the consolidation merges into another page of its search improves that page (the kept one), never itself
    if (improve) { const f = cons.final(improve); if (key(f) !== key(improve) && liveOf(f, ctx).live !== false) { const pr = cons.pairs.find(p => key(p.from) === key(improve)) || {};
      moved = { from: improve, to: f, why: pr.kind === 'copy' ? pathText(improve) + ' is a copy of ' + pathText(f) + ': the original is improved, never the copy'
        : pathText(improve) + ' and ' + pathText(f) + ' answer the same search and ' + S(pr.why || (pathText(f) + ' is kept')) + ', so ' + pathText(f) + ' is improved' };
      why = moved.why; improve = f; } }
    // LR28 E (section 212, devaicon content logs 76 / 78 / 79): the page improved is the page that HOLDS the search by the one rule the last
    // check also asks (SP.searchHolder: the pages the title rule finds and this page; the page Google shows most first, then indexed, then the
    // ladder's planned page, the title words only as a tie-break; a page another search owns is never one). The cadence sent the folder page
    // /capabilities/open-edx-services (indexed, 22 impressions) and the last check held it against its child page (not indexed, 0
    // impressions) by title words: now both keep the folder page and the child is advice. When another page holds the search (a named
    // address that now redirects, an AI refresh of the home page, a page Google shows more), that page is improved at its own address.
    // Same rows, same answer, so the last check cannot contradict the plan. Without the DUP kit in scope (the app's copy) nothing changes.
    let search_page = null, search_holder = null;
    if (improve && !choiceNew && typeof DUP === 'object' && DUP && typeof DUP.targets === 'function') {
      const dt = DUP.targets(kw, arr(x.pages), { self: [T].filter(Boolean), self_aware: true, market: mk, max: 10 });
      search_holder = SP.searchHolder({ keyword: kw, improving: improve, targets: dt.targets, self: [T].filter(Boolean), pages: arr(x.pages), logs, ladders: lads, settings: x.settings, market: mk, serps: x.serps,
        index: x.index, metrics: x.metrics, source: S(x.source), domain: x.domain });
      const h = search_holder.keep;
      // REVIEW H2 (2026-11-28): the decision never changes under the client. A page a person named (Write now, the app, the form) and the
      // ladder's own page are kept, unless that page cannot be used (gone, redirected, a copy, the home page, another search's page: not a
      // candidate). Only a fully automatic run (cadence, tracker, AI ranking: o.automatic) moves to another page, and only when that page is
      // strictly stronger FOR THIS SEARCH (search_holder.above). The last check holds on the same rule, so the two still agree.
      const unusable = !search_holder.improving_candidate;
      const ladderOwn = !!T && key(T) === key(improve);
      const mayMove = unusable || (x.automatic === true && !ladderOwn && search_holder.above.some(c => key(c.url) === key(h)));
      if (h && mayMove && key(h) !== key(improve) && key(cons.final(h)) === key(h) && liveOf(h, ctx).live !== false) {
        search_page = { from: improve, to: S(h), why: pathText(h) + ' is your page for this search (' + (search_holder.keep_why || 'its title and address carry it') + '), so it is improved at its own address and ' + pathText(improve) + ' stays as it is' };
        why = search_page.why; improve = S(h); source = 'search_page'; } }
    // R2 / H2 b: the page decided on must belong to this search (or to no other)
    let owner_refused = null;
    if (improve && !choiceNew) { const mr = mayRefresh(improve, kw, ownO); if (!mr.ok) { owner_refused = { url: improve, search: mr.owner ? mr.owner.search : '', why: mr.why }; improve = ''; source = ''; moved = null; } }
    let url = improve || (T && !isHome(T) && liveOf(T, ctx).live !== true && !owner_refused ? T : '');
    let action = improve ? 'improve' : 'new';
    if (choiceNew && improve) { action = 'new'; const keep = improve; url = newAddress(x.home, kw, T || keep, pages);
      why = 'you chose a separate page' + (url ? ' at ' + pathText(url) : '') + '; ' + pathText(keep) + ' stays as it is (two pages for one search compete, so consider pointing one to the other later)'; improve = ''; source = ''; }
    else if (owner_refused) { const near = T || owner_refused.url; const planned0 = T && !isHome(T) && liveOf(T, ctx).live !== true && key(T) !== key(owner_refused.url) ? T : '';
      url = planned0 || newAddress(x.home, kw, near, pages); why = owner_refused.why.replace(/^it would/, 'improving that page would') + (url ? ' (' + pathText(url) + ')' : ''); }
    else if (!improve) why = url ? 'a new page at ' + pathText(url) : 'a new page';
    const target = improve || url;
    // the consolidation steps that concern this page: the pages merged into it (copies first), and the page itself when it is a copy
    const consolidate = []; const seen = new Set();
    const push = (p) => { const k = key(p.from) + '>' + key(p.to); if (seen.has(k)) return; seen.add(k); consolidate.push({ from: S(p.from), to: S(p.to), kind: p.kind, ...(p.improved ? { improved: true } : {}), ...(p.other_text ? { other_text: p.other_text, keep_search: p.keep_search } : {}) }); };
    const keptT = target ? cons.final(target) : '';
    // the addresses this run is about: its own page, the ladder's address, the page it was meant for, and every page we published for this
    // search (a copy of one of them stays this row's step every cycle: devaicon row 53's "-2")
    const mineAll = ownPages(logs, lads, x).filter(p => p.kind === 'published' && same(kw, p.keyword, { market: p.market || mk, serps: x.serps })).map(p => p.url);
    const about = new Set([target, T, X0, named, moved && moved.from, ...mineAll].filter(Boolean).map(key));
    for (const p of cons.pairs.filter(p => p.kind === 'copy')) if ((target && key(p.to) === key(keptT)) || about.has(key(p.from))) push(p);
    for (const p of cons.pairs.filter(p => p.kind !== 'copy')) if ((target && key(p.to) === key(keptT)) || about.has(key(p.from))) push(p);
    // a separate page chosen on purpose keeps the advice about the page it stands beside
    if (choiceNew) for (const p of own) if (target && key(p.url) !== key(target)) push({ from: target, to: cons.final(p.url), kind: 'same_search' });
    const copies = consolidate.filter(c => c.kind === 'copy').map(c => ({ url: c.from, of: c.to }));
    return { action, url, existing_url: improve, source, live: target ? liveOf(target, ctx) : { live: null, ok: false, by: '', http_status: 0, status_at: '' }, copies, moved,
      adopted, consolidate, owner_refused, ladder_row: row ? { ladder_id: S(row.ladder_id), keyword: S(row.keyword), rung: Number(row.rung) || 0, target_url: S(row.target_url), page_exists: yes(row.page_exists), status: S(row.status) } : null,
      choice: choiceNew ? 'new' : '', search_page, search_holder: search_holder ? { keep: search_holder.keep, keep_why: search_holder.keep_why, below: search_holder.below.map(c => c.url), other_search: search_holder.other_search } : null, why };
  };
  /** one plain line per consolidation step, for a report */
  // CR26 U1 (INV_B #6): a copy holding text written for another search is only redirected; the original keeps its own title and heading
  const consolidateText = (c) => arr(c).map(s => s.kind === 'copy' ? (s.other_text
      ? pathText(s.from) + ' is a copy of ' + pathText(s.to) + ': redirect ' + pathText(s.from) + ' to ' + pathText(s.to) + ' (301). Keep the title and main heading of ' + pathText(s.to) + ' (its search is "' + S(s.keep_search) + '") and move only the sections that fit that search'
      : pathText(s.from) + ' is a copy of ' + pathText(s.to) + ': ' + (s.improved ? 'put its new text on ' + pathText(s.to) + ', then ' : '') + 'redirect it there (301) so one page answers the search')
    : s.kind === 'improved_elsewhere' ? 'the improved version of ' + pathText(s.from) + ' is live at ' + pathText(s.to) + ': redirect ' + pathText(s.from) + ' there (301) so one page answers the search'
    : pathText(s.from) + ' answers the same search as ' + pathText(s.to) + ': merge what it adds into ' + pathText(s.to) + ' and redirect it there (301)');
  // the app's names for the one same-search rule (LRU.sameSearch / LRU.marketKey, never a second copy) and the freshness the kit reads
  const FRESH_DAYS = 14;
  return { FRESH_DAYS, MARKET_WORDS: LRU.CFG.market_words, sameSearch: (a, b, market) => LRU.sameSearch(a, b, market), marketKey: (k, market) => LRU.marketKey(k, market), ownPages, sitePages, siteModel, liveOf, copyOf, improvesOf, rowFor, sameSearchOwn, pageAction, consolidateText, serpIndex, serpSame, same, ownerOf, mayRefresh, consolidation, keptPage, measuresOf, isAiSource };
})();

// ---- CR26 (2026-11-26, devaicon.com "the tool writes the page and after some time says we should improve it"; build section 207, contract C1) ----
// ONE settle rule for every path that advises or starts an improve / rewrite / refresh of a page. Production: the Rank Tracker told devaicon to
// "improve" /services/ai-development-companies 13 days after we published it (grade 100), and techand's ERP guide was offered for a paid refresh
// 7 days after our own striking refresh rewrote it. Four windows existed (28 / 60 / 90 days), keyed by keyword or by URL, and the rung step and
// the app's cards had none. The rule (owner decision O1):
//   a page changed by us or published (ANY keyword: the content log by address, a copy "-2" / "-copy" counted as its original, the address after
//   SP.consolidation when the caller passes it; an improvement the client published, seo_index_pages.improved_at) is SETTLING for at least
//   SETTLE.min_days (28) AND until Google crawled it after the change (seo_index_pages.last_crawl), at most SETTLE.max_days (56). With no index row
//   (Search Console not connected, a page the daily check has not read yet) the 28 days alone apply. A new version of the page that is written and
//   waiting to be published also holds it, until it is published or SETTLE.max_days after it was written (a run writing it right now: 12 hours).
//   A draft that failed its quality check (not_ready) never holds it: fixing that draft is the advice (O1 exception, CR26 fix round H1).
// While settling, no path advises or starts an improvement of that address; the card says until when, with the facts (days, indexed, last crawl,
// impressions, position, internal links in). The O1 exceptions: a broken / noindex / blocked page (the index row) and a draft that failed its
// quality check are answered here (never settling); a wrong market stays the caller's. Pure: the clock is ctx.now, no table, no network, no URL constructor.
// ctx: { logs (content log rows), ladders (ladder rows), index_rows (seo_index_pages rows), now (ISO or ms), consolidation (SP.consolidation's
// answer: its final() maps an address to the page kept), position (the page's position for its search, 0 = not in the top 50, optional) }
// -> { settling, until 'YYYY-MM-DD' | '' (only when not settling), since 'YYYY-MM-DD' | '', changed_by 'publish' | 'improve' | 'refresh_written' | '',
//      facts { days, indexed, last_crawl, impressions, position, links_in }, why, needs_fix 'broken' | 'noindex' | 'blocked' | '' (a page Google
//      cannot use as our last read after the change saw it: never settling), waiting { keyword, status, started_at, url } | null }
SP.SETTLE = { min_days: 28, max_days: 56, writing_hours: 12 };
SP.settle = (() => {
  const S = (v) => String(v == null ? '' : v).trim();
  const low = (v) => S(v).toLowerCase();
  const arr = (v) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object');
  const key = (u) => LRU.urlKey(u);
  const DAY = 864e5;
  const ts = (v) => { if (typeof v === 'number') return v; const t = Date.parse(S(v)); return Number.isFinite(t) ? t : NaN; };
  const iso = (t) => (Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : '');
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const human = (t) => { const d = new Date(t); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  const finalOf = (u, c) => { const f = c && typeof c.final === 'function' ? S(c.final(S(u))) : ''; return f || S(u); };
  const settle = (url, ctx) => {
    const x = ctx || {}; const c = x.consolidation; const cfg = SP.SETTLE;
    const now = Number.isFinite(ts(x.now)) ? ts(x.now) : Date.now();
    const target = finalOf(url, c); const k = key(target);
    const facts = { days: null, indexed: null, last_crawl: '', impressions: null, position: num(x.position), links_in: null };
    const out = { settling: false, until: '', since: '', changed_by: '', facts, why: '', needs_fix: '', waiting: null };
    if (!k) return out;
    // CR26 fix round (REVIEW_ENGINE L3): a page's title, so "/x/phase-2" beside a different "/x/phase" is not a copy of it (LRU.copyOf's title test):
    // Index coverage's read of the page, else our own live / written title from the content log
    const titleOf = (u) => { const ku = key(u); if (!ku) return '';
      const r = arr(x.index_rows).find(r => key(r.url) === ku && S(r.title)); if (r) return S(r.title);
      const l = arr(x.logs).find(l => key(l.published_url) === ku && S(l.published_title || l.planned_title)); return l ? S(l.published_title || l.planned_title) : ''; };
    const selfOf = (u) => { const s = S(u); return !!s && (key(s) === k || key(finalOf(s, c)) === k); };
    const copyOfT = (u) => { const s = S(u); if (!s) return false; const og = LRU.copyOf(s, [{ url: target, title: titleOf(target) }, { url: s, title: titleOf(s) }]); return !!og && key(og) === k; };
    // the page itself: its own address, the address it ends up at, or a copy of it ("-2" of this page counts as this page, PLAN O1)
    const isPage = (u) => selfOf(u) || copyOfT(u);
    let at = NaN, by = '', atUrl = '';
    const take = (t, b, u) => { if (Number.isFinite(t) && t <= now + DAY && (!Number.isFinite(at) || t > at)) { at = t; by = b; atUrl = S(u); } };
    // CR26 fix round (REVIEW_ENGINE H1 / REVIEW_APP M1, owner decision): a new version waiting holds the page only while it can still go live:
    //   written   until it is published or SETTLE.max_days after it was written, whichever first (an abandoned draft never holds a page for ever);
    //   started / writing   the 12 hours a run takes;
    //   not_ready (the quality check failed) NEVER holds the page: it is an O1 exception, every path keeps its "fix the draft" advice.
    let wait = null;
    for (const l of arr(x.logs)) { const st = low(l.status);
      if (st === 'published' && isPage(l.published_url)) take(ts(l.published_at) || ts(l.started_at), S(l.existing_page_url) && isPage(l.existing_page_url) ? 'improve' : 'publish', l.published_url);
      else if (S(l.existing_page_url) && isPage(l.existing_page_url) && !S(l.published_url)) { const t = ts(l.started_at); if (!Number.isFinite(t) || t > now + DAY) continue;
        const end = st === 'written' ? t + cfg.max_days * DAY : ['started', 'writing'].includes(st) ? t + cfg.writing_hours * 36e5 : NaN;
        if (Number.isFinite(end) && now < end && (!wait || t > wait.t)) wait = { t, end, status: st, keyword: S(l.keyword), url: S(l.existing_page_url) }; } }
    for (const r of arr(x.ladders)) if (low(r.status) === 'published' && isPage(r.target_url)) take(ts(r.published_at), 'publish', r.target_url);
    // CR26 fix round (REVIEW_ENGINE M5): the facts are the page's OWN index row, never a copy's (a "-2" row would lend its state and its crawl)
    const idx = arr(x.index_rows).find(r => key(r.url) === k) || null;
    // the client's improvement (Index coverage improved_at) counts when it went live at this address or at a copy of it; one published at another
    // address (improved_to) is about that address (a home page update sent elsewhere is a page of its own)
    if (idx) { const to = S(idx.improved_to); if (!to || key(to) === k || (!!LRU.pathOf(target) && copyOfT(to))) take(ts(idx.improved_at), 'improve', to || target); }
    const crawl = idx ? ts(idx.last_crawl) : NaN;
    if (idx) { const st = low(idx.state); facts.indexed = st ? st === 'indexed' : null; facts.last_crawl = iso(crawl); facts.impressions = num(idx.impressions_28d);
      facts.links_in = low(idx.linked_by) === 'unread' ? null : num(idx.linked_n); }
    const hasIdx = !!idx && (!!S(idx.state) || Number.isFinite(crawl));
    // the words of the facts, one sentence each
    const google = () => { if (!idx) return '';
      const more = [Number.isFinite(crawl) ? 'last read on ' + human(crawl) : '', facts.impressions != null ? facts.impressions + ' impressions in 28 days' : ''].filter(Boolean).join(', ');
      const base = facts.indexed === true ? 'Google has it in search' : facts.indexed === false ? 'Google has not put it in search yet' : more ? 'Google knows it' : '';
      return base ? base + (more ? ' (' + more + ')' : '') + '.' : ''; };
    const posLine = () => (facts.position == null ? '' : facts.position === 0 ? 'It is not in the top 50 for its search yet.' : facts.position > 0 ? 'It is at position ' + facts.position + ' for its search.' : '');
    // CR26 fix round (REVIEW_ENGINE L1): Index coverage reads links from the home page and the page's parent only: say what was read
    const parentOf = () => { const p = LRU.pathOf(target); const i = p.lastIndexOf('/'); return i > 0 ? p.slice(0, i) : ''; };
    const linkLine = () => (facts.links_in !== 0 ? '' : (parentOf() ? 'Neither your home page nor ' + parentOf() + ' links to it yet' : 'Your home page does not link to it yet')
      + ': a link from your related pages is the step that helps now.');
    if (Number.isFinite(at)) facts.days = Math.max(0, Math.floor((now - at) / DAY));
    // CR26 fix round (REVIEW_ENGINE L2, O1 exception): a page Google cannot use as it is needs a fix, never "give Google time"
    // (only a read made after the last change counts: a page we published at an address that answered 404 the week before is not broken; a page
    // the client keeps out of Google on purpose, Index coverage's leave_out, is no fix to make)
    const readAt = idx ? ts(idx.fetch_at) : NaN;
    if (idx && low(idx.action) !== 'leave_out' && (!Number.isFinite(at) || (Number.isFinite(readAt) && readAt >= at))) { const hs = Number(idx.http_status) || 0;
      out.needs_fix = hs >= 400 ? 'broken' : S(idx.noindex) ? 'noindex' : low(idx.robots_ok) === 'no' ? 'blocked' : '';
      if (out.needs_fix) { out.since = Number.isFinite(at) ? iso(at) : ''; out.changed_by = Number.isFinite(at) ? by : '';
        out.why = (out.needs_fix === 'broken' ? 'This page answered ' + hs + ' when we last read it'
          : out.needs_fix === 'noindex' ? 'This page tells Google not to put it in search (noindex)' : 'Your robots.txt stops Google from reading this page')
          + ': fix that first. Waiting does not help a page Google cannot use.';
        return out; } }
    // a new version waiting to be published (newer than the last change) holds the page until it is live, or until its date
    if (wait && !(Number.isFinite(at) && at >= wait.t)) {
      const writing = wait.status !== 'written';
      out.settling = true; out.changed_by = 'refresh_written'; out.since = iso(wait.t); out.until = iso(wait.end);
      out.waiting = { keyword: wait.keyword, status: wait.status, started_at: iso(wait.t), url: wait.url };
      out.why = [(writing ? 'A new version of this page is being written now (started ' + human(wait.t) + ')' : 'A new version of this page was written on ' + human(wait.t) + ' and waits to be published at ' + (wait.url || target))
        + ', so nothing else changes the page before that version is live' + (writing ? '.' : ' (at most until ' + human(wait.end) + ').'), google(), posLine()].filter(Boolean).join(' ');
      return out; }
    if (!Number.isFinite(at)) { out.why = [google(), posLine()].filter(Boolean).join(' '); return out; }
    out.since = iso(at); out.changed_by = by;
    const minU = at + cfg.min_days * DAY, maxU = at + cfg.max_days * DAY;
    const crawledAfter = Number.isFinite(crawl) && crawl >= at;
    const untilT = (!hasIdx || crawledAfter) ? minU : (now < minU ? minU : maxU);
    out.settling = now < minU || (hasIdx && !crawledAfter && now < maxU);
    const ago = ' (' + facts.days + ' day' + (facts.days === 1 ? '' : 's') + ' ago).';
    // CR26 fix round (REVIEW_ENGINE M5): a version that went live at a copy address is said as such, never "this page was improved"
    const head = atUrl && !selfOf(atUrl) ? 'A new version of this page went live at ' + (LRU.pathOf(atUrl) || atUrl) + ' on ' + human(at) + ago
      : (by === 'publish' ? 'This page was published on ' : 'This page was improved on ') + human(at) + ago;
    const notRead = hasIdx && !crawledAfter ? 'Google has not read it since that change.' : '';
    if (out.settling) { out.until = iso(untilT);
      out.why = [head, google(), notRead, posLine(), linkLine(), 'Give Google time until ' + human(untilT) + ' before changing it' + (hasIdx && !crawledAfter && untilT === minU ? ' (longer if Google has not read it again by then, at most until ' + human(maxU) + ')' : '') + '.'].filter(Boolean).join(' '); }
    else out.why = [head, google(), posLine(), linkLine()].filter(Boolean).join(' ');
    return out; };
  return settle;
})();

// ---- CR26 U1 (client report 2026-11-26, devaicon.com I1; PLAN O3, contract C2): an improve run is delivered as a new version of ITS page ----
// Production (exec 16374, content log 73): the run decided "improve /services/ai-app-development-companies" (existing_page_url) but delivered
// the slug "ai-app-development", a new title and H1 written for "ai app development", files named ai-app-development.*, and a checklist that
// said "Keep the slug" and "Publish it at ...". Nothing said "replace that page's text". The client created a new page, the CMS made it
// ".../ai-app-development-companies-2", and the site had two pages for one search. The rule, one place for the engine and the app:
//   * an improve run keeps the page's address: its slug is the last segment of the improved page's path, never the keyword's;
//   * the title and H1 may be improved but keep the search the page belongs to (SP.ownerOf; the run's keyword when no search owns it);
//   * every delivered artifact says "This is a new version of <url>. Replace that page's text; do not create a new page."
// updateTarget(keyword, ctx) -> { url, path, slug, previous_title, previous_h1, owner_search } | null (null: a new page).
// ctx: { url (the page this run improves, as the run decided it), read: { title, h1 } (what this run read on the page), pages (the inventory),
//        logs (content log), ladders (ladder rows), settings, market, domain }
SP.UPDATE_LINE = (url) => 'This is a new version of ' + String(url || '').trim() + '. Replace that page\'s text; do not create a new page.';
SP.updateTarget = (keyword, ctx) => {
  const x = ctx || {}; const S = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const url = S(x.url); if (!/^https?:\/\/[^\s\/]+/i.test(url)) return null;
  const path = (url.replace(/^https?:\/\/[^\/?#]+/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '')) || '/';
  const segs = path.split('/').filter(Boolean); const slug = segs.length ? segs[segs.length - 1] : '';
  const k = LRU.urlKey(url); const rows = (v) => (Array.isArray(v) ? v : []).filter(r => r && typeof r === 'object');
  // the page as it is: what this run read on it first, else the inventory (with our own published pages in it: their live title / heading)
  const inv = SP.sitePages(rows(x.pages), rows(x.logs), rows(x.ladders), { domain: x.domain }).find(p => LRU.urlKey(p.url) === k) || {};
  const read = x.read && typeof x.read === 'object' ? x.read : {};
  const ow = SP.ownerOf(url, { ladders: rows(x.ladders), logs: rows(x.logs), settings: rows(x.settings), market: S(x.market) });
  return { url, path, slug, previous_title: S(read.title || inv.title).slice(0, 300), previous_h1: S(read.h1 || inv.h1).slice(0, 300), owner_search: S((ow && ow.search) || keyword) };
};
// does a title / main heading keep a search? (LRU.keepsSearch: one rule, also in Content QA, which carries the ladder rules kit)
SP.keepsSearch = (text, search, market) => LRU.keepsSearch(text, search, market);
// ---- LR28 E (2026-11-28, build section 212; devaicon.com Issues-4 #4, content logs 76 / 78 / 79): ONE answer to "which page holds this search" ----
// The plan (SP.pageAction) and the last check (Originality Check) asked two rules: the plan trusted the page it was sent to, the last check
// held any page whose title carried the search's words. Content log 79 improved the folder page /capabilities/open-edx-services (indexed,
// 22 impressions) and was held against its child page (not indexed, 0 impressions); 76 improved a page with 838 impressions and was held
// against one with 559; 78 was held against our guide written for ANOTHER search ("crm service provider in uae"). Now both ask this:
//   candidates: the pages the title rule finds (DUP.targets, handed in as `targets`) and the page being improved (`improving`); a page that
//               is gone, a copy, the home page, or a page another search owns (SP.mayRefresh: other_search / other_market) is not one;
//   order:      Google's evidence FOR THIS SEARCH (review H2): the impressions, then the clicks, then the best position of the page's own
//               Search Console queries that are this search; on a tie the page being improved wins (review H1), then the ladder's planned
//               page; the title words only break what is left, then the address.
// -> { keep, keep_why, candidates: [{ url, title, impressions, clicks, position, planned, plain, weighted, improving }], above: [pages
//      strictly stronger than `improving` for this search: the only ones that may hold it], below: [the rest: advice, never a hold],
//      other_search: [{ url, search }], improving_candidate (false: the page improved is home / gone / a copy / another search's page, and
//      the caller keeps its old rule: review M1) }. Pure; no DUP inside (the caller runs it).
// o: { keyword, improving, targets (DUP.targets(...).targets), self ([urls], the ladder's own page), pages, logs, ladders, settings, market,
//      serps, index, metrics, source, domain }
SP.searchHolder = (o) => {
  const x = o || {}; const S = (v) => String(v == null ? '' : v).trim();
  const arr = (v) => (Array.isArray(v) ? v : []).filter(r => r && typeof r === 'object');
  const key = (u) => LRU.urlKey(u); const kw = S(x.keyword); const mk = S(x.market);
  const isHome = (u) => /^(?:\/[a-z]{2}(?:-[a-z]{2})?)?$/.test(LRU.pathOf(u));
  const pages = SP.sitePages(arr(x.pages), arr(x.logs), arr(x.ladders), { domain: x.domain });
  const ctx = { pages, logs: arr(x.logs), ladders: arr(x.ladders) };
  const own = { ladders: arr(x.ladders), logs: arr(x.logs), settings: arr(x.settings), market: mk, serps: x.serps, source: S(x.source) };
  const planned = new Set(); for (const r of arr(x.ladders)) { if (S(r.target_url)) planned.add(key(r.target_url)); if (S(r.improves_url)) planned.add(key(r.improves_url)); }
  for (const u of (Array.isArray(x.self) ? x.self : [])) if (S(u)) planned.add(key(u));
  // REVIEW H2 (2026-11-28): Google's evidence FOR THIS SEARCH, never the page's total: the Search Console queries of the page that are this
  // search (LRU.sameSearch, the market's own country words ignored) or carry every word of it of 3 letters or more (a plural counts)
  const toks = (t) => S(t).toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, ' ').split(' ').filter(w => w.length > 2);
  const mWords = new Set(((LRU.CFG.market_words || {})[S(mk).length === 2 ? S(mk).toUpperCase() : ''] || []).flatMap(w => toks(w)));
  const kwT = toks(kw).filter(w => !mWords.has(w));
  const hasW = (set, w) => set.has(w) || set.has(w + 's') || (w.endsWith('s') && set.has(w.slice(0, -1)));
  // re-review N1: the word cover needs two words or more left after the country words; with one word left ("crm" of "crm uae") only the
  // search itself counts (a query that is that word, the country words aside), never every query that contains it ("what is crm software")
  const isThis = (q) => { const t = S(q); if (!t) return false; if (LRU.sameSearch(t, kw, mk)) return true; const qt = toks(t).filter(w => !mWords.has(w));
    if (kwT.length >= 2) { const qs = new Set(qt); return kwT.every(w => hasW(qs, w)); }
    return kwT.length === 1 && qt.length === 1 && hasW(new Set(qt), kwT[0]); };
  const qOf = (p) => { if (Array.isArray(p.queries)) return p.queries; try { const a = JSON.parse(S(p.queries_json) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const stats = new Map();
  for (const p of arr(x.pages)) { const k = key(p.url); if (!k) continue; let imp = 0, clicks = 0, pos = 0;
    for (const q of qOf(p)) { if (!q || !isThis(q.query || q.keyword)) continue; imp += Number(q.impressions) || 0; clicks += Number(q.clicks) || 0; const ps = Number(q.position) || 0; if (ps > 0 && (!pos || ps < pos)) pos = ps; }
    const was = stats.get(k); if (!was || imp > was.imp || (imp === was.imp && clicks > was.clicks)) stats.set(k, { imp, clicks, pos }); }
  const st = (u) => stats.get(key(u)) || { imp: 0, clicks: 0, pos: 0 };
  const out = { keep: '', keep_why: '', candidates: [], above: [], below: [], other_search: [], improving_candidate: false };
  const seen = new Set(); const imK = key(x.improving);
  const add = (url, title, plain, weighted) => { const k = key(url); if (!k || seen.has(k)) return; seen.add(k);
    if (isHome(url) || SP.liveOf(url, ctx).live === false || SP.copyOf(url, pages)) return;
    // a page another search owns is not a page of this search, the page this run was sent to included (the plan then refuses it anyway: techand log 71)
    { const mr = SP.mayRefresh(url, kw, { ...own, market: mk }); if (!mr.ok && ['other_search', 'other_market'].includes(mr.how)) { out.other_search.push({ url: S(url), search: mr.owner ? S(mr.owner.search) : '' }); return; } }
    const g = st(url);
    out.candidates.push({ url: S(url), title: S(title), impressions: g.imp, clicks: g.clicks, position: g.pos, planned: planned.has(k), plain: Number(plain) || 0, weighted: Number(weighted) || 0, improving: k === imK }); };
  // REVIEW H1: the title rule's own entry for the page being improved is kept (targets first), the page alone only when the rule did not list it
  for (const t of arr(x.targets)) add(t.url, t.title, t.keyword_words_shared_pct, t.weighted_pct);
  if (S(x.improving)) add(x.improving, '', 0, 0);
  // order: impressions for this search, clicks for it, its best position (only when both have one); on a tie the page being improved wins
  // (REVIEW H1), then the ladder's planned page, then the title words, then the address
  const posK = (a, b) => (a.position > 0 && b.position > 0 ? a.position - b.position : 0);
  const order = (a, b) => (b.impressions - a.impressions) || (b.clicks - a.clicks) || posK(a, b) || ((b.improving ? 1 : 0) - (a.improving ? 1 : 0)) || ((b.planned ? 1 : 0) - (a.planned ? 1 : 0)) || (b.plain - a.plain) || (b.weighted - a.weighted) || (key(a.url) < key(b.url) ? -1 : key(a.url) > key(b.url) ? 1 : 0);
  out.candidates.sort(order);
  const k0 = out.candidates[0]; if (!k0) return out;
  out.keep = k0.url;
  const path = (u) => LRU.pathOf(u) || '/';
  const second = out.candidates[1];
  out.keep_why = !second ? '' : k0.impressions !== second.impressions ? 'Google shows it for this search: ' + k0.impressions + ' impressions in 28 days, ' + second.impressions + ' for ' + path(second.url)
    : k0.clicks !== second.clicks ? 'it gets the clicks for this search: ' + k0.clicks + ', ' + second.clicks + ' for ' + path(second.url)
    : posK(k0, second) ? 'it ranks higher for this search: position ' + Math.round(k0.position) + ', ' + Math.round(second.position) + ' for ' + path(second.url)
    : k0.improving ? 'it is the page this run improves, and no other page of yours does better for this search'
    : k0.planned !== second.planned ? 'it is the page your keyword ladder plans for this search' : 'its title and address carry the search';
  const at = out.candidates.findIndex(c => c.improving);
  out.improving_candidate = at >= 0;
  if (at >= 0) { out.above = out.candidates.slice(0, at); out.below = out.candidates.slice(at + 1); }
  return out;
};
// ---- DUP: "the site already has a page aimed at this search", one rule (page-quality W0-D, 2026-10-29; PLAN §2.1, RE M7, R4 G4) ----
// Inlined by build_v4.py into *Parse Verdict* (before the brief: a hit asks the client first) and *Originality Check* (after the copy:
// the safety net it always was; the Page Finalize and the Publish Check copy that node's code). Before this the rule lived only in the
// late check, so run 3299 paid for a brief, a copy and three editor rounds before it learned the site already had a page for the search.
// The rule: the keyword's words (3+ characters) against each inventory page's title, H1 and address. A page carrying 75% or more of them
// is a duplicate target. Since W0-D the share must ALSO hold WEIGHTED by how rare each word is on this site (a word every page carries, "dynamics"
// or "365" on a Dynamics partner's site, says less than one only a page or two carry, "system" or "erp"), so a guide asking "is
// microsoft dynamics 365 an erp system" is not the duplicate of a Business Central service page that shares the site's own product words
// (owner priority 2026-10-29: the ranking guide of exec 949 must never be held or flagged by this rule), while "microsoft dynamics erp"
// and "dynamics 365 erp system" are recognised as the guide's own searches. With every word equally rare (a small site) it is the old
// unweighted share. No URL constructor (n8n sandbox), no defineProperty.
//   targets(keyword, pages, opts) -> { targets, partial, self, keyword_words, basis }
//     opts.skip   URLs never compared (the pages this run read and compares by text, the page being improved)
//     opts.self   URLs of this run's own page (the ladder's planned address); with opts.self_aware a page at one of them is this run's own
//                 page: listed in `self`, never a duplicate of itself
//     opts.slug_self  (before the brief only) a page whose last address segment is the keyword's own slug is the keyword's own page too:
//                 the run improves it (the verdict's existing page) rather than duplicating it. Not in the late check: there, an unread
//                 page at the keyword's own address IS the clearest duplicate (harness CTF5)
//     opts.ladder a page of a keyword ladder: a page that carries only PART of the keyword's weight is the ladder's planned neighbour
//                 (the rung links up to it), listed in `partial` as advice; only a page carrying all of it is a duplicate target
//     opts.max    targets kept (3)
//     opts.market the run's market (ISO-2 or the country name, e.g. "United Arab Emirates"): a page whose title / heading / address names only
//                 places OUTSIDE that market, for a keyword that names none, is aimed at another market's search: listed in `other_market`, never
//                 a duplicate target (client report 2026-11-10: "ai automation services" for the UAE was held as the duplicate of devaicon's
//                 "AI Automation Services in Pakistan" page; "ai" has 2 letters, so the rule compared only "automation services")
const DUP = (() => {
  const S = (v) => String(v == null ? '' : v);
  // the fit gate's gazetteer (FIT_PLACES_SRC in _fit_gate.js), put here by the build (kit_src.py) so the two never drift; [] = no market check
  const PLACES_SRC = [
  ['AE', 'uae|united arab emirates|emirates|emirati|dubai|abu dhabi|sharjah|ajman|fujairah|ras al khaimah|umm al quwain|al ain'],
  ['SA', 'saudi|saudi arabia|ksa|riyadh|jeddah|dammam|khobar|al khobar|mecca|makkah|medina|madinah'],
  ['PK', 'pakistan|pakistani|lahore|karachi|islamabad|rawalpindi|faisalabad|multan|peshawar|quetta|sialkot|gujranwala'],
  ['IN', 'india|indian|delhi|new delhi|mumbai|bangalore|bengaluru|chennai|pune|kolkata|ahmedabad|noida|gurgaon|gurugram'],
  ['IN PK', 'hyderabad'],
  ['GB', 'uk|united kingdom|britain|great britain|british|england|scotland|wales|london|manchester|birmingham|leeds|glasgow|edinburgh'],
  ['US', 'usa|united states|united states of america|new york|nyc|california|texas|florida|chicago|los angeles|san francisco|houston|seattle|boston'],
  ['CA', 'canada|canadian|ottawa|toronto|montreal|vancouver|calgary'],
  ['AU', 'australia|australian|canberra|sydney|melbourne|brisbane'],
  ['NZ', 'new zealand|wellington|auckland|christchurch'],
  ['IE', 'ireland|irish|dublin|galway|limerick'],
  ['SG', 'singapore|singaporean'],
  ['ZA', 'south africa|south african|pretoria|johannesburg|cape town|durban'],
  ['DE', 'germany|deutschland|berlin|hamburg|munich|cologne|frankfurt'],
  ['FR', 'france|paris|marseille|lyon'],
  ['ES', 'spain|madrid|barcelona|valencia|seville'],
  ['IT', 'italy|rome|milan|naples|turin'],
  ['NL', 'netherlands|holland|amsterdam|rotterdam|the hague|utrecht'],
  ['BR', 'brazil|brazilian|brasilia|sao paulo|rio de janeiro'],
  ['MX', 'mexico|mexican|mexico city|guadalajara|monterrey'],
  // markets the product cannot measure (not in the COUNTRIES table): a keyword about them is flagged, and their rankings cannot be tracked
  ['QA', 'qatar|qatari|doha'], ['OM', 'oman|omani|muscat'], ['BH', 'bahrain|bahraini|manama'], ['KW', 'kuwait|kuwaiti'],
  ['EG', 'egypt|egyptian|cairo|alexandria'], ['JO', 'jordan|amman'], ['LB', 'lebanon|beirut'], ['TR', 'turkiye|istanbul|ankara'],
  ['CN', 'china|beijing|shanghai|shenzhen'], ['JP', 'japan|tokyo|osaka'], ['MY', 'malaysia|kuala lumpur'], ['ID', 'indonesia|jakarta'],
  ['PH', 'philippines|manila'], ['NG', 'nigeria|lagos|abuja'], ['KE', 'kenya|nairobi'], ['BD', 'bangladesh|dhaka'], ['LK', 'sri lanka|colombo'],
  ['NP', 'nepal|kathmandu'], ['AF', 'afghanistan|kabul'],
  // regions: the set of their countries ("gcc" is fine for a UAE website, not for a Pakistan one)
  ['AE SA QA OM BH KW', 'gcc|gcc countries|gulf|gulf countries|gulf region|arabian gulf|persian gulf|khaleej'],
  ['AE SA QA OM BH KW EG JO LB', 'middle east|mena|arab world|arab countries'],
  ['DE FR ES IT NL IE GB', 'europe|european|eu|european union'],
  ['US CA', 'north america'], ['BR MX', 'latin america|latam'], ['IN PK BD LK NP', 'south asia']];
  const PL = PLACES_SRC.flatMap(([iso, ws]) => S(ws).split('|').map(w => ({ w, iso: S(iso).split(' ') }))).sort((a, b) => b.w.split(' ').length - a.w.split(' ').length || b.w.length - a.w.length);
  const placeText = (t) => ' ' + S(t).toLowerCase().replace(/\./g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const placesIn = (t) => { let x = placeText(t); const out = [];
    for (const p of PL) { const k = ' ' + p.w + ' '; let i = x.indexOf(k); while (i >= 0) { out.push({ word: p.w, iso: p.iso }); x = x.slice(0, i) + ' | ' + x.slice(i + k.length - 1); i = x.indexOf(k); } }
    return out; };
  const marketOf = (m) => { const s0 = S(m).trim(); if (/^[A-Za-z]{2}$/.test(s0)) return s0.toUpperCase(); const ps = placesIn(s0); return ps.length && ps.every(p => p.iso.length === 1 && p.iso[0] === ps[0].iso[0]) ? ps[0].iso[0] : ''; };
  // the place words that put a page in ANOTHER market than `market` (null: same market, no place named, or the keyword itself names elsewhere)
  const otherMarket = (keyword, page, market) => { const m = marketOf(market); if (!m || !PL.length) return null;
    if (placesIn(keyword).some(p => !p.iso.includes(m))) return null;
    const pp = placesIn(S(page && page.title) + ' ' + S(page && page.h1) + ' ' + S(page && page.url).replace(/^https?:\/\/[^\/]+/i, '').replace(/[-_\/]+/g, ' '));
    if (!pp.length || pp.some(p => p.iso.includes(m))) return null;
    return [...new Set(pp.map(p => p.word))]; };
  const SHARE = 75, MAX = 3, FRESH_DAYS = 14;
  const fresh = (at) => { const t = Date.parse(S(at)); return Number.isFinite(t) && (Date.now() - t) / 864e5 <= FRESH_DAYS; };
  // the tokenizer of SHG (_shingle.js), character for character, so the late check finds what it always found
  const norm = (t) => S(t)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/https?:\/\/\S+|www\.\S+/g, ' ')
    .replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')
    .toLowerCase().replace(/[^a-z0-9'\s]+/g, ' ').replace(/\s+/g, ' ').trim();
  const words = (t) => { const s = norm(t); return s ? s.split(' ') : []; };
  const toks = (t) => new Set(words(t).filter(w => w.length > 2));
  const keyOf = (u) => S(u).toLowerCase().replace(/[#?].*$/, '').replace(/\/+$/, '');
  const pathKey = (u) => keyOf(u).replace(/^https?:\/\/[^\/]+/, '');
  const slugOf = (u) => { const p = pathKey(u).split('/').filter(Boolean); return p.length ? p[p.length - 1].replace(/\.[a-z]{2,5}$/, '') : ''; };
  const slugify = (k) => S(k).toLowerCase().replace(/[‘’ʼ']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  // the page's words: title + H1 + address (the address with its separators as spaces, exactly as the late check always read it)
  const pageToks = (p) => toks(S(p && p.title) + ' ' + S(p && p.h1) + ' ' + S(p && p.url).replace(/[-_/]+/g, ' '));
  const targets = (keyword, pages, opts) => {
    const o = opts || {};
    const kw = toks(keyword);
    const out = { targets: [], partial: [], self: [], other_market: [], not_live: [], keyword_words: kw.size, basis: '' };
    if (!kw.size) { out.basis = 'the keyword has no word of 3 letters or more to compare'; return out; }
    const list = (Array.isArray(pages) ? pages : []).filter(p => p && S(p.url));
    const sets = list.map(pageToks);
    // how many of the site's pages carry each keyword word: the rarer, the more it says about a page
    const N = sets.length;
    const w = {};
    for (const t of kw) { let df = 0; for (const s of sets) if (s.has(t)) df++; w[t] = Math.log((N + 1) / (df + 1)) + 1; }
    const total = [...kw].reduce((a, t) => a + w[t], 0);
    const skip = new Set([...(o.skip || [])].map(keyOf).filter(Boolean));
    const selfP = new Set([...(o.self || [])].map(pathKey).filter(Boolean));
    const kslug = slugify(keyword);
    const max = Number(o.max) > 0 ? Number(o.max) : MAX;
    for (let i = 0; i < list.length; i++) {
      const p = list[i]; const k = keyOf(p.url);
      if (!k || skip.has(k)) continue;
      // production review 2026-11-12 (S3-05, section 189): an address that redirects (3xx) or is gone (404 / 410), as the page inventory read
      // it in the last FRESH_DAYS, is not a page of the site: never "the page for the same search" (/dynamics-365-business-central-uae had
      // answered 308 for days). An older reading is not trusted either way (a stored 404 from weeks ago answered 200 again: F-03)
      const st = Number(p.http_status) || 0;
      if (((st >= 300 && st < 400) || st === 404 || st === 410) && fresh(p.status_at)) { out.not_live.push({ url: S(p.url), http_status: st }); continue; }
      const set = sets[i]; if (!set.size) continue;
      let hit = 0, hw = 0;
      for (const t of kw) if (set.has(t)) { hit++; hw += w[t]; }
      const plain = Math.round((hit / kw.size) * 100);
      const share = Math.round((hw / total) * 100);
      // both measures must reach the bar: the weighting only ever REMOVES a match the plain share made (a page that shares only the site's
      // common words), it never adds one the late check did not make before
      if (plain < SHARE || share < SHARE) continue;
      const row = { url: S(p.url), title: S(p.title), keyword_words_shared_pct: plain, weighted_pct: share };
      const om = o.market ? otherMarket(keyword, p, o.market) : null;
      if (om) { out.other_market.push({ ...row, places: om }); continue; }
      if (o.self_aware && ((selfP.size && selfP.has(pathKey(p.url))) || (o.slug_self && kslug && slugOf(p.url) === kslug))) { out.self.push(row); continue; }
      if (o.ladder && hit < kw.size) { out.partial.push(row); continue; }
      out.targets.push(row);
      if (out.targets.length >= max) break;
    }
    out.basis = 'the keyword\'s ' + kw.size + ' word(s) of 3+ letters against the title, main heading and address of ' + N + ' page(s) of the site, '
      + 'a page carrying ' + SHARE + '% or more of those words, and of their weight when each word counts by how few of the site\'s pages carry it, is aimed at the same search';
    return out;
  };
  return { targets, words, slugify, slugOf, otherMarket, marketOf, placesIn, SHARE, MAX };
})();
// CR23: the page this draft improves, one rule with publish detection (SP.improvesOf: the content log, else the ladder row's own knowledge)
const improvesUrl = SP.improvesOf(log, ladder);
const h1Words = (body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [null, ''])[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const verifyText = mainHtml.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<(h[1-6]|p|li|td|th|div|section|br|dt|dd)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ');
const confirmMismatch = d.confirm_mismatch === true || String(d.confirm_mismatch) === 'true';
// production 2026-11-10: how the page this draft updates answers now, read without following redirects (a permanent redirect to this address is
// the move done right). Not read (no planned update, the step did not run, or another address was read) is null: the rule is then as before.
const oldAddr = (() => { const want = String(improvesUrl || '').trim(); if (!want) return null; let o0 = null;
  try { o0 = ($('Fetch Updated Address').first() || {}).json || null; } catch (e) { o0 = null; }
  if (!o0 || o0.error) return null; const st = Number(o0.statusCode != null ? o0.statusCode : o0.status) || 0; if (!st) return null;
  const H = o0.headers || {}; const loc = String(H.location || H.Location || '').trim(); return { status: st, location: loc }; })();
const V = live ? verifyPublished({ keyword, url, title, h1: h1Words, text: verifyText, draft: { title: String(d.draft_title || '').slice(0, 300), h1: String(d.draft_h1 || '').slice(0, 300) }, log, ladder, logs, ladders, domain, confirm: confirmMismatch, now, redirect: oldAddr, market: String((ladder || {}).country || d.country || '') })
  : { verified: false, verify: 'not_live', accepted: false, confirmed: false, confirmable: false, message: '', missing: [], note: '', evidence: null, publish_note: '' };
// INVARIANTS rule 4: the proof is HTTP 200 from this very URL in this run AND the page shown to be the draft (or the owner's confirmation
// after the warning, stored with its reason). Without it nothing here says the page exists.
const recorded_live = live && V.accepted === true;
// LADDER PACKAGE (2026-11-09, rule 1): the addresses other searches of this website already hold, so a rung is never moved onto one of them
const ownersPC = [...onSite.filter(l => l.target_url && String(l.status || '') !== 'merged' && (String(l.status || '') === 'published' || l.page_exists === true || l.page_exists === 'true')).map(l => ({ url: l.target_url, keyword: l.keyword, supporting: l.supporting, ladder_id: l.ladder_id })),
  ...logs.filter(l => normD(l.domain) === domain && String(l.published_url || '').trim() && !String(l.existing_page_url || '').trim()).map(l => ({ url: l.published_url, keyword: l.keyword, ladder_id: l.ladder_id || '' }))];   // review M2
// ---- CR23 (build section 203, D5): one search, one page at publish time ----
// Production 2026-11-18 (techand.ai, exec 15695): the ladder's main page went live at /crm-service-provider-uae four days after our AI-answer
// guide for the same search went live at /insights/dynamics-365-crm-uae, and the service page both were meant to improve still answered at
// /dynamics-365-crm-uae. Nothing said so: the publish check compared nothing, and the page inventory had neither of our pages for a week.
// Now, for a page recorded live, the duplicate rule of the page run (DUP) runs over the site's pages WITH OURS (SP.sitePages: the inventory
// merged with the pages our content log and ladders hold, titled from what was written or read), plus our own pages written for the same
// search (LRU.sameSearch in the site's market). It is advice, never a refusal (the page is live either way): a check that names the other
// page and the step, and `consolidate` pairs the ladder row keeps (D4) and the app turns into a checked redirect step (D8: a "-2" / "-copy"
// is consolidated into its original). The page this draft improves is left out here (the verify note above says what to do with it).
const pagesStored = rowsOf('Load Pages (Published)').filter(p => p && p.url && (!p.site_id || p.site_id === site_id));
// CR23 integration: a page with no ladder row of its own (an AI-answer or app page) takes the site's market from its ladder rows (the most
// common country), so the market-aware same-search rule (PLAN D2) applies to it too (CR23E2-4: "crm service provider in uae" vs the ladder's
// "crm service provider" on techand.ai)
const siteCountryPC = (() => { const n = {}; for (const l of onSite) { const c = String(l.country || '').trim(); if (c) n[c] = (n[c] || 0) + 1; } return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || ''; })();
const countryPC = String((ladder || {}).country || d.country || (log || {}).country || siteCountryPC || '').trim();
const marketPC = DUP.marketOf(countryPC);
const sitePagesPC = SP.sitePages(pagesStored, logs, ladders, { domain }).map(p => ({ ...p, title: p.title || (p.ours ? p.keyword : '') }));
// CR23 fix round (PLAN ADDENDUM 3, REVIEW_ENGINE H1): which page is kept and which goes into it is NOT decided here any more: the duplicate
// rule (DUP, by title) and our own pages of the same search (by search, in the site's market) only say WHICH pages answer this search; the
// one consolidation (SP.consolidation, inside publishedRows) decides the direction over the whole group, the same answer the engine's page
// run, Index coverage and the app give. A page found here only by its title joins the group through the ladder row's stored step.
const titleHits = (() => {
  if (!recorded_live) return [];
  const skip = [url, improvesUrl].filter(Boolean);
  const D0 = DUP.targets(keyword, sitePagesPC, { skip, self: [url], self_aware: true, ladder: !!ladder, market: marketPC, max: 3 });
  const notLive = new Set((D0.not_live || []).map(x => LRU.urlKey(x.url)));
  return (D0.targets || []).filter(t => !notLive.has(LRU.urlKey(t.url))).map(t => ({ url: t.url, title: t.title, by: 'title' })); })();
const rowsPC = publishedRows({ site_id, domain, keyword, url, log, ladder, request_id: rid, now, live: recorded_live, owners: ownersPC, market: marketPC,
  site: { pages: pagesStored, logs: logs.filter(l => normD(l.domain) === domain), ladders: onSite, market: DUP.marketOf(siteCountryPC || countryPC) },   // the website's market (a ladder row's own country decides its rows)
  improves: improvesUrl, moved_here: !!(V.evidence && V.evidence.old_address && V.evidence.old_address.moved_here), title, h1: h1Words || h1, known: sitePagesPC,
  also: titleHits.map(t => ({ url: t.url, keyword })) });
// the pairs of the one consolidation that concern this page: the page kept for its search (this one, or the stronger page it goes into)
const keptPC = rowsPC.kept || url;
// CR26 fix round (REVIEW_ENGINE L9, owner decision O4): "Keep it as a separate page" (the client confirmed an update live at another address that
// is no copy) is a page of its own beside the one it was meant to update: no redirect between the two is asked (no note, no merge step)
const keptSeparatePC = !!(V.confirmed && V.verify === 'refresh_other_address' && improvesUrl && !(V.evidence && V.evidence.old_address && V.evidence.old_address.moved_here));
const pairOfSeparate = (p) => keptSeparatePC && p.kind !== 'copy' && [LRU.urlKey(p.from), LRU.urlKey(p.to)].includes(LRU.urlKey(improvesUrl)) && [LRU.urlKey(p.from), LRU.urlKey(p.to)].includes(LRU.urlKey(url));
const consPairs = ((rowsPC.consolidation || {}).pairs || []).filter(p => !pairOfSeparate(p) && (LRU.urlKey(p.to) === LRU.urlKey(keptPC) || LRU.urlKey(p.from) === LRU.urlKey(url) || (improvesUrl && LRU.urlKey(p.from) === LRU.urlKey(improvesUrl))));
const sameSearch = consPairs.filter(p => p.kind === 'same_search').map(p => { const other = LRU.urlKey(p.from) === LRU.urlKey(url) ? p.to : p.from;
  const t = titleHits.find(h => LRU.urlKey(h.url) === LRU.urlKey(other)); const sp = sitePagesPC.find(q => LRU.urlKey(q.url) === LRU.urlKey(other)) || {};
  return { url: other, title: (t && t.title) || sp.title || '', by: t ? 'title' : 'keyword', keyword: p.keyword, kind: 'same_search', from: p.from, to: p.to, why: p.why || '' }; });
// D12: a page published at a copy address of another page of the site (a "-2" beside its original) is consolidated INTO the original
const copyOfThis = recorded_live ? (rowsPC.copy_of || (consPairs.find(p => p.kind === 'copy' && LRU.urlKey(p.from) === LRU.urlKey(url)) || {}).to || '') : '';
const consolidatePC = consPairs.map(p => ({ from: p.from, to: p.to, kind: p.kind, ...(p.improved ? { improved: true } : {}), ...(p.why ? { why: p.why } : {}) }))
  .concat(((rowsPC.consolidation || {}).done || []).filter(d0 => improvesUrl && LRU.urlKey(d0.from) === LRU.urlKey(improvesUrl)).map(d0 => ({ from: d0.from, to: d0.to, kind: d0.kind, done: true })));
const duplicate_check = recorded_live
  ? (sitePagesPC.length ? { checked: true, pages: sitePagesPC.length, found: sameSearch.length, basis: 'the keyword against the title, main heading and address of ' + sitePagesPC.length + ' page(s) of your site, our own published pages included, and our pages written for the same search' }
    : { checked: false, pages: 0, found: 0, reason: 'no list of your website\'s pages was available, so other pages aimed at this search were not checked' })
  : { checked: false, pages: 0, found: 0, reason: 'the page was not recorded as published' };
const { log_row, ladder_row, url_conflict } = rowsPC;
const pathP = (u) => String(u || '').replace(/^https?:\/\/[^\/]+/i, '') || '/';
const otherSame = sameSearch.filter(x => !(copyOfThis && LRU.urlKey(x.url) === LRU.urlKey(copyOfThis)));
if (otherSame.length) {
  const first = otherSame[0];
  checksOut.push({ name: 'One page for this search', ok: false, detail: (otherSame.length === 1 ? 'Another page of your site answers this search: ' : otherSame.length + ' other pages of your site answer this search: ')
    + otherSame.map(x => pathP(x.url) + (x.title && x.by === 'title' ? ' ("' + String(x.title).slice(0, 90) + '")' : '')).join(', ') + '. Two pages for one search compete in Google. '
    + 'Keep one: move anything useful from ' + pathP(first.from) + ' into ' + pathP(first.to) + ', then redirect ' + pathP(first.from) + ' to ' + pathP(first.to) + ' with a permanent (301) redirect'
    + (first.why ? ' (' + first.why + ')' : '') + '.' });
}
// D12 (production 2026-11-23, devaicon.com publish check 17668): an address that is a copy of another page of the site never becomes the
// ladder's page; the row keeps its own address and the step is said
// CR26 U1 (INV_B #6): the step is the one consolidation's own words (SP.consolidateText): the copy's text goes on the original only when it
// was written for the original's own search; else the copy is only redirected and the original keeps its own title and heading
const copyPairPC = copyOfThis ? (consPairs.find(p => p.kind === 'copy' && LRU.urlKey(p.from) === LRU.urlKey(url)) || null) : null;
if (copyOfThis) checksOut.push({ name: 'Published at its own address', ok: false, detail: (copyPairPC && copyPairPC.other_text ? SP.consolidateText([copyPairPC])[0] + '.'
  : pathP(url) + ' is a copy address of ' + pathP(copyOfThis) + '. Put this text on ' + pathP(copyOfThis) + ' and redirect ' + pathP(url) + ' to it with a permanent (301) redirect, so your site has one page for this search.')
  + (ladder ? ' The ladder keeps following ' + pathP((ladder || {}).target_url) + '.' : '') });
// CR26 U1 (PLAN O4, INV_B #3): an update the client confirmed at ANOTHER address gets ONE direction, the one SP.consolidation decides for the
// pair (the page the draft updates and the address it went live at), never a hard-coded "old to new" beside an opposite check
if (keptSeparatePC) {
  const owV = SP.ownerOf(improvesUrl, { ladders: onSite, logs: logs.filter(l => normD(l.domain) === domain), market: countryPC });
  V.note = 'The page this draft was meant to update, ' + improvesUrl + ', stays as it is' + (owV && owV.search ? ': it is your page for "' + owV.search + '"' : '') + '. You chose to keep ' + url + ' as a separate page for "' + keyword + '", so no redirect between the two is asked.';
  // the content log records a page of its own (no update of the other page: its text did not change, nothing settles or merges it); the choice
  // and the page it stands beside are kept in the publish note
  // CR26 final round (REVIEW_VERIFY N3): the choice is a field every reader can use (SP.consolidation never pairs the two again, engine and app)
  if (log_row && typeof log_row === 'object') { log_row.existing_page_url = ''; log_row.kept_separate_from = improvesUrl; V.publish_note = 'Kept as a separate page beside ' + improvesUrl + ' (your choice, ' + String(now || '').slice(0, 10) + ')'; }
  // the ladder row follows its live page but records no move off the other page (no moved_from, no step between the two)
  if (ladder_row && typeof ladder_row === 'object') { const same2 = (c) => [LRU.urlKey(c.from), LRU.urlKey(c.to)].includes(LRU.urlKey(improvesUrl)) && [LRU.urlKey(c.from), LRU.urlKey(c.to)].includes(LRU.urlKey(url));
    if (LRU.urlKey(ladder_row.moved_from) === LRU.urlKey(improvesUrl)) { const prior = String((ladder || {}).moved_from || ''); ladder_row.moved_from = LRU.urlKey(prior) === LRU.urlKey(improvesUrl) ? '' : prior; }
    try { const cj = JSON.parse(String(ladder_row.consolidate_json || '[]')); if (Array.isArray(cj)) ladder_row.consolidate_json = JSON.stringify(cj.filter(c => !(c && c.kind !== 'copy' && same2(c)))); } catch (e) { /* kept as it was */ } }
}
// D9: the page no longer targets the search it was the page for
if (V.owner_lost) checksOut.push({ name: 'Still the page for "' + V.owner_lost.keywords[0] + '"', ok: false, detail: V.owner_lost.text });
// ---- CR23 (D5): the page inventory has our page the minute it is recorded live (seo_pages, upsert by site_id + url, exactly the table's
// columns). A stored row of the same address (any host form) is updated in place, its Search Console measurement kept; the weekly
// Site Tracker keeps stored rows, so the row stands until its next read. ----
const PAGE_COLS = ["site_id", "url", "title", "h1", "source", "lastmod", "queries_json", "updated_at", "clicks", "impressions", "position", "prev_clicks", "yoy_clicks", "decay_state", "decay_pct", "decay_lost", "decay_kind", "decay_basis", "measured_at", "http_status", "status_at"];
const storedPage = pagesStored.find(p => LRU.urlKey(p.url) === LRU.urlKey(url)) || null;
const page_row = (recorded_live && PAGE_COLS.length) ? (() => {
  const num = (v) => Number(v) || 0; const sv = (v) => String(v == null ? '' : v);
  const base = {}; for (const c of PAGE_COLS) base[c] = ['clicks', 'impressions', 'position', 'prev_clicks', 'yoy_clicks', 'decay_pct', 'decay_lost', 'http_status'].includes(c) ? num((storedPage || {})[c]) : sv((storedPage || {})[c]);
  return { ...base, site_id, url: storedPage ? sv(storedPage.url) : url, title: sv(title).slice(0, 300) || base.title, h1: sv(h1Words || h1).slice(0, 300) || base.h1,
    source: base.source || 'ours', queries_json: base.queries_json || '[]', updated_at: now, http_status: 200, status_at: now };
})() : null;
if (url_conflict) checksOut.push({ name: 'One search, one page', ok: false, detail: url_conflict.text + '. Publish this page at its own address, or keep it as a section of that page.' });
if (recorded_live && (V.publish_note || (log && log.publish_note))) log_row.publish_note = V.publish_note;   // the reason a page was marked without a match, cleared by a verified report
const checksFinal = checksOut; const passed = checksFinal.filter(c => c.ok === true).length; const failed = checksFinal.filter(c => c.ok === false);
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const path = (u) => String(u || '').replace(/^https?:\/\/[^\/]+/, '') || '/';
// build section 194 (client report 2026-11-17, devaicon.com F10): the client typed /services/ai-automation-services-Pakistan; the server treats
// capital letters as different and answered 404 while /services/ai-automation-services-pakistan is live. When the address that failed has a
// twin among the site's known pages that differs only in capital letters, say so and give the live address; else, an address with capital
// letters that answers 404 gets the plain hint to check them.
const caseHint = (() => {
  if (live || status !== 404 || !url) return '';
  const known = [...logs.map(l => l.published_url), ...ladders.map(l => l.target_url), ...qh.map(q => q.page)].map(u => String(u || '').trim()).filter(u => /^https?:\/\//i.test(u) && normD(u) === domain);
  const exact = (u) => String(u || '').replace(/^https?:\/\/[^\/]+/i, '').replace(/[?#].*$/, '').replace(/\/$/, '');
  const mine = exact(url);
  const twin = known.find(u => exact(u).toLowerCase() === mine.toLowerCase() && exact(u) !== mine);
  if (twin) return ' The address ' + (mine || '/') + ' does not exist: your server treats capital letters as different. Your live page is ' + (exact(twin) || '/') + ', so report that address.';
  return /[A-Z]/.test(mine) ? ' Check the capital letters in ' + mine + ': your server treats them as different, so the same address in lower case may be the live one.' : '';
})();
const summary = (live && !recorded_live) ? ('Not marked published. ' + V.message) : live ? ((V.confirmed ? 'Marked published as you confirmed (the page did not match the draft). ' : 'Recorded. ') + passed + ' of ' + checksFinal.length + ' checks passed' + (failed.length ? '. Fix: ' + failed.map(c => c.name.toLowerCase()).join('; ') : '') + '.' + (V.note ? ' ' + V.note : '')) : ('Recorded, but the page could not be fetched (' + (fetchErr || 'HTTP ' + status) + ').' + (caseHint || ' Make sure it is public; the Site Tracker checks it again in this website\'s next weekly report.'));
const mark = (c) => c.ok === true ? 'OK' : c.ok === false ? 'FIX' : '--';
const plain = summary + '\n\n' + checksFinal.map(c => '[' + mark(c) + '] ' + c.name + ': ' + c.detail).join('\n') + (live && !recorded_live ? '' : (link_from.length ? '\n\nAdd a link to the new page from: ' + link_from.map(l => path(l.page)).join(', ') : '') + '\n\nNext: the Site Tracker\'s next weekly report says whether Google indexed the page, with its first impressions and positions' + (ladder ? '; the Rank Tracker follows its ladder position' : '') + '.');
const html = '<p><b>' + esc(keyword) + '</b> → <a href="' + esc(url) + '">' + esc(url) + '</a></p><p>' + esc(summary) + '</p><ul>' + checksFinal.map(c => '<li>' + (c.ok === true ? '✅' : c.ok === false ? '❌' : '⏸') + ' ' + esc(c.name) + ' — ' + esc(c.detail) + '</li>').join('') + '</ul>' +
  (link_from.length && !(live && !recorded_live) ? '<p><b>Add a link to the new page from:</b> ' + link_from.map(l => '<a href="' + esc(l.page) + '">' + esc(path(l.page)) + '</a>' + (l.ladder ? ' (ladder page)' : l.related ? ' (related)' : ' (high traffic)')).join(', ') + '</p>' : '') +
  (live && !recorded_live ? '' : '<p>Next: the Site Tracker\'s next weekly report says whether Google indexed the page, with its first impressions and positions' + (ladder ? '; the Rank Tracker follows its ladder position' : '') + '.</p>');
return [{ json: { ...d, keyword, published_url: url, live, recorded_live, improves_url: improvesUrl, same_search: sameSearch, consolidate: consolidatePC, copy_of: copyOfThis, owner_lost: V.owner_lost || null, duplicate_check, page_row, verified: V.verified, verify: V.verify, verify_message: V.message, verify_missing: V.missing, verify_note: V.note, verify_evidence: V.evidence, confirmable: V.confirmable, confirmed: V.confirmed, http_status: status, fetch_error: fetchErr, checks: checksFinal, images, page_signals, passed, failed: failed.map(c => c.name), link_from, log_row, ladder_row, ladder_found: !!ladder, log_found: !!log,
  page_title: title, page_h1: h1, page_meta_description: metaDesc, canonical, jsonld_blocks: jsonld, words, summary, plain, html, subject: (live && !recorded_live ? '[Not marked published] ' + keyword + ' on ' + domain + ': check the address' : '[Published] ' + keyword + ' on ' + domain + ' — ' + (live ? passed + '/' + checksFinal.length + ' checks passed' : 'page not reachable yet')), status: 'completed', stage: 'published' } }];
