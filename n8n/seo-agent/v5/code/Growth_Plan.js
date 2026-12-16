// AI Growth plan (v4.12, AI_GROWTH_SPEC.md; weekly in each website's own cycle, after the AI Visibility Tracker and the Site Tracker, and on demand): the work that
// gets a site named and cited in AI answers, not only measured. Per site with AI visibility and the growth loop on:
//   * key pages to check this week (can an assistant read and quote them: the AI Readiness step) — pages AI cited, the targets' pages, written and
//     ladder pages, the pages Search Console shows most, the homepage; each page about once a month, never-checked ones first;
//   * pages to send to Bing (the index Bing and Microsoft Copilot answer from) and to notify through IndexNow (Bing, Yandex, Naver, Seznam, Yep, Amazon — not
//     Google): new or updated pages, and key pages Bing has not crawled — plus (B9-2) the pages submitted in earlier runs whose outcome nobody ever looked up;
//   * the questions to win (seo_ai_targets): every lost question of the latest AI visibility run becomes a target — a new answer page, or a
//     refresh of the page the site already has for it — which the Content Cadence writes (ai_pages_month, default 2);
//   * the earned-media list: the exact third-party pages AI cited in answers that did not name the business (articles, lists, reviews, threads),
//     fetched next to see whether they name the business or its competitors (the strongest lever on AI mentions: earned media);
//   * the monthly entity check (Wikidata).
// B-G2 (2026-10-15, FIX_PLAN §3.16; INVARIANTS rule 2): the stored ladder rungs reached this plan with no gate, so a rung that is a
// competitor's brand or a government portal became a "question to win" and then a page the Content Cadence writes. The same shared
// read-path gate R16 built now runs here (FITR, _fit_gate.js) before any rung is read for a target, a key page or a submission.
/*__MONITOR_SITES__*/
/*__SITE_MODEL__*/
/*__FIT_GATE__*/
/*__LADDER_RULES__*/
/*__SITE_PAGES__*/
/*__DUP_TARGETS__*/
/*__AI_QUESTION__*/
const CONFIG = { audit_per_week: 12, recheck_days: 25, max_key_pages: 40, submit_max: 50, resubmit_days: 30, recent_days: 8, earned_fetch: 10, max_targets: 6, refresh_after_days: 90,
  win_min_answers: 2, follow_up_days: 45, follow_up_max: 15, decay_runs: 3, stale_writing_days: 14,   // B9-2 / B9-4 / B9-5 / B9-6 (benchmark area 9): what became of a submission, what a win needs, a page AI has stopped citing, and a page run that never produced a page
  stage_weight: { decision: 1, consideration: 0.8, awareness: 0.6 } };
// 2026-10-19 (SCHEDULING_KEYWORDS_PLAN.md §4.4 / §4.5): a cycle run (`trigger: 'cycle'`) is a scheduled run for one site (AI visibility and AI growth
// switched off are honoured); the monthly Wikidata check comes only from the `monthly` the Cycle Dispatcher passes. Outside a cycle it is
// monthly in the WEBSITE's calendar (its time zone, seo_cycles.tz), not the UTC month.
const { list, on_demand, want, total, cycle, cycle_why } = monitorSites('ai');
const sites = on_demand ? list : list.filter(s => s.settings.ai_visibility && s.settings.growth);
if (!sites.length) return [{ json: { nothing_to_do: true, cycle, reason: cycle ? (cycle_why || (list.length ? 'the AI growth loop is switched off for ' + list[0].domain + ', so this cycle job runs nothing' : 'nothing to run for this cycle')) : on_demand ? 'no site matches "' + want + '"' : (total ? 'the AI growth loop is off for every site' : 'no sites yet') } }];
const cycleRows = rowsOf('Load Cycles');   // 2026-10-19: each website's time zone
const vis = rowsOf('Load AI Visibility'), answers = rowsOf('Load AI Answers'), prompts = rowsOf('Load AI Prompts'), logs = (() => { try { return $('Load Content Log').all().map(i => i.json).filter(r => r && typeof r === 'object' && !r.error && Object.keys(r).length); } catch (e) { return []; } })(),   /* INV1 F8 (INVARIANTS rule 4): the content log is the evidence a target is written, read by name */ qh = rowsOf('Load Query History'),
  pagesStored = rowsOf('Load AI Pages'), targetsStored = rowsOf('Load AI Targets'), invAll = rowsOf('Load Pages (Growth)'), growthRows = rowsOf('Load AI Growth'), cache = rowsOf('Load Cache (Growth)'), ladders = rowsOf('Load Ladders'),
  indexAllG = rowsOf('Load Index Pages (Growth)');   // CR26 fix round (M4): Index coverage's rows, so SP.settle waits for Google's crawl here too
