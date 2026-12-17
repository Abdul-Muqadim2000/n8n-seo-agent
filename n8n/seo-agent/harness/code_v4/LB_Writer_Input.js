// ---- JOBT: a placeholder author job title is no job title (F-29, production review 2026-11-12; build section 189) ----
// An author job title of "User" was accepted and printed on every byline ("Name, User"), in the Person schema and in the author box. The
// web app now refuses such a title; profile rows stored before that still carry it, so every engine node that PRINTS a job title reads it
// through JOBT.real: a placeholder is '' (the line is left out), never printed. The placeholders are only these words, whole, case and
// spacing aside: "User", "N/A", "-", "none", "test", "job title", "title" ("Owner", "Administrator", "Tester" are real titles). The content
// readiness rule (_readiness.js, word for word app/shared/src/readiness.ts) is not changed. Inlined by build_v4.py / build_monitors.py
// (marker JOB_TITLE in a block comment). Pure.
const JOBT = (() => {
  const LIST = ['user', 'n/a', '-', 'none', 'test', 'job title', 'title'];
  const SET = new Set(LIST);
  const norm = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toLowerCase();
  /** true for a job title that is not one; an empty title is missing, not a placeholder */
  const isPlaceholder = (v) => SET.has(norm(v));
  /** the job title to print: '' for a placeholder, else the title with its spacing collapsed */
  const real = (v) => (isPlaceholder(v) ? '' : String(v == null ? '' : v).replace(/\s+/g, ' ').trim());
  return { isPlaceholder, real, LIST };
})();
// ---- LBV: what a pitch may say and who signs it (the Link Builder's voice; BL-B 2026-12-10, contract 1 "SENDER SLOT") ----
// One copy for LB Writer Input (the writer's facts and signature) and LB Rows (stored held drafts re-checked under today's rules), so the
// re-check uses exactly the facts and the signature a new draft would get. Inlined by build_monitors.py (marker LB_VOICE in a block comment).
// Needs JOBT (_job_title.js) inlined before it.
// The signature: a pitch is signed by a PERSON. When the business profile names no person (an author that is the business, the domain, a
// team or a placeholder), the engine signs with the literal slot {{sender}} ("{{sender}}, Devaicon"): the web app fills it from the chosen
// mailbox's own name before its send-time gate, and both draft gates treat {{sender}} as a slot, not a bracket. "[Your name]" (the old
// signature) held every pitch of four weeks in production (12 of 12): the sender is the mailbox, not the profile.
const LBV = (() => {
  const SENDER = '{{sender}}';
  const LEGACY = '[Your name]';
  const nrm = (x) => String(x || '').toLowerCase().replace(/&amp;/g, '&').replace(/[^a-z0-9&]+/g, ' ').trim();
  const business = (p) => (p && p.brand_known ? p.brand : '[Confirm: the business name]');
  // p: the LB Plan item of the site
  const facts = (p) => { const x = p || {}; const pr = x.profile || {}; const b = business(x);
    return ['Business: ' + b + ' (' + x.domain + ')' + (pr.business_type ? ', ' + pr.business_type : ''), (x.topics || []).length ? 'Topics: ' + x.topics.join(', ') : '',
      (x.services || []).length ? 'What it sells: ' + x.services.slice(0, 30).join(', ') : '',   // TR28-D H16: the first 8 left out devaicon's Open edX services
      pr.city || pr.country_code ? 'Based in: ' + [pr.city, pr.region, pr.country_code].filter(Boolean).join(', ') : '',
      x.accreditation ? 'Accreditation on file: ' + x.accreditation : '',   // nothing on file -> the word does not appear at all: the draft gate checks every claim against these facts
      x.brand_known ? '' : 'The business name is not on file: write [Confirm: the business name], never the website address',
      (x.competitors || []).length ? 'Competitors (never praise or attack them): ' + x.competitors.join(', ') : ''].filter(Boolean).join('\n'); };
  // CR17-E (section 195): a name that is the business, the domain or a team / department is not a person
  const person = (p) => { const x = p || {}; const pr = x.profile || {}; const a = String(pr.author_name || '').trim(); if (!a) return '';
    let rest = ' ' + nrm(a) + ' '; for (const b of [x.brand_known ? x.brand : '', x.domain, String(x.domain || '').split('.')[0]]) { const nb = nrm(b); if (nb) rest = rest.split(' ' + nb + ' ').join(' '); }
    rest = rest.replace(/\b(team|teams|technical|tech|support|sales|marketing|admin|administrator|staff|company|group|office|department|dept|editorial|content|the|and|of|ltd|llc|inc|fze|fzco|fz|llp|pvt|private|limited|co|corp|user|owner|info|contact)\b/g, ' ').trim();
    return rest && nrm(a) !== nrm(business(x)) ? a : ''; };
  const signer = (p) => { const x = p || {}; const pr = x.profile || {}; const who = person(x);
    return who ? who + (JOBT.real(pr.author_job_title) ? ', ' + JOBT.real(pr.author_job_title) : '') + ', ' + business(x) : SENDER + ', ' + business(x); };
  // a stored draft signed with the old "[Your name]" gets the slot (exact text only; nothing else in the draft changes)
  const migrate = (t) => String(t == null ? '' : t).split(LEGACY).join(SENDER);
  // the holds a stored needs_edit row carries ("held for your edit: needs you: [Your name]; needs you: [Owner: …]")
  const holdsOf = (fitReason) => String(fitReason || '').replace(/^held for your edit:\s*/i, '').split(/;\s+/).map(s => s.trim()).filter(Boolean);
  const senderHold = (h) => /^needs you:\s*\[\s*your name\s*\]$/i.test(String(h || '').trim());
  const bracketHold = (h) => /^needs you:\s*\[/i.test(String(h || '').trim());
  // the fingerprint of what a draft may say: when it changes (the profile or the facts were edited), a draft held only for brackets is
  // written again from the new facts
  const factsKey = (p) => { const s = facts(p) + '|' + signer(p); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  return { SENDER, LEGACY, business, facts, person, signer, migrate, holdsOf, senderHold, bracketHold, factsKey };
})();
// ---- R3-P6 (backlinks round 3, 2026-12-11, items 6 and 8): link assets kit (LA), inlined by build_monitors.py into the Link Assets
// workflow only (never into the main workflow, never into _link_kit.js / _outreach_kit.js). Two things a site can earn links with, once a
// month, from its OWN stored data, always as drafts a person approves:
//   * the DATA REPORT (item 6): about five datasets computed here, deterministically, from the site's stored AI answers (who the answers
//     name, by engine and by question theme) and Search Console readings, each with its sample size and its method. The writer (one Claude
//     call) never types a number: it writes [[F3]] where figure F3 goes and LA.fill puts the real value in; any other digit in its text,
//     or a token that is not a figure, holds the draft for a person (needs_edit). Competitors are never named: "Provider A" .. "Provider E".
//     Too little data = the month is skipped, with a plain reason.
//   * the FREE TOOL PLAN (item 8): one search with tool intent (cost / price / calculator / how much / checker) from keyword research, by
//     monthly searches x fit; the pages that rank for it and the sites that link to those pages (a capped paid read at run time), plus the
//     resource pages Link building already knows. The writer drafts an outline and ONE single-file calculator whose every rate is a
//     [bracketed] assumption the owner fills; a number that looks like a rate holds the plan. One open plan per site, never a series.
const LA = (() => {
  const N = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const low = (s) => String(s == null ? '' : s).toLowerCase();
  const jp = (t, d) => { if (t && typeof t === 'object') return t; try { const v = JSON.parse(t || ''); return v == null ? d : v; } catch (e) { return d; } };
  const host = (u) => low(u).trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#:].*$/, '');
  // R3-14 / R3-15 (review of round 3): sites are compared by their registrable domain (app.rival.com and www.rival.com are rival.com), the
  // link kit's rule when it is inlined (LK.regDomain), else the same rule here
  const reg = (u) => { const h = host(u); if (!h) return ''; if (typeof LK !== 'undefined' && LK.regDomain) return LK.regDomain(h);
    const p = h.split('.').filter(Boolean); if (p.length <= 2) return p.join('.');
    return (/^(co|com|net|org|gov|edu|ac|ltd|plc|sch|nic|or|ne|go|mil|biz|info)$/.test(p[p.length - 2]) && p[p.length - 1].length === 2) ? p.slice(-3).join('.') : p.slice(-2).join('.'); };
  const OFF_TOPIC = 0.25;   // R3-17: the off-topic floor every other kind of pitch has (OK.OFF_TOPIC)
  const truthy = (v) => v === true || v === 1 || /^(true|1|yes)$/i.test(String(v == null ? '' : v).trim());
  const r1 = (x) => Math.round(x * 10) / 10;
  const pct = (x) => (x >= 10 || x === 0 ? Math.round(x) : r1(x)) + '%';
  const month = (d) => { const x = d instanceof Date ? d : new Date(d || Date.now()); return x.toISOString().slice(0, 7); };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const monthLabel = (m) => { const [y, mm] = String(m).split('-'); return (MONTHS[N(mm) - 1] || '') + ' ' + y; };
  // Wilson 95% interval of a rate (k of n), in percent
  const wilson = (k, n) => { if (!n) return [0, 0]; const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
    return [r1(Math.max(0, (c - m) / d) * 100), r1(Math.min(1, (c + m) / d) * 100)]; };
  const ENGINE_LABEL = { chatgpt: 'ChatGPT', perplexity: 'Perplexity', gemini: 'Gemini', claude: 'Claude', ai_overview: 'Google AI Overviews', ai_mode: 'Google AI Mode', copilot: 'Microsoft Copilot', chatgpt_api: 'ChatGPT API', gemini_api: 'Gemini API' };
  // the one "names you" rule (app/shared/src/ai-visibility.ts aiAnswerNamesYou): the engine's `named`, else `mentioned`
  const namesYou = (a) => { const n = a.named; if (typeof n === 'boolean') return n; if (typeof n === 'number') return n > 0; if (typeof n === 'string' && n.trim()) return !/^(false|0|no)$/i.test(n.trim()); return truthy(a.mentioned); };
  const isBrandQ = (a) => low(a.kind).trim() === 'brand';
  const answered = (a) => !String(a.error || '').trim() && a.answered !== false && !/^false$/i.test(String(a.answered));
  const entitiesOf = (a) => { const v = jp(a.entities_json, []); return Array.isArray(v) ? v : []; };
  // the minimum samples (below them a dataset is "too thin" and left out; under 3 usable datasets, or with no AI dataset, the month is skipped)
  const MIN = { answers: 30, engine: 8, namings: 20, theme: 5, themes: 3, periods: 4, impressions: 100, latest_impressions: 200, queries: 10 };
  const CAPS = { tool_pages: 3, tool_rows: 20, linkers: 15, resource: 10, prospects: 10, themes: 6, providers: 5 };
  // DataForSEO Backlinks API: $0.02 a request + $0.00003 a row returned (20 rows max) -> about $0.0206 a page, 3 pages max a site a month
  const DFS_PER_REQ = 0.0206;

  // ---------- the data report's datasets ----------
  // answers: the site's stored AI answers (already windowed by the load); prompts: its question panel (theme = cluster, else topic);
  // queries: its Search Console rows (seo_query_history). Returns { datasets, figures, usable, skip: { code, text } | null, period }.
  function datasets({ answers = [], prompts = [], queries = [], now = new Date(), days = 30 } = {}) {
    const since = new Date(now.getTime() - days * 864e5).toISOString();
    const A = answers.filter(a => a && answered(a) && !isBrandQ(a) && String(a.checked_at || '') >= since);
    const pById = new Map(prompts.map(p => [String(p.prompt_id || ''), p]));
    const period = { from: since.slice(0, 10), to: now.toISOString().slice(0, 10) };
    const out = [];
    // D1: named by engine
    { const by = new Map(); for (const a of A) { const e = low(a.engine) || 'other'; const o = by.get(e) || { k: 0, n: 0 }; o.n++; if (namesYou(a)) o.k++; by.set(e, o); }
      const rows = [...by.entries()].filter(([, o]) => o.n >= MIN.engine).map(([e, o]) => { const [lo, hi] = wilson(o.k, o.n); return { label: ENGINE_LABEL[e] || e, key: e, value: r1(o.k / o.n * 100), k: o.k, n: o.n, lo, hi }; })
        .sort((x, y) => y.value - x.value || y.n - x.n);
      const n = A.length, k = A.filter(namesYou).length;
      out.push({ id: 'named_by_engine', title: 'How often each AI assistant names you', chart: 'bar', unit: '%', n, n_label: n + ' answers to buyer questions',
        method: 'Answers the AI assistants gave to your buyer questions between ' + period.from + ' and ' + period.to + '. The question that asks about your business by name is left out. An answer counts when its text names your business, a link alone does not. Assistants with fewer than ' + MIN.engine + ' answers are left out. The range is a 95% interval.',
        enough: n >= MIN.answers && rows.length >= 2, rows, total: { k, n, value: n ? r1(k / n * 100) : 0 } }); }
    // D2: who gets named (anonymised): the client's share of all provider namings vs the five most-named other providers
    { const cnt = new Map(); let self = 0, total = 0, withAny = 0;
      for (const a of A) { const ents = entitiesOf(a).filter(x => x && x.named && (x.role === 'self' || x.role === 'competitor'));
        if (ents.length) withAny++;
        for (const x of ents) { total++; if (x.role === 'self') self++; else { const id = low(x.id || x.name); cnt.set(id, (cnt.get(id) || 0) + 1); } }
        if (!ents.length && namesYou(a)) { self++; total++; withAny++; } }
      const top = [...cnt.values()].sort((x, y) => y - x);
      const rows = [{ label: 'You', key: 'self', value: total ? r1(self / total * 100) : 0, k: self, n: total }];
      top.slice(0, CAPS.providers).forEach((v, i) => rows.push({ label: 'Provider ' + 'ABCDE'[i], key: 'p' + i, value: total ? r1(v / total * 100) : 0, k: v, n: total }));
      const rest = top.slice(CAPS.providers).reduce((s, v) => s + v, 0);
      if (rest) rows.push({ label: 'All other providers', key: 'rest', value: total ? r1(rest / total * 100) : 0, k: rest, n: total });
      out.push({ id: 'share_of_names', title: 'Who the answers name', chart: 'share', unit: '%', n: total, n_label: total + ' times a provider was named, in ' + A.length + ' answers',
        method: 'Every time an answer named a provider of your kind of service, counted once per answer. Other providers are shown without their names, ordered by how often they were named. Shares add up to 100%.',
        enough: total >= MIN.namings, rows, total: { k: withAny, n: A.length, value: A.length ? r1(withAny / A.length * 100) : 0 } }); }
    // D3: question themes: how often an answer names any provider, per theme
    { const by = new Map();
      for (const a of A) { const p = pById.get(String(a.prompt_id || '')) || {}; const th = String(p.cluster || p.topic || a.topic || '').trim(); if (!th) continue;
        const o = by.get(low(th)) || { label: th, n: 0, k: 0, self: 0 }; o.n++;
        if (entitiesOf(a).some(x => x && x.named && (x.role === 'self' || x.role === 'competitor')) || namesYou(a)) o.k++;
        if (namesYou(a)) o.self++; by.set(low(th), o); }
      const rows = [...by.values()].filter(o => o.n >= MIN.theme).sort((x, y) => y.n - x.n).slice(0, CAPS.themes)
        .map(o => { const [lo, hi] = wilson(o.k, o.n); return { label: o.label.slice(0, 48), key: low(o.label), value: r1(o.k / o.n * 100), k: o.k, n: o.n, lo, hi, self: r1(o.self / o.n * 100) }; })
        .sort((x, y) => y.value - x.value);
      out.push({ id: 'themes', title: 'Which buyer questions get a named provider', chart: 'bar', unit: '%', n: rows.reduce((s, r) => s + r.n, 0), n_label: rows.length + ' question themes',
        method: 'The same answers, grouped by the theme of the question. The bar is the share of answers that named at least one provider. Themes with fewer than ' + MIN.theme + ' answers are left out.',
        enough: rows.length >= MIN.themes, rows }); }
    // D4: search demand trend (Search Console): the 28-day impressions at each weekly reading, last 12 readings
    { const by = new Map(); for (const q of queries) { const pe = String(q.period_end || '').slice(0, 10); if (!pe) continue; const o = by.get(pe) || { imp: 0, clicks: 0, q: 0 }; o.imp += N(q.impressions); o.clicks += N(q.clicks); o.q++; by.set(pe, o); }
      const rows = [...by.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).slice(-12).map(([pe, o]) => ({ label: pe, key: pe, value: Math.round(o.imp), clicks: Math.round(o.clicks), n: o.q }));
      const sum = rows.reduce((s, r) => s + r.value, 0);
      const first = rows[0] ? rows[0].value : 0, last = rows.length ? rows[rows.length - 1].value : 0;
      out.push({ id: 'search_trend', title: 'How often Google showed your site', chart: 'line', unit: 'count', n: rows.length, n_label: rows.length + ' weekly readings',
        method: 'Search Console impressions of the searches it reported for your site, over the 28 days before each weekly reading. Each point is one reading.',
        enough: rows.length >= MIN.periods && sum >= MIN.impressions, rows, change: first > 0 ? r1((last - first) / first * 100) : null }); }
    // D5: how buyers phrase it (Search Console, latest reading): share of impressions by search shape
    { const latest = [...new Set(queries.map(q => String(q.period_end || '').slice(0, 10)).filter(Boolean))].sort().pop() || '';
      const Q = queries.filter(q => String(q.period_end || '').slice(0, 10) === latest);
      const SHAPES = [['cost', 'Cost and price', /\b(cost|costs|price|prices|pricing|fee|fees|how much|budget|quote|rates?)\b/], ['question', 'Questions (how, what, why)', /^(how|what|why|which|when|where|who|is|are|can|does|do|should)\b|\?/],
        ['best', 'Best and top lists', /\b(best|top|leading|vs|versus|compare|comparison|alternatives?)\b/], ['near', 'Places (in, near a city or country)', /\b(near me|in dubai|in uae|in pakistan|in [a-z]+$)\b/]];
      const sums = new Map(SHAPES.map(([k, l]) => [k, { label: l, imp: 0, q: 0 }])); const other = { label: 'Other searches', imp: 0, q: 0 }; let tot = 0;
      for (const q of Q) { const t = low(q.query); const imp = N(q.impressions); tot += imp; const sh = SHAPES.find(([, , re]) => re.test(t)); const o = sh ? sums.get(sh[0]) : other; o.imp += imp; o.q++; }
      const rows = [...[...sums.entries()].map(([k, o]) => ({ key: k, ...o })), { key: 'other', ...other }].filter(o => o.q > 0)
        .map(o => ({ label: o.label, key: o.key, value: tot ? r1(o.imp / tot * 100) : 0, k: Math.round(o.imp), n: o.q }));
      out.push({ id: 'search_shapes', title: 'How buyers search for what you do', chart: 'share', unit: '%', n: Q.length, n_label: Q.length + ' searches, ' + Math.round(tot) + ' impressions',
        method: 'The searches Search Console reported for your site in the 28 days to ' + (latest || 'the last reading') + ', grouped by how they are written. A search is counted in the first group it fits. Shares of impressions add up to 100%.',
        enough: Q.length >= MIN.queries && tot >= MIN.latest_impressions, rows }); }
    const usable = out.filter(d => d.enough);
    const aiOk = usable.some(d => d.id === 'named_by_engine');
    let skip = null;
    if (!A.length) skip = { code: 'no_ai_answers', text: 'No AI answers were stored for your buyer questions in the last ' + days + ' days, so there is nothing to report this month.' };
    else if (!aiOk) skip = { code: 'too_thin', text: 'Only ' + A.length + ' AI answers in the last ' + days + ' days. A report needs at least ' + MIN.answers + ' so its numbers mean something. We try again next month.' };
    else if (usable.length < 3) skip = { code: 'too_thin', text: 'Only ' + usable.length + ' of 5 datasets had enough data this month (' + out.filter(d => !d.enough).map(d => d.title.toLowerCase()).join('; ') + ' did not). We try again next month.' };
    return { datasets: out, usable: usable.map(d => d.id), figures: skip ? [] : figures(usable), skip, period };
  }

  // ---------- figures: the only numbers the writer may use ----------
  function figures(ds) {
    const F = []; const add = (dataset, value, says, n) => F.push({ id: 'F' + (F.length + 1), value, says, n, dataset });
    for (const d of ds) {
      if (d.id === 'named_by_engine') { add(d.id, pct(d.total.value), 'share of all ' + d.total.n + ' answers that named you', d.total.n); add(d.id, String(d.total.n), 'answers to buyer questions read', d.total.n);
        for (const r of d.rows) add(d.id, pct(r.value), 'share of ' + r.label + ' answers that named you (' + r.n + ' answers, range ' + r.lo + '% to ' + r.hi + '%)', r.n); }
      if (d.id === 'share_of_names') { add(d.id, pct(d.total.value), 'share of answers that named at least one provider', d.total.n);
        for (const r of d.rows) add(d.id, pct(r.value), (r.key === 'self' ? 'your share' : 'the share of ' + r.label) + ' of all ' + r.n + ' provider namings', r.n); }
      if (d.id === 'themes') for (const r of d.rows) add(d.id, pct(r.value), 'share of answers about "' + r.label + '" that named a provider (' + r.n + ' answers)', r.n);
      if (d.id === 'search_trend') { const l = d.rows[d.rows.length - 1]; add(d.id, String(l.value), 'impressions in the 28 days to ' + l.label, l.n);
        if (d.change != null) add(d.id, (d.change > 0 ? '+' : '') + pct(d.change), 'change in impressions from ' + d.rows[0].label + ' to ' + l.label, d.rows.length); }
      if (d.id === 'search_shapes') for (const r of d.rows) add(d.id, pct(r.value), 'share of impressions from ' + r.label.toLowerCase() + ' searches (' + r.n + ' searches)', r.n);
    }
    return F;
  }

  // ---------- the writer's text: tokens in, real numbers out; any other number holds the draft ----------
  const TOKEN = /\[\[\s*(F\d+)\s*\]\]/g;
  // LAG-1 (first live run, techand 2026-12-17): numbers that are not the writer's own: what the writer job itself hands it (the period's
  // dates, our figures' wording "(264 answers)", the datasets' sample labels and methods "110 searches, 6988 impressions in the 28 days to
  // 2026-12-14") and any number in the site's own name / facts ("Dynamics 365"). All of it is the site's data; an invented number is not.
  const DIGITS = /\d+(?:[.,]\d+)*/g, ISO_DAY = /\b\d{4}-\d\d-\d\d\b/g;
  function allowedOf(figs, ctx = {}) {
    const p = ctx.period || {};
    const given = [p.from, p.to, ...(figs || []).map(f => f && f.says), ...(ctx.datasets || []).flatMap(d => [d && d.n_label, d && d.method])].map(x => String(x || ''));
    const strings = [...new Set(given.flatMap(t => t.match(ISO_DAY) || []))];
    const nums = new Set(); const take = (t) => { for (const d of String(t || '').replace(ISO_DAY, ' ').match(DIGITS) || []) nums.add(d); };
    [ctx.facts, ctx.brand, ctx.own_domain, ...given].forEach(take);
    return { strings, nums }; }
  function fill(text, figs, ok) {
    const byId = new Map((figs || []).map(f => [f.id, f])); const unknown = [], used = [];
    const out = String(text == null ? '' : text).replace(TOKEN, (m, id) => { const f = byId.get(id); if (!f) { unknown.push(id); return m; } used.push(id); return f.value; });
    // a digit the writer typed itself: years (2020-2099) are allowed, and what `ok` allows (LAG-1), nothing else
    let bare = String(text == null ? '' : text).replace(TOKEN, ' ');
    for (const d of (ok && ok.strings) || []) bare = bare.split(d).join(' ');
    bare = bare.replace(/^\s*\d{1,2}\.\s/gm, ' ').replace(/\b20\d\d\b/g, ' ').replace(/^#{1,6}\s/gm, ' ');
    const nums = (ok && ok.nums) || new Set();
    const stray = [...new Set((bare.match(/[^\s]*\d[^\s]*/g) || []).filter(t => !(t.match(DIGITS) || []).every(d => nums.has(d))).map(s => s.slice(0, 30)))];
    return { text: out, unknown: [...new Set(unknown)], used: [...new Set(used)], stray };
  }
  // R3-7: the words that name a rival: the label of its registrable domain (rival-one.ae -> "rival one", also "rivalone") and the brand
  // names the AI answers gave it; a word of 3 letters or fewer, or one the site's own name carries, is never a rival's name
  const norm = (t) => ' ' + low(t).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  function rivalTerms(ctx = {}) {
    const own = norm([ctx.brand || '', reg(ctx.own_domain || '').split('.')[0] || ''].join(' '));
    // LAG-1: a rival word the site's own facts carry ("dynamics" for dynamics.ae beside "Microsoft Dynamics 365 partner") names the rival
    // only as its whole domain ("dynamics.ae"), never as the word the site uses for itself
    const ownText = norm(ctx.facts || '');
    const out = new Map(); const add = (t, who) => { let k = norm(t).trim(); if (k.replace(/ /g, '').length < 4 || own.includes(' ' + k + ' ')) return;
      if (ownText.includes(' ' + k + ' ')) { const d = norm(who || '').trim(); if (!d || d === k || ownText.includes(' ' + d + ' ')) return; k = d; }
      if (!out.has(k)) out.set(k, who); };
    for (const c of ctx.competitors || []) { const d = reg(c); if (d) add(d.split('.')[0], d); }
    for (const r of ctx.rivals || []) { const d = reg(r && r.domain); if (d) add(d.split('.')[0], d); for (const n of (r && r.names) || []) add(n, d || String(n).trim()); }
    return out; }
  const namesRival = (text, terms) => { const t = norm(text); if (t.trim() === '') return '';
    for (const [k, who] of terms) if (t.includes(' ' + k + ' ') || (k.includes(' ') && t.includes(' ' + k.replace(/ /g, '') + ' '))) return who; return ''; };
  // the whole draft: page, press summary, pitches; facts = what the business says about itself (profile, facts) for the claims gate
  function reportGate(o, figs, ctx = {}) {
    const reasons = []; const ok = allowedOf(figs, ctx); const page = fill(o.page_markdown, figs, ok), press = fill(o.press_summary, figs, ok), title = fill(o.title, figs, ok);
    for (const [nm, r] of [['title', title], ['page', page], ['press summary', press]]) {
      if (r.unknown.length) reasons.push({ code: 'unknown_figure', text: 'The ' + nm + ' uses a number we do not have (' + r.unknown.join(', ') + ').' });
      if (r.stray.length) reasons.push({ code: 'stray_number', text: 'The ' + nm + ' has a number that is not from your data: ' + r.stray.slice(0, 3).join(', ') + '.' });
    }
    if (!String(o.page_markdown || '').trim() || String(o.page_markdown || '').length < 400) reasons.push({ code: 'too_short', text: 'The page draft is too short.' });
    if (!String(o.press_summary || '').trim()) reasons.push({ code: 'no_press', text: 'The press summary is missing.' });
    // competitors are never named (aggregated or anonymised). R3-7 (review of round 3): every text the report ships (title, page, press
    // summary, pitch lines, the figures' wording, the datasets' titles and labels: question themes come from the panel and can carry a
    // brand), against the declared competitors, the Competitors page's, and the rivals the AI answers named (by registrable domain label and
    // by brand name, as whole words)
    const terms = rivalTerms(ctx);
    const shipped = [['title', title.text], ['page', page.text], ['press summary', press.text],
      ...(Array.isArray(o.pitch_angles) ? o.pitch_angles : []).map((x, i) => ['pitch line ' + (i + 1), fill(x && x.hook, figs, ok).text]),
      ...(figs || []).map(f => ['figure ' + f.id, f.says]),
      ...(ctx.datasets || []).flatMap(d => [['dataset "' + d.title + '"', d.title], ...(d.rows || []).map(r => ['dataset "' + d.title + '"', r.label])])];
    const named = new Map();
    for (const [field, text] of shipped) { const who = namesRival(text, terms); if (who && !named.has(who)) named.set(who, field); }
    for (const [who, field] of [...named.entries()].slice(0, 3)) reasons.push({ code: 'competitor_named', text: 'A competitor is named (' + who + ') in the ' + field + '. The report compares with other providers without naming them.' });
    // the claims gate (CL, _claims.js): a sentence about the business that only the owner can vouch for needs a fact on file
    let claims = [];
    if (ctx.CL && typeof ctx.CL.check === 'function') { const facts = [ctx.facts || '', ...(figs || []).map(f => f.value)].join(' ');
      for (const t of [page.text, press.text]) claims = claims.concat(ctx.CL.check(t, facts, { ours: true, brand: ctx.brand || '' }).flags || []); }
    if (claims.length) reasons.push({ code: 'claim', text: 'A sentence about your business needs a fact on file: "' + String(claims[0].sentence || '').slice(0, 120) + '".' });
    // pitch angles: each quotes exactly one figure that exists
    const pitches = (Array.isArray(o.pitch_angles) ? o.pitch_angles : []).map(p => { const f = (figs || []).find(x => x.id === String(p.figure || '').trim()); if (!f) return null;
      const h = fill(p.hook, figs, ok); if (h.unknown.length || h.stray.length || h.used.length > 1) return null; return { figure: f.id, value: f.value, says: f.says, hook: h.text.slice(0, 300) }; }).filter(Boolean).slice(0, 5);
    if (!pitches.length) reasons.push({ code: 'no_pitch', text: 'No pitch line quotes one of your numbers.' });
    return { status: reasons.length ? 'needs_edit' : 'draft', reasons, title: title.text.slice(0, 160), page_md: page.text, press_summary: press.text, pitches, used: [...new Set([...page.used, ...press.used])] };
  }
  // the method box printed under the report (ours, never the writer's)
  const methodText = (ds, period) => 'Method. Data from ' + period.from + ' to ' + period.to + ', from this website\'s own records: the answers AI assistants gave to its buyer questions, and Google Search Console. '
    + ds.filter(d => d.enough).map(d => d.title + ': ' + d.n_label + '. ' + d.method).join(' ') + ' Other providers are not named.';
  // the writer's job (the prompt reads these fields)
  function writerJob(site, ds, figs, period) {
    return { site_id: site.site_id, domain: site.domain, brand: site.brand || site.domain, business_type: site.business_type || '', country: site.country || '', month_label: monthLabel(site.month), period,
      datasets: ds.filter(d => d.enough).map(d => ({ id: d.id, title: d.title, n: d.n_label, method: d.method })),
      figures: figs.map(f => ({ id: f.id, says: f.says, dataset: f.dataset })) };
  }

  // ---------- prospects for the report's pitches (the sites Link building already knows; type data_report through contract 9) ----------
  const PITCH_TYPES = new Set(['press', 'resource', 'ai_source', 'list', 'mention', 'digest', 'podcast']);
  const REFUSED = /^(not_fit|rejected|won|lost|contacted|replied)$/;
  function pitchProspects(outreach = [], prospects = [], site = {}) {
    const own = reg(site.domain); const comps = new Set((site.competitors || []).map(reg)); const seen = new Set(); const out = [];
    const all = [...outreach.map(r => ({ r, src: 'o' })), ...prospects.map(r => ({ r, src: 'p' }))];
    all.sort((a, b) => N(b.r.score) - N(a.r.score));
    for (const { r } of all) { const d = host(r.prospect_domain); const k = reg(d); if (!d || k === own || comps.has(k) || seen.has(k)) continue;   // R3-15: registrable domains
      if (!PITCH_TYPES.has(String(r.type || ''))) continue; if (REFUSED.test(String(r.status || ''))) continue; if (String(r.reason_code || '') && String(r.status || '') === 'not_fit') continue;
      if (r.fit !== '' && r.fit != null && Number.isFinite(Number(r.fit)) && Number(r.fit) < OFF_TOPIC) continue;   // R3-17: a site read off topic (fit under 25%) is not pitched the report
      seen.add(k); out.push({ domain: d, page_url: String(r.page_url || r.source_url || ''), page_title: String(r.page_title || '').slice(0, 120), from_type: String(r.type || ''), score: N(r.score) });
      if (out.length >= CAPS.prospects) break; }
    return out;
  }

  // ---------- the free tool plan ----------
  const TOOL_RE = /\b(cost|costs|price|prices|pricing|calculator|calculate|calculation|estimator|estimate|how much|checker|roi|budget|fees?|quote)\b/;
  const TOOL_PAGE_RE = /(calculator|estimat|tool|cost|pricing|price|quote|budget|roi|checker)/i;
  const TOOL_STRONG_RE = /(calculator|estimat|tool|checker)/i;
  function toolKeyword(kw = [], site = {}, stored = 0) {
    const fitOf = (r) => { const f = N(r.fit); return f > 1 ? f / 100 : f; };
    const base = (r) => r && String(r.gate || '') === 'pass' && String(r.verdict || '') !== 'gated' && N(r.volume) > 0 && TOOL_RE.test(low(r.keyword));
    const cands = kw.filter(r => base(r) && (!truthy(r.low_confidence) || fitOf(r) >= 0.6))
      .map(r => ({ keyword: String(r.keyword).trim(), volume: N(r.volume), fit: Math.max(0.05, fitOf(r) || 0.5), service: String(r.service || ''), market: String(r.market || ''), top10: jp(r.top10_json, []), intent: (low(r.keyword).match(TOOL_RE) || [''])[0] }))
      .map(r => ({ ...r, score: Math.round(r.volume * r.fit * 10) / 10 }))
      .sort((a, b) => b.score - a.score || b.volume - a.volume || (a.keyword < b.keyword ? -1 : 1));
    if (!kw.length && stored > 0) return { pick: null, skip: { code: 'research_off', text: 'Keyword research is not switched on for this website, so its searches are not used for a tool yet.' } };
    if (!kw.length) return { pick: null, skip: { code: 'no_research', text: 'Keyword research has not run for this website yet, so there is no search to build a tool for.' } };
    if (!cands.length) return { pick: null, skip: { code: 'no_tool_keyword', text: 'Keyword research found no search for a cost, price or calculator that fits what you sell yet.' } };
    return { pick: cands[0], others: cands.slice(1, 4).map(c => ({ keyword: c.keyword, volume: c.volume })), skip: null };
  }
  // the ranking pages whose links we read (tool-looking pages first, then the top results), never the site's own or a competitor's
  function toolPages(pick, site = {}) {
    if (!pick) return []; const own = reg(site.domain);
    const t = (Array.isArray(pick.top10) ? pick.top10 : []).filter(x => x && x.url && x.exact !== false && !x.url_partial && reg(x.url) !== own && reg(x.host || x.url) !== own)
      .sort((a, b) => N(a.pos || 99) - N(b.pos || 99));
    // a calculator / estimator / checker page first, then a cost or price page, then the other top results (a rival's tool page is read too:
    // the sites that link to it are the ones likely to link to a better one)
    const strong = t.filter(x => TOOL_STRONG_RE.test(String(x.url))), tools = t.filter(x => !TOOL_STRONG_RE.test(String(x.url)) && TOOL_PAGE_RE.test(String(x.url))), rest = t.filter(x => !TOOL_PAGE_RE.test(String(x.url)));
    return [...strong, ...tools, ...rest].slice(0, CAPS.tool_pages).map(x => ({ url: String(x.url), pos: N(x.pos), tool_like: TOOL_PAGE_RE.test(String(x.url)) }));
  }
  const toolRequest = (site_id, page) => ({ site_id, kind: 'tool_links', page: page.url, endpoint: 'https://api.dataforseo.com/v3/backlinks/backlinks/live',
    body: [{ target: page.url, mode: 'one_per_domain', backlinks_status_type: 'live', filters: ['dofollow', '=', true], order_by: ['domain_from_rank,desc'], limit: CAPS.tool_rows }] });
  // the answers -> the sites likely to link to a better tool (spam / farms out through the caller's isSpam), plus known resource pages
  function toolLinkers(answers = [], known = [], site = {}, isSpam = () => false) {
    const own = reg(site.domain); const comps = new Set((site.competitors || []).map(reg)); const seen = new Set(); const out = [];
    const itemsOf = (ans) => { const res = ((((ans || {}).tasks || [])[0] || {}).result || [])[0] || {}; return Array.isArray(res.items) ? res.items : []; };
    // R3-14: the link kit's footprint gate (LK.footprints: the same page path or keyword anchor on 3+ sites, sold-link and gambling anchors /
    // titles) over every linking page read, when the kit is inlined, on top of the index's spam score and the caller's isSpam
    const fp = (typeof LK !== 'undefined' && LK.footprints) ? LK.footprints(answers.flatMap(({ ans }) => itemsOf(ans)).map(it => ({ ref_domain: reg(it.domain_from || it.url_from), from_url: String(it.url_from || ''), anchor: String(it.anchor || ''), page_title: String(it.page_from_title || '') })), { domain: site.domain }) : new Map();
    for (const { page, ans } of answers) { const items = itemsOf(ans);
      for (const it of items) { const d = host(it.domain_from || it.url_from); const k = reg(d); if (!d || k === own || comps.has(k) || seen.has(k)) continue;   // R3-14: registrable domains
        if (N(it.backlink_spam_score) > 30 || isSpam(it) || fp.has(k)) continue;
        seen.add(k); out.push({ domain: d, url: String(it.url_from || ''), title: String(it.page_from_title || '').slice(0, 120), links_to: page, rank: N(it.domain_from_rank), via: 'links to a ranking page' }); } }
    out.sort((a, b) => b.rank - a.rank);
    const res = [];
    for (const r of known) { const d = host(r.prospect_domain); const k = reg(d); if (!d || seen.has(k) || k === own || comps.has(k)) continue; if (String(r.type || '') !== 'resource' || REFUSED.test(String(r.status || ''))) continue;
      seen.add(k); res.push({ domain: d, url: String(r.page_url || r.source_url || ''), title: String(r.page_title || '').slice(0, 120), links_to: '', rank: N(r.score), via: 'resource page we already know' });
      if (res.length >= CAPS.resource) break; }
    return [...out.slice(0, CAPS.linkers), ...res];
  }
  // the tool's code: one file, nothing fetched from elsewhere, every rate a [bracketed] assumption (no invented rates)
  const OK_NUMS = new Set(['0', '1', '2', '10', '12', '100', '1000']);
  function toolGate(t = {}) {
    const reasons = []; const code = String(t.code_html || '');
    if (!/<html[\s>]/i.test(code) || !/<\/html>/i.test(code)) reasons.push({ code: 'not_one_file', text: 'The code draft is not one complete HTML file.' });
    if (/<script[^>]+src=|<link[^>]+href=["']?https?:|fetch\(|XMLHttpRequest|import\s*\(/i.test(code)) reasons.push({ code: 'external', text: 'The code draft loads something from another site.' });
    const assumptions = Array.isArray(t.assumptions) ? t.assumptions : [];
    if (!assumptions.length || !assumptions.every(a => /\[[^\]]{3,}\]/.test(String(a.bracket || '')) && code.includes(String(a.bracket || '\u0000')))) reasons.push({ code: 'assumptions', text: 'Every rate the tool uses must be a [bracketed] value you fill in, shown in the code.' });
    const scripts = (code.match(/<script[^>]*>[\s\S]*?<\/script>/gi) || []).join('\n').replace(/\/\/[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g, ' ');
    const nums = [...new Set((scripts.match(/(?<![\w.])\d+(?:\.\d+)?(?![\w.])/g) || []).filter(x => !OK_NUMS.has(x)))];
    if (nums.length) reasons.push({ code: 'rate_in_code', text: 'The code has numbers that look like rates (' + nums.slice(0, 4).join(', ') + '). Put each one in a [bracketed] value instead.' });
    const words = [t.outline ? JSON.stringify(t.outline) : '', String(t.intro || '')].join(' ');
    if (/(?:aed|usd|eur|gbp|pkr|sar|\$|€|£)\s?\d|\d[\d,.]*\s?(?:aed|usd|dirhams?|dollars?|rupees?)\b/i.test(words + ' ' + code.replace(/<script[\s\S]*?<\/script>/gi, ' '))) reasons.push({ code: 'price_named', text: 'A price is written in the plan. Prices come from you, as [bracketed] values.' });
    if (!Array.isArray(t.outline) || t.outline.length < 3) reasons.push({ code: 'outline', text: 'The page outline needs at least three sections.' });
    return { status: reasons.length ? 'needs_edit' : 'draft', reasons };
  }
  // one open tool plan per site: a new one only after the last is built or dismissed (never a series of pages)
  const openTool = (rows = []) => rows.filter(r => String(r.kind || '') === 'tool_plan' && /^(draft|needs_edit|approved)$/.test(String(r.status || ''))).sort((a, b) => (String(b.month) > String(a.month) ? 1 : -1))[0] || null;
  const rowKey = (site_id, kind, m) => site_id + ':' + kind + ':' + m;

  // ---------- the asset a Link building pitch of type data_report / tool quotes (read by the Link Builder's writer input) ----------
  function assetFor(job = {}, rows = []) {
    const t = String(job.type || ''); if (t !== 'data_report' && t !== 'tool') return null;
    const kind = t === 'data_report' ? 'data_report' : 'tool_plan'; const tgt = host(job.target_url) + String(job.target_url || '').replace(/^https?:\/\/[^\/]+/, '').replace(/\/+$/, '');
    const mine = rows.filter(r => String(r.site_id || '') === String(job.site_id || r.site_id) && String(r.kind || '') === kind && String(r.published_url || '').trim() && /^(approved|published)$/.test(String(r.status || '')))
      .sort((a, b) => (String(b.month) > String(a.month) ? 1 : -1));
    const r = mine.find(x => (host(x.published_url) + String(x.published_url).replace(/^https?:\/\/[^\/]+/, '').replace(/\/+$/, '')) === tgt) || mine[0]; if (!r) return null;
    if (kind === 'tool_plan') { const tl = jp(r.tool_json, {}); return { kind: 'tool', url: String(r.published_url), name: String(tl.tool_name || r.title || '').slice(0, 120), keyword: String(tl.keyword || '') }; }
    const ps = jp(r.pitches_json, []); const pd = host(job.prospect_domain);
    const pick = (Array.isArray(ps) ? ps : []).find(p => p && Array.isArray(p.for) && p.for.includes(pd)) || (Array.isArray(ps) ? ps[0] : null);
    return pick ? { kind: 'data_report', url: String(r.published_url), title: String(r.title || '').slice(0, 160), figure: String(pick.value || ''), says: String(pick.says || ''), hook: String(pick.hook || '') } : null;
  }

  return { MIN, CAPS, DFS_PER_REQ, month, monthLabel, wilson, namesYou, datasets, figures, fill, allowedOf, reportGate, methodText, writerJob, pitchProspects,
    TOOL_RE, toolKeyword, toolPages, toolRequest, toolLinkers, toolGate, openTool, rowKey, assetFor, host, reg, rivalTerms, namesRival, OFF_TOPIC };
})();
// One writer job per site with this week's best ready prospects: what the e-mails may say (business profile facts, our page and its title,
// the link text to ask for) and what each one is about (their page, the evidence to quote, the angle, the contact, the deadline).
const sites = $('LB Assemble').all().map(i => i.json).filter(s => !s.skip);
const plans = $('LB Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
const parse = (t, d) => { try { return JSON.parse(t || ''); } catch (e) { return d; } };
// R3-P6 (contract 10, items 6 and 8): a pitch of type data_report / tool quotes the site's approved, published link asset (seo_data_reports):
// the report's one number for this prospect (LA.assetFor) or the free tool's name. The number joins the facts, so the draft gate passes it.
const assetRows = (() => { try { return $('Load Data Reports (LB)').all().map(i => i.json).filter(r => r && r.site_id); } catch (e) { return []; } })();
const out = [];
for (const s of sites) {
  if (!s.jobs.length) continue;
  const p = plans.find(x => x.site_id === s.site_id) || {}; const pr = p.profile || {};
  // R93 (2026-10-16): the page's own title, matched host-agnostically (the stored pitch rows mix www and the bare host). A page whose title
  // is not on record is offered with the brand as link text — never a keyword (LB Plan no longer puts a search query in `title`).
  const pk = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const titleOf = (u) => ((p.pages || []).find(x => pk(x.url) === pk(u)) || {}).title || '';
  // D13: the business name comes from the site model (LB Plan), never from the domain label; with no name on file the e-mails carry a bracket
  // the owner fills in, and the draft gate holds them until then. The facts and the signature come from LBV (_lb_voice.js), the one copy LB
  // Rows uses too when it re-checks a stored held draft. BL-B (contract 1, SENDER SLOT): with no person on the profile the pitch is signed
  // "{{sender}}, <business>"; the app fills {{sender}} from the chosen mailbox (CR17-E: never the company twice, never a team).
  const business = LBV.business(p);
  const assets = new Map(s.jobs.map(j => [j.prospect_domain + '|' + j.type, LA.assetFor({ ...j, site_id: s.site_id }, assetRows)]).filter(([, a]) => a));
  const facts = LBV.facts(p) + [...assets.values()].map(a => a.kind === 'tool' ? '\nOur free tool: ' + a.name + ' (' + a.url + ')' : '\nOur report "' + a.title + '" (' + a.url + '): ' + a.says + ': ' + a.figure).filter((x, i, A) => A.indexOf(x) === i).join('');
  const signer = LBV.signer(p);
  out.push({ json: { site_id: s.site_id, domain: s.domain, business, facts, signer, facts_key: LBV.factsKey(p), home: p.home,
    jobs: s.jobs.map((j, i) => { const ck = parse(j.checks_json, {}) || {}; const c = (parse(j.contacts_json, []) || [])[0] || {};
      const asset = assets.get(j.prospect_domain + '|' + j.type) || null;
      return { n: i + 1, prospect_domain: j.prospect_domain, type: j.type, ...(asset ? { asset } : {}), angle: ck.angle === 'broken' || j.type === 'broken' ? 'broken' : ck.angle === 'lost_moved' ? 'lost_moved' : j.type, page_url: j.page_url, page_title: j.page_title, evidence: j.evidence,
        heads: Array.isArray(ck.heads) ? ck.heads.slice(0, 12) : [], dead: ck.dead || null, competitors_named: ck.competitors_named || [], contact: ck.reply_by === 'bluesky' ? 'a reply to their post on Bluesky (copied by hand)' : c.kind ? c.kind + (c.own ? ' on their site' : '') : 'contact form', to: c.email || '', deadline: j.deadline || '', reply_by: ck.reply_by || '',   /* R3-P5 (item 7) */
        target_url: j.target_url, target_title: titleOf(j.target_url), anchor_hint: (j.anchor_hint === 'title' && !titleOf(j.target_url)) ? 'brand' : j.anchor_hint,
        // CR17-E (195): the link text itself (LB Assemble's OK.anchorText; a row stored before it had none: the business name, or the bare address)
        anchor_text: String(j.anchor_text || '') || (j.anchor_hint === 'as before' ? '' : (p.brand_known ? p.brand : String(j.target_url || p.home || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''))) }; }) } });
}
return out.length ? out : [{ json: { skip: true } }];
