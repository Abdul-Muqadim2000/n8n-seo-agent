// Link Builder: everything read this run turned into decisions (LINK_BUILDER_SPEC.md §2-§6), per site —
// - journalist requests matched to the site's topics (deadline kept), resource pages, competitors' broken links → new prospects;
// - every prospect read qualified: gone / blocked / sells links / other language / already linking → not a fit (with the reason); the
//   evidence a personal first line can quote (the sentence naming us, the dead link, the list, the section on our topic); up to 3 contacts
//   ranked author / named person → editorial → general; a contact form when there is no address; the recipient's country (consent rules);
//   our page to point to and the link text to ask for (pickTarget: topic match × position band × links needed, paced per page);
// - the listings checklist (linked / listed / missing / submitted / unknown — a blocked check is unknown, never missing), competitors present;
// - our old URLs that now 404 → redirects to add; what each won link did for its page (impact, with a control group);
// - L5 (2026-10-13): journalist requests from a media digest the app read in the customer's mailbox, and podcast shows that take guests
//   (qualified like every other prospect: on topic, still publishing, says it takes guests, a contact on the show's own domain);
// - L6 (2026-10-13): what kind of page earns links in this market, from the competitors' most-linked pages (never a promise of links);
// - this week's writer jobs: the best `budget` ready prospects (value × fit), not in free-only checks.
// G12 (2026-10-13, FIX_PLAN): the control-group comparison that read what a won link did now also reads what a page CHANGE did
// (section 5b). One implementation (CT, v5/code/_change_test.js), one set of graded verdicts, the same table (seo_link_impact, with a
// `kind` column: link | page_change). Nothing in it ever says a change caused a move.
/*__JOB_TITLE__*/
/*__LB_VOICE__*/
/*__LINK_KIT__*/
/*__OUTREACH_KIT__*/
/*__CLAIMS__*/
/*__DRAFT_QA__*/
/*__LB_DIR__*/
/*__LB_PITCH__*/
/*__LB_LOST__*/
/*__LB_BRAND__*/
/*__LISTINGS__*/
/*__CHANGE_TEST__*/
/*__PODCAST__*/
/*__AI_RANK_FLAGS__*/
/*__LB_IMPACT__*/
/*__LB_FUNNEL__*/
const plans = $('LB Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
const rows = (n) => { try { return $(n).all().map(i => i.json).filter(r => r && typeof r === 'object' && Object.keys(r).length && !r.error && !r.skip); } catch (e) { return []; } };
const pair = (a, b) => { try { const R = $(a).all().map(i => i.json); const S = $(b).all().map(i => i.json || {}); return R.map((r, i) => ({ r, x: S[i] || {} })).filter(o => !o.r.skip); } catch (e) { return []; } };
const prospects = rows('Load Link Prospects'), outreach = rows('Load Link Outreach'), listingRows = rows('Load Listings'), ledger = rows('Load Backlinks'), impacts = rows('Load Link Impact'), queries = rows('Load Query History');
const dataReports = rows('Load Data Reports (LB)');   // R3-6: the published link assets (a pitch of one keeps its address before the sitemap read)
const contentLog = rows('Load Content Log');   // G12: the dates pages went live, for the page-change test of section 5b
const sources = pair('LB Source Requests', 'Fetch LB Sources'), pagesRead = pair('LB Page Requests', 'Fetch LB Pages'), second = pair('LB Second Requests', 'Fetch LB Second');
const dfs = pair('LB DFS Requests', 'Run LB DFS');   // L6: the competitors' most-linked pages (kind `pages`); the broken-link answers are read in LB Page Requests
const now = new Date(); const iso = now.toISOString(); const day = iso.slice(0, 10);
const htmlOf = (x) => String(x.body ?? x.data ?? ''); const statusOf = (x) => Number(x.statusCode || x.status || 0);
const jsonOf = (x) => { if (!x) return null; if (x.body && typeof x.body === 'object') return x.body; if (x.posts || Array.isArray(x)) return x; try { return JSON.parse(String(x.body ?? x.data ?? '')); } catch (e) { return null; } };
const errOf = (x) => x.error ? String(x.error.message || x.error.description || x.error).slice(0, 160) : '';
const pathKey = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
// the median and the one-decimal rounding of the control-group reading live in CT now (v5/code/_change_test.js), used by both kinds
// AIR (2026-11-06, docs/ai-ranking-2026-11-05 DESIGN 2.F lever L08 / L09, package P6), for a website whose AI ranking is `on` ONLY (AIRF.settingsOf on
// its seo_monitors row): (1) the listings checklist adds the service-firm directories (listingsFor / siteKind with { air: true }); (2) a placement
// AI ranking chose (seo_link_prospects type ai_source, origin 'ai_rank') is scored with AI ranking's own probability (its stored score / 100) in place
// of the flat ai_source likelihood, and (3) the writer budget takes the ready rows by expected value (score x fit), AI ranking's placements
// included, with at most AIR_PITCH_MAX of them a week: a placement drafted only when its expected value is inside the budget's cut-off, so AI
// ranking's weakest pitches never push out a better one (FX-C RC-7). Every other row is scored as before; a website that is off or in shadow
// runs today's path. RC-7: the kill switch (seo_cache `air:kill`, the one row `Load AIR Kill (LB)` reads) stops all of it on every website.
const airMons = rows('Load Monitors');
const airKill = AIRF.killed(rows('Load AIR Kill (LB)'));
const airOnOf = (sid, dom) => { const m = airMons.find(x => x.site_id === sid) || airMons.find(x => String(x.domain || '').toLowerCase().replace(/^www\./, '') === String(dom || '').toLowerCase().replace(/^www\./, '')) || {};
  return AIRF.writesSinks(AIRF.settingsOf(m), airKill); };
const AIR_PITCH_MAX = 2;
const LIKELY = { lost: 0.7, mention: 0.9, list: 0.5, comp_new: 0.55, gap: 0.4, ai_source: 0.35, resource: 0.45, broken: 0.6, press: 0.5, digest: 0.55, podcast: 0.35 };
// L6: the kinds of page that earn links, each with the words that give it away, how many referring domains make it worth saying, and
// what the work actually is. A kind nobody in this market has links for is not suggested.
const ASSET_MIN_RDS = 3, ASSET_MIN_TOTAL = 5;
const ASSET_KINDS = [
  { kind: 'data', label: 'A data study of your market', re: /\b(report|survey|statistic|statistics|benchmark|benchmarks|data|study|research|index|trends?|salaries|salary|state of|insights?)\b/, how: 'numbers nobody else publishes: ask your own customers, or count what you already see' },
  { kind: 'tool', label: 'A free tool or calculator', re: /\b(calculator|calculate|tool|tools|generator|checker|estimator|simulator|quiz)\b/, how: 'one page that does one calculation your buyers make by hand' },
  { kind: 'template', label: 'A template or checklist to download', re: /\b(template|templates|checklist|checklists|sample|samples|form|forms|policy|contract|spreadsheet|download|downloads)\b/, how: 'the document your buyers rebuild every time' },
  { kind: 'guide', label: 'A definitive guide', re: /\b(guide|guides|handbook|what-is|what is|how-to|how to|ultimate|complete|101|basics|explained|glossary|definition|requirements|rules|deadlines?)\b/, how: 'the one page that answers the whole question, kept up to date and dated' },
];
// the posts of #journorequest (one shared fetch + per-topic searches), newest first, deduplicated
const posts = new Map();
for (const { r, x } of sources.filter(o => o.r.kind === 'press')) for (const pst of ((jsonOf(x) || {}).posts || [])) { const rec = pst.record || {}; if (!pst.uri || posts.has(pst.uri)) continue;
  const handle = (pst.author || {}).handle || ''; const rkey = String(pst.uri).split('/').pop();
  posts.set(pst.uri, { uri: pst.uri, rkey, handle, name: (pst.author || {}).displayName || handle, text: String(rec.text || ''), at: String(rec.createdAt || pst.indexedAt || ''), url: 'https://bsky.app/profile/' + handle + '/post/' + rkey, site_id: r.site_id, topic: r.topic || '' }); }
const deadlineOf = (t) => { for (const m of String(t).matchAll(/deadline[:\s-]+([^\n.]{2,40})/gi)) if (/\d|today|tomorrow|tonight|asap|eod|monday|tuesday|wednesday|thursday|friday|saturday|sunday/i.test(m[1])) return m[1].trim(); return ''; };   // the deadline followed by a date, not "the 2027 deadline means…"
const out = [];
for (const p of plans) {
  const sid = p.site_id; const comp = p.competitors.map(c => LK.regDomain(c));
  const airOn = airOnOf(sid, p.domain);   // AIR P6: false for every website that is not `on` (today's path)
  const myLedger = ledger.filter(l => l.site_id === sid); const linking = new Set(myLedger.filter(l => l.status !== 'lost').map(l => l.ref_domain));
  // R3-P2 (contract 9, PITCH ON DEMAND): a run for ONE prospect reads, judges and drafts that site only; every stored-row pass below (re-judging,
  // healing, to-dos) sees that site's rows only, so a pitch run never rewrites anything else
  const only = p.only || null; const onlyMine = (x) => !only || LK.sameSite(x.prospect_domain, only.prospect_domain);
  const myProspects = prospects.filter(x => x.site_id === sid && onlyMine(x)); const myOutreach = outreach.filter(o => o.site_id === sid && onlyMine(o));
  const redirPairs = myOutreach.filter(o => o.type === 'redirect').map(o => ({ from: o.page_url, to: o.target_url }));   // R3-P1: the redirects to add we know of (Wayback)
  // BL-B (2026-12-10, research 2D / P2-12): a site our own link data labels spam, scraper or link farm is never a prospect (devaicon's ledger is
  // 99% such rows: 774 scraper + 554 spam). The reason names a link farm, so its code is sells_links and it is a website-level verdict.
  const junkFarms = LK.footprints(myLedger, { domain: p.domain, brands: p.brand_names || [] });
  // R2-E1 (review R-15): the label belongs to a SITE: the exact host on a shared-hosting platform (x.wordpress.com) and for a scraper / report page
  // on a subdomain (feeds.publisher.com), the registrable domain otherwise (LBD.junkKeys); one bad blog never refuses its platform's other blogs
  const junkKeys = LBD.junkKeys(myLedger, (l) => ['spam', 'scraper'].includes(String(l.link_type || '').toLowerCase()) || LK.isAutoReport(l.ref_domain, l));
  const junkWhy = (d) => { const x = String(d || '').toLowerCase().replace(/^www\./, ''); if (!LK.regDomain(x)) return '';
    if (LBD.junkHit(junkKeys, x) || junkFarms.has(LK.refKey(x)) || junkFarms.has(x)) return 'a link-farm, scraper or spam site in your own link data: never a prospect'; return ''; };
  // IDF over our own pages: a site's topic words are everywhere; the rare shared words decide the topic match
  const df = new Map(); const docs = p.pages.map(x => [x.title, x.keyword].join(' ')); for (const d of docs) for (const w of new Set(OK.words(d).map(OK.stem))) df.set(w, (df.get(w) || 0) + 1);
  const topicText = [...p.topics, p.profile.business_type].join(' ');
  // D13: what we sell (the site model's services, else the topics) and whether the facts say we hold an accreditation — the two things
  // that decide whether a prospect is a competitor and whether an accredited-provider list may be asked to add us
  const sellTerms = (p.services && p.services.length ? p.services : [...p.topics, p.profile.business_type]).filter(Boolean);
  const weAreAccredited = OK.accredited(p.accreditation);
  // CR17-E (195): a page's topic match against the site's own services too (each service of two words or more), for the topic floor only:
  // an "Open edX cost" article is on topic for a business that sells Open edX services even when the ladders are about AI
  const svcTerms = (p.services || []).filter(x => OK.words(x).length >= 2).slice(0, 40);
  const svcFit = (txt) => svcTerms.reduce((m, sv) => Math.max(m, OK.fit(txt, sv, df, docs.length)), 0);
  const brandText = p.brand_known ? p.brand : '';
  const outreach_rows = [], prospect_rows = [], listing_rows = [], fixes = [];
  const base = (o) => ({ site_id: sid, domain: p.domain, prospect_domain: o.prospect_domain, type: o.type, status: o.status, score: o.score || 0, fit: o.fit || 0, fit_reason: o.fit_reason || '', checks_json: JSON.stringify(o.checks || {}),
    page_url: o.page_url || '', page_title: o.page_title || '', evidence: String(o.evidence || '').slice(0, 600), contacts_json: JSON.stringify(o.contacts || []), contact_email: (o.contacts || [])[0] ? o.contacts[0].email : '', contact_form_url: o.contact_form_url || '',
    country: o.country || '', language: o.language || '', target_url: o.target_url || '', target_reason: o.target_reason || '', anchor_hint: o.anchor_hint || '', sequence_json: o.sequence_json || '', deadline: o.deadline || '', drafted_at: o.drafted_at || '', checked_at: iso, request_id: p.request_id || '',
    // CR17-E (195): the link text itself and the verdict's code (OK.reasonCode), on every row
    anchor_text: o.anchor_text != null ? LK.ent(o.anchor_text) : (o.anchor_hint === 'brand' && p.brand_known ? p.brand : ''), reason_code: o.reason_code != null ? String(o.reason_code) : (o.status === 'not_fit' ? OK.reasonCode(o.fit_reason) : o.status === 'held' ? OK.NO_PAGE : '') });
  const newProspect = (o) => ({ site_id: sid, domain: p.domain, prospect_domain: o.prospect_domain, type: o.type, rank: o.rank || 0, spam_score: 0, detail: String(o.detail || '').slice(0, 300), source_url: o.page_url || '', target_url: o.target_url || '',
    status: 'new', first_seen: iso, last_seen: iso, won_at: '', outreach_subject: '', outreach_body: '', note: '', score: o.score || 0, origin: o.origin || 'link_builder', contact_email: (o.contacts || [])[0] ? o.contacts[0].email : '', contact_url: (o.contacts || [])[0] ? o.contacts[0].source_url || '' : '',
    contacted_at: '', followup_step: 0, followup_subject: '', followup_body: '', verified_at: '', drafted_at: '', retired_at: '' });   // CR17-F: a new prospect is not retired   // the Link Builder's own sequence lives in seo_link_outreach; this row never carries a draft
  // ---- 1. journalist requests (Bluesky #journorequest): recent, on our topics, deadline not past ----
  // R3-P5 (item 7, 2026-12-11): the website's topic watch list counts in the match (LB Plan press_topics), the deadline is read to a date
  // (LBB.deadlineDate; the words as written stay in checks.deadline_text) and a request whose deadline has passed is dropped. A request with
  // no e-mail in it is answered on Bluesky: it is written like every other answer (type press, checks.reply_by 'bluesky'), in the owner's
  // name, for the person to copy into a reply by hand. Nothing is ever posted for them.
  const watch = (Array.isArray(p.press_topics) ? p.press_topics : []).join(' ');
  const expert_new = [];
  const press = [...posts.values()].filter(x => !only && (!x.site_id || x.site_id === sid) && (now.getTime() - new Date(x.at).getTime()) / 864e5 <= 10)
    .map(x => ({ ...x, f: OK.fit(x.text, topicText + ' ' + p.topics.join(' ') + ' ' + watch, df, docs.length), dl: LBB.deadlineDate(x.text, x.at, iso) }))
    .filter(x => x.f >= 0.34 && !LBB.expired(x.dl, iso)).sort((a, b) => b.f - a.f).slice(0, 3);
  for (const x of press) { if (myOutreach.some(o => o.type === 'press' && o.page_url === x.url)) continue;
    const em = (String(x.text).match(/[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}/i) || [])[0];
    const rawDl = LBB.deadlineText(x.text) || deadlineOf(x.text);
    const o = { prospect_domain: (String(x.handle || 'bsky') + '/' + x.rkey).toLowerCase(), type: 'press',   /* one row per request: a journalist account posts many */ status: 'ready', score: Math.round(60 * x.f + 20), fit: x.f, fit_reason: 'request on your topic (' + Math.round(x.f * 100) + '% match)', page_url: x.url, page_title: 'Journalist request by ' + x.name,
      evidence: x.text.slice(0, 500), contacts: em ? [{ email: em.toLowerCase(), kind: 'person', own: false, source_url: x.url }] : [], contact_form_url: em ? '' : x.url, deadline: x.dl || rawDl, target_url: p.home, target_reason: 'an expert answer names the business: the homepage', anchor_hint: 'brand',
      checks: { posted: x.at.slice(0, 10), how: em ? 'e-mail in the request' : 'reply to the post on Bluesky: copy the answer and paste it as your reply', ...(em ? {} : { reply_by: 'bluesky' }), ...(rawDl ? { deadline_text: rawDl } : {}), ...(x.dl ? { deadline_date: x.dl } : {}) } };
    outreach_rows.push(base(o)); prospect_rows.push(newProspect({ ...o, detail: 'Journalist request: ' + x.text.slice(0, 240), origin: 'bluesky' }));
    expert_new.push({ prospect_domain: o.prospect_domain, type: 'press', title: o.page_title, url: x.url, request: x.text.slice(0, 280), deadline: x.dl || '', deadline_text: rawDl, reply_by: em ? 'email' : 'bluesky', posted: x.at.slice(0, 10) }); }
  // ---- 1b. L5: journalist requests from a media digest (HARO / Source of Sources), read in the customer's own mailbox ----
  // A digest arrives as e-mail, so the web app parses it (app/shared/src/digest.ts) and writes one `digest` prospect per request; with no
  // mailbox connected nothing arrives and this does nothing. Here each new request becomes a pitch: the request itself is the evidence to
  // quote, the deadline is kept, and the reply goes to the address the digest gives (an anonymised address on the service's own domain is
  // how these are answered — the own-domain contact rule is for sites we found ourselves). Off-topic requests, outlets nobody may pitch and
  // competitors are refused with the reason, exactly as for every other kind.
  const digests = myProspects.filter(x => x.type === 'digest' && (x.status || 'new') === 'new' && !String(x.retired_at || '').trim() && !myOutreach.some(o => o.prospect_domain === x.prospect_domain && o.type === 'digest'));
  for (const x of digests) {
    const text = String(x.detail || ''); const noteOf = String(x.note || '');
    const f = OK.fit(text + ' ' + noteOf, topicText + ' ' + p.topics.join(' '), df, docs.length);
    // most requests are anonymised (the digest names the outlet but no website), so the row is keyed by the service and the query's
    // own id: the checks that need a real domain are then skipped, never failed. The topic fit and the draft gate always apply.
    const named = /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(String(x.prospect_domain || ''));
    const why = (named ? (OK.noPitch(x.prospect_domain, { title: noteOf, spam: Number(x.spam_score) || 0, accredited: weAreAccredited })
      || OK.sellsSame({ type: 'digest', domain: x.prospect_domain, competitors: p.competitors, serp_rivals: p.serp_rivals, ai_rivals: p.ai_rivals || [], topics: p.topics || [] })) : '')   // R21: a SERP rival counts here too
      || (f < 0.3 ? 'off topic for you (' + Math.round(f * 100) + '% match with your pages)' : '');
    const em = String(x.contact_email || '').toLowerCase() || (text.match(/[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}/i) || [])[0] || '';
    const dl = (noteOf.match(/\d{4}-\d{2}-\d{2}/) || [])[0] || '';
    const o = { prospect_domain: x.prospect_domain, type: 'digest', score: Number(x.score) || Math.round(100 * LIKELY.digest * (0.4 + 0.6 * Math.min(1, f + 0.2))), fit: f,
      fit_reason: why || 'a journalist request on your topic (' + Math.round(f * 100) + '% match)', page_url: x.source_url || '', page_title: (noteOf || 'Journalist request').slice(0, 140),
      evidence: text.slice(0, 500), contacts: em ? [{ email: em, kind: OK.kindOf(em), own: false, source_url: x.source_url || '' }] : [], contact_form_url: em ? '' : (x.source_url || ''),
      country: OK.countryOf(x.prospect_domain), language: '', deadline: dl, target_url: p.home, target_reason: 'an expert answer names the business: the homepage', anchor_hint: 'brand',
      checks: { source: 'journalist digest read in your mailbox', how: em ? 'answer the address the digest gives' : 'the digest gives no address: answer in the digest itself', reasons: why ? [why] : [] } };
    o.status = why ? 'not_fit' : (em ? 'ready' : 'needs_contact');
    if (!why && LBB.expired(dl, iso)) { o.status = 'not_fit'; o.fit_reason = 'the deadline (' + dl + ') has passed'; o.reason_code = 'expired'; o.checks.reasons = [o.fit_reason]; }   // R3-P5 (item 7): an expired request is dropped
    outreach_rows.push(base(o));
    if (o.status !== 'not_fit') expert_new.push({ prospect_domain: o.prospect_domain, type: 'digest', title: o.page_title, url: o.page_url, request: text.slice(0, 280), deadline: dl, deadline_text: dl, reply_by: em ? 'email' : '', posted: String(x.first_seen || '').slice(0, 10) });
  }
  // ---- 2. every prospect page read: qualify, evidence, contacts, our page ----
  const contactsBy = new Map(); const formBy = new Map(); const deadBy = new Map();
  // R86: the prospect's own SITE, from the about / contact / home pages this run already fetched for contacts — read by the competitor
  // test next to the prospect page, so a provider selling our services in our market is refused whatever its article is about
  const siteBy = new Map();
  for (const { r, x } of second.filter(o => o.r.site_id === sid)) {
    const html = htmlOf(x); const st = statusOf(x);
    if (r.kind === 'contact' && html && st < 400 && !LK.challenge(st, html)) { const sb = siteBy.get(r.prospect_domain) || { text: '', pages: [] }; if (sb.text.length < 60000) { sb.text += ' ' + LK.text(html).slice(0, 30000); sb.pages.push(String(r.url || '').replace(/^https?:\/\/(www\.)?/i, '')); } siteBy.set(r.prospect_domain, sb);
      const l = contactsBy.get(r.prospect_domain) || []; l.push(...OK.contactsIn(html, r.prospect_domain, r.url)); contactsBy.set(r.prospect_domain, l); const f = OK.contactForm(html, r.url); if (f && !formBy.has(r.prospect_domain)) formBy.set(r.prospect_domain, f); }
    if (r.kind === 'outbound') { const e = errOf(x); const dead = st === 404 || st === 410 || /ENOTFOUND|NXDOMAIN|EAI_AGAIN.*ENOTFOUND|certificate has expired/i.test(e);
      if (dead) { const l = deadBy.get(r.prospect_domain) || []; l.push({ url: r.url, anchor: r.anchor, status: st || 'no DNS', on_page: r.on_page }); deadBy.set(r.prospect_domain, l); } }
  }
  const siteOf = (dom) => { const sb = siteBy.get(dom); return sb ? { site_text: sb.text, site_pages: sb.pages, country: p.country || '', country_iso: p.country_iso || '' } : { country: p.country || '', country_iso: p.country_iso || '' }; };
  for (const { r, x } of pagesRead.filter(o => o.r.site_id === sid && o.r.kind === 'prospect')) {
    const stored = myProspects.find(y => y.prospect_domain === r.prospect_domain && y.type === r.type) || {};
    // R3-P1 (spec item 2): a lost link whose page is gone (or now sends visitors to another site) is asked where it moved: the 404 is the
    // evidence, not a refusal, and what that address serves now (another site's page) is never judged as theirs
    const lostRow = r.type === 'lost' ? myLedger.find(l => l.ref_domain === r.prospect_domain) : null; const goneLost = LBL.isGone(lostRow);
    const html = goneLost ? '' : htmlOf(x); const st = statusOf(x); const e = errOf(x);
    const o = { prospect_domain: r.prospect_domain, type: r.type, page_url: r.url, score: Number(stored.score) || 0, checks: {}, country: OK.countryOf(r.prospect_domain) };
    const isNew = !stored.prospect_domain;
    if (linking.has(LK.refKey(r.prospect_domain)) && !(r.only && r.type === 'lost')) {   // already links to us (the Backlink Monitor marks it won)
      if (r.only) outreach_rows.push(base({ ...o, status: 'not_fit', fit_reason: 'this site already links to you: there is nothing to ask', reason_code: 'already_linked', page_title: r.title || '', checks: { reasons: ['already links to you'], only: true } }));   // R3-P2: the person who asked gets the reason
      continue; }
    let reasons = [];
    if (OK.isGov(r.prospect_domain)) reasons.push('government site: you get on its lists by applying or being accredited, not by a pitch (see the listings checklist)');
    if (goneLost ? /ENOTFOUND|NXDOMAIN|EAI_AGAIN|ECONNREFUSED/i.test(e) : ((!html && e) || st === 404 || st === 410)) reasons.push(st && !goneLost ? 'their page answers ' + st : 'their site does not answer');
    const blocked = !!html && LK.challenge(st, html);
    const facts = html && !blocked ? LK.pageFacts(html, x.headers, r.url) : {};
    if (html && !blocked) { reasons.push(...OK.sellSignals(html, facts, { title: r.title, url: r.url, domain: r.prospect_domain }));
      const lang = String(facts.lang || '').slice(0, 2).toLowerCase(); const L = String(p.language_code || 'en').slice(0, 2).toLowerCase();
      if (lang && lang !== L && !(lang === 'ar' && /^(AE|SA|QA|KW|BH|OM|EG|JO)$/.test(p.country_iso || ''))) reasons.push('page in another language (' + lang + ')'); }   // Arabic pages in Arab markets are fine for an English pitch
    const t = html && !blocked ? LK.text(html) : '';
    o.page_title = facts.title || (lostRow && lostRow.page_title) || r.title || stored.detail || '';
    if (html && !blocked) o.checks.heads = [...String(html).slice(0, 400000).matchAll(/<h[1-3][^>]*>([\s\S]{3,300}?)<\/h[1-3]>/gi)].map(m => LK.ent(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 140)).filter(Boolean).slice(0, 12);   // R2-10: what their page says, for the draft gate's quote check
    // the evidence a first line can quote
    let evidence = '';
    if (r.type === 'broken' && r.dead_url) { const at = html.indexOf(r.dead_url.replace(/^https?:/, '')); if (html && at < 0 && !blocked) reasons.push('the dead link is no longer on their page');
      evidence = 'Dead link on their page: "' + (r.dead_anchor || r.dead_url) + '" → ' + r.dead_url + (at >= 0 ? ' — ' + LK.contextAt(html, at, 120) : ''); o.checks.dead = { url: r.dead_url, anchor: r.dead_anchor, competitor: r.competitor }; }
    const dead = (deadBy.get(r.prospect_domain) || []).filter(d => !LK.sameSite(LK.hostOf(d.url), p.domain));
    // R3-P1 (spec item 4): the dead-link angle only when one of our inner pages covers what the dead link was about (LBL.deadFits)
    if (dead.length && !o.checks.dead) { o.checks.dead = dead[0]; if (['resource', 'gap', 'comp_new'].includes(r.type) && !evidence && LBL.deadFits(OK, dead[0], p.pages, df, docs.length, p.home, brandText, p.domain)) { evidence = 'Dead link on their page: "' + (dead[0].anchor || dead[0].url) + '" → ' + dead[0].url + ' (' + dead[0].status + ')'; o.checks.angle = 'broken'; } }   // on a list or a mention the ask stays "add us"
    if (!evidence && r.type === 'lost' && lostRow) { evidence = LBL.lostEvidence(lostRow); o.checks.lost = { reason: String(lostRow.lost_reason || ''), from_url: String(lostRow.from_url || ''), anchor: String(lostRow.anchor || '').slice(0, 120), last_seen: String(lostRow.last_seen || '').slice(0, 10) }; if (goneLost) o.checks.angle = 'lost_moved'; }   // R3-P1
    if (!evidence && r.type === 'mention' && t) { const bn = OK.brandIn(t, p.brand_names, p.domain); const i = bn ? t.search(OK.nameRe(bn)) : -1;   // TR28-G M31: a short name (Tech&) never names you alone
      const om = i < 0 ? LBP.ownerMention(t, p.owner_name, { brand_res: (p.brand_names || []).map(b => OK.nameRe(b).source), topics: [...(p.topics || []), ...(p.services || [])] }) : null;   // R3-P2 (item 3): the owner named by name, with the business or a topic beside it
      if (i < 0 && !om && !blocked) reasons.push('the page does not name you: only a phrase like your name, or a scan error, matched'); if (i >= 0) evidence = 'They name you: "…' + t.slice(Math.max(0, i - 140), i + 160).trim() + '…"';
      if (om) { evidence = 'They name ' + p.owner_name + ': "…' + om.context.trim() + '…"'; o.checks.mention_by = om.by; } o.checks.mention_context = i >= 0 ? t.slice(Math.max(0, i - 300), i + 300) : om ? om.context : ''; }
    if (!evidence && t) { const named = comp.filter(c => t.toLowerCase().includes(c.split('.')[0])); const sent = t.split(/(?<=[.!?])\s+/).find(s => s.length > 40 && s.length < 400 && OK.proseQuote(s) && OK.fit(s, topicText, df, docs.length) >= 0.3);   // TR28-G L22: never a menu
      evidence = [named.length ? 'Names ' + named.join(', ') : '', sent ? '"' + sent.trim().slice(0, 300) + '"' : ''].filter(Boolean).join(' — '); o.checks.competitors_named = named; }
    if (!evidence) evidence = stored.detail || '';
    o.evidence = evidence;
    // topic fit (their page vs our topics); a low match is a note, not a refusal — the writer decides with the evidence
    o.fit = t ? OK.fit(o.page_title + ' ' + t.slice(0, 4000), topicText, df, docs.length) : (blocked ? 0.3 : 0);
    const siteFit = t ? Math.max(o.fit, svcFit(o.page_title + ' ' + t.slice(0, 4000))) : o.fit; o.checks.site_fit = siteFit;
    o.fit_reason = blocked ? 'their page blocks automated reading: check it yourself' : 'topic match ' + Math.round(o.fit * 100) + '%' + (facts.noindex ? ' · page is noindex (no search value)' : '');
    o.language = String(facts.lang || '').slice(0, 5);
    // ---- D13: who is never pitched (live 2026-10-11: competitors, bare homepages, mailbox providers and contact databases were) ----
    const bad = OK.badHost(r.prospect_domain); if (bad) reasons.push(bad);
    const junk = junkWhy(r.prospect_domain); if (junk) reasons.push(junk);   // BL-B: a farm never becomes a prospect
    // CR17-E (195): a job listing, too little authority, the index's spam score (the data the run already has; nothing new is bought)
    if (r.type === 'resource' && html && !OK.isResourcePage(o.page_title, r.url, t, facts.outbound_domains, blocked)) reasons.push('not a resource page: it does not list other sites\' pages, so there is no list to add you to');   // TR28-G M31: news, jobs, a staff profile
    if (!bad && LK.isJobBoard(r.url, o.page_title)) reasons.push('a job listing (' + r.prospect_domain + '): nobody there adds a link');
    const weak = OK.lowAuthority(r.rank || stored.rank); if (weak) reasons.push(weak);
    if (Number(stored.spam_score) >= 30) reasons.push('a spam score of ' + Math.round(Number(stored.spam_score)) + ' of 100 in the link index');
    const onlyHome = OK.homepageOnly(r.type, r.url); if (onlyHome) reasons.push(onlyHome);
    const competing = OK.sellsSame({ type: r.type, domain: r.prospect_domain, competitors: p.competitors, serp_rivals: p.serp_rivals, ai_rivals: p.ai_rivals || [], topics: p.topics || [], title: o.page_title, text: t, terms: sellTerms, url: r.url, fit: o.fit, page_html: html && !blocked ? html : '', ...siteOf(r.prospect_domain) });   /* C-8 leftover (F-L): the page itself, for its own menu and sales buttons */   // R4: a SERP rival counts as a competitor; R21: the page's URL and the topic match it just measured
    if (competing) reasons.push(competing);
    // R2-E1 (contract 7): the page evidence that the "competitor" is a directory listing companies like the client (read here, decided in 6d)
    if (competing && html && !blocked) { const dv = LBD.directory(html, { domain: r.prospect_domain, url: r.url }); if (dv.ok) o.checks.directory = { why: dv.why, entries: dv.entries, free: dv.free, sponsor_only: !!dv.sponsor_only, sample: dv.sample, at: iso }; }
    if (!weAreAccredited && OK.accreditedList(o.page_title + ' ' + r.url))   // the page IS such a list (its title / address says so); a page that merely names accredited providers is fine
      reasons.push('a list of accredited / approved providers: you get on it by applying with the accreditation, and the facts on file do not say you hold one (asking to be added claims it)');
    // contacts: the page itself + author / contact / about pages
    const cands = [...(html && !blocked ? OK.contactsIn(html, r.prospect_domain, r.url) : []), ...(contactsBy.get(r.prospect_domain) || [])];
    if (stored.contact_email && !cands.some(c => c.email === stored.contact_email)) cands.push({ email: stored.contact_email, kind: OK.kindOf(stored.contact_email), own: LK.sameSite(stored.contact_email.split('@')[1], r.prospect_domain), w: 2, source_url: stored.contact_url || '' });
    o.contacts = OK.rankContacts(cands); o.contact_form_url = o.contacts.length ? '' : (formBy.get(r.prospect_domain) || '');
    // our page and the link text
    const toCanon = (u) => { const hit = (p.pages || []).find(x => pathKey(x.url) === pathKey(u)); return hit ? hit.url : u; };   // D13 / D15: the page we ask them to link to is the one on our canonical host, not the host an old ledger row stored
    // R3-P1: a dead-link pitch through LBL.brokenPick (35% topic match with an inner page, never the homepage); a lost link asks for our page
    // as before, or where the redirect to add sends it when that page is gone
    const brk = o.checks.angle === 'broken' || r.type === 'broken';
    const tgArgs = { type: r.type === 'ai_source' && /list|best|top/i.test(o.page_title) ? 'ai_list' : (brk ? 'broken' : r.type), text: o.page_title + ' ' + evidence, topics: p.topics.slice(0, 2).join(' '), dead_text: o.checks.dead ? LBL.deadText(o.checks.dead) : '', to_url: lostRow ? toCanon(LBL.lostTarget(lostRow, stored, redirPairs)) : '' };
    const tg = brk ? LBL.brokenPick(OK, tgArgs, p.pages, df, docs.length, p.home, brandText, p.domain) : OK.pickTarget(tgArgs, p.pages, df, docs.length, p.home, brandText, p.domain);
    o.target_url = tg.url; o.target_reason = tg.reason; o.anchor_hint = tg.anchor; o.anchor_text = tg.anchor_text || '';
    // R3-P2 (item 3): a mention asks for OUR page it is about (the words around it, a 40% topic match), else the homepage; the link text stays the brand
    if (r.type === 'mention' && t) { const mt = LBP.mentionTarget(o.checks.mention_context || evidence, p.pages, (a, b) => OK.fit(a, b, df, docs.length), p.home);
      const pg = (p.pages || []).find(x => x.url === mt.url) || { url: mt.url, title: mt.title }; const a = OK.anchorText('brand', pg, brandText, p.domain);
      o.target_url = mt.url; o.target_reason = mt.reason; o.anchor_hint = a.kind; o.anchor_text = a.text; o.checks.mention_fit = mt.fit; }
    // R3-P2 (contract 9): the page of ours the person chose, when it is one of our pages
    // R3-6 (review of round 3): a published data report / free tool is usually in no inventory until the weekly sitemap read; its address is
    // kept when it is on this site's own host (www or not) AND is the published_url of this site's seo_data_reports row, or answered 200 in
    // this run's own reading. Anything else falls back to the page picked above.
    const assetPage = (u) => { if (!/^https?:\/\//i.test(String(u || '')) || !LK.sameSite(LK.hostOf(u), p.domain)) return null;
      const rep = dataReports.find(x => x.site_id === sid && String(x.published_url || '').trim() && pathKey(x.published_url) === pathKey(u));
      const read = !rep && [...pagesRead, ...second].some(o => o.r.site_id === sid && pathKey(o.r.url) === pathKey(u) && statusOf(o.x) === 200);
      return rep ? { url: String(rep.published_url).trim(), title: String(rep.title || '').slice(0, 160), kind: 'asset' } : read ? { url: String(u).trim(), title: '', kind: 'asset' } : null; };
    if (r.only && only && only.target_url) { const pg = (p.pages || []).find(x => pathKey(x.url) === pathKey(only.target_url)) || assetPage(only.target_url);
      if (pg) { const a = OK.anchorText(o.anchor_hint && o.anchor_hint !== 'as before' ? o.anchor_hint : 'brand', pg, brandText, p.domain); o.target_url = pg.url; o.target_reason = 'the page you chose'; o.anchor_hint = a.kind; o.anchor_text = a.text; tg.hold = ''; } }
    // CR17-E (195): the topic floor for "link to our page" pitches is 40% of the site's topics or one of its services (a list page asks
    // "add us", so it keeps no floor); a dead-link pitch keeps 15%
    // R3-17 (review of round 3): a data report / free tool pitch needs the off-topic floor (25%) like the other kinds of pitch
    const floor = r.type === 'broken' ? 0.15 : ['data_report', 'tool'].includes(r.type) ? OK.OFF_TOPIC : (OK.TOPIC_FLOOR_TYPES.has(r.type) && !(r.type === 'ai_source' && OK.isRoundup({ title: o.page_title, url: r.url }))) ? OK.TOPIC_FLOOR : 0;
    if (!blocked && t && floor && siteFit < floor) reasons.push('off topic for you (' + Math.round(siteFit * 100) + '% match with your topics and services, ' + Math.round(floor * 100) + '% needed)');
    if (isNew) o.score = Math.round(100 * (LIKELY[r.type] || 0.3) * (0.4 + 0.6 * Math.min(1, o.fit + 0.2)) * (r.rank ? Math.min(1.2, 0.6 + Number(r.rank) / 600) : 1));
    else if (airOn && r.type === 'ai_source' && String(stored.origin || '') === 'ai_rank') { const pAir = Math.min(0.95, Math.max(0.01, (Number(stored.score) || 0) / 100));   // AIR P6: AI ranking's probability, not the flat 0.35
      o.score = Math.round(100 * pAir * (0.4 + 0.6 * Math.min(1, o.fit + 0.2))); o.checks.air = { p: pAir, basis: 'AI ranking\'s estimate that this placement gets you named (its stored score)' }; }
    o.status = reasons.length ? 'not_fit' : tg.hold ? 'held' : (o.contacts.length ? 'ready' : 'needs_contact');   // CR17-E: no page of ours on their topic -> held, never the homepage
    o.checks.reasons = reasons; o.checks.page_status = st || (e ? 'error' : ''); o.checks.blocked = blocked; o.checks.noindex = !!facts.noindex;
    if (o.status === 'not_fit') o.fit_reason = reasons.join('; ');
    if (o.status === 'held') { o.fit_reason = tg.reason; o.checks.held = tg.hold; }
    outreach_rows.push(base(o));
    if (isNew && o.status !== 'not_fit') prospect_rows.push(newProspect({ ...o, rank: r.rank || 0, detail: r.type === 'broken' ? 'Links to ' + (r.competitor || 'a competitor') + "'s dead page " + r.dead_url : r.type === 'resource' ? 'Resource page on "' + (r.topic || p.topics[0] || '') + '": ' + o.page_title : o.page_title, origin: r.type === 'broken' ? 'dfs' : 'web' }));
  }
  // ---- 2b. prospects nobody can be written to, refused without reading their site (D13): a mailbox provider, a contact database, a CDN,
  //      a statistics page, a government portal or a declared competitor. The Backlink Monitor and AI Growth keep finding them. ----
  for (const x of myProspects.filter(x => (x.status || 'new') === 'new' && x.type !== 'reclaim' && !String(x.retired_at || '').trim()   // CR17-F: a prospect retired with its AI question is never offered
      && !outreach_rows.some(o => o.prospect_domain === x.prospect_domain && o.type === x.type)
      && !myOutreach.some(o => o.prospect_domain === x.prospect_domain && o.type === x.type && o.status === 'drafted'))) {
    const why = OK.badHost(x.prospect_domain) || junkWhy(x.prospect_domain)   // BL-B: a farm in our own link data, refused without reading it
      || (OK.isGov(x.prospect_domain) ? 'government site: you get on its lists by applying or being accredited, not by a pitch (see the listings checklist)' : '')
      // CR17-E (195): a platform (a post there belongs to whoever wrote it: never "a competitor"), a job listing, too little authority, the index's spam score
      || (OK.PLATFORM.test(x.prospect_domain) ? OK.PLATFORM_WHY(LK.regDomain(x.prospect_domain) || x.prospect_domain) : '')
      || (LK.isJobBoard(x.source_url || x.prospect_domain, x.detail) ? 'a job listing (' + x.prospect_domain + '): nobody there adds a link' : '')
      || OK.lowAuthority(x.rank) || (Number(x.spam_score) >= 30 ? 'a spam score of ' + Math.round(Number(x.spam_score)) + ' of 100 in the link index' : '')
      || OK.sellsSame({ type: x.type, domain: x.prospect_domain, competitors: p.competitors, serp_rivals: p.serp_rivals, ai_rivals: p.ai_rivals || [], topics: p.topics || [], title: x.detail || '', url: x.page_url || '', terms: sellTerms, ...siteOf(x.prospect_domain) });   // R4 / R21; R86: their own site, when this run read it
    if (!why) continue;
    outreach_rows.push(base({ prospect_domain: x.prospect_domain, type: x.type, status: 'not_fit', score: Number(x.score) || 0, fit: 0, fit_reason: why,
      page_url: x.source_url || '', page_title: String(x.detail || '').slice(0, 140), evidence: String(x.detail || ''), country: OK.countryOf(x.prospect_domain), checks: { reasons: [why], read: false } }));
  }
  // ---- 2c. L5: podcast shows that take guests (free; the show's own website came from its RSS feed and was fetched this run) ----
  // A guest appearance earns an editorial link from the show's own page, and only the owner can accept the invitation. A show is pitched
  // only when it is on our topics, still publishing, says somewhere that it takes guests, and has a contact on its OWN domain: an address
  // on a podcast platform or a free mailbox belongs to nobody we can write to about the show.
  for (const { r, x } of second.filter(o => o.r.site_id === sid && o.r.kind === 'podcast_site')) {
    if (linking.has(LK.refKey(r.prospect_domain))) continue;
    if (outreach_rows.some(o => o.prospect_domain === r.prospect_domain && o.type === 'podcast')) continue;
    const stored = myProspects.find(y => y.prospect_domain === r.prospect_domain && y.type === 'podcast') || {};
    const html = htmlOf(x); const st = statusOf(x); const e = errOf(x);
    const blocked = !!html && LK.challenge(st, html);
    const facts = html && !blocked ? LK.pageFacts(html, x.headers, r.url) : {};
    const t = html && !blocked ? LK.text(html) : '';
    const reasons = [];
    if ((!html && e) || st === 404 || st === 410) reasons.push(st ? "the show's site answers " + st : "the show's site does not answer");
    if (html && !blocked) reasons.push(...OK.sellSignals(html, facts));
    const bad = OK.noPitch(r.prospect_domain, { title: r.show_title, accredited: weAreAccredited }); if (bad) reasons.push(bad);
    const competing = OK.sellsSame({ type: 'podcast', domain: r.prospect_domain, competitors: p.competitors, serp_rivals: p.serp_rivals, ai_rivals: p.ai_rivals || [], topics: p.topics || [] }); if (competing) reasons.push(competing);
    const fit = OK.fit([r.show_title, r.summary, t.slice(0, 3000)].join(' '), topicText, df, docs.length);
    // R27 (2026-10-14): "Alchemy Uncensored" was offered to the owner at a 29% match. A guest appearance is the owner's own hour, so the
    // show has to be on our topics by more than the 25% that qualifies a page for a link (PC.MIN_FIT).
    if (fit < PC.MIN_FIT) reasons.push('the show is off your topics (' + Math.round(fit * 100) + '% match; a guest appearance needs at least ' + Math.round(PC.MIN_FIT * 100) + '%)');
    const quiet = PC.stale(r.last_episode, now); if (quiet) reasons.push('no new episode for ' + quiet + ' days: the show looks finished');
    // R27: the quote comes from the show's OWN description (the feed), and only then from its website, read as prose - the live report
    // quoted `"b-0"> Efficient Hiring Process …`, an attribute fragment from an unrelated page of the site.
    const fromFeed = r.guest_strength ? { ok: true, strength: r.guest_strength, quote: PC.cleanQuote(r.guest_quote), from: 'the show’s own description' } : { ok: false, strength: '', quote: '' };
    const own = t ? { ...PC.guestSignal([PC.prose(t).slice(0, 20000)]), from: 'the show’s website' } : { ok: false, strength: '', quote: '' };
    const guest = PC.pickSignal(fromFeed, own);
    if (!guest.ok) reasons.push('nothing on the show or in its feed says it takes guests: not pitched');
    const cands = [...(html && !blocked ? OK.contactsIn(html, r.prospect_domain, r.url) : []), ...(contactsBy.get(r.prospect_domain) || [])];
    if (r.owner_email) cands.push({ email: String(r.owner_email).toLowerCase(), kind: OK.kindOf(r.owner_email), own: LK.sameSite(String(r.owner_email).split('@')[1] || '', r.prospect_domain), w: 2, source_url: r.feed_url || '' });
    const contacts = OK.rankContacts(cands);
    const form = contacts.length ? '' : (formBy.get(r.prospect_domain) || OK.contactForm(html, r.url) || '');
    if (!reasons.length && !contacts.length && !form) reasons.push('no contact on the show’s own domain (' + r.prospect_domain + '): the address it publishes is on a podcast platform or a free mailbox, so there is nobody to write to about the show');
    const o = { prospect_domain: r.prospect_domain, type: 'podcast', page_url: r.url, page_title: String(r.show_title || facts.title || '').slice(0, 140), fit,
      fit_reason: reasons.length ? reasons.join('; ') : 'a show on your topics (' + Math.round(fit * 100) + '% match) that ' + (guest.strength === 'invites' ? 'invites guests' : 'runs interviews'),
      evidence: [r.show_title ? '“' + r.show_title + '”' + (r.show_author ? ' by ' + r.show_author : '') : '', r.episodes ? r.episodes + ' episodes' : '', r.last_episode ? 'last episode ' + r.last_episode : '',
        guest.quote ? 'They say (' + (guest.from || 'the show’s own description') + '): "' + PC.cleanQuote(guest.quote, 220) + '"' : ''].filter(Boolean).join(' · ').slice(0, 500),
      contacts, contact_form_url: form, country: OK.countryOf(r.prospect_domain), language: String(facts.lang || '').slice(0, 5),
      target_url: p.home, target_reason: 'a guest appearance names the business: the homepage', anchor_hint: 'brand',
      score: Math.round(100 * LIKELY.podcast * (0.4 + 0.6 * Math.min(1, fit + 0.2)) * (guest.strength === 'invites' ? 1.2 : 1)),
      checks: { reasons, guest: guest.strength, guest_quote_from: guest.quote ? (guest.from || '') : '', episodes: r.episodes || 0, last_episode: r.last_episode || '', feed: r.feed_url || '', platform: r.platform_url || '', page_status: st || (e ? 'error' : ''), blocked } };
    o.status = reasons.length ? 'not_fit' : (contacts.length ? 'ready' : 'needs_contact');
    outreach_rows.push(base(o));
    if (!stored.prospect_domain && o.status !== 'not_fit') prospect_rows.push(newProspect({ ...o, detail: 'Podcast: ' + String(r.show_title || r.prospect_domain) + (r.episodes ? ' (' + r.episodes + ' episodes)' : ''), origin: 'podcast' }));
  }
  // ---- 3. our old URLs that now 404 (Wayback) → a redirect to the closest live page ----
  for (const { r, x } of pagesRead.filter(o => o.r.site_id === sid && o.r.kind === 'wayback_check')) {
    const st = statusOf(x); if (st !== 404 && st !== 410) continue;
    const words = String(r.url).replace(/^https?:\/\/[^\/]+/, '').replace(/[\/_.-]+/g, ' ');
    const best = p.pages.filter(pg => pg.kind !== 'home').map(pg => ({ pg, f: OK.fit(words, [pg.title, pg.keyword, pg.url.replace(/[\/_.-]+/g, ' ')].join(' '), df, docs.length) })).sort((a, b) => b.f - a.f)[0];
    fixes.push({ from: r.url, to: best && best.f >= 0.3 ? best.pg.url : p.home, archived_at: r.archived_at, status: st });
  }
  for (const f of fixes.slice(0, 30)) outreach_rows.push(base({ prospect_domain: LK.normUrl(f.from), type: 'redirect',   /* one row per old URL */ status: 'fix', page_url: f.from, target_url: f.to, target_reason: 'answered ' + f.status + '; archived ' + String(f.archived_at).replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3'), evidence: 'Add a 301 redirect from ' + f.from + ' to ' + f.to + ' (links and bookmarks to the old URL keep working).', checks: { kind: 'wayback' } }));
  // ---- 3b. B11-2 (2026-10-15, benchmark area 11): the links already won, read again on their own page ----------------------
  // A link won through outreach was proven exactly once — at the moment of the reply — and then nothing looked at it again. When no
  // crawler indexes the linking page (the normal case for a small site's first links) it never enters the backlink ledger either, so
  // the Backlink Monitor's weekly re-check never reaches it: the links the customer worked hardest for were the ones nobody verified
  // twice, while "Links won" went on counting them for ever. Criterion 4C.7 is "confirmed live by our own check, THEN monitored"
  // (INVARIANTS rule 4: a record says a thing exists only while the thing exists).
  // The state machine, which is the whole point:
  //   found                      -> `live`, the miss count back to 0
  //   missing / gone             -> a miss. ONE miss is `at_risk`, never a loss; TWO readings in a row make it `lost` (the peppol.org
  //                                 rule: one reading is not evidence, and a page can come back)
  //   blocked / JavaScript shell / fetch error -> `not_checked`, the miss count UNTOUCHED (INVARIANTS rule 3: a call that failed is
  //                                 evidence we do not have, and nothing may be concluded from it — a bot wall is not a removed link)
  // Only a confirmed loss moves the prospect off `won`, and it carries the date it was won and the reason it is no longer there.
  const won_checks = [];
  // CR17-E (client report 2026-11-17, build section 195): every reading goes through the one won rule (LK.wonCheck): a site we wrote to
  // (`claim`) becomes won when our reading finds a link on a page that passes the junk gates; a stored "won" whose page is a job listing,
  // a profile or a farm, or that nobody was written to, is taken off won with the reason (it was a domain collision, not a win)
  const farmMap = LK.footprints(myLedger, { domain: p.domain, brands: p.brand_names || [] });
  for (const { r, x } of pagesRead.filter(o => o.r.site_id === sid && (o.r.kind === 'won' || o.r.kind === 'claim'))) {
    if (outreach_rows.some(o => o.prospect_domain === r.prospect_domain && o.type === r.type)) continue;
    const stored = myOutreach.find(o => o.prospect_domain === r.prospect_domain && o.type === r.type) || {};
    let ck = {}; try { ck = JSON.parse(stored.checks_json || '{}') || {}; } catch (e) { ck = {}; }
    const before = ck.won || {};
    const v = LK.verify(x, p.domain, { url: r.url });
    const prow = myProspects.find(y => y.prospect_domain === r.prospect_domain && y.type === r.type) || {};
    const wc = LK.wonCheck({ prospect: { ...prow, prospect_domain: r.prospect_domain, contacted_at: prow.contacted_at || r.contacted_at || '' }, reading: { ...v, url: r.url }, site: p.domain, farms: farmMap, now: iso });
    if (r.kind === 'claim') {   // not won yet: only a found, clean link on a site we wrote to changes anything
      if (!wc.won) continue;
      // FX-LINKS (review R2): a claim is a site we wrote to, a person's "won" our check had not confirmed yet (M2: its won date is kept), or a
      // lost link that came back (M1: won again). L2: the outreach row always carries its own keys (a site contacted outside the Link Builder
      // has no stored row, and an upsert with empty keys would land on no prospect at all).
      const was = String(prow.status || 'contacted'); const wonAt = was === 'won' && prow.won_at ? String(prow.won_at) : iso;
      const why = was === 'lost' ? 'our check found your link on their page again' : 'our check found your link on their page';
      const wonCk = { url: r.url, at: iso, state: 'live', misses: 0, verify: v.verify, rel: v.rel || '', placement: v.placement || '', anchor: String(v.anchor || '').slice(0, 120), why, won_at: wonAt, was };
      won_checks.push({ prospect_domain: r.prospect_domain, type: r.type, ...wonCk, new_win: was !== 'won' });
      outreach_rows.push(base({ ...stored, prospect_domain: r.prospect_domain, type: r.type, contacts: (() => { try { return JSON.parse(stored.contacts_json || '[]'); } catch (e) { return []; } })(), status: stored.status || 'drafted', checks: { ...ck, won: wonCk } }));
      if (prow.prospect_domain) prospect_rows.push({ ...prow, status: 'won', won_at: wonAt, verified_at: iso, last_seen: iso, note: LK.noteWith(prow.note, (was === 'lost' ? 'won again ' : 'won ') + day + ': our check found your link on ' + r.url) });
      continue;
    }
    if (v.verify === 'found' && !wc.won) {   // a "won" that is not one: a junk page, or nobody was written to
      const status = wc.state === 'already_links' ? 'linked' : 'low_value';
      won_checks.push({ prospect_domain: r.prospect_domain, type: r.type, url: r.url, at: iso, state: 'not_won', misses: 0, verify: v.verify, rel: v.rel || '', placement: v.placement || '', anchor: '', why: wc.reason, won_at: String(r.won_at || ''), was: before.state || '' });
      if (prow.prospect_domain) prospect_rows.push({ ...prow, status, won_at: '', verified_at: '', last_seen: iso, note: LK.noteWith(prow.note, 'not a won link: ' + wc.reason + ' (corrected ' + day + ')') });
      continue;
    }
    const readable = ['found', 'missing', 'gone'].includes(v.verify);
    const misses = v.verify === 'found' ? 0 : readable ? (Number(before.misses) || 0) + 1 : (Number(before.misses) || 0);
    const state = v.verify === 'found' ? 'live' : !readable ? 'not_checked' : misses >= 2 ? 'lost' : 'at_risk';
    const why = v.verify === 'found' ? (v.rel === 'follow' ? 'the link is on the page' : 'the link is on the page, marked ' + v.rel)
      : v.verify === 'gone' ? 'their page answered ' + (v.status || 'nothing') + ': the page itself is gone'
      : v.verify === 'missing' ? 'their page no longer carries a link to you'
      : v.verify === 'blocked' ? 'their site blocks automatic checks, so this was not read'
      : v.verify === 'js' ? 'their page needs JavaScript to show its links, so this was not read'
      : 'their page could not be read (' + String(v.error || v.status || 'no answer').slice(0, 80) + ')';
    const w = { url: r.url, at: iso, state, misses, verify: v.verify, rel: v.verify === 'found' ? v.rel : '', placement: v.verify === 'found' ? v.placement : '',
      anchor: v.verify === 'found' ? String(v.anchor || '').slice(0, 120) : '', why, won_at: String(r.won_at || ''), was: before.state || '' };
    won_checks.push({ prospect_domain: r.prospect_domain, type: r.type, ...w });
    outreach_rows.push(base({ prospect_domain: r.prospect_domain, type: r.type, status: stored.status || 'won', score: Number(stored.score) || 0, fit: Number(stored.fit) || 0,
      fit_reason: state === 'live' ? 'the link is live (checked ' + day + ')' : state === 'not_checked' ? 'the link could not be checked: ' + why : why,
      checks: { ...ck, won: w }, page_url: r.url, page_title: stored.page_title || '', evidence: stored.evidence || '', contacts: [], contact_form_url: stored.contact_form_url || '',
      country: stored.country || '', language: stored.language || '', target_url: v.verify === 'found' ? (v.to_url || stored.target_url || '') : (stored.target_url || ''),
      target_reason: stored.target_reason || '', anchor_hint: stored.anchor_hint || '', sequence_json: stored.sequence_json || '', deadline: stored.deadline || '', drafted_at: stored.drafted_at || '' }));
    if (state === 'lost') { const pr = myProspects.find(y => y.prospect_domain === r.prospect_domain && y.type === r.type);
      if (pr) prospect_rows.push({ ...pr, status: 'lost', last_seen: iso, verified_at: iso, note: LK.noteWith(pr.note, 'won ' + String(r.won_at || '').slice(0, 10) + ', gone by ' + day + ': ' + why) }); }
  }
  // ---- 4. the listings checklist ----
  // R3-P5 (item 11, 2026-12-11): brand links. A profile the person marked listed / submitted with its address is read every run (LB Page
  // Requests `listing_recheck`), so "I'm listed" becomes linked (with its rel) the next run our own reading finds the link. The AI visibility
  // "Named" share is recorded at the reading on or before the day it was marked listed (named_before) and at the first reading 4+ weeks after
  // it went linked (named_after): a record next to it, never a claim that the profile caused a change.
  const visRows = rows('Load AI Visibility (LB)');
  const recheckOf = (lid) => { const o = pagesRead.find(y => y.r.site_id === sid && y.r.kind === 'listing_recheck' && y.r.listing_id === lid); if (!o) return null;
    const h = htmlOf(o.x), st = statusOf(o.x); const blocked = !h || LK.challenge(st, h) || (st >= 400 && st !== 404 && st !== 410);
    const v = blocked ? { verify: 'blocked' } : LK.verify(o.x, p.domain, { url: o.r.url });
    return { blocked, status: st, links_us: v.verify === 'found', rel: v.verify === 'found' ? (v.rel || 'follow') : '', gone: st === 404 || st === 410, url: o.r.url }; };
  const brandTrack = (old, status) => { const was = String(old.status || '');
    const listed_at = String(old.listed_at || '').trim() || (['listed', 'linked'].includes(status) && !['listed', 'linked'].includes(was) ? iso : '');
    const linked_at = String(old.linked_at || '').trim() || (status === 'linked' ? iso : '');
    let named_before = old.named_before, named_before_at = String(old.named_before_at || '');
    if ((named_before === '' || named_before == null) && listed_at) { const r = LBB.namedAt(visRows, sid, listed_at, 'before'); if (r) { named_before = r.rate; named_before_at = r.at; } }
    let named_after = old.named_after, named_after_at = String(old.named_after_at || '');
    if ((named_after === '' || named_after == null) && linked_at && status === 'linked') { const due = new Date(Date.parse(linked_at) + LBB.AFTER_DAYS * 864e5).toISOString();
      if (due <= iso) { const r = LBB.namedAt(visRows, sid, due, 'after'); if (r) { named_after = r.rate; named_after_at = r.at; } } }
    return { listed_at, linked_at, named_before: named_before === '' || named_before == null ? null : Number(named_before), named_before_at, named_after: named_after === '' || named_after == null ? null : Number(named_after), named_after_at }; };
  if (!p.due.listings) {   // not the monthly checklist: only the profiles the person gave us, read again
    for (const old of listingRows.filter(y => y.site_id === sid && ['listed', 'submitted', 'linked'].includes(String(y.status || '')))) {
      // R3-4 (review of round 3): an address that is not a public web address was never requested (LB Page Requests); the row says why
      // (written once: the status and our last reading stay as they were)
      const badUrl = /^https?:\/\//i.test(String(old.profile_url || '')) ? LBB.profileUrlProblem(old.profile_url) : '';
      if (badUrl) { if (!String(old.why || '').startsWith(badUrl)) listing_rows.push({ ...Object.fromEntries(Object.entries(old).filter(([k]) => !['id', 'createdAt', 'updatedAt'].includes(k))), site_id: sid, domain: p.domain,
        why: (badUrl + ' · ' + String(old.why || '').replace(/^we do not open this profile address[^·]* · /, '')).slice(0, 1000) }); continue; }
      const rc = recheckOf(old.listing_id); if (!rc) continue;   // R3-18: not due this run (read once a month): the row stays as it is
      const r = LBB.recheck(old, rc); const status = r.status || String(old.status || '');
      listing_rows.push({ ...Object.fromEntries(Object.entries(old).filter(([k]) => !['id', 'createdAt', 'updatedAt'].includes(k))), site_id: sid, domain: p.domain, status, rel: status === 'linked' ? (r.rel || old.rel || '') : (old.rel || ''),
        why: (r.evidence + ' · ' + String(old.why || '').replace(/^(your profile links to your website \(checked by us\)|we read your profile and found no link[^·]*|the platform blocks automatic checks[^·]*|the profile address answered[^·]*|we do not open this profile address[^·]*) · /, '')).slice(0, 1000),
        checked_at: iso, ...brandTrack(old, status) });
    }
  }
  if (p.due.listings) {
    const selfHtml = pagesRead.filter(o => o.r.site_id === sid && o.r.kind === 'self').map(o => htmlOf(o.x)).join(' ');
    const kind = siteKind(p.profile.business_type, p.topics.join(' '), airOn ? { air: true } : undefined);   // AIR P6: the service-firm directories on `on` websites only
    for (const l of listingsFor(kind, p.country_iso, topicText, LK.text(selfHtml), { air: airOn, markets: p.markets_iso || [], city: [p.profile.city, p.profile.region].filter(Boolean).join(' ') })) {   // B45: + the curated directories of the site's country, markets and category
      const old = listingRows.find(y => y.site_id === sid && y.listing_id === l.id) || {};
      let status = 'unknown', profile_url = '', rel = l.link, evidence = '', blocked_now = false;
      // B45 review (B-7): a curated directory row is matched on its profile address pattern only (profile_re); a row without one is never
      // "linked" by any link from that host (an app listing or a blog post on shopify.com is not the directory profile): a check by hand
      const pre = l.re || l.profile_re || null; const onHost = (y) => y.status !== 'lost' && (y.ref_domain === l.host || LK.sameSite(y.ref_domain, l.host) || LK.sameSite(l.host, y.ref_domain));
      const led = myLedger.find(y => onHost(y) && (l.list ? LK.normUrl(y.from_url) === LK.normUrl(l.list) : pre ? pre.test(y.from_url || '') : !l.directory));   // the list page itself, the profile pattern, else the host (fixed list only)
      if (led) { status = 'linked'; profile_url = led.from_url || ''; rel = led.rel || rel; evidence = 'their page links to you (link check)'; }
      const hostOnly = !led && l.directory ? myLedger.find(y => onHost(y)) : null;
      if (hostOnly) evidence = 'a page on ' + l.host + ' links to you (' + String(hostOnly.from_url || '').slice(0, 200) + '): check by hand whether it is your profile';
      const selfLink = pre ? [...selfHtml.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]).find(u => pre.test(u)) || (selfHtml.match(new RegExp('"(https?:[^"]*' + l.host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^"]*)"', 'i')) || [])[1] : '';
      if (status === 'unknown' && selfLink && (!pre || pre.test(selfLink))) { status = 'listed'; profile_url = selfLink; evidence = 'your site links to the profile'; }
      const comps = [];
      for (const o of pagesRead.filter(o => o.r.site_id === sid && o.r.kind === 'comp_home')) { const h = htmlOf(o.x); if (pre && [...h.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].some(m => pre.test(m[1]))) comps.push(o.r.competitor); }
      for (const o of pagesRead.filter(o => o.r.site_id === sid && ((o.r.listing_id === l.id && (o.r.kind === 'listing_list' || o.r.kind === 'listing_profile')) || (l.list && o.r.kind === 'prospect' && LK.normUrl(o.r.url) === LK.normUrl(l.list))))) {   // a list page read as a prospect counts too
        const h = htmlOf(o.x); const st = statusOf(o.x); const asList = o.r.kind === 'listing_list' || o.r.kind === 'prospect';
        // P34-2 (live 2026-10-12): a page nobody could read claims nothing. A challenge, any 4xx that is not a 404 / 410 and any 5xx is
        // "blocked": AlternativeTo answered 403 ("Just a moment…") and was reported "listed" because a search had found the URL.
        const blocked = !h || LK.challenge(st, h) || (st >= 400 && st !== 404 && st !== 410);
        const v = blocked ? { verify: 'blocked' } : LK.verify(o.x, p.domain, { url: o.r.url });
        const claim = listingClaim({ blocked, status: st, links_us: v.verify === 'found', named: blocked ? '' : OK.namesUs(LK.text(h), [p.brand, ...(p.brand_names || []), p.domain]),
          as_list: asList, guessed: !!o.r.guessed, gone: st === 404 || st === 410, url: o.r.url });   // OK.namesUs: a whole brand token or the domain, never "tech" for "Tech&"
        if (blocked) { blocked_now = true;   // a URL a search found is still worth opening by hand — but it is not a listing until someone sees it
          const found = o.r.kind === 'listing_profile' && !o.r.guessed;
          if (found && !profile_url) profile_url = o.r.url;
          if (status === 'unknown') evidence = found ? 'a profile was found by search (' + o.r.url + ') but the platform blocks checks' + (st ? ' (HTTP ' + st + ')' : '') + ': open it to confirm — it is not counted as a listing' : claim.evidence;
          continue; }
        if (claim.status === 'linked') { status = 'linked'; profile_url = o.r.url; rel = v.rel; evidence = claim.evidence; }
        else if (claim.status === 'listed' && status !== 'linked') { status = 'listed'; profile_url = o.r.url; evidence = claim.evidence; }
        else if (status === 'unknown' && claim.status === 'missing') { status = 'missing'; evidence = claim.evidence; }
        else if (status === 'unknown') { evidence = evidence || claim.evidence; }
        if (asList) for (const c of p.competitors) if (h.toLowerCase().includes(c.toLowerCase()) && !comps.includes(c)) comps.push(c);
      }
      // R3-P5 (item 11): the person's own profile address, read by us this run, decides linked / listed for a row they marked
      const rc = ['listed', 'submitted', 'linked'].includes(String(old.status || '')) ? recheckOf(l.id) : null;
      if (rc && status !== 'linked') { const r = LBB.recheck(old, rc);
        if (r.status === 'linked') { status = 'linked'; profile_url = rc.url; rel = r.rel; evidence = r.evidence; } else if (!rc.blocked) { status = old.status === 'linked' ? 'listed' : String(old.status); profile_url = profile_url || old.profile_url || rc.url; evidence = r.evidence; } }
      // D13: a platform that blocks this week's check keeps the last definite answer with the date it was checked — never a fresh "unknown"
      // (the Ministry of Finance list flipped from "missing" to "unknown" within one day, live 2026-10-11)
      if (status === 'unknown' && ['linked', 'listed', 'missing'].includes(String(old.status || ''))) {
        status = old.status; profile_url = profile_url || old.profile_url || '';
        evidence = old.status + ' (checked ' + String(old.checked_at || '').slice(0, 10) + ')' + (blocked_now ? ' · the platform blocks checks now' : ' · nothing new could be read this week'); }
      if (['submitted', 'ignored'].includes(old.status) && !['linked', 'listed'].includes(status)) { status = old.status; }
      // R3-4: the person's profile address is not a public web address: it was not read, and the row says why
      const badUrl = ['listed', 'submitted', 'linked'].includes(String(old.status || '')) && /^https?:\/\//i.test(String(old.profile_url || '')) ? LBB.profileUrlProblem(old.profile_url) : '';
      if (badUrl && status !== 'linked') evidence = badUrl;
      // BL-B (2026-12-10, P2-9): "unknown" is never silent. Production: 33 of 36 listing rows unknown with an empty note, listings_missing 0 in
      // every report, so nobody was ever asked to list anywhere. An unknown listing is a "check and claim" to-do: the address to open (the
      // profile a search found, our guessed profile address, else the platform's own sign-up page) and a note in plain words.
      let check_url = '';
      if (status === 'unknown') {
        const guessed = pagesRead.find(o => o.r.site_id === sid && o.r.listing_id === l.id && o.r.kind === 'listing_profile');
        check_url = profile_url || old.profile_url || (guessed ? guessed.r.url : '') || l.submit || ('https://' + l.host + '/');
        if (!evidence) evidence = 'we could not check it automatically';
      }
      // FX-E (review R-9): `note` is the person's own note: never written here (it keeps what they wrote, or stays empty). The step to take
      // goes in `why`. An accreditation list, an industry body or a chamber is applied to (or checked), never "create a free profile".
      const accredited = ['government', 'industry', 'chamber'].includes(String(l.cat || ''));
      const stepNow = status !== 'unknown' ? '' : l.steps ? 'Check and claim: open ' + check_url + ' and search for ' + (brandText || p.domain) + '. ' + l.steps + (l.submit && l.submit !== check_url ? ' (' + l.submit + ')' : '') + ' Then mark it as submitted. Nothing is submitted for you.' : accredited
        ? 'To check: open ' + check_url + ' and look for ' + (brandText || p.domain) + '. If you are not listed, check whether you qualify and apply through their own process' + (l.submit && l.submit !== check_url ? ' (' + l.submit + ')' : '') + '. Then mark it as submitted.'
        : 'Check and claim: open ' + check_url + ' and search for ' + (brandText || p.domain) + '. If a profile is there, claim it and add your website. If not, create a free profile' + (l.submit && l.submit !== check_url ? ' at ' + l.submit : '') + '. Then mark it as submitted. Free listing only.';
      // R3-P5: a listing that is only for some businesses (the Chrome Web Store: a browser extension) starts as "not relevant" when the site's
      // own pages name none; the person can show it again (then it is theirs to decide and stays shown)
      let onlyNote = '';
      if (l.only_if && !old.status && !['linked', 'listed'].includes(status) && !l.only_if.test(selfHtml)) { status = 'ignored'; onlyNote = 'Not relevant unless you have a browser extension: show it again if you do.'; }
      listing_rows.push({ site_id: sid, domain: p.domain, listing_id: l.id, name: l.name, category: l.cat, status, profile_url: profile_url || old.profile_url || check_url || '', rel: status === 'linked' ? rel : l.link, competitors: comps.join(', '), submit_url: l.submit || '',
        priority: l.prio + (comps.length ? -0.5 : 0), why: ((onlyNote ? onlyNote + ' · ' : '') + (status === 'unknown' ? (accredited ? 'to check: ' : 'to check and claim: ') : '') + (evidence ? evidence + ' · ' : '') + l.why + (stepNow ? ' · ' + stepNow : '')).slice(0, 1000), checked_at: iso, submitted_at: old.submitted_at || '', note: String(old.note || ''), ...brandTrack(old, status) });
    }
  }
  // ---- 4b. L6: what kind of page earns links in this market (the competitors' most-linked pages, DataForSEO domain_pages, monthly) ----
  // Their pages with the most referring domains say what this market links to; the idea is a kind of page to make, tied to the pages that
  // prove it and the referring domains those hold. An idea is never a promise: it is what worked for someone else, with the evidence.
  const asset_ideas = [];
  const compPages = [];
  let assetAsked = 0, assetRead = 0;   // R2-7: competitor page answers asked for and actually read (status 20000)
  for (const { r, x } of dfs.filter(o => o.r.site_id === sid && (o.r.kind || '') === 'pages')) {
    const tasks = (x && x.tasks) ? x.tasks : ((jsonOf(x) || {}).tasks || []);   // the DataForSEO node answers with a parsed object, as LB Page Requests reads it
    assetAsked++; if (Number((tasks[0] || {}).status_code) === 20000) assetRead++;
    const items = (((tasks[0] || {}).result) || []).flatMap(q => (q || {}).items || []);
    for (const it of items) {
      const url = String(it.url || it.page_address || ''); const rds = Number(it.referring_domains) || 0;
      if (!/^https?:\/\//i.test(url) || rds < ASSET_MIN_RDS) continue;
      const title = String(((it.meta || {}).title) || '').slice(0, 160);
      const path = url.replace(/^https?:\/\/[^\/]+/, '');
      compPages.push({ competitor: r.competitor, url, title, rds, home: /^\/?$/.test(path.replace(/[?#].*$/, '')), words: (title + ' ' + path.replace(/[\/_.?=&+-]+/g, ' ')).toLowerCase() });
    }
  }
  for (const K of ASSET_KINDS) {
    const hits = compPages.filter(x => !x.home && K.re.test(x.words)).sort((a, b) => b.rds - a.rds).slice(0, 3);
    const rds = hits.reduce((n, x) => n + x.rds, 0);
    if (!hits.length || rds < ASSET_MIN_TOTAL) continue;
    const who = [...new Set(hits.map(h => h.competitor))];
    asset_ideas.push({ kind: K.kind, idea: K.label + ' — ' + (p.topics[0] || p.profile.business_type || 'your topic'), how: K.how, rds, pages_seen: hits.length, proven: true,
      basis: hits.length + ' page' + (hits.length === 1 ? '' : 's') + ' of this kind on ' + who.join(', ') + ' hold ' + rds + ' referring domain' + (rds === 1 ? '' : 's') + ' between them',
      examples: hits.map(h => ({ url: h.url, title: h.title, competitor: h.competitor, rds: h.rds })) });
  }
  asset_ideas.sort((a, b) => b.rds - a.rds); asset_ideas.splice(4);   // at most a handful, the best-evidenced first
  // R2-E1 (contract 6): the monthly check ran and no competitor page proves a kind (their pages hold too few linking sites): at most 2 ideas from
  // what the client sells, proven:false, rds 0, no examples, a basis that says no competitor page proves it yet. Never a page written for them.
  if (!asset_ideas.length && p.due && p.due.assets && !p.free_only) asset_ideas.push(...LBD.ideas(p, 2, { pages: assetRead, competitors: assetAsked }));
  // ---- 5. what each won link did for its page (Search Console positions, control group of the site's other pages) ----
  const myQ = queries.filter(q => q.site_id === sid && q.page);
  const periods = [...new Set(myQ.map(q => String(q.period_end || '')))].filter(Boolean).sort();
  const pagePos = (period) => { const m = new Map(); for (const q of myQ.filter(q => String(q.period_end) === period)) { const k = pathKey(q.page); const i = Math.max(1, Number(q.impressions) || 0); const pos = Number(q.position) || 0; if (!pos) continue; const e = m.get(k) || { w: 0, s: 0, c: 0, q: q.query, qi: 0 }; e.w += i; e.s += pos * i; e.c += Number(q.clicks) || 0; if (i > e.qi) { e.q = q.query; e.qi = i; } m.set(k, e); } return m; };
  const impact_rows = [];
  // links that appeared after tracking began (the first run records every existing link as first seen that day: no t0 for them; live 2026-10-11)
  const trackStart = myLedger.map(l => String(l.first_seen || '')).filter(Boolean).sort()[0] || '';
  const farms = LK.footprints(myLedger, { domain: p.domain, brands: p.brand_names || [] });   // link-farm pages (D3): no impact tracking, whatever an older ledger row says
  const won = LBI.won(myLedger, { farms, now });   // R3-P4: the one rule, shared with LB Impact Requests (same filter as before)
  const lastPeriod = periods[periods.length - 1];
  // one reading: the page's own move before / after the date, minus what the site's OTHER pages did over the same weeks (CT.compare).
  // `exclude` keeps pages that changed inside the same window out of the control group, as the link reading always did.
  const readChange = (o) => {
    const t0 = String(o.t0).slice(0, 10); const weeks = Math.floor((now.getTime() - new Date(t0).getTime()) / (7 * 864e5)); const k = pathKey(o.target_url);
    const before = periods.filter(x => x <= t0).pop(); const after = lastPeriod;
    const B = before ? pagePos(before) : null, A = after && after !== before ? pagePos(after) : null;
    const pb = B && B.get(k), pa = A && A.get(k);
    const others = (B && A) ? [...A.keys()].filter(x => x !== k && B.has(x) && !o.exclude(x, before)).map(x => (B.get(x).s / B.get(x).w) - (A.get(x).s / A.get(x).w)) : [];
    const cmp = CT.compare({ kind: o.kind === 'page_change' ? 'page' : 'link', weeks, base: pb ? pb.s / pb.w : null, now: pa ? pa.s / pa.w : null, others, joint: o.joint,
      no_data: !myQ.length ? 'no Search Console data for this site' : (!before && o.kind === 'page_change') ? 'no stored Search Console period from before the change' : '' });
    const read = !['too_early', 'cant_tell'].includes(cmp.verdict);
    return { site_id: sid, domain: p.domain, kind: o.kind, change: o.change || '', ref_domain: o.ref_domain || '', from_url: o.from_url || '', target_url: o.target_url, t0, weeks: cmp.weeks,
      base_position: cmp.base_position, base_clicks: read ? pb.c : 0, position: cmp.position, clicks: read ? pa.c : 0, page_change: cmp.page_change, control_change: cmp.control_change,
      control_spread: cmp.control_spread, effect: cmp.effect, verdict: cmp.verdict, note: cmp.note, keyword: read ? (pa.q || pb.q || '') : '', updated_at: iso };
  };
  // R3-P4 (item 9): the page's impressions, clicks and position in the 28 days before and after (Search Console by page, LB Impact Requests);
  // "likely helped" only when impressions rose, nothing else reached the page in those weeks and the site's other pages rose less (LBI.read).
  // The position reading above stays the fallback when Search Console has nothing, and then it can never say "likely helped" (LBI.merge).
  const gscT = LBI.tables(pair('LB Impact Requests', 'GSC LB Impact Query'));
  const pageChanges = contentLog.filter(r => r.site_id === sid && String(r.published_at || '').slice(0, 10) && String(r.published_url || '')).map(r => ({ t0: String(r.published_at).slice(0, 10), url: String(r.published_url) }));
  for (const l of won.slice(0, 30)) {
    const t0 = String(l.first_seen).slice(0, 10); const k = pathKey(l.to_url);
    const pos = readChange({ kind: 'link', t0, target_url: l.to_url, ref_domain: l.ref_domain, from_url: l.from_url || '',
      exclude: (x, before) => won.some(w => pathKey(w.to_url) === x && String(w.first_seen).slice(0, 10) >= before),
      joint: won.filter(w => w !== l && pathKey(w.to_url) === k && Math.abs(new Date(w.first_seen).getTime() - new Date(t0).getTime()) <= 28 * 864e5).length });
    const imp = LBI.read({ site_id: sid, t0, target_url: l.to_url, now, T: gscT, other_changes: LBI.otherChanges({ t0, target_url: l.to_url, ref_domain: l.ref_domain, self: l, won, changes: pageChanges, now }),
      exclude: LBI.changedPages({ t0, won, changes: pageChanges, now }) });
    impact_rows.push({ ...LBI.merge(pos, imp, LBI.storedOf(impacts, sid, l)), rel: String(l.rel || '') });   // contract 11: the app labels the new link dofollow / nofollow
  }
  // ---- 5b. G12: what each PAGE CHANGE did for its page, read exactly the same way (seo_content_log dates, kind page_change) ----
  const changes = new Map();
  for (const r of contentLog.filter(r => r.site_id === sid && String(r.published_at || '').slice(0, 10) && String(r.published_url || ''))) {
    const t0 = String(r.published_at).slice(0, 10); const k = pathKey(r.published_url);
    const kind = (String(r.existing_page_url || '') && pathKey(r.existing_page_url) === k) ? 'rewritten' : 'published';
    const old = changes.get(k);
    if (!old || t0 > old.t0) changes.set(k, { t0, url: String(r.published_url), change: kind, keyword: String(r.keyword || '') });
  }
  const changeList = [...changes.values()].filter(c => (now.getTime() - new Date(c.t0).getTime()) / 864e5 <= 400).sort((a, b) => b.t0.localeCompare(a.t0)).slice(0, 30);
  for (const c of changeList) {
    impact_rows.push(readChange({ kind: 'page_change', t0: c.t0, target_url: c.url, change: c.change,
      exclude: (x, before) => changes.has(x) && changes.get(x).t0 >= before && x !== pathKey(c.url),
      joint: won.filter(w => pathKey(w.to_url) === pathKey(c.url) && Math.abs(new Date(w.first_seen).getTime() - new Date(c.t0).getTime()) <= 28 * 864e5).length }));
  }
  // ---- 6. this week's writer jobs: the best ready prospects (new rows of this run + stored ready rows), not in free-only checks ----
  // R86: a `ready` row stored by an earlier run is put through the same site test when this run read that site, so a competing
  // provider qualified before the rule existed is refused now instead of being drafted
  const storedRivals = p.serp_rivals;
  for (const o of myOutreach.filter(o => o.status === 'ready' && !o.sequence_json && siteBy.has(o.prospect_domain) && !outreach_rows.some(n => n.prospect_domain === o.prospect_domain && n.type === o.type))) {
    const cc = OK.competitorCheck({ type: o.type, domain: o.prospect_domain, competitors: p.competitors, serp_rivals: storedRivals, ai_rivals: p.ai_rivals || [], topics: p.topics || [], title: o.page_title || '', url: o.page_url || '', terms: sellTerms, ...siteOf(o.prospect_domain) });   // R21's SERP rivals too (build section 58 counts the four first-pass calls); CR17 integration: the gate's own code, not a regex over its words
    const why = cc.reason;
    if (!why) continue;
    let ck = {}; try { ck = JSON.parse(o.checks_json || '{}') || {}; } catch (e) { ck = {}; }
    outreach_rows.push(base({ ...o, status: 'not_fit', fit_reason: why, reason_code: cc.code || OK.reasonCode(why), contacts: (() => { try { return JSON.parse(o.contacts_json || '[]'); } catch (e) { return []; } })(), checks: { ...ck, reasons: [why] } }));
  }
  // ---- 6b. CR17-E (client report 2026-11-17, C4e; build section 195): stored rows judged again under today's rules, then ONE verdict per
  // website. Nothing is fetched here: the rules that need no page (a government portal, a platform, a job board, a mailbox / database / CDN
  // host, a link seller, too little authority, a declared or ranking competitor) run on every open stored row; a website-level verdict on
  // any row of a registrable domain (this run's or stored) takes every open row of that domain off the queue with the same reason; a stored
  // verdict whose rule no longer holds (a domain list that changed) is read again next run (`recheck`); a pitch held for want of a page of
  // ours is re-aimed when one now matches; an open pitch aimed at a page that is no longer one of ours (a redirect) is re-aimed; and every
  // open row gets its link text. A conversation in progress (contacted / replied / won) is never touched.
  const jlq = (v, d) => { try { const x = JSON.parse(v || ''); return x == null ? d : x; } catch (e) { return d; } };
  const rv = p.serp_rivals;   // the SERP rivals under their own name (build section 58 counts the first-pass gate calls)
  const ctxQ = { competitors: p.competitors, serp_rivals: rv, ai_rivals: p.ai_rivals || [], topics: p.topics || [], terms: sellTerms, accredited: weAreAccredited };
  const OPEN = new Set(['ready', 'needs_contact', 'drafted', 'needs_edit', 'held']);
  const SKIP_TYPES = new Set(['press', 'digest', 'redirect', 'reclaim']);
  const IN_TALKS = new Set(['contacted', 'replied', 'won', 'lost', 'rejected', 'ignored']);
  const kOf = (o) => o.prospect_domain + '|' + o.type;
  const prospectOf = (o) => myProspects.find(y => y.prospect_domain === o.prospect_domain && y.type === o.type) || {};
  // FX-E (orchestrator, with the app's to-do buttons): a to-do the client marked `done` (they claimed the profile / asked the list) stays done,
  // like a contacted prospect (only a reply or a win moves it on), and a row the client declined ("Not for us": not_fit, client_declined) is
  // never re-qualified, re-opened or turned into a to-do again. Every rewrite of a stored row goes through here.
  const FINAL_BY_CLIENT = (o) => !!o && (String(o.status || '') === 'done' || (String(o.status || '') === 'not_fit' && String(o.reason_code || '') === 'client_declined'));
  const keepsClient = (row) => { const was = myOutreach.find(m => kOf(m) === kOf(row)); return FINAL_BY_CLIENT(was) && !(String(was.status) === 'done' && ['replied', 'won'].includes(String(row.status || ''))); };
  for (let i = outreach_rows.length - 1; i >= 0; i--) if (keepsClient(outreach_rows[i])) outreach_rows.splice(i, 1);   // rows the qualification above wrote again
  const put = (row) => { if (keepsClient(row)) return;
    const i = outreach_rows.findIndex(n => kOf(n) === kOf(row)); if (i >= 0) outreach_rows[i] = row; else outreach_rows.push(row); };
  const again = (o, patch) => { const { checks, ...rest } = patch; return base({ ...o, contacts: jlq(o.contacts_json, []), ...rest, checks: { ...jlq(o.checks_json, {}), ...(checks || {}) } }); };
  const pageKeys = new Set((p.pages || []).map(x => pathKey(x.url)));
  const pageOf = (u) => (p.pages || []).find(x => pathKey(x.url) === pathKey(u)) || null;
  const RULE_ONLY = /^(a competing site of yours|government site|a platform page|a job board|a job listing|a mailbox provider|a contact \/ company database|infrastructure \(|an automatically generated statistics page)/i;
  for (const o of myOutreach.filter(o => !outreach_rows.some(n => kOf(n) === kOf(o)) && !SKIP_TYPES.has(o.type))) {
    const pr = prospectOf(o); if (IN_TALKS.has(String(pr.status || ''))) continue;
    const st = String(o.status || ''); const qctx = { ...ctxQ, spam: pr.spam_score, rank: pr.rank };
    if (OPEN.has(st)) {
      const why = OK.requalify(o, qctx);
      if (why) { put(again(o, { status: 'not_fit', fit_reason: why, reason_code: OK.reasonCode(why), checks: { reasons: [why], requalified: day } })); continue; }
      // R3-P1 (spec item 4): a dead-link pitch keeps its type and the dead link's words when it is aimed again, and one aimed at the homepage
      // is judged again (the homepage is never a dead link's replacement); a lost link is aimed through the redirect to add
      const ck0 = jlq(o.checks_json, {}) || {}; const brk = o.type === 'broken' || ck0.angle === 'broken';
      const brkHome = brk && !!o.target_url && pathKey(o.target_url) === pathKey(p.home);
      const stale = st === 'held' || brkHome || (!['drafted', 'needs_edit'].includes(st) && o.target_url && pathKey(o.target_url) !== pathKey(p.home) && !pageKeys.has(pathKey(o.target_url)));
      if (stale) {
        const tgArgs = { type: brk ? 'broken' : o.type === 'ai_source' && /list|best|top/i.test(o.page_title || '') ? 'ai_list' : o.type, text: (o.page_title || '') + ' ' + (o.evidence || ''), topics: p.topics.slice(0, 2).join(' '), dead_text: brk ? LBL.deadText(ck0.dead) : '', to_url: o.type === 'lost' ? LBL.redirectFor(o.target_url, redirPairs) : '' };
        const tg = brk ? LBL.brokenPick(OK, tgArgs, p.pages, df, docs.length, p.home, brandText, p.domain) : OK.pickTarget(tgArgs, p.pages, df, docs.length, p.home, brandText, p.domain);
        if (brkHome && !tg.hold && ['drafted', 'needs_edit'].includes(st)) continue;   // a written e-mail is not re-aimed under the writer's feet (the gate would refuse its link)
        const contacts = jlq(o.contacts_json, []);
        if (tg.hold) { if (st !== 'held') put(again(o, { status: 'held', target_url: '', target_reason: tg.reason, anchor_hint: '', anchor_text: '', fit_reason: tg.reason, reason_code: OK.NO_PAGE, checks: { held: tg.hold } })); }
        else put(again(o, { status: st === 'held' ? (contacts.length ? 'ready' : 'needs_contact') : st, target_url: tg.url, target_reason: tg.reason, anchor_hint: tg.anchor, anchor_text: tg.anchor_text || '', fit_reason: st === 'held' ? 'a page of yours now covers their topic' : o.fit_reason, reason_code: '' }));
        continue;
      }
      if (!String(o.anchor_text || '') && o.target_url) { const a = OK.anchorText(o.anchor_hint || 'brand', pageOf(o.target_url) || { url: o.target_url, title: '' }, brandText, p.domain); put(again(o, { anchor_hint: a.kind, anchor_text: a.text })); }
      continue;
    }
    if (st === 'not_fit') {
      const code = String(o.reason_code || '') || OK.reasonCode(o.fit_reason);
      if (OK.DOMAIN_CODES.has(code) && RULE_ONLY.test(String(o.fit_reason || '').replace(/^the same website is left out: /, ''))) {
        const still = OK.requalify(o, qctx);
        if (!still) { put(again(o, { status: 'recheck', fit_reason: 'checked again under the current rules: it is read again in the next run', reason_code: '', checks: { requalified: day, was: String(o.fit_reason || '').slice(0, 200) } })); continue; }
        if (OK.reasonCode(still) !== code || !o.reason_code) { put(again(o, { fit_reason: still, reason_code: OK.reasonCode(still), checks: { reasons: [still], requalified: day } })); continue; }
      }
      if (!o.reason_code && code) put(again(o, { reason_code: code }));
    }
  }
  const finalRows = () => { const m = new Map(); for (const o of myOutreach) m.set(kOf(o), o); for (const o of outreach_rows) m.set(kOf(o), o); return [...m.values()]; };
  const verdicts = OK.domainVerdicts(finalRows());
  for (const o of finalRows()) {
    if (!OPEN.has(String(o.status || '')) || SKIP_TYPES.has(o.type) || IN_TALKS.has(String(prospectOf(o).status || ''))) continue;
    const v = verdicts.get(LK.regDomain(String(o.prospect_domain || '').toLowerCase().replace(/^www\./, '')));
    if (!v) continue;
    const why = ('the same website is left out: ' + v.why.replace(/^the same website is left out: /, '')).slice(0, 600);
    put(again(o, { status: 'not_fit', fit_reason: why, reason_code: v.code, checks: { reasons: [why], domain_verdict: v.type } }));
  }
  // ---- 6c. BL-B (2026-12-10, P2-1 / P2-7, contract 1 SENDER SLOT): stored held drafts healed, never left for ever ----
  // Production: 18 needs_edit rows, 12 of 12 drafts of four weeks held for "[Your name]" (the profile names a team, not a person), and a row
  // with a sequence was never written again (P2-7). Each run: (a) a draft held ONLY for the sender bracket gets the {{sender}} slot (the app
  // fills it from the mailbox) and goes through the same draft gate again: `drafted` when it passes; (b) a draft held only for brackets
  // ([Owner: confirm ...], [Your name]) whose facts or profile changed since it was written (or that predates the fingerprint) goes back to
  // the writer's queue for a fresh draft from today's facts. Nothing in talks is touched; a free check rewrites nothing.
  const fkNow = LBV.factsKey(p);
  const gateCtx = { facts: LBV.facts(p), signer: LBV.signer(p), brand: p.brand, brand_known: !!p.brand_known, domain: p.domain, canonical_host: p.canonical_host || p.domain,
    competitors: p.competitors || [], serp_rivals: rv || [], ai_rivals: p.ai_rivals || [], topics: p.topics || [], accredited: weAreAccredited };   // the gate's own call (LB Draft QA) with the same rivals (rv: section 6b)
  const regated = [], requeued = new Set();
  for (const o of finalRows()) {
    if (String(o.status || '') !== 'needs_edit' || !String(o.sequence_json || '').trim() || SKIP_TYPES.has(o.type) && o.type !== 'press' && o.type !== 'digest' || IN_TALKS.has(String(prospectOf(o).status || ''))) continue;
    const steps0 = jlq(o.sequence_json, []); if (!Array.isArray(steps0) || !steps0.length) continue;
    const holds = LBV.holdsOf(o.fit_reason); const ck = jlq(o.checks_json, {});
    if (holds.length && holds.every(LBV.senderHold)) {
      const steps1 = steps0.map(x => ({ ...x, subject: LBV.migrate(x.subject), body: LBV.migrate(x.body), ...(x.subject_alt != null ? { subject_alt: LBV.migrate(x.subject_alt) } : {}) }));
      const c0 = jlq(o.contacts_json, [])[0] || {};
      const v = DQ.check({ type: o.type, steps: steps1.map((x, k) => ({ step: k, subject: k === 0 ? x.subject : '', body: x.body })), to: c0.email || o.contact_email || '', prospect_domain: o.prospect_domain,
        page_url: o.page_url, page_title: o.page_title, evidence: o.evidence, dead: ck.dead || null, angle: ck.angle || '' }, { ...gateCtx, target_url: o.target_url });
      const steps2 = steps1.map((x, k) => ({ ...x, body: v.steps[k] ? v.steps[k].body : x.body }));
      put(again(o, { status: v.ok ? 'drafted' : 'needs_edit', sequence_json: JSON.stringify(steps2), reason_code: '',
        fit_reason: v.ok ? 'passed the draft check: your name is added from your mailbox when it is sent' : ('held for your edit: ' + v.held.join('; ')).slice(0, 600),
        checks: { regated: day, sender_slot: true } }));
      regated.push({ prospect_domain: o.prospect_domain, type: o.type, ok: v.ok, held: v.held });
      continue;
    }
    // FX-E (review R-8): a row with no stored fingerprint (written before it existed) is "facts unknown", not "facts changed": only a stored,
    // non-empty key that differs re-queues it. A draft a person edited and saved is never thrown away here (their text is the draft).
    const editedByYou = !!(ck.edited_at || ck.edited_by || ck.edited) || /^edited by you\b/i.test(String(o.fit_reason || '')) || /^held for your edit:.*\bedited\b/i.test(String(ck.was || ''));
    if (!p.free_only && holds.length && holds.every(LBV.bracketHold) && String(ck.facts_key || '').trim() && String(ck.facts_key) !== fkNow && !editedByYou) {
      const contacts = jlq(o.contacts_json, []);
      put(again(o, { status: contacts.length || o.contact_form_url ? 'ready' : 'needs_contact', sequence_json: '', drafted_at: '', reason_code: '',
        fit_reason: 'written again: the facts on file changed since this draft was held', checks: { requeued: day, was_held: holds.join('; ').slice(0, 300) } }));
      requeued.add(kOf(o));
    }
  }
  // ---- 6d. BL-B (2026-12-10, contract 2): directories and listings become the client's own to-dos ----
  // A row refused as "a directory ... add yourself to it instead" (reason `listing`), and a link-gap site that links to 2 or more of the
  // competitors but not to us and is a directory, a "top companies" list or a company-profile site, is a `todo` with the address and the plain
  // steps (claim or submit the free profile; ask a list to include you through its own form). Never a paid placement: a row refused for selling
  // links or a page that shows a paid slot stays refused; never a declared / AI-named / ranking competitor; nothing in talks is touched.
  const rivalSet = new Set([...(p.competitors || []), ...(p.ai_rivals || []).map(r => r && typeof r === 'object' ? (r.domain || r.host) : r), ...(p.serp_rivals || []).map(r => r && typeof r === 'object' ? (r.domain || r.host) : r)]
    .map(d => LK.regDomain(String(d || '').toLowerCase().replace(/^www\./, ''))).filter(Boolean));
  const paidBy = new Map();
  for (const { r, x } of pagesRead.filter(o => o.r.site_id === sid && o.r.kind === 'prospect')) { const why = OK.paidPlacement(htmlOf(x)); if (why) paidBy.set(r.prospect_domain, why); }
  for (const o of finalRows()) {   // BL-B: a stored open row on a farm leaves the queue with the reason
    if (!OPEN.has(String(o.status || '')) || SKIP_TYPES.has(o.type) || IN_TALKS.has(String(prospectOf(o).status || ''))) continue;
    const jw = junkWhy(o.prospect_domain); if (jw) put(again(o, { status: 'not_fit', fit_reason: jw, reason_code: 'sells_links', checks: { reasons: [jw], requalified: day } }));
  }
  // FX-E (review R-3): a competing provider, a rival's own list, a platform / software page, the client's own platform and an off-topic site are
  // never a "claim your profile" to-do
  const NO_TODO = new Set(['government', 'job_board', 'not_a_site', 'sells_links', 'low_authority', 'client_declined', 'page_gone', 'language', 'accreditation',
    'competitor', 'competitor_list', 'platform', 'your_platform', 'software', 'off_topic']);
  // R2-E1: the only refusals a directory may carry: the competitor verdict, "only their homepage", "a directory", and (R2-2) the pay-to-list
  // verdict ONLY when the evidence proved it came from a sponsorship / advertise link alone and the page offers a FREE listing (the to-do says free only)
  const DIR_OK = new Set(['competitor', 'homepage_only', 'listing']);
  const PAYS_SIGNAL = /^sells posts or links: a list that charges companies to be on it/;
  const regOf = (r) => LK.regDomain(String(r.prospect_domain || '').toLowerCase().replace(/^www\./, ''));
  const SIB_WHY = 'a directory or list where companies are listed: add yourself to it instead (see the to-do for this website)';
  const dirOverride = (o, why, code) => {
    if (code !== 'competitor' && OK.reasonCode(why) !== 'competitor') return null;
    const stored = myOutreach.find(m => kOf(m) === kOf(o)) || {};
    const ev = LBD.evidenceOf([jlq(o.checks_json, {}), jlq(stored.checks_json, {})], now); if (!ev) return null;
    const reg = LK.regDomain(String(o.prospect_domain || '').toLowerCase().replace(/^www\./, ''));
    if (!reg || rivalSet.has(reg) || paidBy.has(o.prospect_domain) || junkWhy(o.prospect_domain)) return null;
    const rs = jlq(o.checks_json, {}).reasons; const list = (Array.isArray(rs) && rs.length ? rs : why.replace(/^the same website is left out: /, '').split(/;\s+/)).map(x => String(x || '').trim()).filter(Boolean);
    if (!list.every(x => DIR_OK.has(OK.reasonCode(x)) || (ev.free === true && ev.sponsor_only === true && PAYS_SIGNAL.test(x)))) return null;
    // R2-4: any other website-level verdict on the same site (sells links, government, platform, low authority, a rival's own list ...) wins
    if (finalRows().some(r => kOf(r) !== kOf(o) && String(r.status || '') === 'not_fit' && regOf(r) === reg && OK.DOMAIN_CODES.has(String(r.reason_code || '') || OK.reasonCode(r.fit_reason))
      && (String(r.reason_code || '') || OK.reasonCode(r.fit_reason)) !== 'competitor')) return null;
    const t = OK.todoSteps('profile', { url: 'https://' + reg + '/', domain: reg, brand: brandText });
    const linked = OK.gapCompetitors(prospectOf(o).detail || o.page_title || o.evidence);
    const wd = String(ev.why).replace(/: a directory, not a competitor$/, '').slice(0, 200);
    return again(o, { status: 'todo', reason_code: 'gap_listing', target_url: p.home, target_reason: 'a listing names the business: the homepage', anchor_hint: 'brand', anchor_text: brandText,
      fit_reason: (t.text + ' A directory, not a competitor: ' + wd + '.' + (linked.length ? ' It already lists ' + linked.join(', ') + '.' : '')).slice(0, 600),
      checks: { directory: ev, todo: { kind: 'profile', url: t.url, page: '', steps: t.steps, competitors: linked, why_directory: wd }, was: why.slice(0, 200) } });
  };
  // R2-E1 (contract 7, DIRECTORY OVERRIDE): a row the shared test calls a competitor becomes a listing to-do only with the page evidence of a
  // directory (LBD.directory, read in section 2 this run or stored by an earlier one), and only when nothing else refuses it: never a declared,
  // AI-named or ranking rival, a rival's own list, a link farm, a priced listing or any other refusal. First pass, so the directory's own row is
  // the site's to-do; R2-4: its sibling rows that carry the same "competitor" verdict say "a directory" instead (one state for the website)
  for (const o of finalRows()) {
    if (String(o.status || '') !== 'not_fit' || SKIP_TYPES.has(o.type) || IN_TALKS.has(String(prospectOf(o).status || ''))) continue;
    if (finalRows().some(r => String(r.status || '') === 'todo' && regOf(r) === regOf(o))) continue;   // one to-do per website
    const why = String(o.fit_reason || ''); const code = String(o.reason_code || '') || OK.reasonCode(why);
    const dirTodo = dirOverride(o, why, code); if (!dirTodo) continue;
    put(dirTodo);
    for (const r of finalRows()) if (r !== o && kOf(r) !== kOf(o) && regOf(r) === regOf(o) && String(r.status || '') === 'not_fit' && !IN_TALKS.has(String(prospectOf(r).status || ''))
      && (String(r.reason_code || '') || OK.reasonCode(r.fit_reason)) === 'competitor') put(again(r, { status: 'not_fit', fit_reason: SIB_WHY, reason_code: 'listing', checks: { reasons: [SIB_WHY], domain_verdict: 'todo', requalified: day } }));
  }
  for (const o of finalRows()) {
    if (String(o.status || '') !== 'not_fit' || SKIP_TYPES.has(o.type) || IN_TALKS.has(String(prospectOf(o).status || ''))) continue;
    if (finalRows().some(r => String(r.status || '') === 'todo' && regOf(r) === regOf(o) && kOf(r) !== kOf(o))) continue;   // R2-4: one to-do per website
    const why = String(o.fit_reason || ''); const code = String(o.reason_code || '') || OK.reasonCode(why);
    if (OK.SELLS_WHY_RE.test(why) || NO_TODO.has(code) || NO_TODO.has(OK.reasonCode(why)) || paidBy.has(o.prospect_domain)) continue;   // FX-E (R-3): the stored code or the verdict's own words
    // FX-E (review R-4): the link-farm / junk check runs on every row it converts (the farm sweep above covers open rows only), so a stored
    // refusal on a site our own ledger labels spam, scraper or farm never becomes a "create a free profile" to-do
    if (junkWhy(o.prospect_domain)) continue;
    const reg = LK.regDomain(String(o.prospect_domain || '').toLowerCase().replace(/^www\./, ''));
    let kind = '', dir = '';
    if (code === 'listing') { kind = 'listing_todo'; dir = OK.isDirectorySite(o.prospect_domain, o.page_title, o.page_url) || 'directory'; }
    else if (o.type === 'gap' && !rivalSet.has(reg)) {
      const pr = prospectOf(o); const linked = OK.gapCompetitors(pr.detail || o.page_title || o.evidence);
      dir = OK.isDirectorySite(o.prospect_domain, /^Links to /i.test(String(o.page_title || '')) ? '' : o.page_title, o.page_url);
      if (linked.length >= 2 && dir) kind = 'gap_listing';
    }
    if (!kind) continue;
    const pu = String(o.page_url || (myOutreach.find(m => kOf(m) === kOf(o)) || {}).page_url || '').trim();   // a website verdict clears the row's page; the stored row keeps it
    const listPage = pu && !OK.isHomeUrl(pu) ? pu : '';
    const t = OK.todoSteps(dir === 'list' && listPage ? 'list' : 'profile', { url: dir === 'list' && listPage ? listPage : ('https://' + reg + '/'), domain: reg, brand: brandText });   // a profile is claimed on the site; the list page is named beside it
    const linked = kind === 'gap_listing' ? OK.gapCompetitors(prospectOf(o).detail || o.page_title || o.evidence) : [];
    put(again(o, { status: 'todo', reason_code: kind, target_url: p.home, target_reason: 'a listing names the business: the homepage', anchor_hint: 'brand', anchor_text: brandText,
      fit_reason: (t.text + (linked.length ? ' It already lists ' + linked.join(', ') + '.' : '') + (listPage && t.url !== listPage ? (o.type === 'ai_source' ? ' AI answers cite their page ' : ' Their page: ') + listPage + '.' : '')).slice(0, 600),
      checks: { todo: { kind: dir === 'list' && listPage ? 'list' : 'profile', url: t.url, page: listPage || '', steps: t.steps, competitors: linked }, was: why.slice(0, 200) } }));
  }
  const ready = [...outreach_rows.filter(o => o.status === 'ready'), ...myOutreach.filter(o => o.status === 'ready' && !o.sequence_json && !outreach_rows.some(n => n.prospect_domain === o.prospect_domain && n.type === o.type))]
    .map(o => { const pr = prospectOf(o); return { ...o, rankv: (Number(o.score) || 0) * (0.5 + Number(o.fit || 0)) * (String(pr.origin || '') === 'ai_rank' ? 1 : OK.aiBoost(pr.origin, pr.detail || o.page_title)) }; }).sort((a, b) => b.rankv - a.rankv);   // BL-B: pages AI already cites for your questions first; FX-E (R-16): never AI ranking's own placements (origin ai_rank keep their order)
  // AIR (on only, RC-7): every ready row by expected value (rankv), AI ranking's placements included; at most AIR_PITCH_MAX of them a week, the
  // others wait for a later week (still `ready`). Off and shadow: `ready` exactly as it was.
  const isAirRow = (o) => airOn && o.type === 'ai_source' && myProspects.some(y => y.prospect_domain === o.prospect_domain && y.type === 'ai_source' && String(y.origin || '') === 'ai_rank');
  const readyOrdered = airOn ? (() => { let n = 0; return ready.filter(o => !isAirRow(o) || n++ < AIR_PITCH_MAX); })() : ready;
  // P2-10 (BL-B): a row whose stored draft is kept is never a job, and the budget is taken AFTER that filter (the report said to_draft 5
  // while the writer got 2 jobs); a row re-queued in 6c is a job again
  const stillOld = (k) => requeued.has(k) || !(myOutreach.find(o => o.prospect_domain + '|' + o.type === k) || {}).sequence_json;
  // R3-P5 (rules, narrowed 2026-12-12): while the business profile disagrees with itself (devaicon's Sharjah / PK / +971) the plain "fix your
  // business profile first" step is said (report, app), and only what copies the profile waits: brand link texts (the app), listings that show
  // the address (profile_hold counts them) and a pitch whose text quotes the address or phone (LB Draft QA holds it). Every other pitch is
  // written: pitches sign with the mailbox sender (contract 1). A journalist request whose deadline has passed is never written.
  const profileProblems = Array.isArray(p.profile_problems) ? p.profile_problems : [];
  const pastDeadline = (o) => ['press', 'digest'].includes(o.type) && LBB.expired(String(o.deadline || ''), iso);
  const writable = readyOrdered.filter(o => stillOld(o.prospect_domain + '|' + o.type) && !pastDeadline(o));
  const profile_hold = profileProblems.length ? listing_rows.filter(l => LBB.needsProfile(l) && !['linked', 'listed', 'ignored'].includes(l.status)).length : 0;
  const jobs = p.free_only ? [] : writable.slice(0, p.budget).map(({ rankv, ...o }) => o);
  // R3-P4 (contract 12): this week's scorecard row: real referring sites (the latest backlink check), impressions of the pages real links point to
  // (last 28 complete days), links won (the funnel's own won stage), the AI "Named" rate (the latest AI visibility run). Null = not measured yet.
  const scFunnel = LBF.count(finalRows(), [...myProspects, ...prospect_rows], myLedger.filter(l => !junkWhy(l.ref_domain)));
  const linkedPaths = new Set(myLedger.filter(l => l.status !== 'lost' && (l.kind || 'web') === 'web' && !['spam', 'scraper'].includes(String(l.link_type || '')) && !junkWhy(l.ref_domain) && !LK.isAutoReport(l.ref_domain, l) && l.to_url).map(l => pathKey(l.to_url)));
  const scorecard_rows = [LBI.scorecard({ site_id: sid, domain: p.domain, now, snapshots: rows('Load Backlink Snapshots'), vis: rows('Load AI Visibility (LB)'), links_won: scFunnel.total.won, linked: linkedPaths, T: gscT })];
  out.push({ json: { site_id: sid, domain: p.domain, email: p.email, callback_url: p.callback_url, request_id: p.request_id, on_demand: p.on_demand, free_only: p.free_only, checked_at: iso,
    outreach_rows, prospect_rows, listing_rows, impact_rows: only ? [] : impact_rows, scorecard_rows: only ? [] : scorecard_rows, jobs, fixes, regated, facts_key: fkNow, only,
    // R3-P2 (contract 9): what became of the one prospect a person asked a pitch for (the row itself is what the app shows)
    pitch: only ? (() => { const k = (o) => LK.sameSite(o.prospect_domain, only.prospect_domain) && o.type === only.type; const row = finalRows().find(k) || null; const was = outreach.find(o => o.site_id === sid && k(o)) || {};
      const state = jobs.some(k) ? 'to_draft' : row && !outreach_rows.some(k) && (row.sequence_json || IN_TALKS.has(String(row.status || ''))) ? 'exists' : row ? String(row.status || '') : 'not_read';
      return { prospect_domain: only.prospect_domain, type: only.type, state, reason: row && state !== 'to_draft' ? String(row.fit_reason || '').slice(0, 300) : '', target_url: row ? String(row.target_url || '') : '', had_draft: !!was.sequence_json }; })() : null,
    profile_problems: profileProblems.map(x => x.message), profile_step: profileProblems.length ? LBB.PROFILE_STEP : '', expert_new,   // R3-P5
    // BL-B (contract 3): what the report's funnel counts - every row of the site after this run's verdicts (the gates above ran on them), the
    // prospects' own statuses, and the referring sites our own check found live (rel follow, no noindex); LB Report puts the writer's rows on top
    funnel_base: { rows: finalRows().map(o => ({ prospect_domain: o.prospect_domain, type: o.type, status: o.status, reason_code: o.reason_code || '', fit_reason: String(o.fit_reason || '').slice(0, 300), checks_json: (() => { const c = jlq(o.checks_json, {}); return JSON.stringify({ won: c.won || undefined, todo: c.todo || undefined }); })(), page_url: o.page_url || '' })),
      prospects: [...myProspects, ...prospect_rows].map(x => ({ prospect_domain: x.prospect_domain, type: x.type, status: x.status || '', contacted_at: x.contacted_at || '' })),
      live: myLedger.filter(l => String(l.verify || '') === 'found' && !/\b(nofollow|ugc|sponsored)\b/i.test(String(l.rel || '')) && !(l.noindex === true || /^(true|1)$/i.test(String(l.noindex || ''))) && !/^(lost|gone)$/i.test(String(l.status || '')) && !junkWhy(l.ref_domain)).map(l => ({ ref_domain: l.ref_domain, verify: 'found', rel: l.rel || '', status: l.status || '' })) }, asset_ideas, won_checks,
    cache_row: { key: 'linkbld:' + sid, kind: 'linkbld', site_id: sid, value: JSON.stringify({ ...p.state, listings_at: p.due.listings ? iso : p.state.listings_at, resources_at: p.due.resources ? iso : p.state.resources_at, wayback_at: p.due.wayback ? iso : p.state.wayback_at, broken_at: p.due.broken ? iso : p.state.broken_at,
      podcasts_at: p.due.podcasts ? iso : p.state.podcasts_at, assets_at: p.due.assets ? iso : p.state.assets_at, last_run: iso }), updated_at: iso },
    summary: { press: press.length, digests: outreach_rows.filter(o => o.type === 'digest' && o.status !== 'not_fit').length,
      podcasts: outreach_rows.filter(o => o.type === 'podcast' && o.status !== 'not_fit').length, podcasts_read: second.filter(o => o.r.site_id === sid && o.r.kind === 'podcast_site').length,
      asset_ideas: asset_ideas.length, asset_pages: compPages.length, qualified: outreach_rows.filter(o => !['not_fit', 'fix'].includes(o.status)).length, not_fit: outreach_rows.filter(o => o.status === 'not_fit').length, needs_contact: outreach_rows.filter(o => o.status === 'needs_contact').length,
      ready: ready.length, to_draft: jobs.length, redirects: fixes.length, listings_missing: listing_rows.filter(l => l.status === 'missing' || l.status === 'unknown').length, listings_to_check: listing_rows.filter(l => l.status === 'unknown').length,   /* BL-B P2-9: an unknown listing is a to-do too */ listings_linked: listing_rows.filter(l => l.status === 'linked').length,
      impact_reads: impact_rows.filter(r => r.kind === 'link' && !['too_early', 'cant_tell'].includes(r.verdict)).length,
      page_changes: impact_rows.filter(r => r.kind === 'page_change').length,
      change_reads: impact_rows.filter(r => r.kind === 'page_change' && !['too_early', 'cant_tell'].includes(r.verdict)).length,
      // B11-2: what our own re-read of the won links found. `won_unchecked` is deliberately its own number: a bot wall is not a lost link.
      won_checked: won_checks.length, won_live: won_checks.filter(w => w.state === 'live').length, won_at_risk: won_checks.filter(w => w.state === 'at_risk').length,
      won_lost: won_checks.filter(w => w.state === 'lost').length, won_unchecked: won_checks.filter(w => w.state === 'not_checked').length,
      // CR17-E (195): new wins (a site we wrote to now links), "won" rows that were not wins, pitches waiting for a page of yours
      won_new: won_checks.filter(w => w.new_win).length, won_corrected: won_checks.filter(w => w.state === 'not_won').length, no_page: outreach_rows.filter(o => o.status === 'held').length,
      // BL-B: the client's own to-dos (directories, lists), held drafts healed or re-queued, farms refused
      todo: finalRows().filter(o => o.status === 'todo').length, todo_new: outreach_rows.filter(o => o.status === 'todo' && (myOutreach.find(m => kOf(m) === kOf(o)) || {}).status !== 'todo').length,
      profile_hold, expert_new: expert_new.length, brand_links: listing_rows.filter(l => l.category === 'brand').length, brand_linked: listing_rows.filter(l => l.category === 'brand' && l.status === 'linked').length,   // R3-P5
      regated: regated.length, regated_drafted: regated.filter(x => x.ok).length, requeued: requeued.size, farms_refused: outreach_rows.filter(o => /link-farm, scraper or spam site in your own link data/.test(String(o.fit_reason || ''))).length } } });
}
return out.length ? out : [{ json: { skip: true } }];
