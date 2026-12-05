// ---- AI-FOCUS (2026-10-27, docs/ai-panel-focus-2026-10-27/RESEARCH_AND_DESIGN.md §4-§5): the AI question panel follows the client's focus ----
// devaicon.com (Pakistan) typed "open edx provider" once at onboarding and then worked only on a keyword ladder about AI automation; its 10-question
// panel, written on the setup day before the ladder existed, kept asking about Open edX in the UAE every week and every pulse morning, because a full
// panel was never revisited, nothing retired a question when the focus moved, the declared services were never a topic and stored questions kept their
// stale market. This kit is the one deterministic rule (no Claude, no network; inlined by build_monitors.py into AI Plan, Prompt Jobs, Prompt Rows,
// Pulse Plan and AI Metrics, and written for the app as app/shared/src/ai-focus.generated.js):
//   focusOf    the client's focus topics, weighted: active ladders (3), recently written / published pages (2), declared services (1, the stable core),
//              tracked keywords (1, or a 'watch' of at most one kept question when nothing has touched them for 28 days), always in the website's
//              own market (other markets' place words are taken out of a topic phrase; the market itself is decided elsewhere, M4 / M2);
//   quotas     how many questions each topic gets inside the panel size the client pays for (brand 1, a core of at least 30% with the brand, at least
//              2 a topic so each is a readable segment, at most (N-1)/2 topics; the topics that do not fit are listed with the size that would fit them);
//   reconcile  what the weekly run does with the stored panel: keep, write (per topic), retire (history kept: status `retired`, never deleted), and
//              what it must ASK the owner instead of doing (the owner's own and pinned questions, questions of another market, a bigger panel).
//              Additions land the week a ladder starts (the page needs a "before"); retirements wait for the month's full run and 28 days out of
//              focus, except on a panel that has no trend yet (provisional: fewer than 4 measured weeks) and the questions of a deleted ladder;
//   matched    the change computed only on the questions asked in both weeks (a panel that moved still has a trend), per-topic overlap.
//   pick       CR1201-COV (client report 2026-12-01, devaicon.com: "the To-do says most topics are not covered, and the page it opens says nothing about
//              which question to replace or rewrite"): the owner's own choice of topics (seo_monitors.ai_focus_pick, JSON { pick, skip } of topic
//              ids): a picked topic comes first in the fit order and takes room at once from other topics' automatic questions (never the brand
//              question, the owner's own or pinned ones, or one AI ranking holds); a topic with 2+ of the owner's own questions counts as picked; a
//              skipped topic is one the owner chose not to measure (no question written for it, never asked about again). A topic is covered when
//              it holds 2+ questions after the week's plan (not when the quota names it), and `raise_to` is the panel size the plan itself shows
//              would cover every topic not covered (it was N + 2 a topic, which left devaicon.com 2 topics short at the 22 it proposed).
//              `instead` lists, for one topic not covered, the measured topics whose automatic questions could make room, with the plan each gives.
// Sandbox rules (n8n 2.x Code node, memory note 2026-10-25): no URL constructor, no structured clone, no property definitions or prototype changes.
const AIF = (() => {
  const CFG = { core_share: 0.3, min_per_topic: 2, watch_max: 1, watch_total: 2, grace_days: 28, paused_days: 56, page_days: 180, watch_days: 28, merge: 0.5,
    provisional_weeks: 4, new_days: 8, seen_refresh_days: 6, core_topics_max: 2, pick_max: 20, skip_max: 40 };
  const W = { ladder: 3, page: 2, service: 1, keyword: 1, watch: 0.5, maintain: 1, paused: 1 };
  const S = (v) => String(v == null ? '' : v).trim();
  const low = (v) => S(v).toLowerCase().replace(/\s+/g, ' ');
  const n0 = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const t = (iso) => { const x = Date.parse(S(iso)); return Number.isFinite(x) ? x : 0; };
  const daysBetween = (a, b) => (t(b) && t(a) ? (t(b) - t(a)) / 864e5 : 0);
  const listOf = (v) => (Array.isArray(v) ? v : S(v).split(/[\n,;|]+/)).map(S).filter(Boolean);
  const arr = (v) => { if (Array.isArray(v)) return v; const s = S(v); if (!s) return []; if (s[0] === '[') { try { const x = JSON.parse(s); return Array.isArray(x) ? x : []; } catch (e) { return []; } } return listOf(s); };
  const pin = (p) => p && (p.pinned === true || S(p.pinned) === 'true');
  const ownerQ = (p) => p && (S(p.source) === 'custom' || pin(p));
  // the fit gate's place helpers when the node inlines it (every engine node that calls AIF does; the app's generated module imports them)
  const G = {
    places: typeof fitPlaces === 'function' ? fitPlaces : null,
    drop: typeof fitDropPlaces === 'function' ? fitDropPlaces : null,
    market: typeof fitMarket === 'function' ? fitMarket : null,
    evidence: typeof fitEvidence === 'function' ? fitEvidence : null };

  // ---- 1. words: a topic's content words (places, question words and seller words out), five-letter stems --------------------------------
  const GENERIC = new Set(('a an and are as at be best by can do does for from get has have how i if in into is me my of on or our should the their them '
    + 'there these this to top us we what when where which who why will with you your vs versus near cheap cheapest cost costs price prices pricing quote '
    + 'solution solutions service services company companies provider providers firm firms agency agencies partner partners vendor vendors list guide '
    + 'options option about need needs want looking help good great right local online').split(' '));
  const placeFree = (s) => { const x = low(s); if (!x) return ''; if (!G.places || !G.drop) return x; const ps = G.places(x).map(p => p.word); return ps.length ? (G.drop(x, ps) || x) : x; };
  const stem = (w) => (w.length >= 5 ? w.slice(0, 5) : w);
  const words = (s) => [...new Set(placeFree(s).replace(/[^\p{L}\p{N}\s]+/gu, ' ').split(/\s+/).filter(w => w && !GENERIC.has(w) && (w.length >= 2 || /\d/.test(w))).map(stem))];
  const jac = (a, b) => { const A = new Set(a), B = new Set(b); if (!A.size || !B.size) return 0; let i = 0; for (const x of A) if (B.has(x)) i++; return i / (A.size + B.size - i); };
  /** two phrases are one topic: content-word Jaccard >= 0.5 after places and seller words are taken out ("ai automation solutions gcc" = "ai automation") */
  const sameTopic = (a, b) => jac(words(a), words(b)) >= CFG.merge;
  /** how well a question's words carry one of a topic's phrases: the share of the phrase's words it carries (all of a two-word phrase, 2 of 3 …) */
  const carries = (qw, phrase) => { const T = words(phrase); if (!T.length) return 0; const Q = new Set(qw); const hit = T.filter(x => Q.has(x)).length;
    const need = T.length <= 2 ? T.length : Math.ceil(T.length * 2 / 3); return hit >= need ? hit / T.length : 0; };
  /** the topic phrase in the website's market: other markets' place words taken out ("ai automation solutions gcc" for Pakistan -> "ai automation solutions") */
  const inMarket = (phrase, iso) => { const x = low(phrase); if (!iso || !G.market) return x; const m = G.market(x, iso); return m.ok ? x : (low(m.without) || x); };
  /** CR1201-COV: the owner's choice of topics (seo_monitors.ai_focus_pick): JSON { pick, skip } of topic ids, or a plain list of picked ids */
  const pickOf = (v) => { let x = v; if (typeof x === 'string' || x == null) { const s0 = S(x); x = null; if (s0 && (s0[0] === '{' || s0[0] === '[')) { try { x = JSON.parse(s0); } catch (e) { x = null; } } else if (s0) x = listOf(s0); }
    if (Array.isArray(x)) x = { pick: x };
    const ids = (a, max) => [...new Set((Array.isArray(a) ? a : []).map(S).filter(id => /^(ladder|page|service|keyword):\S/.test(id) && id.length <= 200))].slice(0, max);
    const pick = ids(x && x.pick, CFG.pick_max); const skip = ids(x && x.skip, CFG.skip_max).filter(id => !pick.includes(id));
    return { pick, skip }; };
  /** a topic answers to a stored id: the same id, or (a page / service / keyword id) a phrase of the topic is the same topic as the id's label */
  /** a topic answers to a stored id ONLY when it is that topic: the same id, or (one legacy alias) a page / service / keyword id whose label in
   *  the website's market is the topic's label (a page stored as "x services pakistan" on a UAE site is "page:x services"). Never a fuzzy
   *  match: review H2 (2026-12-02) found "service:automation" also skipping "ai in industrial automation". focusOf lets one id mark one topic. */
  const idMatch = (z, id, iso) => { const i = S(id); if (!z || !i) return false; if (z.id === i) return true; const k = i.indexOf(':'); const kind = i.slice(0, k), label = i.slice(k + 1);
    if (kind === 'ladder' || !label || z.id.indexOf(kind + ':') !== 0) return false; return z.id === kind + ':' + inMarket(label, iso); };

  // ---- 2. the focus model ------------------------------------------------------------------------------------------------------------------
  const LIVE_LADDER = ['active', 'queued', 'writing', 'climbing', 'stuck', ''];
  /** o: { ladders (seo_ladders rows, already through the read-path gate), settings (seo_ladder_settings rows), content_log, keywords (tracked),
   *  services (DECLARED only), gsc ([{query, impressions}] of the last 28 days), iso (the website's own country), now, out(keyword) -> null | reason }
   *  -> { topics: [{ id, label, state, weight, source, refs, terms, since, chosen_by, why }], out: [{ label, reason }], iso } */
  const focusOf = (o) => {
    const x = o || {}; const now = S(x.now) || new Date().toISOString(); const iso = S(x.iso).toUpperCase();
    const topics = []; const out = [];
    const add = (tp) => { const same = topics.find(z => z.state !== 'out' && sameTopic(z.label, tp.label));
      if (same && (tp.source === 'page' || tp.source === 'keyword' || same.source === tp.source && tp.source !== 'ladder')) {   // a page or a tracked keyword of a topic already there joins it
        same.terms = [...new Set([...same.terms, ...tp.terms])]; same.refs = [...new Set([...same.refs, ...tp.refs])]; if (tp.source === 'page') same.pages = (same.pages || 0) + 1; return same; }
      if (same && tp.source === 'ladder' && same.source === 'ladder') { same.terms = [...new Set([...same.terms, ...tp.terms])]; same.refs = [...new Set([...same.refs, ...tp.refs])];
        const rank = { active: 4, maintain: 3, paused: 2 }; if ((rank[tp.state] || 0) > (rank[same.state] || 0)) { same.state = tp.state; same.weight = tp.weight; } return same; }
      topics.push(tp); return tp; };
    // ladders: one topic per head term (rows of one ladder grouped), state from seo_ladder_settings
    const setOf = new Map((x.settings || []).filter(r => r && S(r.ladder_id) && S(r.ladder_id) !== '_site').map(r => [S(r.ladder_id), r]));
    const byL = new Map(); for (const r of (x.ladders || [])) { if (!r || !S(r.head_keyword)) continue; const id = S(r.ladder_id) || 'head:' + low(r.head_keyword); const g = byL.get(id) || { id, head: low(r.head_keyword), rows: [] }; g.rows.push(r); byL.set(id, g); }
    for (const g of byL.values()) {
      const st0 = setOf.get(g.id) || {}; const st = low(st0.status);
      if (st === 'archived') continue;   // archived = the client left it: its questions leave focus
      const state = st === 'paused' ? 'paused' : st === 'won' ? 'maintain' : 'active';
      const label = inMarket(g.head, iso);
      const since = S(st0.updated_at) || S(st0.created_at) || S((g.rows[0] || {}).start_date) || '';
      const started = S(st0.created_at) || S((g.rows.slice().sort((a, b) => S(a.start_date).localeCompare(S(b.start_date)))[0] || {}).start_date);
      add({ id: 'ladder:' + g.id, label, state, weight: W[state === 'active' ? 'ladder' : state], source: 'ladder', refs: [g.id], chosen_by: S(st0.chosen_by || (g.rows[0] || {}).chosen_by) || 'client_typed',
        terms: [...new Set([label, ...g.rows.filter(r => Number(r.rung) !== 4).map(r => inMarket(r.keyword, iso)).filter(Boolean)])].slice(0, 12), since, started_at: started, priority: n0(st0.priority) || 99,
        why: state === 'active' ? 'your keyword ladder "' + label + '"' : state === 'paused' ? 'your paused keyword ladder "' + label + '"' : 'your won keyword ladder "' + label + '" (kept as a watch on the position)' });
    }
    // pages written or published in the last 180 days whose keyword is not a ladder head (a ladder page is already its ladder's topic)
    for (const r of (x.content_log || [])) { if (!r || !S(r.keyword)) continue; const stt = low(r.status); if (!['written', 'published'].includes(stt)) continue;
      const when = S(r.published_at) || S(r.started_at); if (when && daysBetween(when, now) > CFG.page_days) continue;
      const label = inMarket(r.keyword, iso);
      add({ id: 'page:' + label, label, state: 'active', weight: W.page, source: 'page', refs: [S(r.published_url) || label], terms: [label], since: when, started_at: when, priority: 50, chosen_by: 'client_typed',
        why: 'your page "' + label + '"' }); }
    // declared services: the stable core (top 2 by Search Console impressions of matching searches, else the declared order)
    const gsc = (x.gsc || []).filter(q => q && S(q.query) && n0(q.impressions) > 0);
    // client reports 2026-11-16 (devaicon.com, INV1 F12): a sentence split on its commas is not a service ("we provide custom ai solutions",
    // "and ongoing managed it support. every solution is built around your business nee" became panel topics and a page keyword)
    const prose = (l) => /^(we|our|i|you|and|or|but|plus|also|including|with|every|each)\b/.test(l) || l.split(/\s+/).filter(Boolean).length > 6 || /[.!?]\s/.test(l);
    const svc = [...new Set((x.services || []).map(low).filter(Boolean).filter(l => !prose(l)))];
    const impOf = (label) => gsc.filter(q => carries(words(q.query), label) > 0).reduce((s, q) => s + n0(q.impressions), 0);
    const svcRank = svc.map((l, i) => ({ l, i, imp: impOf(l) })).sort((a, b) => b.imp - a.imp || a.i - b.i);
    for (const s of svcRank) { if (topics.some(z => sameTopic(z.label, s.l))) continue;
      add({ id: 'service:' + s.l, label: s.l, state: 'core', weight: W.service, source: 'service', refs: [], terms: [s.l], since: '', started_at: '', priority: 80 + s.i, chosen_by: 'client_typed', impressions: s.imp,
        why: 'a service you listed ("' + s.l + '")' }); }
    // tracked keywords: with a ladder or a page they are that topic; with Search Console impressions they are a topic; else a watch
    const activeOther = () => topics.some(z => z.state === 'active');
    for (const k0 of [...new Set((x.keywords || []).map(low).filter(Boolean))]) {
      const why = typeof x.out === 'function' ? x.out(k0) : null;
      if (why) { out.push({ label: k0, reason: S(why), source: 'keyword' }); continue; }
      const label = inMarket(k0, iso);
      const home = topics.find(z => z.state !== 'core' && sameTopic(z.label, label));
      if (home) { home.terms = [...new Set([...home.terms, label])]; continue; }
      const imp = gsc.filter(q => carries(words(q.query), label) > 0).reduce((s, q) => s + n0(q.impressions), 0);
      const ev = G.evidence && svc.length ? G.evidence(label, svc, { services: svc }) : null;
      if (ev && ev.verdict === 'out') { out.push({ label, reason: 'not part of the services you listed (' + S(ev.detail).slice(0, 160) + ')', source: 'keyword' }); continue; }
      if (imp > 0 || !activeOther()) add({ id: 'keyword:' + label, label, state: 'active', weight: W.keyword, source: 'keyword', refs: [], terms: [label], since: '', started_at: '', priority: 60, chosen_by: 'client_typed', impressions: imp,
        why: imp > 0 ? 'a keyword you track, with ' + imp + ' Search Console impressions' : 'a keyword you track' });
      else add({ id: 'keyword:' + label, label, state: 'watch', weight: W.watch, source: 'keyword', refs: [], terms: [label], since: '', started_at: '', priority: 90, chosen_by: 'client_typed',
        why: 'a keyword you track with no keyword ladder, no page and no Search Console impressions in 28 days: kept as a weekly watch' });
    }
    // a tracked keyword that became a watch BEFORE a later ladder appeared stays a watch; one added while nothing else was active is re-judged
    if (activeOther()) for (const z of topics) if (z.source === 'keyword' && z.state === 'active' && !(n0(z.impressions) > 0) && topics.some(y => y !== z && y.state === 'active' && y.source !== 'keyword')) {
      z.state = 'watch'; z.weight = W.watch; z.why = 'a keyword you track with no keyword ladder, no page and no Search Console impressions in 28 days: kept as a weekly watch'; }
    // CR1201-COV: the owner's pick (a picked service or watched keyword is measured like an active topic) and the topics the owner chose not to measure
    const P = pickOf(x.pick);
    // one stored id marks one topic: its exact id first, else its one legacy alias (idMatch), never a second topic
    const hit = (id) => topics.find(z => z.id === S(id)) || topics.find(z => idMatch(z, id, iso)) || null;
    const marked = new Set();
    for (const id of P.pick) { const z = hit(id); if (!z || marked.has(z.id)) continue; marked.add(z.id); z.picked = true;
      if (z.state === 'core' || z.state === 'watch') { z.state = 'active'; z.weight = Math.max(n0(z.weight), W.keyword); z.why += ' (you chose to measure it)'; } }
    for (const id of P.skip) { const z = hit(id); if (!z || marked.has(z.id)) continue; marked.add(z.id); z.skipped = true; }
    return { topics, out, iso, pick: P };
  };

  // ---- 3. which topic a stored question measures --------------------------------------------------------------------------------------------
  const qWords = (p) => words([S(p.keyword), S(p.cluster), S(p.topic), S(p.focus_topic)].filter(Boolean).join(' ') || S(p.prompt));
  /** the topic a question belongs to (best match over the topic's phrases), or null */
  const topicOf = (p, topics) => { const qw = qWords(p); let best = null, score = 0;
    for (const z of (topics || [])) { const sc = Math.max(0, ...z.terms.map(ph => carries(qw, ph))); const tie = sc === score && best && (z.weight || 0) > (best.weight || 0);
      if (sc > score || tie) { best = z; score = sc; } }
    if (!best) { const fs = S(p.focus_source); const id = fs.indexOf('ladder:') === 0 ? 'ladder:' + fs.slice(7) : ''; if (id) best = (topics || []).find(z => z.id === id) || null; }
    return best; };

  // ---- 4. quotas ------------------------------------------------------------------------------------------------------------------------------
  /** N = the panel size (brand included). have: Map(topic id -> questions it keeps now). owner: the owner's own / pinned questions that match no topic.
   *  -> { quota: Map(id -> n), measured: [ids], not_measured: [{ id, label, need }], core_n, raise_to } */
  const quotas = (N, topics, have, ownerFree, chosen) => {
    const H = have || new Map(); const hv = (id) => n0(H.get(id));
    // CR1201-COV: the owner's picks first (in the order chosen), a topic the owner chose not to measure never takes room
    const CH = chosen instanceof Set ? [...chosen] : Array.isArray(chosen) ? chosen.map(S) : []; const ch = (z) => { const i = CH.indexOf(z.id); return i < 0 ? 1e6 : i; };
    let slots = Math.max(0, Math.round(n0(N)) - 1 - n0(ownerFree));
    const quota = new Map(); const measured = []; const not_measured = [];
    const T = (st) => (topics || []).filter(z => z.state === st);
    // watch: keep at most one existing question each (never written new), at most two watches
    // CR1201-COV (review M5): a topic the owner chose not to measure takes no room, whatever its state
    for (const z of (topics || [])) if (z.skipped && ch(z) >= 1e6 && z.state !== 'active') quota.set(z.id, 0);
    const room0 = (z) => !(z.skipped && ch(z) >= 1e6);
    let wl = CFG.watch_total; for (const z of T('watch').filter(room0)) { const k = Math.min(CFG.watch_max, hv(z.id), wl, slots); quota.set(z.id, k); wl -= k; slots -= k; }
    // paused: keep what it has (weekly only, nothing new); won: 2 kept as a watch on the position
    for (const z of T('paused').filter(room0)) { const k = Math.min(hv(z.id), slots); quota.set(z.id, k); slots -= k; if (k) measured.push(z.id); }
    for (const z of T('maintain').filter(room0)) { const k = Math.min(CFG.min_per_topic, hv(z.id), slots); quota.set(z.id, k); slots -= k; if (k) measured.push(z.id); }
    const cap = Math.max(1, Math.floor((Math.round(n0(N)) - 1) / 2) - measured.length);
    const act = T('active').filter(z => !z.skipped || ch(z) < 1e6).sort((a, b) => ch(a) - ch(b) || hv(b.id) - hv(a.id) || (a.priority || 99) - (b.priority || 99) || S(b.started_at).localeCompare(S(a.started_at)));
    const core = T('core').filter(room0);
    // the stable core: at least 30% of the panel with the brand question (2 when the panel is 8 or more), in at most two service topics;
    // with nothing active (the setup day) the services are the whole panel
    let coreN = core.length ? (act.length ? Math.max(Math.ceil(CFG.core_share * n0(N)) - 1, n0(N) >= 8 ? 2 : 1) : slots) : 0;
    coreN = Math.min(coreN, slots);
    const nCore = core.length && coreN ? Math.max(1, Math.min(core.length, act.length ? CFG.core_topics_max : cap, Math.floor(coreN / CFG.min_per_topic) || 1)) : 0;
    const coreTopics = core.slice(0, nCore);
    if (coreTopics.length) { const base = Math.floor(coreN / coreTopics.length); let rem = coreN - base * coreTopics.length;
      for (const z of coreTopics) { quota.set(z.id, base + (rem > 0 ? 1 : 0)); rem--; measured.push(z.id); } slots -= coreN; }
    for (const z of core) if (!quota.has(z.id)) quota.set(z.id, 0);
    // the active topics that fit: each at least 2, at most `room` topics, and only as many as the slots left after the core allow
    const room = Math.max(0, cap - nCore);
    const fit = act.slice(0, Math.max(0, Math.min(room, Math.floor(Math.max(0, slots) / CFG.min_per_topic))));
    // the rest by weight, largest remainder, at least 2 each
    if (fit.length) { const left = slots; const wsum = fit.reduce((s, z) => s + (z.weight || 1), 0);
      const raw = fit.map(z => ({ z, q: Math.max(CFG.min_per_topic, left * (z.weight || 1) / wsum) }));
      let got = raw.map(r => ({ z: r.z, n: Math.max(CFG.min_per_topic, Math.floor(r.q)), f: r.q - Math.floor(r.q) }));
      let over = got.reduce((s, r) => s + r.n, 0) - left;
      while (over > 0) { const r = got.filter(g => g.n > CFG.min_per_topic).sort((a, b) => a.f - b.f || (a.z.weight || 1) - (b.z.weight || 1))[0]; if (!r) break; r.n--; over--; }
      let under = left - got.reduce((s, r) => s + r.n, 0);
      for (const r of got.slice().sort((a, b) => b.f - a.f || (b.z.weight || 1) - (a.z.weight || 1))) { if (under <= 0) break; r.n++; under--; }
      while (under > 0) { got[0].n++; under--; }
      for (const r of got) { quota.set(r.z.id, r.n); measured.push(r.z.id); slots -= r.n; } }
    for (const z of T('active')) if (!quota.has(z.id)) { quota.set(z.id, 0); if (!z.skipped) not_measured.push({ id: z.id, label: z.label, need: CFG.min_per_topic }); }
    const raise_to = not_measured.length ? Math.round(n0(N)) + CFG.min_per_topic * not_measured.length : 0;
    return { quota, measured, not_measured, core_n: coreN, raise_to };
  };

  // ---- 5. reconcile: keep, write, retire, ask -------------------------------------------------------------------------------------------------
  /** o: { stored (the site's seo_ai_prompts rows, every status), focus (focusOf), N (panel size), now, full (the month's full run),
   *  weeks (measured weekly rows on file), own_market ('PK-en'), markets (the markets the owner set), ladder_ids (the ladders that still exist) }
   *  -> { keep, retire: [{ prompt_id, reason, topic }], write: [{ topic_id, label, state, source, count, terms, reason }], updates: [{ prompt_id, focus_topic,
   *  focus_source, focus_state, focus_seen_at }], owner_off_focus, market_drift, not_measured, raise_to, provisional, events, summary } */
  const plan = (o) => {
    const x = o || {}; const now = S(x.now) || new Date().toISOString(); const N = Math.round(n0(x.N)) || 10;
    const topics = ((x.focus || {}).topics || []);
    const provisional = n0(x.weeks) < CFG.provisional_weeks;
    const own = S(x.own_market); const okMarkets = new Set([own, ...(x.markets || []).map(S)].filter(Boolean).map(m => m.toUpperCase()));
    const mkOk = (p) => { const m = S(p.market).toUpperCase(); return !m || okMarkets.has(m) || (own && m.split('-')[0] === own.toUpperCase().split('-')[0] && !m.split('-')[1]); };
    const ladderIds = new Set((x.ladder_ids || []).map(S));
    const live = (x.stored || []).filter(p => p && S(p.prompt) && !['off', 'refused', 'retired', 'proposed'].includes(low(p.status || 'active')));
    const brand = live.filter(p => S(p.kind) === 'brand');
    const qs = live.filter(p => S(p.kind) !== 'brand');
    const retire = [], updates = [], owner_off_focus = [], market_drift = [];
    // AIR (P3, 2026-11-06, docs/ai-ranking-2026-11-05 DESIGN 2.A A3): a question AI ranking holds in its core set (seo_ai_prompts.core_until in the
    // future, written only by AIR on a site where it is on) is never retired by these rules: its trend is what AIR measures progress on. With no
    // core_until on any row (every site today) nothing below changes.
    const held = (p) => { const c = t(p && p.core_until); return c > 0 && c > t(now); };
    const of = new Map(); const have = new Map(); let ownerFree = 0; const keptAuto = new Map(); const ownHave = new Map();
    // focus_seen_at: while a question is in focus, when it was last seen in focus (refreshed weekly); once it is out, when it was first found out
    // of focus (a question stored before this rule starts its 28 days the first time it is judged, so a release retires nothing by itself)
    const stamp = (p, z) => { const fresh = z && z.state !== 'out'; const seen = fresh ? (daysBetween(S(p.focus_seen_at), now) >= CFG.seen_refresh_days || !S(p.focus_seen_at) ? now : S(p.focus_seen_at)) : (S(p.focus_state) === 'out' && S(p.focus_seen_at) ? S(p.focus_seen_at) : now);
      const u = { prompt_id: S(p.prompt_id), focus_topic: z ? z.label : '', focus_source: z ? (z.source === 'ladder' ? 'ladder:' + (z.refs[0] || '') : z.source) : S(p.focus_source), focus_state: z ? z.state : 'out', focus_seen_at: seen };
      if (u.focus_topic !== S(p.focus_topic) || u.focus_source !== S(p.focus_source) || u.focus_state !== S(p.focus_state) || u.focus_seen_at !== S(p.focus_seen_at)) updates.push(u); };
    // the whole automatic panel written for another market (the website's country changed, devaicon.com: UAE questions on a Pakistan website) on a
    // panel with no trend yet is replaced at once; a panel that also asks in the website's own market keeps its other markets for the owner to judge
    const autoQ = qs.filter(p => !ownerQ(p)); const allElsewhere = autoQ.length > 0 && autoQ.every(p => !mkOk(p));
    for (const p of qs) {
      const z = topicOf(p, topics); of.set(S(p.prompt_id), z);
      if (ownerQ(p)) { if (z && z.state !== 'out') { have.set(z.id, n0(have.get(z.id)) + 1); ownHave.set(z.id, n0(ownHave.get(z.id)) + 1); } else { ownerFree++; if (topics.length) owner_off_focus.push({ prompt_id: S(p.prompt_id), prompt: S(p.prompt), why: 'it asks about something none of your keyword ladders, pages or services cover' }); }
        stamp(p, z); continue; }
      // an automatic question
      const fs = S(p.focus_source); const lid = fs.indexOf('ladder:') === 0 ? fs.slice(7) : '';
      const deleted = !!(lid && !ladderIds.has(lid) && (!z || z.source !== 'ladder' || z.refs.indexOf(lid) < 0));
      const wrongMarket = !mkOk(p);
      const outDays = S(p.focus_state) === 'out' && S(p.focus_seen_at) ? daysBetween(S(p.focus_seen_at), now) : 0;   // out of focus since it was first found so
      const offFocus = !z || deleted;
      if (wrongMarket) {
        if (provisional && allElsewhere && !held(p)) { retire.push({ prompt_id: S(p.prompt_id), prompt: S(p.prompt), reason: 'asked in ' + S(p.market) + ', not in your market (' + own + ')', topic: z ? z.label : '' }); continue; }
        market_drift.push({ prompt_id: S(p.prompt_id), prompt: S(p.prompt), market: S(p.market) });
      }
      if (offFocus) {
        const why = deleted ? 'its keyword ladder was deleted' : 'it is about something you no longer work on (no keyword ladder, page, service or tracked keyword covers it)';
        if ((x.full && (deleted || outDays >= CFG.grace_days)) && !held(p)) { retire.push({ prompt_id: S(p.prompt_id), prompt: S(p.prompt), reason: why, topic: S(p.focus_topic) }); continue; }
        stamp(p, null); continue; }
      if (z.state === 'paused' && x.full && daysBetween(z.since, now) >= CFG.paused_days && !held(p)) { retire.push({ prompt_id: S(p.prompt_id), prompt: S(p.prompt), reason: 'its keyword ladder has been paused for more than ' + CFG.paused_days + ' days', topic: z.label }); continue; }
      if (!wrongMarket) { have.set(z.id, n0(have.get(z.id)) + 1); const l = keptAuto.get(z.id) || []; l.push(p); keptAuto.set(z.id, l); }
      stamp(p, z);
    }
    // CR1201-COV: the topics the owner chose (picked, in the order picked, then a topic holding 2+ of the owner's own questions)
    const chosenIds = [...topics.filter(z => z.picked && z.state === 'active').map(z => z.id), ...topics.filter(z => !z.picked && z.state === 'active' && n0(ownHave.get(z.id)) >= CFG.min_per_topic).map(z => z.id)];
    const chosen = new Set(chosenIds);
    const Q = quotas(N, topics, have, ownerFree, chosenIds);
    // over-quota questions: a watch keeps one, a won ladder two (extras retire on the full run, or now while the panel has no trend)
    const freeNow = () => N - Math.max(1, brand.length) - qs.length + retire.length;   // the brand question's place is kept (written with the first job when missing)
    for (const z of topics) { const l = (keptAuto.get(z.id) || []).slice().sort((a, b) => S(a.created_at).localeCompare(S(b.created_at)));
      const q = n0(Q.quota.get(z.id)); const ownN = n0(have.get(z.id)) - l.length;
      if ((z.state === 'watch' || z.state === 'maintain') && l.length + ownN > q && (provisional || x.full))
        for (const p of l.slice(Math.max(0, q - ownN))) { if (held(p)) continue; retire.push({ prompt_id: S(p.prompt_id), prompt: S(p.prompt), reason: z.state === 'watch' ? 'a keyword you only watch keeps one question' : 'a won keyword ladder keeps two questions', topic: z.label });
          have.set(z.id, n0(have.get(z.id)) - 1); } }
    // what each measured topic still needs; a topic the client chose that has NO question yet (a new ladder) takes room from over-quota topics at once
    const write = []; let free = Math.max(0, freeNow());
    const need = (z) => Math.max(0, n0(Q.quota.get(z.id)) - n0(have.get(z.id)));
    const order = topics.filter(z => Q.measured.includes(z.id) && ['active', 'core', 'maintain'].includes(z.state)).sort((a, b) => ((chosen.has(a.id) ? 0 : 1) - (chosen.has(b.id) ? 0 : 1)) || (n0(have.get(a.id)) - n0(have.get(b.id))) || (b.weight || 1) - (a.weight || 1));
    for (const z of order) {
      let k = need(z); if (!k) continue;
      // a NEW ladder (started in the last 8 days: the week it starts, under its 2 questions) may take room from over-quota questions at once: its page needs a
      // "before"; an older topic waits for free room (the month's retirements), so a settled panel never churns
      const fresh = z.state === 'active' && z.source !== 'service' && !!z.started_at && daysBetween(z.started_at, now) <= CFG.new_days && n0(have.get(z.id)) < CFG.min_per_topic;
      const isNew = fresh || !n0(have.get(z.id));
      // CR1201-COV: a topic the owner chose takes room the same way, at once (on any weekly run)
      const picked = chosen.has(z.id) && n0(have.get(z.id)) < CFG.min_per_topic;
      let take = Math.min(k, free); free -= take;
      if (take < k && (fresh || picked)) {   // swap: over-quota automatic questions of other topics make room (largest surplus first, newest question first)
        let short = Math.min(k, CFG.min_per_topic) - take;
        while (short > 0) { const donor = topics.filter(y => y !== z && !chosen.has(y.id) && n0(have.get(y.id)) > n0(Q.quota.get(y.id)) && (keptAuto.get(y.id) || []).some(p => !held(p) && !retire.some(r => r.prompt_id === S(p.prompt_id))))
            .sort((a, b) => ((n0(have.get(b.id)) - n0(Q.quota.get(b.id))) - (n0(have.get(a.id)) - n0(Q.quota.get(a.id)))) || (a.weight || 1) - (b.weight || 1))[0];
          if (!donor) break; const p = (keptAuto.get(donor.id) || []).filter(q => !held(q) && !retire.some(r => r.prompt_id === S(q.prompt_id))).sort((a, b) => S(b.created_at).localeCompare(S(a.created_at)))[0];
          retire.push({ prompt_id: S(p.prompt_id), prompt: S(p.prompt), reason: picked ? 'made room for "' + z.label + '", a topic you chose to measure' : 'made room for "' + z.label + '" inside your panel size', topic: donor.label, swap: true });
          have.set(donor.id, n0(have.get(donor.id)) - 1); take++; short--; } }
      if (take > 0) { write.push({ topic_id: z.id, label: z.label, state: z.state, source: z.source === 'ladder' ? 'ladder:' + (z.refs[0] || '') : z.source, count: take, terms: z.terms.slice(0, 8),
        chosen_by: z.chosen_by || '', reason: isNew ? 'new: ' + z.why : 'below its share: ' + z.why, fresh, chosen: picked }); have.set(z.id, n0(have.get(z.id)) + take); }
    }
    // room the quotas did not use (a topic over its share keeps its questions): the panel the client pays for is filled, by weight
    const fillers = order.filter(z => z.state === 'active' || z.state === 'core');
    for (let i = 0; free > 0 && fillers.length && i < 10000; i++) { const z = fillers[i % fillers.length]; let w = write.find(y => y.topic_id === z.id);
      if (!w) { w = { topic_id: z.id, label: z.label, state: z.state, source: z.source === 'ladder' ? 'ladder:' + (z.refs[0] || '') : z.source, count: 0, terms: z.terms.slice(0, 8), chosen_by: z.chosen_by || '', reason: 'free room in your panel: ' + z.why, fresh: false }; write.push(w); }
      w.count++; free--; have.set(z.id, n0(have.get(z.id)) + 1); }
    // as before the focus rule: a settled panel is topped up only when 2 or more questions are missing (not every week for one)
    if (!retire.length && !write.some(w => w.fresh || w.chosen) && write.reduce((t, w) => t + w.count, 0) < 2) write.length = 0;
    const kept = qs.filter(p => !retire.some(r => r.prompt_id === S(p.prompt_id)));
    const events = [];
    const byTopic = (list) => { const m = new Map(); for (const r of list) { const k = S(r.topic || r.label) || 'other'; m.set(k, n0(m.get(k)) + n0(r.count || 1)); } return [...m.entries()].map(([topic, n]) => ({ topic, n })); };
    const added = byTopic(write.map(w => ({ topic: w.label, count: w.count }))), gone = byTopic(retire);
    if (added.length || gone.length) events.push({ at: now, added, retired: gone, reason: provisional ? 'your AI questions now follow your keywords (the panel had no trend yet)' : write.some(w => w.chosen) ? 'you chose which topics your AI questions measure' : x.full ? 'the month\'s review of your AI questions' : 'a new keyword ladder was added to your AI questions' });
    const summary = (() => { const a = write.reduce((s, w) => s + w.count, 0); const parts = [];
      if (a) parts.push(a + ' question' + (a === 1 ? '' : 's') + ' added for ' + [...new Set(write.map(w => '"' + w.label + '"'))].join(', '));
      if (retire.length) parts.push(retire.length + ' retired (' + [...new Set(retire.map(r => r.reason))].slice(0, 2).join('; ') + '; their history is kept)');
      return parts.length ? 'Your AI questions now follow your keywords: ' + parts.join(', ') + '. Trends restart for the topics that changed.' : ''; })();
    // CR1201-COV: a topic is covered when it holds 2+ questions after this plan (kept, the owner's own and the new ones); the To-do names the
    // active topics that are not, except the ones the owner chose not to measure (left_out)
    const short = (z) => n0(have.get(z.id)) < CFG.min_per_topic;
    const nm = (z) => ({ id: z.id, label: z.label, need: CFG.min_per_topic - n0(have.get(z.id)) });
    // left_out: every topic the owner chose not to measure that holds fewer than 2 questions, whatever its state (review M5: a skipped service)
    return { keep: kept.map(p => S(p.prompt_id)), retire, write, updates, owner_off_focus, market_drift, not_measured: topics.filter(z => z.state === 'active' && !z.skipped && short(z)).map(nm), left_out: topics.filter(z => z.skipped && z.state !== 'out' && short(z)).map(nm), raise_to: 0,
      quota: [...Q.quota.entries()].map(([id, n]) => ({ id, n, have: n0(have.get(id)) })), chosen: chosenIds,
      provisional, events, summary, topic_of: [...of.entries()].map(([id, z]) => ({ prompt_id: id, topic: z ? z.label : '', topic_id: z ? z.id : '', state: z ? z.state : 'out' })) };
  };
  /** the week's plan, and the smallest panel whose own plan covers every topic not covered now (searched: more room never uncovers a topic, so
   *  doubling then halving, at most 500; N + 2 a topic when even 500 does not). `raise: false` skips the search (a what-if that needs no price). */
  const reconcile = (o) => { const r = plan(o); if (!r.not_measured.length || (o && o.raise === false)) return r; const N = Math.round(n0((o || {}).N)) || 10; const want = r.not_measured.map(z => z.id);
    const covers = (n) => { const s2 = plan({ ...o, N: n }); return !want.some(id => s2.not_measured.some(z => z.id === id)); };
    let lo = N, hi = Math.min(500, N + CFG.min_per_topic * want.length);
    while (hi < 500 && !covers(hi)) { lo = hi; hi = Math.min(500, N + (hi - N) * 2); }
    if (!covers(hi)) { r.raise_to = Math.min(500, N + CFG.min_per_topic * want.length); return r; }
    while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (covers(mid)) hi = mid; else lo = mid; }
    r.raise_to = hi; return r; };
  /** CR1201-COV: for one topic not covered, the measured topics whose automatic questions could make room ("measure X instead of Y"): each with the
   *  questions it gives up (verbatim; held_until when AI ranking holds one, so the owner sees what ends), the plan that follows (the owner retires
   *  them, X is picked, Y is left out), how many new questions X gets and whether X is then covered. Never the brand question, the owner's own or
   *  pinned questions, a topic the owner chose, or a topic with no automatic question. Best first: X covered, nothing held, the lowest weight,
   *  the largest surplus over its share, the fewest questions given up. */
  const instead = (o, topicId) => {
    const x = o || {}; const focus = x.focus || {}; const topics = focus.topics || []; const X = topics.find(z => z.id === topicId); if (!X) return [];
    const base = plan(x); const now = S(x.now) || new Date().toISOString();
    const live = (x.stored || []).filter(p => p && S(p.prompt) && !['off', 'refused', 'retired', 'proposed'].includes(low(p.status || 'active')) && S(p.kind) !== 'brand');
    const tid = new Map(base.topic_of.map(t => [t.prompt_id, t.topic_id]));
    const quota = new Map(base.quota.map(q => [q.id, q]));
    const out = [];
    for (const Y of topics) { if (Y === X || base.chosen.includes(Y.id) || !['active', 'core', 'maintain', 'paused', 'watch'].includes(Y.state)) continue;
      const qs = live.filter(p => tid.get(S(p.prompt_id)) === Y.id); const autoQ = qs.filter(p => !ownerQ(p)); if (!autoQ.length) continue;
      const give = new Set(autoQ.map(p => S(p.prompt_id)));
      const stored2 = (x.stored || []).map(p => (p && give.has(S(p.prompt_id)) ? { ...p, status: 'retired' } : p));
      const pick2 = { pick: [...((focus.pick || {}).pick || []).filter(id => id !== Y.id), X.id], skip: [...new Set([...((focus.pick || {}).skip || []).filter(id => id !== X.id), Y.id])] };
      const topics2 = topics.map(z => z.id === X.id ? { ...z, picked: true, skipped: false, state: z.state === 'core' || z.state === 'watch' ? 'active' : z.state } : z.id === Y.id ? { ...z, picked: false, skipped: true } : z);
      const r2 = plan({ ...x, stored: stored2, focus: { ...focus, topics: topics2, pick: pick2 } });
      const q = quota.get(Y.id) || { n: 0, have: qs.length };
      const heldQ = autoQ.filter(p => { const c = t(p.core_until); return c > 0 && c > t(now); });
      out.push({ donor: { id: Y.id, label: Y.label, source: Y.source, state: Y.state, why: Y.why, weight: n0(Y.weight) },
        give: autoQ.map(p => ({ prompt_id: S(p.prompt_id), prompt: S(p.prompt), held_until: heldQ.includes(p) ? S(p.core_until).slice(0, 10) : '' })),
        keeps: qs.length - autoQ.length, write: r2.write.filter(w => w.topic_id === X.id).reduce((s0, w) => s0 + w.count, 0),
        others: r2.write.filter(w => w.topic_id !== X.id).map(w => ({ topic_id: w.topic_id, label: w.label, count: w.count })),
        also_retire: r2.retire.filter(r => !give.has(S(r.prompt_id))).map(r => ({ prompt_id: S(r.prompt_id), prompt: S(r.prompt), reason: r.reason })),
        covered: !r2.not_measured.some(z => z.id === X.id) && !r2.left_out.some(z => z.id === X.id), pick: pick2,
        held: heldQ.length, surplus: Math.max(0, n0(q.have) - n0(q.n)) }); }
    return out.sort((a, b) => (Number(b.covered) - Number(a.covered)) || (Number(a.held > 0) - Number(b.held > 0)) || (a.donor.weight - b.donor.weight) || (b.surplus - a.surplus) || (a.give.length - b.give.length) || a.donor.label.localeCompare(b.donor.label)); };

  // ---- 6. the pulse asks the focus ------------------------------------------------------------------------------------------------------------
  /** pulse scope: 'focus' asks the questions of active topics and the pinned ones (a row the weekly run has not stamped yet is asked);
   *  'all' (the default of a site that existed before this release) asks the whole panel as before */
  const scopeOf = (v) => (low(v) === 'focus' ? 'focus' : 'all');
  const pulseKeeps = (p, scope) => scopeOf(scope) !== 'focus' || pin(p) || !S(p.focus_state) || S(p.focus_state) === 'active';

  // ---- 7. a trend that survives a moving panel ------------------------------------------------------------------------------------------------
  /** the change on the questions asked in both weeks: units [{prompt_id, engine, named}] now and before (weekly answers only, same engines) */
  const matched = (nowU, prevU, o) => { const opt = o || {}; const minQ = n0(opt.min_questions) || 6, minN = n0(opt.min_answers) || 12;
    const A = (nowU || []).filter(u => u && u.answered !== false && !u.pulse), B = (prevU || []).filter(u => u && u.answered !== false && !u.pulse);
    const eng = new Set(B.map(u => S(u.engine))); const qa = new Set(A.map(u => S(u.prompt_id))); const common = new Set([...new Set(B.map(u => S(u.prompt_id)))].filter(id => qa.has(id)));
    const a = A.filter(u => common.has(S(u.prompt_id)) && eng.has(S(u.engine))), b = B.filter(u => common.has(S(u.prompt_id)) && new Set(A.map(z => S(z.engine))).has(S(u.engine)));
    const k1 = a.filter(u => u.named).length, n1 = a.length, k0 = b.filter(u => u.named).length, n0_ = b.length;
    const ok = common.size >= minQ && n1 >= minN && n0_ >= minN;
    const r1 = n1 ? Math.round(1000 * k1 / n1) / 10 : null, r0 = n0_ ? Math.round(1000 * k0 / n0_) / 10 : null;
    let z = null; if (ok) { const p = (k1 + k0) / (n1 + n0_); const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n0_)); z = se > 0 ? Math.round(100 * ((k1 / n1) - (k0 / n0_)) / se) / 100 : 0; }
    return { available: ok, questions: common.size, n: n1, k: k1, n_before: n0_, k_before: k0, rate: r1, rate_before: r0, delta: ok ? Math.round(10 * (r1 - r0)) / 10 : null, z, significant: ok ? Math.abs(z) >= 1.96 : null,
      label: ok ? 'on the ' + common.size + ' questions asked both weeks (' + n1 + ' answers now, ' + n0_ + ' before)' : (common.size < minQ ? 'fewer than ' + minQ + ' questions were asked both weeks (' + common.size + ')' : 'too few answers on the questions asked both weeks (' + n1 + ' now, ' + n0_ + ' before; ' + minN + ' needed on each side)') }; };
  /** a topic's own overlap between two weeks (its question ids): its segment is compared when 80% of its earlier questions are still asked */
  const topicOverlap = (nowIds, prevIds) => { const A = new Set((nowIds || []).map(S)), B = [...new Set((prevIds || []).map(S))]; if (!B.length || !A.size) return { share: null, same: null, common: 0 };
    const c = B.filter(id => A.has(id)).length; const share = c / Math.max(A.size, B.length); return { share: Math.round(1000 * share) / 1000, same: share >= 0.8, common: c }; };

  // ---- 8. the writer's place rule: the cities a question may name ------------------------------------------------------------------------------
  const CITIES = { AE: ['Dubai', 'Abu Dhabi', 'Sharjah'], SA: ['Riyadh', 'Jeddah', 'Dammam'], PK: ['Karachi', 'Lahore', 'Islamabad'], IN: ['Mumbai', 'Delhi', 'Bengaluru'], GB: ['London', 'Manchester', 'Birmingham'],
    US: ['New York', 'Los Angeles', 'Chicago'], CA: ['Toronto', 'Vancouver', 'Montreal'], AU: ['Sydney', 'Melbourne', 'Brisbane'], NZ: ['Auckland', 'Wellington', 'Christchurch'], IE: ['Dublin', 'Cork', 'Galway'],
    SG: ['Singapore'], ZA: ['Johannesburg', 'Cape Town', 'Durban'], DE: ['Berlin', 'Munich', 'Hamburg'], AT: ['Vienna', 'Graz', 'Salzburg'], FR: ['Paris', 'Lyon', 'Marseille'], ES: ['Madrid', 'Barcelona', 'Valencia'],
    IT: ['Milan', 'Rome', 'Turin'], NL: ['Amsterdam', 'Rotterdam', 'Utrecht'], BR: ['Sao Paulo', 'Rio de Janeiro', 'Brasilia'], MX: ['Mexico City', 'Guadalajara', 'Monterrey'] };
  const citiesOf = (iso) => (CITIES[S(iso).toUpperCase()] || []).slice();
  /** a written question that names a place outside its market: the place words, or [] (the M7 rule, applied to what the writer wrote) */
  const placesOutside = (text, iso) => { if (!G.market || !S(iso)) return []; const m = G.market(text, iso); return m.ok ? [] : m.outside; };

  return { CFG, W, words, stem, sameTopic, carries, inMarket, focusOf, topicOf, quotas, reconcile, scopeOf, pulseKeeps, matched, topicOverlap, citiesOf, placesOutside, ownerQ, pickOf, idMatch, instead };
})();
