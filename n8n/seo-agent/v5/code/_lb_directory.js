// ---- LBD: Link Builder-only rules (round 2 of the backlinks upgrade, 2026-12-11, package R2-E1) ----
// Inlined into LB Assemble only (marker LB_DIR in a block comment, build_monitors.py), after LK and OK. Never in the main workflow (contract 5).
//  1. junk keys (review R-15): a spam / scraper label in our own link data refuses the prospects of the SITE it belongs to. On a shared-hosting
//     platform (x.wordpress.com, x.blogspot.com, x.substack.com: LK.refKey keeps the whole host) that site is the exact host. A single-owner
//     domain is refused whole (R2-3), except a scraper copy on a subdomain of a domain our own data also shows as a real linking site
//     (feeds.publisher.com next to a clean publisher.com row); an automatic report host (websiteoutlook, whois ...) is always refused whole.
//  2. directory evidence (contract 7): the shared competitor test reads "sells software development" on a directory that LISTS software
//     companies. A page with many company profiles on its own domain and a route for companies to get listed is a directory, whatever the
//     competitor test said; the to-do routing in LB Assemble decides what to do with it (never for a declared, AI-named or ranking rival).
//  3. unproven asset ideas (contract 6): when the competitors' pages prove no kind of linkable page, up to 2 ideas from a fixed catalogue
//     matched to what the business sells, marked proven:false, with no examples and a basis that says so. Nothing is ever written.
const LBD = (() => {
  const low = (x) => String(x || '').toLowerCase().trim().replace(/^www\./, '').replace(/\.$/, '');
  // ---- 1. junk keys ----
  const platformHost = (h) => { const x = low(h); return !!x && LK.refKey(x) !== LK.regDomain(x); };
  // rows: the site's backlink ledger rows; isJunk(row) -> true for a spam / scraper / report label. Returns { hosts, regs }.
  function junkKeys(rows, isJunk) {
    const hosts = new Set(), regs = new Set();
    // R2-3: single-owner domains our own data shows as real linking sites (a clean row, not spam / scraper / report)
    const realRegs = new Set((rows || []).filter(l => l && !isJunk(l)).map(l => LK.regDomain(low(LK.hostOf(l.from_url)) || low(l.ref_domain))).filter(Boolean));
    for (const l of rows || []) {
      if (!l || !isJunk(l)) continue;
      const ref = low(l.ref_domain); const host = low(LK.hostOf(l.from_url)) || ref; if (!host) continue;
      const kind = String(l.link_type || '').toLowerCase();
      // a row whose source page sits on another site than its ref_domain (index data that disagrees with itself): the labelled ref_domain counts too
      if (ref && LK.regDomain(ref) !== LK.regDomain(host)) { if (platformHost(ref)) hosts.add(LK.refKey(ref)); else if (LK.regDomain(ref)) regs.add(LK.regDomain(ref)); }
      if (platformHost(host) || platformHost(ref)) { hosts.add(LK.refKey(platformHost(host) ? host : ref)); continue; }   // the blog on the platform, never the platform
      const reg = LK.regDomain(host);
      if (kind !== 'spam' && host !== reg && realRegs.has(reg) && !LK.isAutoReport(host, l)) { hosts.add(host); continue; }   // a scraper copy on a real publisher's subdomain: that subdomain only
      if (reg) regs.add(reg);
    }
    return { hosts, regs };
  }
  // true when the prospect domain belongs to a junk site: its exact host, or its registrable domain unless it lives on a platform
  const junkHit = (keys, d) => { const x = low(d); if (!x || !keys) return false; if (keys.hosts.has(x) || keys.hosts.has(LK.refKey(x))) return true;
    return !platformHost(x) && keys.regs.has(LK.regDomain(x)); };
  // ---- 2. directory evidence ----
  // R2-1: only segments that hold OTHER companies' pages ("company", "members", "category", "reviews" are an agency's own menu and blog), and never
  // a slug that is a page of the site itself (about, careers, team ...) or carries its own name
  const PROFILE_SEG = /^(firms?|profiles?|company-profiles?|agency-profiles?|vendors?|providers?|suppliers?)$/;   // one company's page
  const CATEGORY_SEG = /^(agencies|local-agencies|listings?|directory|directories|rankings?)$/;   // a list of companies (by service, city, industry)
  const OWN_PAGE = /^(about|about-us|careers?|jobs|team|our-team|people|leadership|management|contact|contact-us|news|press|media|events|partners?|blog|privacy|privacy-policy|terms|cookies?|login|log-in|signin|sign-in|signup|sign-up|register|faq|faqs|help|support|pricing|plans|services?|solutions?|products?|portfolio|work|case-studies|clients|testimonials|history|mission|values|locations?|offices?|overview|home|index|sitemap|search)$/;
  const ROUTE_HREF = /(get-?listed|list-?your-?(company|business|agency|firm)|add-?(your-?)?(company|business|agency|firm|listing)|submit-?(your-?)?(company|business|agency|firm|listing)|claim-?(your-?)?(profile|listing|business)|register-?(your-?)?company|#listing\b)/i;
  const ROUTE_TEXT = /^(get listed|list your (company|business|agency|firm)|add your (company|business|agency|firm)|submit your (company|business|agency|firm|listing)|claim (your )?(profile|listing|business)|register (your )?company)\b/i;
  const LIST_WORDS = /\b(get listed|list your (?:company|business|agency|firm)|add your (?:company|business|agency|firm)|submit your (?:company|business|agency|firm)|claim your (?:profile|listing)|view profile|visit profile|verified (?:firms|companies|reviews)|client reviews|write a review|compare (?:the )?(?:top )?(?:companies|firms|agencies))\b/gi;
  // R2-2: "free" counts only when it is about listing a company ("create a free account to save your shortlist" is the buyer's account)
  const FREE_ROUTE = /\b(free (?:company |business |agency |firm )?(?:listing|profile)s?|(?:get listed|list (?:your )?(?:company|business|agency|firm)|add (?:your )?(?:company|business|agency|firm)|submit (?:your )?(?:company|business|agency|firm)|claim (?:your )?(?:profile|listing))(?: is| it'?s)? (?:for )?free|free to (?:list|get listed)|listing is free|listed for free)\b/i;
  // a price next to a listing offer (the same idea as the paid-placement rules, read again here so the override never passes a priced listing)
  const OFFER = /\b(get (?:your (?:company|business|firm|agency) )?listed|list your (?:company|business|firm|agency)|add your (?:company|business|firm|agency|listing)|submit your (?:company|business|firm|agency|listing)|featured (?:listing|spot|placement)|premium (?:listing|profile)|paid (?:listing|profile))\b/gi;
  const PRICE = /(\$|usd|aed|€|£|pkr|sar|eur)\s?\d|\d[\d,.]*\s?(aed|usd|dirhams?|pkr|sar|eur)\b|\bper (year|month|annum)\b|\/\s?(year|yr|month|mo)\b|\b(annual|yearly|monthly) (fee|plan|package|subscription)s?\b|\b(fee|paid|pricing) (plan|package)s?\b|\blisting (fee|price|cost)s?\b/i;
  // R2-2: the one pay-to-list signal the to-do may waive: a sponsorship / advertise link on a list-named site (everything else stays a refusal)
  const SPONSOR_A = /<a\b[^>]{0,600}>[\s\S]{0,400}?<\/a>/gi;
  const isSponsorLink = (a) => { const href = String(LK.attr((a.match(/^<a\b([^>]*)>/i) || [])[1] || '', 'href') || '').toLowerCase(); const txt = LK.text(a).toLowerCase().replace(/\s+/g, ' ').trim();
    return /\/(advertise|advertising|advertise-with-us|sponsor|sponsors|sponsorship)(\/|$|\?|#|\.html?)/.test(href) || /^(advertise( with us)?|sponsorship|sponsors?)\b/.test(txt); };
  // html: the page we read; o: { domain, url }. -> { ok, entries (company profiles), lists (company lists), route, words, free, priced, why, sample }
  function directory(html, o) {
    const h = String(html || ''); const x = o || {}; const reg = LK.regDomain(low(x.domain) || low(LK.hostOf(x.url)));
    const res = { ok: false, entries: 0, lists: 0, route: false, words: 0, free: false, priced: false, sponsor_only: false, why: '', sample: [] };
    const own = reg.split('.')[0].replace(/[^a-z0-9]/g, '');
    if (!h || !reg) return res;
    const slugs = new Map(), lists = new Set();
    for (const a of h.slice(0, 600000).matchAll(/<a\b([^>]{0,600})>([\s\S]{0,400}?)<\/a>/gi)) {
      const href = String(LK.attr(a[1], 'href') || '').trim(); const txt = LK.text(a[2]).replace(/\s+/g, ' ').trim();
      if (ROUTE_HREF.test(href) || ROUTE_TEXT.test(txt)) res.route = true;
      const host = /^https?:\/\//i.test(href) ? LK.hostOf(href) : (href.startsWith('/') && !href.startsWith('//') ? reg : '');
      if (!host || LK.regDomain(host) !== reg) continue;
      const seg = href.replace(/^https?:\/\/[^\/?#]+/i, '').replace(/[?#].*$/, '').split('/').filter(Boolean).map(s => s.toLowerCase());
      if (seg.length >= 2 && seg.length <= 4 && CATEGORY_SEG.test(seg[0]) && seg.slice(1).every(x => /^[a-z0-9][a-z0-9-]{1,80}$/.test(x))) { lists.add(seg.join('/')); continue; }
      if (seg.length !== 2 || !PROFILE_SEG.test(seg[0]) || !/^[a-z0-9][a-z0-9-]{2,80}$/.test(seg[1]) || OWN_PAGE.test(seg[1]) || (own.length >= 4 && seg[1].replace(/-/g, '').includes(own))) continue;
      if (!slugs.has(seg[1])) slugs.set(seg[1], '/' + seg.join('/'));
    }
    const t = LK.text(h).slice(0, 80000);
    res.entries = slugs.size; res.lists = lists.size; res.sample = [...slugs.values()].slice(0, 3);
    res.words = new Set((t.match(LIST_WORDS) || []).map(w => w.toLowerCase())).size;
    res.free = FREE_ROUTE.test(t);
    for (const m of t.matchAll(OFFER)) { if (PRICE.test(t.slice(Math.max(0, m.index - 140), m.index + m[0].length + 140))) { res.priced = true; break; } }
    if (!res.priced && OK.PAID_LISTING_RE.test(t)) res.priced = true;
    // R2-2: the shared pay-to-list test itself (so the two never drift apart); only a verdict that disappears once the sponsorship / advertise
    // links are taken out is the waivable one, anything else is a priced listing
    const pays = OK.paysToList(h, { domain: reg, url: x.url || '' });
    if (pays) { const bare = h.slice(0, 600000).replace(SPONSOR_A, (a) => isSponsorLink(a) ? ' ' : a); if (OK.paysToList(bare, { domain: reg, url: x.url || '' })) res.priced = true; else res.sponsor_only = true; }
    // many companies: 5+ profiles of other companies on their own site and 12+ profiles and company lists together, plus a real link for
    // companies to get listed (R2-1: listing words alone never stand in for it)
    res.ok = res.entries >= 5 && res.entries + res.lists >= 12 && res.route && !res.priced;
    if (res.ok) res.why = 'their page links to ' + res.entries + ' company profiles and ' + res.lists + ' lists of companies on their own site, and has a link for companies to get listed' + (res.free ? ' for free' : '') + ': a directory, not a competitor';
    return res;
  }
  // the directory evidence on an outreach row (this run's checks, else the stored row's), at most 90 days old
  // R2-9: a valid date, not in the future (5 minutes of clock skew), not older than 90 days; anything else is no evidence
  const evidenceOf = (cks, now) => { for (const c of cks || []) { const d = c && c.directory; if (!d || !d.why) continue;
    const at = Date.parse(String(d.at || '')); if (!Number.isFinite(at) || at > now.getTime() + 5 * 60e3) continue; if ((now.getTime() - at) / 864e5 <= 90) return d; } return null; };
  // ---- 3. unproven asset ideas ----
  const CATALOGUE = [
    { id: 'rules', kind: 'guide', re: /\b(e[- ]?invoic\w*|vat|tax\w*|complian\w*|regulat\w*|laws?|legal|gdpr|zatca|peppol|licen[cs]\w*|visas?|permits?|deadlines?|rules?|mandat\w*)\b/i,
      idea: (s, c) => 'The ' + s + ' rules and deadlines' + (c ? ' in ' + c : '') + ', in one table you keep up to date', how: 'one dated table of the rules, the dates and who they apply to, with a link to each official source' },
    { id: 'calculator', kind: 'tool', re: /\b(implement\w*|develop\w*|migrat\w*|licen[cs]\w*|hosting|software|erp|crm|apps?|automat\w*|cloud|subscriptions?|integrat\w*|platforms?|lms|consult\w*)\b/i,
      idea: (s) => 'A free cost calculator for ' + s, how: 'one page that works out the cost your buyers now estimate by hand: a few questions in, a price range out' },
    { id: 'readiness', kind: 'tool', re: /\b(implement\w*|migrat\w*|complian\w*|e[- ]?invoic\w*|security|ai|automat\w*|erp|crm|cloud|integrat\w*|upgrad\w*|adoption|transformation)\b/i,
      idea: (s) => 'A readiness checker: are you ready for ' + s + '?', how: 'ten plain questions a buyer can answer in two minutes, with a score and what to do next' },
    { id: 'benchmark', kind: 'data', re: /\b(implement\w*|develop\w*|services?|consult\w*|hosting|licen[cs]\w*|support|software|solutions?)\b/i,
      idea: (s, c) => 'What ' + s + ' costs' + (c ? ' in ' + c : '') + ': a price benchmark', how: 'the price ranges you see in your own quotes, grouped by project size, with how many projects each range is based on' },
    { id: 'survey', kind: 'data', re: /./,
      idea: (s) => 'A short survey of your customers about ' + s, how: 'five questions to your own customers, then one page with the answers and the numbers behind them' },
    { id: 'glossary', kind: 'guide', re: /./,
      idea: (s) => 'A plain glossary of ' + s + ' terms', how: 'every term your buyers meet, each explained in two sentences, kept on one page' },
  ];
  const tidy = (s) => String(s || '').replace(/\s+/g, ' ').replace(/[|:;,.\s-]+$/g, '').trim();
  // p: the LB Plan item (services, topics, profile, country); read: { pages: competitor page answers actually read, competitors: how many were
  // asked } (R2-7: "not read" is never "no competitor page proves it"). -> up to `max` ideas, each proven:false
  function ideas(p, max, read) {
    const rd = read || {}; const nRead = Number(rd.pages) || 0;
    const why = nRead > 0 ? 'no competitor page of this kind has enough links to show it works'
      : (Number(rd.competitors) || 0) > 0 ? 'your competitors\' pages could not be read this month, so nothing shows yet which kind of page earns links here'
      : 'we have no competitors on file, so no competitor page was read and nothing shows yet which kind of page earns links here';
    const x = p || {}; const lim = Math.max(0, Math.min(2, Number(max == null ? 2 : max) || 0));
    const sells = [...(x.services || []), ...(x.topics || []), (x.profile || {}).business_type].map(tidy).filter(s => s && s.length >= 3 && s.length <= 60);
    if (!sells.length || !lim) return [];
    const country = String(x.country || '').trim();
    const out = []; const used = new Set();
    for (const C of CATALOGUE) {
      if (out.length >= lim) break;
      const s = sells.find(v => C.re.test(v) && !used.has(v.toLowerCase())) || (C.re.source === '.' ? sells.find(v => !used.has(v.toLowerCase())) || sells[0] : '');
      if (!s) continue;
      used.add(s.toLowerCase());
      out.push({ kind: C.kind, catalogue: C.id, idea: C.idea(s, country), how: C.how, rds: 0, pages_seen: 0, proven: false,
        basis: 'Not yet proven in your market: ' + why + '. Suggested from what you sell (' + s + ').', examples: [] });
    }
    return out;
  }
  return { junkKeys, junkHit, platformHost, directory, evidenceOf, ideas, CATALOGUE };
})();