const now = new Date(); const iso = now.toISOString(); const month = iso.slice(0, 7);
const parse = (t, d) => { try { const v = JSON.parse(t || ''); return v == null ? d : v; } catch (e) { return d; } };
const days = (d) => d ? (now - new Date(d)) / 864e5 : Infinity;
const hostOf = (u) => { const m = String(u || '').match(/^https?:\/\/(?:[^@\/?#]*@)?([^\/?#:]+)/i); return m ? m[1].toLowerCase().replace(/^www\./, '') : ''; };
const keyOf = (u) => { const m = String(u || '').trim().match(/^https?:\/\/(?:www\.)?([^\/?#]+)([^?#]*)/i); if (!m) return ''; const path = (m[2] || '/').replace(/\/+$/, '') || '/'; return m[1].toLowerCase() + path; };   // host-agnostic (www or not)
const pathOfU = (u) => { const m = String(u || '').trim().match(/^https?:\/\/[^\/?#]+([^?#]*)/i); return m ? (m[1] || '/') : ''; };   // as the site writes it (trailing slash kept: Bing / IndexNow get the real address)
const toks = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 2 && !['the', 'and', 'for', 'with', 'what', 'how', 'which', 'are', 'can', 'does', 'your', 'you', 'that', 'this', 'from', 'into', 'best'].includes(w));
const overlap = (a, b) => { const A = new Set(toks(a)), B = new Set(toks(b)); if (!A.size || !B.size) return 0; let k = 0; for (const x of A) if (B.has(x)) k++; return k / A.size; };   // share of the target keyword's words found in the other text
const hex = (len) => { let s = ''; while (s.length < len) s += Math.floor(Math.random() * 16).toString(16); return s; };
const qid = (q) => { let h = 5381; for (const ch of String(q || '').toLowerCase().replace(/\s+/g, ' ').trim()) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0; return 'q' + h.toString(36); };   // a stable id for a question stored without one (runs before v4.12)
const GOV = /(^|\.)(gov|gob|gouv|govt|mil)(\.[a-z]{2})?$|(^|\.)gov\.[a-z]{2}$|(^|\.)europa\.eu$|(^|\.)(un|who|oecd|worldbank|imf)\.org$/i;
const REVIEW = /(^|\.)(g2\.com|capterra\.[a-z.]+|clutch\.co|goodfirms\.co|trustpilot\.com|softwareadvice\.com|getapp\.com|trustradius\.com|sourceforge\.net|gartner\.com|yelp\.[a-z.]+|tripadvisor\.[a-z.]+|bayut\.com|designrush\.com|sortlist\.[a-z.]+|themanifest\.com|upcity\.com)$/i;
const FORUM = /(^|\.)(reddit\.com|quora\.com|stackexchange\.com|stackoverflow\.com|news\.ycombinator\.com)$|^(community|forum|forums|discuss)\./i;
const VIDEO = /(^|\.)(youtube\.com|youtu\.be|vimeo\.com|tiktok\.com)$/i;
const SOCIAL = /(^|\.)(linkedin\.com|facebook\.com|x\.com|twitter\.com|instagram\.com|medium\.com)$/i;
const WIKI = /(^|\.)(wikipedia\.org|wikidata\.org)$/i;
const NEWS = /(^|\.)(reuters\.com|bloomberg\.com|forbes\.com|cnbc\.com|bbc\.co\.uk|ft\.com|wsj\.com|gulfnews\.com|khaleejtimes\.com|thenationalnews\.com|zawya\.com|arabianbusiness\.com|gulfbusiness\.com|techcrunch\.com|theverge\.com|businessinsider\.com|economictimes\.indiatimes\.com|livemint\.com)$/i;
const LISTY = /\b(best|top\s?\d+|\d+\s(best|top)|alternatives?|vs\.?|versus|compared?|comparison|leading|list of|providers? in|companies in|ranked|review(s|ed)?)\b/i;
const kindOf = (host, title, url, comps) => comps.some(c => host === c || host.endsWith('.' + c)) ? 'competitor' : WIKI.test(host) ? 'encyclopedia' : (GOV.test(host) || (typeof CMP === 'object' && !!CMP && typeof CMP.regulator === 'function' && CMP.regulator(host))) ? 'official' : FORUM.test(host) ? 'forum' : VIDEO.test(host) ? 'video'
  : SOCIAL.test(host) ? 'social' : REVIEW.test(host) ? 'review' : LISTY.test(title + ' ' + String(url).replace(/[-_\/]/g, ' ')) ? 'list' : (NEWS.test(host) || /\/(news|press)\//i.test(url)) ? 'news' : 'article';
// F-37 (AIR P3, 2026-11-06, prod review 2026-10-31): the client's best-cited question was set aside as "not a search to target": its keyword
// ("ms 365 ...") read as a category word and a number, so the gate called it too broad. Inside AI Growth only (owner decision D13: the shared
// fit gate does not change), a question refused for its TOPIC is judged again on the same keyword with the buyers' spellings written out, then
// on the full question; and a question whose page is the client's own (AI cites it for this question, or it is a ladder or written page) is
// never set aside. A refusal for another reason (a competitor's brand, a government body, a portal) is never rescued.
const GROWTH_SYN = [[/\bms[\s-]?365\b/g, 'microsoft 365'], [/\bm365\b/g, 'microsoft 365'], [/\bo365\b/g, 'office 365'], [/\bms[\s-]+office\b/g, 'microsoft office'],
  [/\bms[\s-]+dynamics\b/g, 'microsoft dynamics'], [/\bms[\s-]+teams\b/g, 'microsoft teams'], [/\bms[\s-]+azure\b/g, 'microsoft azure'], [/\bms[\s-]+power[\s-]?bi\b/g, 'microsoft power bi']];
const growthSyn = (t) => GROWTH_SYN.reduce((x, [re, to]) => x.replace(re, to), String(t || '').toLowerCase().replace(/\s+/g, ' ').trim());
const TOPIC_REASONS = ['too broad', 'off topic'];
// the full question as a search: its scaffolding ("is", "or do I need", "for my company", "who can") is not part of what it asks about
const QSTOP = new Set(('is are am was were be an a the or and but do does did i we you our my your me us it its this that there any some need needs want get find help move use '
  + 'should can could would will who what which how why when where whom whose really actually still also else just even ever very much many more most best top good right way ways '
  + 'vs versus compare compared than then into from with without about of to in on at by for one ones other another separate own').split(/\s+/).filter(Boolean));
const questionSearch = (q) => [...new Set(growthSyn(q).replace(/[^a-z0-9&+ ]+/g, ' ').split(/\s+/).filter(w => w && !QSTOP.has(w)))].join(' ');
const OWN_PAGE = ['cited', 'ladder', 'written', 'same_search'];   // INV1 F2: a page that owns the question's own search is the client's own answer too   // pageFor's sources that are the client's own answer to the question (not a page that merely ranks)
const out = [];
for (const s of sites) {
  const dom = s.domain; const ours = (u) => { const h = hostOf(u); return h === dom || h.endsWith('.' + dom); };
  // AIR (P3 guard, CONTRACTS.md §4): with AI ranking ON for this site, the target rows AIR owns (origin 'ai_rank') are left alone here - AIR writes
  // them. In off or shadow they are re-written as AI Growth rows (origin null), which is the per-site rollback. No row carries the origin before AIR.
  const airOn = !!(s.settings && s.settings.rank && s.settings.rank.mode === 'on');
  // D15: the host the site really serves (www or not) comes from the one site model (SITE_MODEL_SPEC.md), which resolved it from the homepage,
  // its canonical tag and the site's own live URLs. Bing and IndexNow refuse addresses on another host than the site's. With no model yet
  // (the weekly Site Tracker has not run for this site), the model is built here from the same live URLs the old vote used.
  const seen_hosts = [...qh.filter(q => q.site_id === s.site_id && q.page).map(q => q.page), ...logs.filter(l => normD(l.domain) === dom && l.published_url).map(l => l.published_url)].filter(u => ours(u));
  const site_model = SM.stored(s) || SM.from({ site_id: s.site_id, domain: dom }, { seen_hosts });
  const site_host = site_model.canonical_host || dom;
  const normU = (u) => { const k = keyOf(u); return k ? SM.siteUrl(site_model, pathOfU(u)) : ''; };
  const visMine = vis.filter(x => x.site_id === s.site_id).sort((a, b) => String(b.checked_at).localeCompare(String(a.checked_at)));
  const v = visMine[0] || null;
  // B9-4 (2026-10-15, benchmark area 9): a win used to be "the question is not in the latest run's gap list" — one observation, and
  // brand lists come back the same less than 1% of the time (SparkToro, in CRITERIA 4A). The answers of the last 8 days (the weekly
  // run AND the daily pulse write them) are what a win is measured on: how many answers named the business, out of how many answered.
  const myAns = answers.filter(a => a.site_id === s.site_id);
  const obsOf = (pid) => { const rows = myAns.filter(a => String(a.prompt_id || '') === String(pid || '') && (a.answered === true || a.answered === 'true'));
    const named = rows.filter(a => a.mentioned === true || a.mentioned === 'true');
    return { answers: rows.length, named: named.length, engines: [...new Set(rows.map(a => a.engine))], named_engines: [...new Set(named.map(a => a.engine))],
      last: rows.reduce((m, a) => String(a.checked_at || '') > m ? String(a.checked_at || '') : m, '') }; };
  const obsLine = (o) => o.answers ? 'named in ' + o.named + ' of ' + o.answers + ' answers in the last 8 days' + (o.named_engines.length ? ' (' + o.named_engines.join(', ') + ')' : '') : 'not asked in the last 8 days';
  // B9-5: a page AI used to cite and has stopped citing is the best refresh there is — measured from our own stored weekly runs.
  const citedRuns = visMine.slice(0, 6).map(r => ({ at: r.checked_at, set: new Set((parse(r.pages_json, []) || []).map(x => keyOf(x && (x.url || x.u) || ''))) }));
  const decayOf = (url) => { const k = keyOf(url); if (citedRuns.length < CONFIG.decay_runs || !k) return null;
    const hit = citedRuns.map(r => r.set.has(k)); if (hit[0] || hit[1]) return null;   // still cited in one of the last two checks: nothing to say
    const earlier = hit.slice(2).filter(Boolean).length; if (earlier < 2) return null;
    const last = citedRuns.slice(2).find(r => r.set.has(k));
    return { runs: citedRuns.length, cited_in: earlier, missed: 2, last_cited: last ? String(last.at || '').slice(0, 10) : '' }; };
  const gaps = v ? parse(v.gaps_json, []) : []; const cited = v ? parse(v.pages_json, []) : []; const compRows = v ? parse(v.competitors_json, []) : [];
  const comps = [...new Set([...s.settings.competitors, ...compRows.filter(c => c && /\./.test(c.domain || '')).map(c => c.domain)])];
  const myPrompts = prompts.filter(p => p.site_id === s.site_id); const promptOf = new Map(myPrompts.map(p => [p.prompt_id, p]));
  const slog = logs.filter(l => normD(l.domain) === dom); const lrowsAll = ladders.filter(l => normD(l.domain) === dom);
  // CR26 fix round (REVIEW_ENGINE M4 / M3): ONE settle reading per page, with the SAME inputs as the Rank Tracker and the Content Cadence (content
  // log, ladder rows, Index coverage's rows); the key pages carry it, so Growth Metrics never advises refreshing a page that settles
  const idxSiteG = indexAllG.filter(r => r && (r.site_id === s.site_id || (!r.site_id && normD(r.domain) === dom)));
  const settleMemoG = new Map(); const settleOfG = (u) => { const k = keyOf(u); if (!settleMemoG.has(k)) settleMemoG.set(k, SP.settle(u, { logs: slog, ladders: lrowsAll, index_rows: idxSiteG, now: iso })); return settleMemoG.get(k); };
  // B-G2: the read-path gate, before a rung can become a key page, a target's page or the ladder page a question is handed to.
  const fitCtx = FITR.ctx({ own_domain: dom, competitors: comps, heads: lrowsAll.map(l => l.head_keyword), services: SM.services(site_model) });
  const fitG = FITR.rungs(lrowsAll, fitCtx, { where: 'AI growth targets' });
  const lrows = fitG.keep; const set_aside = fitG.set_aside;
  // keyword-first R-K4 (2026-10-19, SCHEDULING_KEYWORDS_PLAN.md §5.1): the target's OWN keyword passes the gate too, not only the rungs it may be
  // handed to. On 2026-10-19 a CRM-only site (no ladder, no Dynamics 365 among its services) got the AI refresh target "dynamics 365 finance
  // operations partner uae", and the Content Cadence wrote it. The topics are what the client chose and sells: the ladder heads, the rungs the
  // gate kept and the site model's services (the client's declared services included); a refused target is stored `set_aside` with its reason.
  // the services from the stored model AND from the site row itself: a site the weekly Site Tracker has not modelled yet has no stored model,
  // but its row already carries what the client declared (declared_services) and any services read so far
  const targetSvc = [...new Set([...SM.services(site_model), ...SM.services(SM.from(s, {}))].map(x => String(x || '').trim()).filter(Boolean))];
  // F-REH (2026-10-20): the services the client DECLARED, apart: a product category they named (crm, erp, payroll...) is positive topic evidence
  const targetDeclared = [...new Set([...((site_model || {}).declared_services || []), ...((SM.from(s, {}) || {}).declared_services || [])].map(x => String(x || '').trim()).filter(Boolean))];
  // client reports 2026-11-16 (devaicon.com, INV1 F9): "ai project engagement models" was set aside as "0% of its own words match" while the
  // client has /services/engagement-models, wrote it through the app and the AI panel itself chose that topic. The topics a question is judged
  // against now also hold what the client works on: the focus topics of its ACTIVE questions that come from a ladder, its own pages or itself
  // (never a market or a discovery topic), the searches of the pages it published with us, and the titles of its main menu pages (not the
  // utility ones). Only the TOPIC reasons can change ("off topic", "too broad"): another company's brand, a government body, a job search, a
  // portal and another market do not read the topics, so they are refused exactly as before.
  const UTIL_NAV = /^(home|about|about us|contact|contact us|blog|news|careers?|jobs|privacy|terms|faq|faqs|login|sign in|team|our team|pricing)$/i;
  const titleOwnG = (t) => String(t || '').split(/\s[|\u2013\u2014]\s|\s-\s/)[0].trim();
  const ownTopics = [...new Set([
    ...myPrompts.filter(p => String(p.status || 'active') !== 'retired' && ['active', 'core'].includes(String(p.focus_state || ''))
      && (/^ladder:/.test(String(p.focus_source || '')) || ['page', 'client', 'custom', 'owner'].includes(String(p.focus_source || '')) || p.pinned === true || p.pinned === 'true')).map(p => String(p.focus_topic || '')),
    ...slog.filter(l => String(l.published_url || '').trim() && String(l.status || '') === 'published').map(l => String(l.keyword || '')),
    ...(((site_model || {}).nav_pages) || []).map(n => titleOwnG(n && n.title)).filter(t => t && !UTIL_NAV.test(t))].map(x => String(x || '').toLowerCase().trim()).filter(Boolean))];
  const targetCtx = FITR.ctx({ own_domain: dom, competitors: comps, heads: lrowsAll.map(l => l.head_keyword), services: targetSvc,
    topics: [...new Set([...lrowsAll.map(l => String(l.head_keyword || '')), ...lrows.map(l => String(l.keyword || '')), ...targetSvc].map(x => String(x || '').trim()).filter(Boolean))],
    topic_label: 'what this website sells and the keywords you chose' });
  // review 2026-11-16 (M1): the client's own topics widen the TOPIC test only. The gate reads its topics for more than that (a vendor named in
  // them counts as the client's own, and the job rule asks what the topics sell), so one published "dynamics 365 vs odoo" page let "best odoo
  // partner uae" through. Every question is judged on the base context first; only a refusal for its topic is judged again with the wider
  // topics, and then the vendor rule is asked once more with the base context's declared side, exactly as the base gate would have.
  const targetCtxWide = { ...targetCtx, topics: [...new Set([...(targetCtx.topics || []), ...ownTopics])] };
  const baseDecl = fitDeclared(targetCtx);
  const gateG = (kw) => { const g0 = fitGate(kw, targetCtx); if (g0.ok || !TOPIC_REASONS.includes(g0.reason) || !ownTopics.length) return g0;
    const gw = fitGate(kw, targetCtxWide); if (!gw.ok) return g0;
    const low0 = ' ' + String(kw || '').toLowerCase() + ' ';
    const v = FIT_COMPARE.test(low0) ? null : fitVendor(fitTokens(kw), baseDecl, fitLabels(dom, []));
    if (v) return { ok: false, reason: 'other brand', detail: 'names ' + v.name + ', another company\'s product or firm, which is not among what you sell' };
    return { ...gw, own_topics: true }; };
  const targets_set_aside = [];
  // F-KW (2026-10-20, finding 2): with fewer than 12 topic words on file the gate refuses nothing ("no evidence, no refusal"), so a site that
  // lists two services passed every question. Such a target is not called on topic: it says there is not enough information to judge, it is
  // listed here, and the Content Cadence only ever suggests it (it writes on its own only with positive topic evidence).
  const targets_unjudged = [];
  const sqAll = qh.filter(q => q.site_id === s.site_id && q.page); const lastPeriod = sqAll.reduce((m, q) => String(q.period_end || '') > m ? String(q.period_end || '') : m, '');
  const sq = sqAll.filter(q => String(q.period_end || '') === lastPeriod);   // the latest Search Console period only
  const stored = new Map(pagesStored.filter(p => p.site_id === s.site_id).map(p => [keyOf(p.url), p]));
  // ---- key pages ----
  const key = new Map();
  const addPage = (url, kind, why, extra = {}) => { if (!ours(url)) return; const k = keyOf(url), u = normU(url); if (!k) return; const x = key.get(k) || { url: u, kind, why, cited_by: [], questions: [] }; if (pathOfU(url) === '/' || pathOfU(url) === '') { x.kind = 'home'; x.why = 'homepage'; } if (extra.cited_by) x.cited_by = [...new Set([...x.cited_by, ...extra.cited_by])]; if (extra.question) x.questions = [...new Set([...x.questions, extra.question])].slice(0, 5); key.set(k, x); };
  for (const c of cited) addPage(c.url, 'cited', 'AI cites it', { cited_by: c.engines || [] });
  for (const l of slog.filter(l => l.published_url)) addPage(l.published_url, 'content', 'written by the agent: "' + l.keyword + '"');
  for (const l of lrows.filter(l => l.target_url && (l.status === 'published' || l.page_exists === true || l.page_exists === 'true'))) addPage(l.target_url, 'ladder', 'keyword ladder page: "' + l.keyword + '"');
  const byPage = new Map(); for (const q of sq) { const u = normU(q.page); if (!u) continue; const same = [...byPage.keys()].find(y => keyOf(y) === keyOf(u)) || u; byPage.set(same, (byPage.get(same) || 0) + (Number(q.impressions) || 0)); }
  [...byPage.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([u, imp]) => addPage(u, 'search', imp.toLocaleString('en-GB') + ' Google impressions'));
  addPage(SM.siteUrl(site_model, '/'), 'home', 'homepage');
  // ---- the questions to win (targets) ----
  // client reports 2026-11-16 (INV1 F5 / F2): the site's page inventory (seo_pages: address, title, H1) with its pages from the menu, the ladders
  // and the content log, so a page is judged by what it is about. A page aimed at another market's search never answers this market's question
  // (the Dubai question was matched to the Pakistan page), and a question whose own search a page of this market already owns is a refresh of
  // that page, never a second page (DUP, the rule of Parse Verdict).
  const market = String(s.country || (site_model || {}).country || '');
  const invMine = (() => { const m = new Map(); const add = (u, title, h1) => { const k = keyOf(u); if (!k || !ours(u)) return; const x = m.get(k) || { url: normU(u), title: '', h1: '' }; if (!x.title && title) x.title = String(title); if (!x.h1 && h1) x.h1 = String(h1); m.set(k, x); };
    for (const r of invAll) if ((r.site_id === s.site_id || normD(hostOf(r.url)) === dom) && !((Number(r.http_status) >= 300 && Number(r.http_status) < 400) || Number(r.http_status) === 404 || Number(r.http_status) === 410)) add(r.url, r.title, r.h1);
    for (const r of pagesStored.filter(p => p.site_id === s.site_id)) add(r.url, r.title, '');
    for (const n of ((site_model || {}).nav_pages || [])) add(n && n.url, n && n.title, '');
    for (const p of SP.ownPages(slog, lrows, { domain: dom }).filter(p => p.kind === 'published')) add(p.url, p.title, p.h1);   // CR23 (RC3): our published pages, the day we see them
    return [...m.values()]; })();
  // CR23 (D9): a page a ladder row holds, or that we published for a search, is never offered for ANOTHER search's question (it would rewrite it)
  const ownG = { ladders: lrowsAll, logs: slog, market, domain: dom };   // AI Growth loads no ladder settings: an archived ladder's page still counts as owned here (the safe side)
  // CR23 fix round (REVIEW_ENGINE M5): ONE ownership rule for an AI question's page, SP.mayRefresh with the AI-question source (the page's own
  // search, a supporting / merged search, or a question asked ABOUT the page's search); F's second rule (pageOwners / otherSearch, every
  // keyword ever published at the address counted as an owner) is gone, so the cadence, the AI ranking plan and AI Growth agree
  const okFor = (u, keyword) => SP.mayRefresh(u, keyword, { ...ownG, market, source: 'ai' }).ok;
  const invTitle = new Map(invMine.map(x => [keyOf(x.url), x]));
  const farMarket = (keyword, u, alsoTitle) => { const x = invTitle.get(keyOf(u)) || { url: u, title: '', h1: '' }; return market ? DUP.otherMarket(keyword, { url: u, title: [x.title, alsoTitle || ''].filter(Boolean).join(' '), h1: x.h1 }, market) : null; };
  const isHeadRow = (l) => LRU.isHeadRow(l);   // review 2026-11-16 (L5): the one rule
  // CR23-F: one search for two keywords: the question rule (scaffolding out, places as their market) or the ladder's same-search rule (E1 makes
  // LRU.sameSearch market-aware, PLAN D2: the third argument is ignored by the older two-argument rule)
  // PLAN D2: the words naming the website's OWN country are dropped, a city stays a search of its own ("crm service provider dubai" and "... abu
  // dhabi" are two searches; "best crm service providers in the uae" and "crm service provider uae" are one). E1's LRU.sameSearch(a, b, market) is
  // that rule once it lands; until then the city check below keeps the question rule (which reads every UAE place as the UAE) from merging cities.
  const OWN_COUNTRY_WORDS = { AE: ['uae', 'u.a.e', 'united arab emirates', 'the emirates'], SA: ['ksa', 'saudi', 'saudi arabia'], GB: ['uk', 'united kingdom', 'britain', 'great britain'], US: ['us', 'usa', 'united states', 'america'] };
  const mIsoQ = (() => { const m = String(market || '').trim(); if (/^[A-Za-z]{2}$/.test(m)) return m.toUpperCase(); const cs = (LRU.CFG && LRU.CFG.countries) || {}; return Object.keys(cs).find(k => String(cs[k]).toLowerCase() === m.toLowerCase()) || ''; })();
  const ownCountryQ = new Set([String(LRU.countryName ? LRU.countryName(mIsoQ) : '').toLowerCase(), ...(OWN_COUNTRY_WORDS[mIsoQ] || [])].filter(Boolean));
  const cityKeyQ = (kw) => { let ps = []; try { ps = typeof fitPlaces === 'function' ? fitPlaces(kw) : []; } catch (e) { ps = []; } return ps.map(p => String(p.word || '').toLowerCase()).filter(w => w && !ownCountryQ.has(w)).sort().join('|'); };
  // CR23 integration (HANDOFF_F (4)): the kit's market-aware rule first (E1, PLAN D2: cities stay searches of their own), then the question rule
  // (scaffolding such as "best" / "top" out) only when both name the same cities
  const sameSearchQ = (a, b) => !!String(a || '').trim() && !!String(b || '').trim() && (LRU.sameSearch(a, b, market) || (cityKeyQ(a) === cityKeyQ(b) && LRU.sameQuestion(a, b)));
  // CR23-F (client report 2026-11-23, techand.ai; INV_1 T4 / G5): a question is never parked on a page of ANOTHER search (the ERP cost question
  // "dynamics erp cost uae" was matched to our CRM guide /insights/dynamics-365-crm-uae). CR23 fix round (M5): that is okFor above, the one rule.
  // LR28-A (build section 214; production 2026-11-27, techand.ai questions 16 and 35): AI cites the home page for almost every question, so the home
  // page was taken as "the page to refresh" for "best crm service provider uae" and "ms 365 erp choose" while the site has a page for each search
  // (/crm-service-provider-uae, /ms-365-erp-uae). The Content Cadence never rewrites the home page (only suggests it), so both questions sat
  // queued for a month and the client was told to refresh the home page for a CRM search. The home page is never a question's page here: the
  // page that holds the search is found below, else the question gets a page of its own.
  const notHome = (u) => { const p = pathOfU(u); return !!p && p !== '/'; };
  // LR28-A (section 214; production 2026-11-27, devaicon /ai-automation-services-pakistan 301 since 11-07, /capabilities/consulting-transformation
  // 301, techand /dynamics-365-business-central-uae 308): Google still shows moved addresses for a few weeks, so they came in as "ranks for related
  // searches" and as stored key pages. An address the page inventory reads as moved or gone (its newest reading, the site model's rule) is never
  // a question's page: the page it moved to is.
  const notLiveG = (() => { const mine = invAll.filter(r => r && r.url && (r.site_id === s.site_id || normD(hostOf(r.url)) === dom));
    const m = SM.withPages({ pages: [] }, mine); return new Set(SM.pages(m).filter(p => SM.isGone(p) || SM.isMoved(p)).map(p => keyOf(p.url))); })();
  const usableG = (u) => notHome(u) && !notLiveG.has(keyOf(u));
  const pageFor = (keyword, question, pid) => {
    const fromAi = cited.find(c => usableG(c.url) && answers.some(a => a.site_id === s.site_id && a.prompt_id === pid && String(a.our_urls || '').includes(String(c.url || '').replace(/^https?:\/\/(www\.)?/, ''))) && !farMarket(keyword, c.url, c.title) && okFor(c.url, keyword));
    if (fromAi) return { url: normU(fromAi.url), how: 'AI cited it for this question', src: 'cited' };
    let best = null; for (const [u, imp] of byPage) { if (!usableG(u) || usedPages.has(keyOf(u)) || farMarket(keyword, u) || !okFor(u, keyword)) continue; const qs = sq.filter(q => keyOf(q.page) === keyOf(u)); const o = Math.max(0, ...qs.map(q => wcover(keyword, q.query))); if (o >= 0.7 && (!best || o * Math.log10(10 + imp) > best.s)) best = { url: u, s: o * Math.log10(10 + imp), how: 'ranks on Google for related searches', src: 'search' }; }
    if (best) return best;
    const lr = lrows.find(l => l.target_url && usableG(l.target_url) && !usedPages.has(keyOf(l.target_url)) && (l.status === 'published' || l.page_exists === true || l.page_exists === 'true') && (wcover(keyword, l.keyword) >= 0.6 || LRU.questionPage(keyword, l, market)) && !farMarket(keyword, l.target_url, l.keyword) && okFor(l.target_url, keyword)); if (lr) return { url: normU(lr.target_url), how: 'keyword ladder page', src: 'ladder' };
    const lg = slog.find(l => l.published_url && usableG(l.published_url) && !usedPages.has(keyOf(l.published_url)) && wcover(keyword, l.keyword) >= 0.6 && !farMarket(keyword, l.published_url, l.keyword) && okFor(l.published_url, keyword)); if (lg) return { url: normU(lg.published_url), how: 'page written earlier', src: 'written' };
    // INV1 F2: a page of this market whose title, heading or address carries the question's own search is the page for it
    const own = invMine.length ? DUP.targets(keyword, invMine, { market }).targets.find(t => usableG(t.url) && !usedPages.has(keyOf(t.url)) && okFor(t.url, keyword)) : null;
    if (own) return { url: normU(own.url), how: 'it is already the page for this search, so it is improved for the question rather than a second page written', src: 'same_search' };
    return null;
  };
  // the site's own topic words appear in most of its queries: weight each word by how rare it is (IDF), so a page matches a question by its distinctive words
  const qn = Math.max(1, sq.length); const df = new Map(); for (const q of sq) for (const w of new Set(toks(q.query))) df.set(w, (df.get(w) || 0) + 1);
  const wgt = (w) => Math.log(1 + qn / (1 + (df.get(w) || 0)));
  const wcover = (kw, text) => { const K = [...new Set(toks(kw))], T = new Set(toks(text)); if (!K.length) return 0; const tot = K.reduce((t, w) => t + wgt(w), 0); return tot ? K.filter(w => T.has(w)).reduce((t, w) => t + wgt(w), 0) / tot : 0; };
  const usedPages = new Set();   // one refresh per page: a page matched to a question is not offered for the next one
  const existing = new Map(targetsStored.filter(t => t.site_id === s.site_id).map(t => [t.target_id, t]));
  const airRows = airOn ? [...existing.values()].filter(t => t.origin === 'ai_rank') : [];   // AIR guard: on only
  for (const t of airRows) if (t.page_url) usedPages.add(keyOf(t.page_url));
  // F-38 (AIR P3, 2026-11-06, prod review 2026-10-31): "not updated in 90+ days" was printed for a page the readiness check never read and for a
  // page that shows no date, and a page the agent published ten days earlier was offered for a refresh. A page's date is now the newest of the
  // date the content log recorded when it was published and the update date read on the page; with neither it says so ("no visible date"), and a
  // page published within refresh_after_days is fresh. A page published that recently and not read yet waits for its readiness check.
  const pubAt = (url) => { const k = keyOf(url); let d = ''; for (const l of slog) if (l.published_url && l.published_at && keyOf(l.published_url) === k && String(l.published_at) > d) d = String(l.published_at); return d; };
  const pageDate = (url, pr) => { const lg = url ? pubAt(url) : ''; const pg = pr && pr.updated_on ? String(pr.updated_on) : ''; const d = lg > pg ? lg : pg; return { date: d, from: !d ? '' : d === lg ? 'published' : 'page' }; };
  const logByReq = new Map(slog.filter(l => l.request_id).map(l => [String(l.request_id), l]));   // B9-6: the run a target claims to be written by
  // client reports 2026-11-16 (INV1 F8): a target's state follows the evidence every week, not only when the Content Cadence happens to start
  // a page. devaicon's question 41 still said "being written" days after its page was published; question 37 said "written" for a ladder page
  // of ANOTHER search; app-started AI pages never moved their question at all. settleOf(row, keyword) -> the row as the content log says:
  //   writing + the run's page written / published   -> written (published: `live`, with its address and date)
  //   writing + the run failed                        -> queued again at once (`run_failed`), not after 14 days
  //   writing / written + the page is a LADDER page of another search (the cadence folded the question into it) -> queued again
  //   queued / skipped + a page already written for the question's own search (an app run, no row marked) -> written / live
  const kwKeyG = (k) => String(k || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const heldUrl = (l) => { const m = String((l || {}).qa_reasons || '').match(/https?:\/\/[^\s,;]+/); return m ? m[0].replace(/[.)]+$/, '') : ''; };   // L4: the page a hold named
  const LOG_RANK = { started: 1, not_ready: 2, written: 3, published: 4 };
  const settleOf = (row, keyword) => { const t = { ...row }; const st = String(t.status || ''); if (!st || st === 'won' || st === 'set_aside') return t;
    const kw = keyword || t.keyword || '';
    const lr = t.request_id ? logByReq.get(String(t.request_id)) : null;
    const headOf = (l) => String((lrowsAll.find(r => String(r.ladder_id || '') === String(l.ladder_id || '') && r.head_keyword) || {}).head_keyword || '');
    const otherSearch = (l) => !!l && String(l.source || '') === 'ladder' && !!kw && !!l.keyword && !LRU.questionPage(kw, { keyword: l.keyword, rung: l.rung, head_keyword: headOf(l) }, market);
    // client report 2026-11-17 (CR17 Q2, section 197): a question folded into another search's ladder page: the live page that owns the question's
    // search answers it (AQ.answeredBy, the same rule as AI Target Settle); else the page written for it keeps it once it exists; else queued again
    if ((st === 'writing' || st === 'written') && otherSearch(lr)) {
      const ow = AQ.answeredBy(kw, slog, { market, except: lr.published_url });
      if (ow) return { ...t, status: 'written', request_id: String(ow.request_id || ''), written_at: String(ow.started_at || t.written_at || iso), _settled: 'published', _log: ow };
      if (String(lr.status || '') !== 'published') return { ...t, status: 'queued', request_id: '', written_at: '', _settled: 'other_search', _log: lr }; }
    if (st === 'writing' && lr) { const ls = String(lr.status || '');
      if (ls === 'published' || ls === 'written') return { ...t, status: 'written', written_at: String(lr.started_at || t.written_at || iso), _settled: ls, _log: lr };
      if (ls === 'failed') return { ...t, status: 'queued', request_id: '', written_at: '', _settled: 'failed', _log: lr };
      // review 2026-11-16 (L4): a run HELD for the client's OK wrote no page: the question is not "being written" (and not a run that failed)
      if (ls === 'held') return { ...t, status: 'queued', request_id: '', written_at: '', _settled: 'held', _log: lr }; }
    if (st === 'written' && lr && String(lr.status || '') === 'published') return { ...t, _settled: 'published', _log: lr };
    // review R5 (L3): a question settled at publish time against a page with no run of ours (a rung the client wrote itself, recorded live by
    // publish detection with no request id) has no log row by request id: the live page that answers it (the same rule as the settle) keeps it
    // live, never "written, waiting to be published"
    if (st === 'written' && !lr) { const ow = AQ.answeredBy(kw, slog, { market }); if (ow) return { ...t, _settled: 'published', _log: ow }; }
    if (st === 'queued' && kw && String(t.kind || 'answer') !== 'refresh') {   // only a page written FOR an AI question, after the question existed
      const own = slog.filter(l => kwKeyG(l.keyword) === kwKeyG(kw) && /^ai_/.test(String(l.source || '')) && ['written', 'published', 'not_ready'].includes(String(l.status || ''))
        && (!t.created_at || !l.started_at || String(l.started_at) >= String(t.created_at).slice(0, 10))).sort((a, b) => (LOG_RANK[b.status] || 0) - (LOG_RANK[a.status] || 0))[0];
      if (own) return { ...t, status: String(own.status) === 'not_ready' ? 'writing' : 'written', request_id: String(own.request_id || t.request_id || ''), written_at: String(own.started_at || iso), _settled: String(own.status), _log: own }; }
    return t; };
  const targets = []; const won_lost = []; const won_now = []; const stalled_targets = [];   // B9-4: what was won this run, with its evidence, and what was won before and is lost again
  // CR23-F (client report 2026-11-23, techand.ai; INV_1 T5 / G7): two panel questions of ONE search ("best crm service provider uae" and "crm
  // service provider dubai") made two targets, each settled on its own page, which kept two of our pages for one search looking useful. One
  // search, one target: the questions of a search share the target of one of them (the one already being written / written / won, else the first
  // in value order). The others are kept beside it (`shared_search`, the page it uses), never queued for a page of their own.
  const gapList = gaps.filter(g => g && g.prompt && g.kind !== 'brand').slice(0, 10);
  const gapKw = (g) => { const p0 = promptOf.get(g.prompt_id || '') || myPrompts.find(x => String(x.prompt || '').trim() === String(g.prompt).trim()) || {}; return { pid: g.prompt_id || p0.prompt_id || qid(g.prompt), keyword: String(p0.keyword || g.topic || '').toLowerCase().trim() || toks(g.prompt).slice(0, 5).join(' ') }; };
  const twinOf = new Map();   // prompt id -> the prompt id of the question whose target it shares
  { const LIVE_T = ['writing', 'written', 'won']; const ids = gapList.map(g => ({ g, ...gapKw(g) }));
    const tid = (pid) => 'ait_' + s.site_id.replace(/^site_/, '') + '_' + pid;
    for (const x of ids) { if (twinOf.has(x.pid)) continue;
      const group = ids.filter(y => y.pid !== x.pid && !twinOf.has(y.pid) && sameSearchQ(x.keyword, y.keyword));
      if (!group.length) continue;
      const all = [x, ...group]; const lead = all.find(y => LIVE_T.includes(String((existing.get(tid(y.pid)) || {}).status || ''))) || x;
      for (const y of all) if (y.pid !== lead.pid && !LIVE_T.includes(String((existing.get(tid(y.pid)) || {}).status || ''))) twinOf.set(y.pid, lead.pid); } }
  for (const g of gapList) {
    const p0 = promptOf.get(g.prompt_id || '') || myPrompts.find(x => String(x.prompt || '').trim() === String(g.prompt).trim()) || {}; const pid = g.prompt_id || p0.prompt_id || qid(g.prompt); const keyword = String(p0.keyword || g.topic || '').toLowerCase().trim() || toks(g.prompt).slice(0, 5).join(' ');
    const target_id = 'ait_' + s.site_id.replace(/^site_/, '') + '_' + pid; const old = settleOf(existing.get(target_id) || {}, keyword);
    if (airOn && old.origin === 'ai_rank') continue;   // AIR guard: AIR owns this question's row while the site is on
    const tg0 = gateG(keyword);   // R-K4: judged before it may claim a page, so a refused question never takes another one's refresh
    // F-37: a topic refusal is judged again with the buyers' spellings written out, then on the full question
    const rescue = (() => { if (tg0.ok || !TOPIC_REASONS.includes(tg0.reason)) return null;
      for (const [alt, via] of [[growthSyn(keyword), 'the same search with its abbreviation written out'], [questionSearch(g.prompt), 'the full question']]) {
        if (!alt || alt === keyword) continue; const g1 = gateG(alt); if (g1.ok) return { g: g1, text: alt, via }; }
      return null; })();
    const tg = rescue ? rescue.g : tg0;
    const tev = tg.ok ? fitEvidence(rescue ? rescue.text : keyword, targetCtxWide.topics || [], { topic_label: 'what this website sells and the keywords you chose', services: targetDeclared }) : null;
    const unjudged = !!tev && tev.verdict === 'unknown';
    const page = twinOf.has(pid) ? null : pageFor(keyword, g.prompt, pid); const ownPage0 = !!(page && OWN_PAGE.includes(page.src));   // CR23-F: a shared question claims no page of its own
    // FX-B RB-2 (2026-11-06, REVIEW_B_SAFETY.md): the own-page rule keeps a question refused for its TOPIC only ("too broad", "off topic"), as the
    // rescue does: a question refused as another company's brand, a job search, another market, a government body or a portal is set aside even
    // when a page of the client's matches it
    const ownPage = ownPage0 && !tg0.ok && TOPIC_REASONS.includes(tg0.reason);
    if (page && (tg.ok || ownPage || ['writing', 'written'].includes(old.status))) usedPages.add(keyOf(page.url)); const pr = page ? stored.get(keyOf(page.url)) : null;
    // a planned keyword-ladder page for the same search: the Content Cadence writes it with this AI target (one search, one page)
    // client reports 2026-11-16 (INV1 F7): only a ladder page for the SAME search (or the ladder's main page when the question carries all of its
    // words) takes the question; the old rule stripped every word of every ladder head and called one shared word ("companies") the same search
    const ladderPage = !page ? lrows.find(l => !['published'].includes(String(l.status)) && LRU.questionPage(keyword, l, market)) : null;
    const pd = page ? pageDate(page.url, pr) : { date: '', from: '' };   // F-38
    const stale = !pd.date || days(pd.date) > CONFIG.refresh_after_days; const weak = !pr || (Number(pr.score) || 0) < 70;
    const justPublished = !!page && !pr && pd.from === 'published' && !stale;   // F-38: published recently and not read yet: its readiness check comes first
    // CR26 (section 207, contract C1): a page we published or improved recently (any keyword, by address) settles (SP.settle: 28 days and Google's
    // crawl, at most 56): no refresh of it is queued meanwhile, and the reason says until when
    const settleG = page ? settleOfG(page.url) : null; const settlingG = !!settleG && settleG.settling;
    const kind = page ? 'refresh' : 'answer';
    const engines = Object.entries(g.engines || {}).filter(([, st]) => st === 'absent').map(([e]) => e);
    const vol = Number(g.volume) || 0; const value = Math.round(100 * (1 + Math.log10(1 + vol) / 2) * (CONFIG.stage_weight[g.stage] || 0.7) * (1 + Math.min(4, (g.competitors || []).length) / 4) * (1 + engines.length / 7)) / 100;
    const PT = { compare: 'Comparison Page', recommend: 'Guide', choose: 'Guide', cost: 'Guide', problem: 'Guide' };
    // B9-4: this question is LOST — so a row that says 'won' is out of date, whatever it said last week. It goes back in the queue
    // with the date it was won and the date it was lost again, and the report raises it; nothing stays won because it once was.
    const wasWon = old.status === 'won';
    // B9-6 (INVARIANTS rules 2 and 4): the Content Cadence marks a target `writing` and stamps written_at when it STARTS a page
    // run, and nothing writes the row back if that run is refused or fails — so a question could sit "being written" for ever and
    // never be queued again. The read path checks the evidence: a content-log row for the same run that really says written or
    // published. Without one, after two weeks the question goes back in the queue and says why. (The write-side release belongs
    // to the cadence — registered as B9-6 for area 4.)
    // R111 (2026-10-16): a run that left a draft which failed its quality check is not stalled (nothing would be gained by writing the
    // question again from nothing) and it is not written either — the row stays `writing` and says the draft needs a fix
    const draftFailed = old.status === 'writing' && String((logByReq.get(String(old.request_id || '')) || {}).status || '') === 'not_ready';
    const stalled = (() => { if (old.status !== 'writing' || draftFailed) return null;
      const l = logByReq.get(String(old.request_id || ''));
      if (l && ['written', 'published'].includes(String(l.status))) return null;
      // integration 2026-11-16: a row the app marked `writing` (an app-started AI page, request id = the n8n execution id) may carry no
      // written_at; its start day is in reason_args.date. updated_at is no clock for it: this node rewrites it on every row every week.
      const since = old.written_at || (() => { try { return String((JSON.parse(old.reason_args || '{}') || {}).date || ''); } catch (e) { return ''; } })() || old.updated_at || '';
      if (days(since) < CONFIG.stale_writing_days) return null;
      return { since: String(since).slice(0, 10), log: l ? 'the page run is still "' + l.status + '"' : 'no page run on record' }; })();
    const status0 = wasWon ? 'queued' : stalled ? 'queued' : ['writing', 'written'].includes(old.status) ? old.status : (kind === 'refresh' && ((!stale && !weak) || justPublished || settlingG)) ? 'skipped' : (old.status === 'skipped' && old.reason === 'kept by you') ? 'skipped' : 'queued';
    // R-K4: a target whose keyword this website should not target is never queued for a page. A row already being written (or written) keeps
    // its state - that page is live work - and is flagged, the same rule fitStored applies to a stored rung.
    const tLive = ['writing', 'written'].includes(status0);
    // FX-B RB-2: the keyword stored for the Content Cadence is the one it gates again when it writes. A question kept for its own page, or rescued
    // on the full question, keeps a keyword the gate refuses: queued, it would take one of the max_targets slots every week and be refused at
    // writing time. It is kept as `skipped` with that reason instead (listed, never written on its own, not counted against the queued slots).
    const storedKw = rescue && rescue.text === growthSyn(keyword) ? rescue.text : keyword;
    const writerRefuses = rescue ? storedKw !== rescue.text : !tg0.ok;
    const status1 = !tg.ok && !tLive && !ownPage ? 'set_aside' : status0;   // F-37: the client's own page for it is never set aside
    const keptNotWritten = status1 === 'queued' && writerRefuses && !tLive;
    const status = keptNotWritten ? 'skipped' : status1;
    // FX-B RB-5: a question the client kept out stays kept: its reason is stored as "kept by you" again (it was rewritten each week, so the next
    // week's plan, and AIR's target sink, no longer saw the client's choice and queued it again)
    const keptByYou = status === 'skipped' && old.status === 'skipped' && /kept by you/i.test(String(old.reason || '')) && !wasWon && !stalled;
    const gateNote = tg.ok ? (rescue ? 'judged on ' + rescue.via + ' ("' + rescue.text.slice(0, 120) + '")' + (rescue.g.detail ? ': ' + rescue.g.detail : '') + '. ' : '')
      : 'not a search this website should target: ' + tg.detail + ' (' + tg.reason + ')' + (tLive ? '; its page is already being written, so it is kept and flagged' : ownPage ? '; but ' + (page.src === 'cited' ? 'AI already cites your page ' + page.url + ' for this question' : 'your own page ' + page.url + ' answers it') + ', so it is kept' : '; set aside, so no page is written for it') + '. ';
    const keptNote = keptNotWritten ? (ownPage ? 'your page answers it, so it is kept, but its search "' + storedKw + '" is not one the page writer takes on its own: refresh that page yourself if it needs it (not queued for an automatic page). '
      : 'the full question is on your topic, but its search "' + storedKw + '" is not one the page writer takes on its own: it is listed, not queued for an automatic page. ') : '';
    const judgeNote = unjudged ? 'Too little is known about what you sell to tell whether this question is part of it, so it is only suggested, never written on its own. ' : '';   // F-REH: one plain sentence (it used to wrap the gate\'s own detail and say the same thing twice)
    if (unjudged) targets_unjudged.push({ target_id, question: g.prompt, keyword, kind, detail: tev.detail });
    // INV1 F9, in SHADOW for one cycle (recorded, the status unchanged): a question the panel generated for one of the client's own active topics,
    // refused only for its topic, that shares a word with that topic ("governed ai vs autonomous ai" for the topic "ai automation services") would
    // be "on your topic" under the provenance rule. The owner reviews these before the rule may change a status.
    const provTopic = String(p0.focus_topic || p0.topic || '').toLowerCase().trim();
    const provenance = !tg.ok && TOPIC_REASONS.includes(tg.reason) && provTopic && ownTopics.includes(provTopic) && String(p0.status || 'active') !== 'retired'
      && provTopic.split(/[^a-z0-9]+/).filter(Boolean).some(w => keyword.split(/[^a-z0-9]+/).includes(w)) ? 'asked about your topic "' + provTopic + '"' : '';
    if (!tg.ok) targets_set_aside.push({ target_id, question: g.prompt, keyword, kind, reason: tg.reason, detail: tg.detail, kept: tLive || ownPage, note: '"' + keyword + '" ' + gateNote.trim(), ...(provenance ? { shadow_rescue: provenance } : {}) });
    if (stalled) stalled_targets.push({ target_id, question: g.prompt, since: stalled.since, detail: stalled.log });
    const lostAgain = wasWon ? { target_id, question: g.prompt, won_at: String(old.won_at || '').slice(0, 10), lost_at: String((v && v.checked_at) || iso).slice(0, 10), observed: obsLine(obsOf(pid)) } : null;
    if (lostAgain) won_lost.push(lostAgain);
    // F-37: a keyword passed with its abbreviation written out is stored written out, so the page the Content Cadence writes uses the buyers' full name
    // INV1 F11 (CONTRACT_ISSUE1 item 3): the state as a code the app words itself, with its arguments; the stored reason in plain words too
    const GATE_CODE = { 'off topic': 'off_topic', 'too broad': 'off_topic', empty: 'off_topic', 'other market': 'other_market' };
    const GATE_ARG = { 'job search': 'job', government: 'government', portal: 'government', navigational: 'navigational', 'own brand': 'navigational', 'other brand': 'brand' };
    const lgS = old._log || (old.request_id ? logByReq.get(String(old.request_id)) : null);
    const liveUrl = lgS && String(lgS.status || '') === 'published' ? String(lgS.published_url || '') : '';
    const rc = keptByYou ? { code: 'kept_by_you' }
      : status === 'set_aside' ? { code: GATE_CODE[tg.reason] || 'not_for_site', args: GATE_CODE[tg.reason] ? {} : { reason: GATE_ARG[tg.reason] || 'brand' } }
      : status === 'written' ? (liveUrl ? { code: 'live', args: { page_url: liveUrl, date: String(lgS.published_at || '').slice(0, 10) } } : { code: 'written' })
      : status === 'writing' ? (draftFailed ? { code: 'draft_failed' } : { code: 'writing', args: { date: String(old.written_at || '').slice(0, 10) } })
      : status === 'skipped' ? (keptNotWritten ? { code: 'suggested', args: page ? { page_url: page.url } : {} } : kind === 'refresh' && page && settlingG && !justPublished ? { code: 'settling', args: { page_url: page.url, date: settleG.until || '', since: settleG.since || '' } } : kind === 'refresh' && page ? { code: 'fresh_page', args: { page_url: page.url, date: pd.date ? pd.date.slice(0, 10) : '' } } : { code: 'unjudged' })
      : old._settled === 'held' ? (heldUrl(old._log) ? { code: 'same_search_page', args: { page_url: heldUrl(old._log), keyword: storedKw } } : { code: kind === 'refresh' && page ? 'refresh_page' : 'new_page', args: page ? { page_url: page.url } : {} })
      : stalled || old._settled === 'failed' ? { code: 'run_failed' } : lostAgain ? { code: 'lost_again' } : ladderPage ? { code: 'ladder_page', args: { keyword: ladderPage.keyword } }
      : unjudged ? { code: 'unjudged' } : kind === 'refresh' ? { code: page.src === 'same_search' ? 'same_search_page' : 'refresh_page', args: { page_url: page.url, keyword: storedKw } } : { code: 'new_page' };
    const settledNote = old._settled === 'held' ? 'the page run waits for your OK in the app (it was held' + (heldUrl(old._log) ? ': your page ' + heldUrl(old._log) + ' is already the page for this search' : '') + '), so nothing is being written for it. ' : old._settled === 'other_search' ? 'the page written last time was for another search ("' + String((old._log || {}).keyword || '') + '"), so the question is queued for a page of its own. ' : '';
    // LR28-A (section 214; devaicon questions 38 / 39, techand 20): a written question's page is the page it went live on, never the page matched this week
    targets.push({ target_id, site_id: s.site_id, domain: dom, prompt_id: pid, question: g.prompt, keyword: storedKw, kind, page_url: status === 'written' && liveUrl ? liveUrl : page ? page.url : '', page_type: kind === 'refresh' ? '' : (PT[g.kind] || 'Guide'),
      reason_code: rc.code, reason_args: JSON.stringify({ ...(rc.args || {}), ...(market ? { market } : {}) }),
      fanout: (g.fanout || []).slice(0, 8).join(' | '), sources_json: JSON.stringify((g.cited_urls || []).slice(0, 6).map(c => ({ u: c.u, t: c.t || '', n: c.n || 1 }))), competitors: (g.competitors || []).slice(0, 8).join(', '),
      engines: engines.join(', '), stage: g.stage || '', value, status,
      reason: keptByYou ? 'kept by you' : ['writing', 'written'].includes(status) && !draftFailed ? AQ.clean(gateNote + AQ.reason(rc.code, rc.args)) : AQ.clean(settledNote + gateNote + keptNote + judgeNote + (draftFailed ? 'the page written for this question did not pass the quality check: fix the draft and run it again (it is not offered as a page that answers the question until it passes). ' : '') + (stalled ? 'the page run started on ' + stalled.since + ' never produced a page (' + stalled.log + '): queued again. ' : '') + (lostAgain ? 'AI named you for this question and has stopped (won ' + (lostAgain.won_at || 'earlier') + ', lost again in the check of ' + lostAgain.lost_at + '; ' + lostAgain.observed + '). ' : '') + (status === 'set_aside' ? '' : ladderPage ? 'written as the keyword ladder page "' + ladderPage.keyword + '" (one search, one page)' : status1 === 'skipped' && kind === 'refresh' && settlingG && !justPublished ? (settleG.changed_by === 'refresh_written' ? 'a new version of ' + page.url + ' is written and waits to be published, so no other refresh is planned' : 'the page ' + page.url + ' was ' + (settleG.changed_by === 'publish' ? 'published' : 'improved') + ' on ' + settleG.since + ': Google gets time to read it' + (settleG.until ? ' (until ' + settleG.until + ')' : '') + ' before any refresh is planned') : status1 === 'skipped' && kind === 'refresh' && justPublished ? 'the page was published on ' + pd.date.slice(0, 10) + ': its AI readiness is checked before any refresh is planned' : status1 === 'skipped' && kind === 'refresh' ? 'the page is fresh (' + (pd.from === 'published' ? 'published ' : 'updated ') + pd.date.slice(0, 10) + ') and AI-ready (' + (pr && pr.score) + '/100)' : page ? 'refresh ' + page.url + ' (' + page.how + (stale ? (pd.date ? '; not updated in 90+ days (last date ' + pd.date.slice(0, 10) + ')' : pr ? '; no visible update date on the page' : '') : '') + (weak ? '; AI-readiness ' + (pr ? pr.score + '/100' : 'not checked yet') : '') + ')' : 'no page answers it yet')),
      created_at: old.created_at || iso, updated_at: iso, request_id: old.request_id || '', written_at: old.written_at || '', won_at: old.won_at || '' });
    if (page) addPage(page.url, 'target', 'answers "' + g.prompt.slice(0, 80) + '"', { question: g.prompt });
  }
  // CR23-F: a question that shares its search's target follows it: the same page, kept beside it, never queued for a page of its own (a question
  // refused by the fit gate stays set aside; one with live work of its own was not made a twin above)
  for (const t of targets) { const lead0 = twinOf.get(t.prompt_id); if (!lead0 || t.status === 'set_aside') continue;
    const lead = targets.find(x => x.prompt_id === lead0); if (!lead || lead.status === 'set_aside') continue;
    const args = { question: lead.question, keyword: lead.keyword, ...(lead.page_url ? { page_url: lead.page_url } : {}), ...(market ? { market } : {}) };
    Object.assign(t, { status: 'skipped', kind: lead.kind, page_url: lead.page_url || '', reason_code: 'shared_search', reason_args: JSON.stringify(args), reason: AQ.clean(AQ.reason('shared_search', args)) }); }
  // targets no longer lost: won (if written) or no longer needed
  const lostIds = new Set(targets.map(t => t.target_id));
  for (const [id, t0] of existing) if (!lostIds.has(id) && !['won', 'skipped', 'set_aside'].includes(t0.status) && v && !(airOn && t0.origin === 'ai_rank')) {
    const t = settleOf(t0, t0.keyword || '');   // INV1 F8: the row as its content-log row says (written / live / failed / another search)
    // B9-4: absent from the gap list is not the same as named. It can also mean the question was not asked this run (the panel
    // rotates, a request can fail), so the answers of the window decide: at least win_min_answers of them must name the business.
    const o = obsOf(t.prompt_id || ''); const written = ['writing', 'written'].includes(t.status);
    const won = written && o.named >= CONFIG.win_min_answers;
    const keep = !won && (written || o.answers === 0);   // still being written, or nothing was asked: the row waits rather than lying either way
    const why = won ? 'AI names you for this question: ' + obsLine(o) : o.answers === 0 ? 'not asked in the last 8 days: nothing to judge a win on (kept)'
      : written ? obsLine(o) + ' — too few to call it won (at least ' + CONFIG.win_min_answers + ' needed)'
      // client reports 2026-11-10 (section 184D): a question taken off the panel is not "no longer lost" (devaicon.com: retired as outside the
      // site's market while every answer still left the business out); the stored reason now says what happened
      : (() => { const pr = promptOf.get(String(t.prompt_id || '')) || null; const rr = pr ? String(pr.retire_reason || '').trim() : '';
          if (pr && (rr || String(pr.retired_at || '').trim() || String(pr.status || '').toLowerCase() === 'retired')) return 'the question was taken off your AI panel' + (rr ? ': ' + rr : '');
          return 'no longer lost in the latest AI check'; })();
    const st1 = won ? 'won' : keep ? t.status : 'skipped';
    const lg1 = t._log || (t.request_id ? logByReq.get(String(t.request_id)) : null); const live1 = lg1 && String(lg1.status || '') === 'published' ? String(lg1.published_url || '') : '';
    const rc1 = won ? { code: 'won' } : o.answers === 0 && !written ? { code: 'not_asked' } : st1 === 'written' ? (live1 ? { code: 'live', args: { page_url: live1, date: String(lg1.published_at || '').slice(0, 10) } } : { code: 'written' })
      : st1 === 'writing' ? { code: 'writing', args: { date: String(t.written_at || '').slice(0, 10) } } : st1 === 'queued' ? { code: t._settled === 'failed' ? 'run_failed' : 'new_page' } : /taken off your AI panel/.test(why) ? { code: 'off_panel' } : { code: 'no_longer_lost' };
    targets.push({ target_id: id, site_id: s.site_id, domain: dom, prompt_id: t.prompt_id || '', question: t.question || '', keyword: t.keyword || '', kind: t.kind || 'answer', page_url: st1 === 'written' && live1 ? live1 : (t.page_url || ''), page_type: t.page_type || '', fanout: t.fanout || '', sources_json: t.sources_json || '[]',
      competitors: t.competitors || '', engines: t.engines || '', stage: t.stage || '', value: Number(t.value) || 0, status: st1, reason: AQ.clean(['written', 'writing'].includes(st1) && !won ? AQ.reason(rc1.code, rc1.args) + ' ' + why + '.' : why),
      reason_code: rc1.code, reason_args: JSON.stringify(rc1.args || {}),
      created_at: t.created_at || iso, updated_at: iso, request_id: t.request_id || '', written_at: t.written_at || '', won_at: won ? iso : (t.won_at || '') });
    if (won) won_now.push({ target_id: id, question: t.question || '', observed: obsLine(o) }); }
  const queued = targets.filter(t => t.status === 'queued').sort((a, b) => b.value - a.value);
  queued.slice(CONFIG.max_targets).forEach(t => { t.status = 'skipped'; t.reason = 'lower value than the ' + CONFIG.max_targets + ' queued questions (checked again next week)'; t.reason_code = 'lower_value'; t.reason_args = JSON.stringify({}); });
  // AIR guard (on only): the pages of the questions AIR works on are key pages too (readiness, Bing / IndexNow), as AI Growth's own targets' pages are
  for (const t of airRows) if (t.page_url) addPage(t.page_url, 'target', 'AI ranking target: "' + String(t.question || t.keyword || '').slice(0, 80) + '"', t.question ? { question: String(t.question) } : {});
  // ---- pages to audit this week (rotating) ----
  const keyPages = [...key.values()].slice(0, CONFIG.max_key_pages);
  const rank = { cited: 0, target: 1, content: 2, ladder: 3, search: 4, home: 5 };
  const audit = keyPages.filter(p => { const st = stored.get(keyOf(p.url)); return !st || days(st.checked_at) >= CONFIG.recheck_days || on_demand; })
    .sort((a, b) => (stored.has(keyOf(a.url)) ? 1 : 0) - (stored.has(keyOf(b.url)) ? 1 : 0) || rank[a.kind] - rank[b.kind]).slice(0, CONFIG.audit_per_week);
  for (const kp of key.values()) { const d = decayOf(kp.url); if (d) kp.decay = d;   // B9-5
    // CR26 fix round (M3): a key page that settles says so (Growth Metrics gives no "Refresh" / "Improve" advice for it until the date)
    const st = settleOfG(kp.url); if (st.settling) kp.settle = { until: st.until, since: st.since, changed_by: st.changed_by, why: st.why }; }
  // B9-2 (INVARIANTS rule 4): a page SENT to Bing is not a page Bing has crawled, and nothing ever went back to look. Every page
  // submitted in the last 45 days that Bing has not crawled is asked about again (GetUrlInfo, free) so the run can report what
  // became of the submissions instead of counting them as work done.
  const follow_up = [...stored.values()].filter(st => st.submitted_at && days(st.submitted_at) <= CONFIG.follow_up_days && !st.bing_crawled_at)
    .filter(st => !audit.some(a => keyOf(a.url) === keyOf(st.url)))
    .sort((a, b) => String(a.submitted_at).localeCompare(String(b.submitted_at))).slice(0, CONFIG.follow_up_max)
    .map(st => ({ url: normU(st.url), submitted_at: st.submitted_at, submitted_via: st.submitted_via || '', days: Math.round(days(st.submitted_at)) }));
  // ---- pages to submit (Bing / IndexNow): new or updated, and key pages Bing has not crawled ----
  const submit = new Map(); const addSub = (u, why) => { if (!ours(u)) return; const k = keyOf(u), x = normU(u); if (k && x && ![...submit.keys()].some(y => keyOf(y) === k)) submit.set(x, why); };   // one entry per page (www / slash variants)
  for (const l of slog.filter(l => l.published_url && days(l.published_at) <= CONFIG.recent_days)) addSub(l.published_url, 'published this week');
  for (const st of stored.values()) { if (st.updated_on && days(st.updated_on) <= CONFIG.recent_days && (!st.submitted_at || st.submitted_at < st.updated_on)) addSub(st.url, 'updated this week');
    else if (Number(st.bing_status) === 0 && st.checked_at && !st.bing_crawled_at && days(st.submitted_at) > CONFIG.resubmit_days) addSub(st.url, 'Bing has not crawled it'); }
  for (const p of keyPages) if (!stored.has(keyOf(p.url))) addSub(p.url, 'key page, first submission');
  // ---- the earned-media list: exact pages AI cited in answers that did not name the business (last 8 days, weekly + daily) ----
  const em = new Map();
  // C-3 (re-rating 2026-10-17): the count is "answers that cited this page" over the answers stored in the last 8 days - weekly runs AND
  // the daily pulse (670 rows on 2026-10-17) - and the report now says exactly that (earned_basis). It used to say "the answers of the last
  // weekly AI-visibility run", against which mof.gov.ae's 93 next to that run's 18 looked like a per-site total; and a page cited twice
  // in one answer counts once.
  const earnAns = answers.filter(a => a.site_id === s.site_id && (a.answered === true || a.answered === 'true') && !(a.mentioned === true || a.mentioned === 'true') && a.kind !== 'brand');
  const atsE = earnAns.map(a => String(a.checked_at || '')).filter(Boolean).sort();
  const earned_basis = { answers: earnAns.length, from: (atsE[0] || '').slice(0, 10), to: (atsE[atsE.length - 1] || '').slice(0, 10), days: 8,
    runs: new Set(earnAns.map(a => String(a.run_id || ''))).size, pulse: earnAns.filter(a => /pulse/i.test(String(a.run_kind || a.run_id || ''))).length };
  for (const a of earnAns) {
    const seenU = new Set();
    // G22 (2026-10-11 system review): a source chip sometimes carries only a fragment of the title ("E", "Best e" live). A title that
    // short is treated as missing, so Earned Media reads the page's own <title> from the copy it fetches anyway; a real title is kept whole.
    for (const c of parse(a.cited_urls, [])) { if (!c || !c.u || ours(c.u) || seenU.has(c.u)) continue; seenU.add(c.u); const h = hostOf(c.u); const t0 = String(c.t || '').replace(/\s+/g, ' ').trim(); const t = t0.length >= 8 ? t0 : '';
      const x = em.get(c.u) || { url: c.u, title: t, host: h, n: 0, engines: new Set(), questions: new Set() }; x.n++; x.engines.add(a.engine); x.questions.add(a.prompt); if (!x.title && t) x.title = t; em.set(c.u, x); }
  }
  const perHost = new Map();
  const earned = [...em.values()].map(x => ({ url: x.url, title: x.title, host: x.host, citations: x.n, engines: [...x.engines], questions: [...x.questions].slice(0, 3), kind: kindOf(x.host, x.title, x.url, comps) }))
    .sort((a, b) => b.citations * (1 + b.engines.length) - a.citations * (1 + a.engines.length))
    .filter((e, i, all) => !e.title || all.findIndex(x => x.host === e.host && x.title === e.title) === i)   // the same article under two addresses (tracking parameters) once
    .filter(e => { const k = perHost.get(e.host) || 0; perHost.set(e.host, k + 1); return k < 2; }).slice(0, 30);
  // ---- B9-7 (2026-10-17, benchmark area 9): a wrong claim AI makes about the business is a correction target ----
  // The Answer Analyst (AI Metrics) stores each wrong claim as "claim → what the facts on file say" in the answer rows' `issues`, and the
  // list of them in the visibility row's perception_json. A correction needs three things: the claim, the TRUE fact (which must be on file
  // — the analyst's "correct" half is only used when the profile, the services or the accreditation carry it; otherwise the target says
  // "needs your fact" and nothing is drafted), and the pages that carry the claim (the third-party pages cited in the answers that made it).
  // Nothing here is sent; the Earned Media step drafts through the one outreach writer, or hands the page to the Link Builder.
  const perc = v ? parse(v.perception_json, null) : null;
  const factsText = [...Object.values(s.profile || {}), ...(SM.services(site_model) || []), String(SM.facts(site_model).accreditation || ''), JSON.stringify(SM.facts(site_model) || {})].map(x => String(x == null ? '' : x)).join(' ').toLowerCase();
  const wordsOf = (t) => [...new Set((String(t || '').toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter(w => !['the', 'and', 'for', 'with', 'are', 'was', 'not', 'has', 'its', 'that', 'this', 'from', 'than'].includes(w)))];
  const factOnFile = (fact) => { const ws = wordsOf(fact); if (!ws.length) return false; const hit = ws.filter(w => factsText.includes(w)); const digits = ws.filter(w => /\d/.test(w));
    return digits.every(w => factsText.includes(w)) && hit.length / ws.length >= 0.6; };
  const rivalDomains = (() => { const r = v ? parse(v.rival_sources_json, []) : []; return (Array.isArray(r) ? r : []).map(x => String((x && x.domain) || x || '').toLowerCase().replace(/^www\./, '')).filter(d => /\./.test(d)); })();   // R83 leftover: the businesses AI names instead of you, as the AI visibility run stored them
  const corrections = [];
  if (perc && perc.fact_check === 'checked') for (const it of (perc.issues || []).slice(0, 6)) {
    const text = String(it.text || ''); const cut = text.indexOf(' → '); const claim = (cut >= 0 ? text.slice(0, cut) : text).trim(); const trueFact = cut >= 0 ? text.slice(cut + 3).trim() : '';
    if (!claim) continue;
    const key = claim.toLowerCase().slice(0, 40);
    const pagesMap = new Map();
    for (const a of answers.filter(a => a.site_id === s.site_id && String(a.issues || '').toLowerCase().includes(key)))
      for (const c of parse(a.cited_urls, [])) { if (!c || !c.u || ours(c.u)) continue; const h = hostOf(c.u); if (GOV.test(h) || rivalDomains.some(d => h === d || h.endsWith('.' + d)) || comps.some(d => h === d || h.endsWith('.' + d))) continue;
        const x = pagesMap.get(c.u) || { url: c.u, host: h, title: String(c.t || '').slice(0, 140), citations: 0 }; x.citations++; pagesMap.set(c.u, x); }
    const onFile = !!trueFact && factOnFile(trueFact);
    corrections.push({ claim: claim.slice(0, 200), true_fact: onFile ? trueFact.slice(0, 200) : '', fact_on_file: onFile, engines: it.engines || [], questions: it.questions || [], is_new: !!it.new,
      pages: [...pagesMap.values()].sort((a, b) => b.citations - a.citations).slice(0, 3),
      status: onFile ? 'ready' : 'needs_fact', note: onFile ? '' : 'needs your fact: the profile does not carry the correct answer to this claim' + (trueFact ? ' (the analyst suggested "' + trueFact.slice(0, 80) + '", which nothing on file confirms)' : '') + ' - add it to the business profile; nothing is drafted until then' });
  }
  const correction_fetch = [...new Set(corrections.filter(c => c.fact_on_file).flatMap(c => c.pages.map(pg => pg.url)))].slice(0, 4);
  // ---- IndexNow key (stored once per site; the owner hosts https://<domain>/<key>.txt) and the monthly entity check ----
  const kRow = cache.find(c => c.key === 'indexnow:' + s.site_id); const kv = kRow ? parse(kRow.value, {}) : {};
  const indexnow_key = (kv && /^[a-f0-9]{32}$/.test(kv.key || '')) ? kv.key : hex(32);
  const prevG = growthRows.filter(g => g.site_id === s.site_id).sort((a, b) => String(b.checked_at).localeCompare(String(a.checked_at)))[0] || null;
  const prevEntity = prevG ? parse(prevG.entity_json, null) : null;
  const siteTz = ST.tzOf(cycleRows, s);
  const entity_due = on_demand || (cycle ? cycle.monthly
    : (!prevEntity || !prevEntity.checked_at || ST.monthKey(prevEntity.checked_at, siteTz) !== ST.monthKey(now, siteTz)));
  const label = dom.split('.')[0];
  const brand_names = [...new Set([dom, ...(s.settings.brand_names || []), ...(label.length >= 5 ? [label] : []), s.profile.business_name].map(x => String(x || '').trim()).filter(x => x.length >= 3))];
  // D12: the name a draft signs with comes from the one site model (profile -> homepage Organization / og:site_name -> what the app sent),
  // never from the domain label — the earned-media drafts signed "techand" / "techand.ai" (live 2026-10-11). `link_builder` decides who
  // writes: with it on, these prospects go to the Link Builder's qualification and writer (one writer).
  const modelName = SM.name(site_model);
  const business_name = String(s.profile.business_name || '').trim() || (modelName && SM.helpers.bare(modelName) !== dom ? modelName : '');
  out.push({ json: { site_id: s.site_id, domain: dom, site_host, ...(airOn ? { air_on: true } : {}), country: s.country || '', email: s.email || '', callback_url: s.callback_url || '', request_id: s.request_id || '', on_demand, cycle, business_name, profile: s.profile,
    link_builder: !!s.settings.link_builder, services: SM.services(site_model), accreditation: SM.facts(site_model).accreditation,
    // B-G2: what the gate refused, with its reason, so the report names it instead of printing a shorter list (INVARIANTS rule 1)
    set_aside, set_aside_note: [FITR.line(set_aside, 'turned into a question to win or a page to write'),
      targets_set_aside.filter(x => !x.kept).length ? targets_set_aside.filter(x => !x.kept).length + ' question(s) to win were set aside, so no page is written for them: ' + targets_set_aside.filter(x => !x.kept).slice(0, 6).map(x => '"' + x.keyword + '" (' + x.reason + ': ' + x.detail + ')').join('; ') + '.' : ''].filter(Boolean).join(' '),
    targets_unjudged,   // F-KW: questions with too little on file to judge their topic (suggested only)
    targets_set_aside,   // R-K4: the questions to win whose own keyword the gate refused, with the reason (stored `set_aside`, never written)
    brand_names, competitors: comps.slice(0, 12), ai_pages_month: s.settings.ai_pages_month, run_id: 'grow_' + iso.slice(0, 10).replace(/-/g, '') + '_' + s.site_id.replace(/^site_/, ''), checked_at: iso,
    vis_checked_at: v ? v.checked_at : '', win_min_answers: CONFIG.win_min_answers, won_lost, won_now, stalled_targets, follow_up, follow_up_days: CONFIG.follow_up_days,
    topics: [...new Set(lrowsAll.map(l => String(l.head_keyword || '')).filter(Boolean))].slice(0, 20),   // C-2: the categories RV.providerOf judges a cited site against
    key_pages: keyPages, audit, submit: [...submit.entries()].slice(0, CONFIG.submit_max).map(([url, why]) => ({ url, why })), targets, earned, earned_basis, earned_fetch: [...new Set([...earned.filter(e => e.kind !== 'competitor').slice(0, CONFIG.earned_fetch).map(e => e.url), ...correction_fetch])], corrections, rival_sources: rivalDomains,
    indexnow_key, indexnow_new: !kRow, indexnow_verified_at: kv.verified_at || '', entity_due, previous_entity: prevEntity, previous_community: prevG ? parse(prevG.community_json, []) : [], previous: prevG ? { checked_at: prevG.checked_at, avg_score: Number(prevG.avg_score) || null, earned: parse(prevG.earned_json, []) } : null,
    stored_pages: [...stored.values()].map(p => ({ url: normU(p.url), key: keyOf(p.url), score: Number(p.score) || 0, checked_at: p.checked_at, updated_on: p.updated_on, submitted_at: p.submitted_at, submitted_via: p.submitted_via, bing_crawled_at: p.bing_crawled_at, bing_status: Number(p.bing_status) || 0, kind: p.kind })) } });
}
return out.length ? out : [{ json: { nothing_to_do: true, reason: 'no site to work on' } }];
