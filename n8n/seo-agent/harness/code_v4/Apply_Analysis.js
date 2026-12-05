// Merges the Answer Analyst's reading into the answer rows (v4.9): the businesses named in order (so a competitor named without its website counts,
// and the business's place in the list is read, not guessed from text positions), the sentiment toward the business, and wrong claims about it.
// Answers the analyst did not read keep the parser's values. Output: the seo_ai_answers rows with exact columns (the answer text is dropped).
// F1a (2026-10-23, ENGINE_AUDIT E3 / E16): the analyst now gives each business a ROLE (competitor / platform / source). It is merged into the
// parser's entities (_ai_entities.js) instead of over them: a business the parser found and the analyst did not list keeps the parser's role,
// a business the analyst calls a platform or a source stops being a competitor, the owner's configured competitors stay competitors, and the
// client's position is recounted among the client and its competitors only. Parser competitors are no longer merged back blindly (E3: that
// put every cited site back into the list). E16: a wrong claim that says, in other words, what last week's report (or an earlier answer
// of this run) already said is stored in THAT wording, so AI Metrics keys it as the same issue and the High alert does not fire again.
// ---- shared by the AI Visibility Tracker and the AI Pulse (inlined by the build; v4.9): sampling statistics and the visibility score ----
// AI answers vary from one ask to the next, so a rate is reported with its 95% interval (Wilson) and a change only counts when it is
// statistically real (two-proportion z-test) — a single unlucky sample must not raise an alert.
const wilson = (k, n, z = 1.96) => { if (!n) return [0, 0]; const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [Math.max(0, Math.round(1000 * (c - m) / d) / 10), Math.min(100, Math.round(1000 * (c + m) / d) / 10)]; };
const zTest = (k1, n1, k2, n2) => { if (!n1 || !n2) return 0; const p = (k1 + k2) / (n1 + n2); const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2)); return se ? (k1 / n1 - k2 / n2) / se : 0; };
const significant = (k1, n1, k2, n2, minPts = 5) => Math.abs(zTest(k1, n1, k2, n2)) >= 1.96 && Math.abs(100 * (k1 / n1 - k2 / n2)) >= minPts;
// one answer's worth (0-1): named first and linked = 1; lower in the list counts less; a citation without the name still helps a little
const posWeight = (rank) => rank === 1 ? 1 : rank === 2 ? 0.8 : rank === 3 ? 0.65 : rank > 3 && rank <= 5 ? 0.5 : rank > 5 ? 0.35 : 0.6;   // rank 0 = named, position not known
// E7 (2026-10-23, docs/ai-visibility-2026-10-23/fixes/F1b.md): the score reads NAMED, not "named or cited". An answer that only cites a page
// used to be scored as named at an unknown position (0.6) and the documented 0.4 for a citation alone was unreachable.
const answerScore = (a) => { const x = a || {}; if (!(x.answered === true || String(x.answered) === 'true')) return null; const cited = x.cited === true || String(x.cited) === 'true';
  return AVM.named(x) ? posWeight(AVM.position(x) || 0) * (cited ? 1 : 0.85) : (cited ? 0.4 : 0); };
// ---- F1b (2026-10-23, docs/ai-visibility-2026-10-23/ENGINE_AUDIT.md E6 E7 E13 E14 E19 + the position metric): ONE reading of an answer and
// ONE definition of every figure, used by the weekly headline, every engine, every segment, every competitor and the daily pulse alike.
//   named        the answer names the business in its text (a citation alone is not a recommendation)
//   cited        the answer links one of the business's pages
//   position     1-based place of the business among the businesses the answer names (the business itself and its competitors only)
//   share of voice  answers' mentions of you / (yours + every competitor's), over the answers whose competitors were recorded; its standard
//                error is taken over ANSWERS (the unit that was sampled), never over mentions (E19)
//   position-weighted visibility  the mean over answers of the position weight (named 1st = 1, 2nd = .8, 3rd = .65, 4-5th = .5, lower = .35,
//                named with no known place = .6, not named = 0), x100
// RULE_VERSION is stored on every row these figures are written to. A row measured under another rule is never compared with this one.
const AVM = (() => {
  const RULE_VERSION = 'aivis-2026-10-23';
  const MIN = 12;   // the answer floor every rate already uses (MIN_RATE_SAMPLES)
  const tb = (v) => v === true || String(v) === 'true';
  const has = (v) => v !== undefined && v !== null && v !== '';
  const r1 = (x) => Math.round(10 * x) / 10;
  const arr = (v) => { if (Array.isArray(v)) return v; if (!has(v)) return null; try { const x = JSON.parse(String(v)); return Array.isArray(x) ? x : null; } catch (e) { return null; } };
  /** named: the row's own `named` (F1a, 2026-10-23); an older row: mentioned and either placed in the list or not cited (mentioned was named OR cited) */
  const named = (a) => !a ? false : has(a.named) ? tb(a.named) : (tb(a.mentioned) && (Number(a.rank) > 0 || !tb(a.cited)));
  /** the business's place among the named businesses, or null (not named, or the place was not read) */
  const position = (a) => { if (!named(a)) return null; const v = has(a.position) ? Number(a.position) : Number(a.rank); return v > 0 ? Math.round(v) : null; };
  /** the competitors an answer named: [{ id, position, cited }], or null when the row recorded none (then the answer is left out of share of
   *  voice on BOTH sides). New rows: `entities` with role 'competitor'. Older rows: the `competitors` list in order. */
  const rivals = (a, o) => { const opt = o || {}; const key = opt.key || ((x) => x); const keep = opt.keep || (() => true);
    const out = new Map(); const add = (id, pos, cited) => { const k = key(String(id || '').trim()); if (!k || !keep(k)) return; const x = out.get(k);
      if (!x) out.set(k, { id: k, position: pos > 0 ? pos : null, cited: !!cited }); else { if (pos > 0 && (!x.position || pos < x.position)) x.position = pos; x.cited = x.cited || !!cited; } };
    const ents = arr(a && a.entities) || arr(a && a.entities_json);   // F1a's rows: `entities` in memory, `entities_json` once stored
    if (ents) { for (const e of ents) if (e && String(e.role) === 'competitor') add(e.id || e.name, Number(e.position), tb(e.cited)); return [...out.values()]; }
    if (!a || a.competitors === undefined || a.competitors === null) return null;
    const self = position(a); const srcs = String(a.sources || '').split(/,\s*/).filter(Boolean).map(s => s.toLowerCase());
    String(a.competitors || '').split(/,\s*/).filter(Boolean).forEach((c, i) => { const pos = i + 1 + (self && self <= i + 1 ? 1 : 0); const lc = c.toLowerCase();
      add(c, pos, /\./.test(lc) && srcs.some(h => h === lc || h.endsWith('.' + lc))); });
    return [...out.values()]; };
  /** a ratio over answers (share of voice): pairs [y, x] per answer (y = mentions counted in the numerator, x = all mentions). The standard
   *  error is the linearised one over the answers that named anybody (Cochran's ratio estimator), in percentage points. */
  const ratio = (pairs) => { const P = (pairs || []).filter(q => q && q[1] > 0); const n = P.length; const Y = P.reduce((s, q) => s + q[0], 0), X = P.reduce((s, q) => s + q[1], 0);
    if (!n || !X) return { rate: null, se: null, n, y: Y, x: X };
    const R = Y / X, xbar = X / n; const s2 = n > 1 ? P.reduce((s, q) => s + Math.pow(q[0] - R * q[1], 2), 0) / (n - 1) : 0;
    return { rate: r1(100 * R), se: Math.round(1000 * 100 * Math.sqrt(s2 / n) / xbar) / 1000, n, y: Y, x: X }; };
  /** a mean with its standard error (positions, position weights) */
  const mean = (xs) => { const v = (xs || []).filter(x => Number.isFinite(x)); const n = v.length; if (!n) return { mean: null, sd: null, se: null, n: 0 };
    const m = v.reduce((s, x) => s + x, 0) / n; const sd = n > 1 ? Math.sqrt(v.reduce((s, x) => s + (x - m) * (x - m), 0) / (n - 1)) : 0;
    return { mean: Math.round(100 * m) / 100, sd: Math.round(1000 * sd) / 1000, se: Math.round(1000 * sd / Math.sqrt(n)) / 1000, n }; };
  /** one group of answers (the headline, an engine, a segment) measured the same way: units are { named, cited, position, rivals } */
  const agg = (units) => { const U = units || []; const n = U.length; let k = 0, c = 0, f = 0; const pos = [], pv = [], pairs = [];
    for (const u of U) { if (u.named) { k++; if (u.position) { pos.push(u.position); if (u.position === 1) f++; } } if (u.cited) c++;
      pv.push(u.named ? 100 * posWeight(u.position || 0) : 0);
      if (u.rivals) pairs.push([u.named ? 1 : 0, (u.named ? 1 : 0) + u.rivals.length]); }
    const P = mean(pos), V = mean(pv), S = ratio(pairs);
    return { n, named: k, cited: c, first: f, named_rate: n ? r1(100 * k / n) : null, cited_rate: n ? r1(100 * c / n) : null, first_rate: n ? r1(100 * f / n) : null,
      named_ci: wilson(k, n), cited_ci: wilson(c, n), enough: n >= MIN,
      avg_position: P.mean == null ? null : r1(P.mean), position_n: P.n, position_sd: P.sd, position_enough: P.n >= MIN,
      pos_visibility: V.mean == null ? null : r1(V.mean), pos_visibility_se: V.se,
      sov: S.rate, sov_se: S.se, sov_n: S.n, sov_self: S.y, sov_mentions: S.x, sov_answers: pairs.length }; };
  /** competitor j over the same answers: its mentions / everybody's, named rate, cited rate, place */
  const rivalAgg = (units, id) => { const U = units || []; const n = U.length; let k = 0, c = 0; const pos = [], pairs = [];
    for (const u of U) { const r = (u.rivals || []).find(x => x.id === id); if (r) { k++; if (r.cited) c++; if (r.position) pos.push(r.position); }
      if (u.rivals) pairs.push([r ? 1 : 0, (u.named ? 1 : 0) + u.rivals.length]); }
    const P = mean(pos), S = ratio(pairs);
    return { n, named: k, named_rate: n ? r1(100 * k / n) : null, cited: c, cited_rate: n ? r1(100 * c / n) : null, avg_position: P.mean == null ? null : r1(P.mean), position_n: P.n, position_sd: P.sd,
      sov: S.rate, sov_se: S.se, sov_n: S.n, enough: n >= MIN }; };
  const pOf = (z) => (z == null || !isFinite(z)) ? null : Math.round(1e6 * Math.max(0, Math.min(1, 2 * (1 - normCdf(Math.abs(z)))))) / 1e6;
  /** the change in a ratio or a mean between two independent runs: z = difference / sqrt(se1^2 + se2^2); significant at |z| >= 1.96 and the
   *  minimum size; under MIN units on either side it is not tested */
  const seChange = (now, se1, n1, before, se2, n2, o) => { const opt = o || {}; const minD = opt.min == null ? 5 : opt.min; const floor = opt.floor == null ? MIN : opt.floor;
    if (now == null || before == null) return { delta: null, z: null, p: null, significant: null, why: 'there is no earlier figure to compare' };
    const d = r1(now - before);
    if (!(n1 >= floor) || !(n2 >= floor)) return { delta: d, z: null, p: null, significant: null, why: 'too few answers to test it (' + (n1 || 0) + ' now, ' + (n2 || 0) + ' before; ' + floor + ' needed on each side)' };
    const se = Math.sqrt(Math.pow(Number(se1) || 0, 2) + Math.pow(Number(se2) || 0, 2));
    if (!se) return { delta: d, z: null, p: null, significant: d === 0 ? false : null, why: d === 0 ? 'no change' : 'neither sample varies, so the change cannot be tested' };
    const z = Math.round(100 * (now - before) / se) / 100; const sig = Math.abs(z) >= 1.96 && Math.abs(d) >= minD;
    return { delta: d, z, p: pOf(z), significant: sig, why: (sig ? 'beyond sampling noise' : 'within sampling noise') + ' (z ' + z + ', ' + n1 + ' answers now and ' + n2 + ' before)' }; };
  return { RULE_VERSION, MIN, tb, has, arr, named, position, rivals, ratio, mean, agg, rivalAgg, seChange, pOf };
})();
// questions people ask more often weigh more, but no single question dominates (log scale; unknown volume = weight 1)
const volWeight = (v) => 1 + Math.log10(1 + Math.max(0, Number(v) || 0)) / 2;
const visibilityScore = (answers, volumeOf) => { let s = 0, w = 0; for (const a of answers) { const x = answerScore(a); if (x === null) continue; const wt = volWeight(volumeOf ? volumeOf(a) : 0); s += x * wt; w += wt; } return w ? Math.round(1000 * s / w) / 10 : 0; };
// ---- D19 (2026-10-11 system review): what counts as a brand, and one page one URL ----
// A brand must be a business, not a heading or a category: ChatGPT's own brand list gave the heading "Tax technology and e-invoicing
// software" and it was counted as a competitor (exec 362 / 363). A name without a website counts only when it reads like one: at most
// 4 words, every word starting with a capital or a digit (or an inner capital: eBay), no joining word (and / or / for / in / vs: a
// phrase, not a name), no sentence punctuation, and not a plain category ("Software Solutions"). A name that maps to a domain (an
// alias learned by the Answer Analyst, a configured competitor, a link in the answer) always counts, whatever its shape.
const BRAND_CATEGORY = /^(software|solutions?|services?|providers?|vendors?|tools?|platforms?|systems?|companies|company|consultants?|consultancies|agencies|agency|partners?|suppliers?|products?|apps?|options?|alternatives?|experts?|specialists?|firms?|list|guide|guides|comparison|reviews?|pricing|features?|top|best)$/i;
const BRAND_JOIN = /(^|\s)(and|or|for|with|in|on|of|the|a|an|to|at|by|vs|versus|&)(\s|$)/i;
const brandish = (name) => {
  const n = String(name || '').replace(/\s+/g, ' ').trim();
  if (n.length < 3 || n.length > 40 || /[:;,|/\\?!]|\.{2}/.test(n) || BRAND_JOIN.test(n)) return false;
  const w = n.split(' '); if (w.length > 4) return false;
  const letters = (x) => x.replace(/[^A-Za-z]/g, '');
  if (w.every(x => BRAND_CATEGORY.test(letters(x)))) return false;
  return w.every(x => /^[A-Z0-9]/.test(x) || /^[a-z]+[A-Z]/.test(x));
};
// one page, one URL: the host without "www.", no fragment (ChatGPT links carry "#:~:text=" highlights) and no tracking parameters
// (every ChatGPT link carries utm_source=chatgpt.com), so the bare host and the www host of the same page are counted once. The scheme
// and the real query are kept: this is the page we may ask to be named on, not only a key.
const CITE_TRACK = /^(utm_[a-z_]*|srsltid|gclid|gbraid|wbraid|dclid|fbclid|msclkid|yclid|twclid|igshid|mc_cid|mc_eid|ref|ref_src|referrer|_hsenc|_hsmi|hsa_[a-z]+|spm|at_[a-z_]+)$/i;
const cleanCiteUrl = (u) => {
  const s = String(u || '').trim();
  const m = s.match(/^(https?):\/\/([^/?#]+)([^?#]*)(\?[^#]*)?/i);
  if (!m) return s.replace(/#.*$/, '');
  const host = m[2].toLowerCase().replace(/^www\./, '').replace(/:(?:80|443)$/, '');
  const q = (m[4] || '').replace(/^\?/, '').split('&').filter(kv => kv && !CITE_TRACK.test(kv.split('=')[0])).join('&');
  return m[1].toLowerCase() + '://' + host + (m[3] || '/') + (q ? '?' + q : '');
};
// a source chip sometimes shows only a fragment of the title ("E", "Best e" live on 2026-10-11, G22): too short to be a title, so it is
// dropped and the page's own <title> is read later (AI Growth fetches the cited pages). A real title is never cut here.
const citeTitle = (t) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length >= 8 ? s.slice(0, 160) : ''; };
// one business, one key: a brand name the engines write ("Azentio Software", "ClearTax") joins the website it belongs to — a learned name
// (Answer Analyst) or a name matching the domain's label (cleartax.com, azentio.com, edicomgroup.com); other names stay names
const labelOf = (d) => String(d).toLowerCase().replace(/^www\./, '').split('.')[0].replace(/-/g, '');
const brandKey = (name, domains, aliases) => { const n = String(name || '').trim(); if (!n || /\./.test(n)) return n.toLowerCase();
  const al = aliases ? Object.entries(aliases).find(([k]) => k.toLowerCase() === n.toLowerCase()) : null; if (al && /\./.test(al[1])) return al[1];
  const compact = n.toLowerCase().replace(/[^a-z0-9]+/g, ''); const first = (n.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)[0]) || '';
  const hit = (domains || []).find(d => { const l = labelOf(d); return (l.length >= 4 && l === compact) || (first.length >= 5 && l === first) || (first.length >= 6 && l.startsWith(first)) || (l.length >= 6 && compact.startsWith(l)); });
  return hit || n; };
// ---- R14 (2026-10-13, re-rating §3.11): a market-index row matched by NAME is not evidence about this website ----
// The market-wide table printed `"Tech&" by name (you) | 19,579 answers | 16,421,600 AI searches` as its first row, directly under the
// headline "Market-wide share 0% — 0 AI answers cite you", while the run's own 54 samples named the business 0 times and the next row was
// microsoft.com with 1,897: the index had matched the 4-letter name inside the whole "tech" family — P34-2's collapse again. The owner's own
// row must come from a DOMAIN match. A name-only row is dropped (never "you", never in the share arithmetic) when the name is shorter than
// the brand-token bar P34-2 set (NAME_MIN_TOKEN = 5 alphanumeric characters) or when it claims orders of magnitude more answers than this
// run measured and than any domain in the same table; a distinctive name that is in reach of the measurement is kept and labelled.
const NAME_MIN_TOKEN = 5;        // the same whole-brand-token bar as OK.namesUs (P34-2)
const NAME_PEER_RATIO = 10;      // "orders of magnitude": more than 10x the biggest domain row while our own samples never named us
const indexNameRow = (name, mentions, o) => {
  const opts = o || {};
  const token = String(name || '').replace(/[^A-Za-z0-9]+/g, '');
  const m = Math.max(0, Number(mentions) || 0);
  const peak = Math.max(0, Number(opts.peer_max) || 0);
  const measured = Math.max(0, Number(opts.measured_mentions) || 0);
  if (!token) return { ok: false, why: 'the index row carries no name to match on' };
  if (token.length < NAME_MIN_TOKEN) return { ok: false, why: '"' + String(name).trim() + '" is too short a name (' + token.length + ' characters) to match on its own: the index counts it inside other companies\' names' };
  if (!measured && peak && m > peak * NAME_PEER_RATIO) return { ok: false, why: '"' + String(name).trim() + '" by name claims ' + m + ' answers against ' + peak + ' for the biggest website in the same table, while this run\'s own samples named the business ' + measured + ' times' };
  return { ok: true, why: 'not matched to your website: the index counted this name, so the row has no share of yours in it' };
};
const mergeBrands = (entries, aliases) => { const doms = entries.map(([k]) => k).filter(k => /\./.test(k)); const out = new Map();   // [[key, value]] -> Map with names folded into domains (min for positions, sum for counts via the caller)
  for (const [k, v] of entries) { const key = brandKey(k, doms, aliases); out.set(key, out.has(key) ? [...out.get(key), v] : [v]); } return out; };
// ---- B8-1 ... B8-4 (2026-10-15, benchmark programme area 8 - docs/system-review-2026-10-14/BENCH_AREA8_ai_visibility.md) ----
// Every headline figure in this area is a proportion of a small, deliberately noisy sample: the same question asked twice returns a
// different brand list (SparkToro measured the same list coming back under 1% of the time). The mention rate has carried its 95% range
// and a two-proportion z-test since v4.9 - the citation rate, the share of voice, the visibility score and the per-question win rate
// did not, and were printed as bare arrows beside it. One shape for all of them: a change is tested, or it says it was not tested.
// INVARIANTS rule 1 - measured, modelled or not available, and it says which.
const MIN_RATE_SAMPLES = 12;        // under this a rate is a straw poll: it is shown with its range and no verdict is drawn from it
const MIN_Q_SAMPLES = 4;            // a per-question win rate: 1 of 1 is not "named in 100% of answers"
/** a rate with the sample it was measured on: the figure, its 95% Wilson range, and whether there were enough answers to mean anything */
const rateOf = (k, n, o) => {
  const opt = o || {}; const min = opt.min == null ? MIN_RATE_SAMPLES : opt.min;
  const kk = Math.max(0, Number(k) || 0), nn = Math.max(0, Number(n) || 0);
  const unit = String(opt.unit || 'answer');
  return { rate: nn ? Math.round(1000 * kk / nn) / 10 : null, k: kk, n: nn, ci: wilson(kk, nn), min,
    basis: nn ? 'measured' : 'not_available', enough: nn >= min,
    why: !nn ? 'no ' + unit + ' came back, so there is no rate' : nn >= min ? ''
      : 'measured on ' + nn + ' ' + unit + (nn === 1 ? '' : 's') + ' only - a rate needs ' + min + ' before it says anything' };
};
/** the one test every proportion change goes through: significant, not significant, or not testable - each with the words for why */
const changeOf = (k1, n1, k2, n2, o) => {
  const opt = o || {}; const minPts = opt.min_points == null ? 5 : opt.min_points; const z0 = opt.z == null ? 1.96 : opt.z;
  const a = Math.max(0, Number(n1) || 0), b = Math.max(0, Number(n2) || 0);
  if (!a || !b) return { delta: null, significant: null, z: null, basis: 'not_available', samples: a, samples_before: b,
    why: 'nothing to compare: ' + (!a && !b ? 'neither reading has a sample' : !a ? 'this reading has no answers' : 'the earlier reading recorded no sample size') };
  const d = Math.round(1000 * (k1 / a - k2 / b)) / 10;
  const z = Math.round(100 * zTest(k1, a, k2, b)) / 100;
  const sig = Math.abs(z) >= z0 && Math.abs(d) >= minPts;
  return { delta: d, significant: sig, z, basis: 'measured', samples: a, samples_before: b, min_points: minPts,
    why: sig ? 'beyond sampling noise (z ' + z + ' over ' + a + ' answers now and ' + b + ' before)'
      : 'within sampling noise (z ' + z + '; a change counts at |z| ' + z0 + ' and ' + minPts + ' points - ' + a + ' answers now, ' + b + ' before)' };
};
/** The visibility score is a WEIGHTED MEAN of per-answer scores, not a proportion, so Wilson does not apply to it. Its uncertainty is
 *  the standard error of that weighted mean over Kish's effective sample size, reported as a 95% band on the same 0-100 scale. A change
 *  is only called one when it clears this run's own band - we do not store the earlier run's, and inventing one would be the defect. */
const scoreBand = (answers, volumeOf) => {
  const xs = [], ws = [];
  for (const a of (answers || [])) { const x = answerScore(a); if (x === null) continue; xs.push(x); ws.push(volWeight(volumeOf ? volumeOf(a) : 0)); }
  const n = xs.length; const W = ws.reduce((s, w) => s + w, 0);
  if (!n || !W) return { score: null, lo: null, hi: null, half: null, n: 0, n_eff: 0, basis: 'not_available', why: 'no answer could be scored' };
  const mean = xs.reduce((s, x, i) => s + x * ws[i], 0) / W;
  const W2 = ws.reduce((s, w) => s + w * w, 0);
  const n_eff = W2 ? (W * W) / W2 : n;                                     // Kish: how many equally weighted answers this sample is worth
  const varW = n > 1 ? (xs.reduce((s, x, i) => s + ws[i] * (x - mean) * (x - mean), 0) / W) * (n / (n - 1)) : 0;
  const se = n_eff > 0 ? Math.sqrt(varW / n_eff) : 0;
  const half = Math.round(1000 * 1.96 * se) / 10;                          // on the 0-100 scale the score is printed on
  const s100 = Math.round(1000 * mean) / 10;
  return { score: s100, half, lo: Math.max(0, Math.round(10 * (s100 - half)) / 10), hi: Math.min(100, Math.round(10 * (s100 + half)) / 10),
    n, n_eff: Math.round(10 * n_eff) / 10, basis: 'modelled',
    why: 'position and demand weighted over ' + n + ' scored answer' + (n === 1 ? '' : 's') + ' (worth ' + (Math.round(10 * n_eff) / 10) + ' equally weighted ones)' };
};
/** a change in the score, judged against the band above - never against a band we did not measure */
const scoreChange = (now, before, band) => {
  if (now == null || before == null) return { delta: null, significant: null, basis: 'not_available', why: 'there is no earlier score to compare' };
  const d = Math.round(10 * (now - before)) / 10;
  const half = band && band.half != null ? band.half : null;
  if (half == null) return { delta: d, significant: null, basis: 'modelled', why: 'how wide this run\'s score could be was not measured, so the change is not called one' };
  const sig = Math.abs(d) > half;
  return { delta: d, significant: sig, basis: 'modelled', half,
    why: sig ? 'larger than this run\'s own 95% band (+/-' + half + ' points)' : 'inside this run\'s own 95% band (+/-' + half + ' points), so it is not a change we can call' };
};
/** B8-2 / B8-3: two readings of a NOISY PANEL are the same measurement only when the same questions were asked of the same engines.
 *  B-L4 put this guard on the weekly tracker the same day and left the daily pulse pooling seven days of baseline with no check at
 *  all - so adding twelve questions, or switching an engine on, moved the pooled rate and fired a 99% "a real drop, not sampling
 *  noise". The engine set has to match exactly (a different engine is a different measurement); the panel may drift by a fifth, the
 *  same tolerance R19 set for a sample. Returns the days that may be pooled and, for each one left out, the reason in words. */
const PANEL_DRIFT = 0.2;            // the same tolerance R19 set for a sample that moved under a comparison
const sameBasis = (day, now) => {
  const a = [...new Set(day.engines || [])].sort(), b = [...new Set(now.engines || [])].sort();
  if (!a.length) return { ok: false, why: 'which engines answered that day was not recorded' };
  if (a.join('+') !== b.join('+')) return { ok: false, why: 'answered by ' + a.join(', ') + ', today by ' + (b.join(', ') || 'no engine') };
  const p = Math.max(0, Number(day.size) || 0), q = Math.max(0, Number(now.size) || 0);
  if (!p || !q) return { ok: false, why: 'how many answers that reading was measured on was not recorded' };
  const drift = Math.abs(p - q) / Math.max(p, q);
  if (drift > PANEL_DRIFT) return { ok: false, why: p + ' answers that day against ' + q + ' today — a different panel, not a different result' };
  return { ok: true, why: '' };
};
// ---- B8-8 / B8-9 / B8-10 (2026-10-17, wave 3, benchmark area 8 - docs/system-review-2026-10-14/BENCH_AREA8_ai_visibility.md) ----
// B8-9: one run raises several alerts off the SAME sample, each judged at 95% on its own - so a quiet week raises a false one far more
// often than 1 in 20. The tested alerts of one run are one family and are corrected together (Holm's step-down, which controls the
// family-wise error at alpha whatever the dependence between the tests). A test enters the family when its alert could fire on it -
// the change points the way the alert reads - and the threshold each one had to clear is kept and printed beside it.
const normCdf = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989422804014327 * Math.exp(-x * x / 2);   // Abramowitz-Stegun 26.2.17, error < 1e-7
  const q = d * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x >= 0 ? 1 - q : q; };
/** two-sided p of a z score; null when there was no test */
const pTwo = (z) => (z == null || !isFinite(Number(z))) ? null : Math.max(0, Math.min(1, 2 * (1 - normCdf(Math.abs(Number(z))))));
/** the |z| a two-sided test needs to reach p (bisection on pTwo) */
const zFor = (p) => { let lo = 0, hi = 12; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (pTwo(mid) > p) lo = mid; else hi = mid; } return Math.round(100 * hi) / 100; };
const fmtP = (p) => p == null ? '-' : p >= 0.001 ? String(Math.round(p * 10000) / 10000) : p.toExponential(1);
/** Holm's step-down over [{ id, z }]: sorted by p, the i-th (0-based) of m must clear alpha / (m - i), and the first that does not
 *  stops every one after it. Returns each test's p, the threshold it had to clear, whether it cleared it, and the words for both. */
const holm = (tests, alpha) => {
  const a = alpha == null ? 0.05 : alpha;
  const T = (tests || []).filter(t => t && t.z != null && isFinite(Number(t.z))).map(t => ({ id: t.id, label: t.label || t.id, z: Number(t.z), p: pTwo(t.z) }));
  const m = T.length; const order = T.slice().sort((x, y) => x.p - y.p);
  let open = true; const res = {};
  order.forEach((t, i) => { const thr = a / (m - i); const ok = open && t.p <= thr; if (!ok) open = false;
    res[t.id] = { id: t.id, label: t.label, z: t.z, p: Math.round(t.p * 1e6) / 1e6, rank: i + 1, threshold_p: Math.round(thr * 1e6) / 1e6, threshold_z: zFor(thr), reject: ok,
      why: (ok ? 'cleared' : 'did not clear') + ' the Holm-adjusted threshold (p ' + fmtP(t.p) + (ok ? ' ≤ ' : ' > ') + fmtP(thr) + ', step ' + (i + 1) + ' of ' + m + ' tested alerts this run)' }; });
  const strict = m ? a / m : null;
  const rejected = Object.values(res).filter(r => r.reject).length;
  return { method: 'holm', alpha: a, tests: m, threshold_p: strict == null ? null : Math.round(strict * 1e6) / 1e6, threshold_z: strict == null ? null : zFor(strict),
    rejected, results: order.map(t => res[t.id]), by: res,
    note: !m ? 'No alert this run rested on a statistical test, so no multiple-comparison correction was needed.'
      : 'Alerts that rest on a test are judged together, Holm-adjusted across the ' + m + ' tested alert' + (m === 1 ? '' : 's') + ' of this run at ' + Math.round(a * 100) + '% family-wise: the strongest needed p ≤ ' + fmtP(strict) + ' (|z| ≥ ' + zFor(strict) + ')' + (m > 1 ? ', each next one a little less' : '') + '; ' + rejected + ' cleared it.' };
};
/** the words an alert carries for the threshold it cleared */
const holmWords = (h, id) => { const r = h && h.by ? h.by[id] : null; return r ? 'p ' + fmtP(r.p) + ', under the Holm-adjusted threshold p ≤ ' + fmtP(r.threshold_p) + ' across the ' + h.tests + ' tested alert' + (h.tests === 1 ? '' : 's') + ' of this run' : ''; };
// ---- G6 (2026-10-18, AI_VISIBILITY_SPEC.md §10): the SEGMENT family — Benjamini-Hochberg, not Holm ----
// A 500-question panel is read per engine x topic cluster x buyer role x market x funnel stage: dozens to hundreds of rate changes a
// week. Holm controls the chance of even ONE false call across the family; over 200 tests its first step needs p <= 0.00025 (|z| >= 3.66),
// so a segment moving 15 points on 150 answers would never be called — the correction would make every real move invisible. For the
// segment table we control the FALSE DISCOVERY RATE instead (Benjamini-Hochberg, q = 0.10: of the segment moves called, about 1 in 10
// at most is noise), which is the accepted rule for screening many comparisons. The headline ALERTS keep Holm: they are few (<= ~10)
// and each one interrupts the owner, so for them even one false call is too many.
/** Benjamini-Hochberg over [{ id, z }]: sorted by p, the largest rank i (1-based) with p_(i) <= q * i / m and every test up to it is a
 *  discovery. Returns each test's p, its rank, the threshold of its rank, whether it is a discovery, and the words. */
const bh = (tests, q) => {
  const Q = q == null ? 0.1 : q;
  const T = (tests || []).filter(t => t && t.z != null && isFinite(Number(t.z))).map(t => ({ id: t.id, label: t.label || t.id, z: Number(t.z), p: pTwo(t.z) }));
  const m = T.length; const order = T.slice().sort((x, y) => x.p - y.p);
  let cut = 0; order.forEach((t, i) => { if (t.p <= Q * (i + 1) / m) cut = i + 1; });
  const by = {}; order.forEach((t, i) => { const thr = Q * (i + 1) / m; const ok = i < cut;
    by[t.id] = { id: t.id, label: t.label, z: t.z, p: Math.round(t.p * 1e6) / 1e6, rank: i + 1, threshold_p: Math.round(thr * 1e6) / 1e6, discovery: ok,
      why: (ok ? 'a real move' : 'within noise') + ' at a ' + Math.round(Q * 100) + '% false discovery rate (p ' + fmtP(t.p) + (ok ? ' within' : ', not within') + ' the Benjamini-Hochberg cut of ' + m + ' segment test' + (m === 1 ? '' : 's') + ')' }; });
  const rejected = Object.values(by).filter(r => r.discovery).length;
  return { method: 'benjamini-hochberg', q: Q, tests: m, rejected, by,
    note: !m ? 'No segment had enough answers on both sides to test a change.'
      : m + ' segment change' + (m === 1 ? ' was' : 's were') + ' tested together, at a ' + Math.round(Q * 100) + '% false discovery rate (Benjamini-Hochberg: of the moves called real, about 1 in ' + Math.round(1 / Q) + ' at most may be noise); '
        + rejected + ' cleared it. The headline alerts are judged separately, Holm-adjusted, because each one interrupts you.' };
};
// B8-8: a per-engine change is tested on that engine's own answers, and below this many on EITHER side it is not tested at all
const MIN_ENGINE_SAMPLES = MIN_RATE_SAMPLES;
const engineChange = (kNow, nNow, kBefore, nBefore, o) => {
  const a = Math.max(0, Number(nNow) || 0), b = Math.max(0, Number(nBefore) || 0); const floor = (o && o.min) || MIN_ENGINE_SAMPLES;
  if (a < floor || b < floor) return { tested: false, delta: null, z: null, samples: a, samples_before: b, k: kNow, k_before: kBefore, basis: a && b ? 'measured' : 'not_available',
    why: 'too few answers from this engine to tell (' + a + ' now, ' + b + ' before; a change needs ' + floor + ' on each side)' };
  const t = changeOf(kNow, a, kBefore, b, o); return { tested: true, ...t, k: kNow, k_before: kBefore };
};
// ---- 2026-11-05 (client report, devaicon.com): "this shows the server issue" ----
// Nearly every weekly run since 2026-10-02 has had about 1 request in 45 that the AI engine's side did not answer (Google AI Overview /
// AI Mode: "Internal SE Server Error." inside an HTTP 200), already re-sent once after a pause (2 of 3 answer on the retry) and left out
// of every rate. The alert printed that raw message, under "Alerts from the latest run", every week, so the client read it as our server
// failing. The failure is still disclosed (D19) but in plain words: which engine did not answer, that it was asked again, that the question
// is asked again next run, and what the rates count. A handful of transient misses (under 10%) is level `info`, a note and not an alert;
// a failure that is not a known upstream hiccup (a refused or malformed request) keeps level low and never claims to be the engine's side.
// lineage_lint.py rule E reads a node's WHOLE source (kits included, comments stripped) for its refusal vocabulary, so this kit's code
// must never hold those words ("could not be read", the bare word for a gate's unread answer): in the first build it did, and Apply
// Analysis, which only inlines this kit, dropped off the refusal ratchet as if it refused unread evidence itself. Hence "is missing" and
// the `unavailab` prefix below.
const FAIL = (() => {
  const TRANSIENT = /internal (se )?(server )?error|server error|no response|no answer|time.?out|timed out|try again|temporar|overload|unavailab|\b50[0234]\b|econnreset|socket hang up|eai_again/i;
  const transient = (raw) => TRANSIENT.test(String(raw == null ? '' : raw));
  const why = (raw) => /time.?out|timed out/i.test(String(raw || '')) ? 'took too long to answer' : transient(raw) ? 'did not answer' : 'could not be asked';
  const and = (xs) => xs.length <= 1 ? (xs[0] || '') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
  /** o: { errors, requests, retried, list: [{ engine, raw|message }], counted: what the rates count } -> { level, text, transient } | null */
  const note = (o) => {
    const n = Number(o && o.errors) || 0, N = Number(o && o.requests) || 0; if (!n) return null;
    const list = o.list || []; const raws = list.map(e => e.raw != null ? e.raw : e.message);
    const allT = raws.length > 0 && raws.every(transient);
    const engs = [...new Set(list.map(e => e.engine).filter(Boolean))];
    const who = engs.length > 3 ? engs.slice(0, 3).join(', ') + ' and others' : (and(engs) || 'The AI engine');
    const rate = N ? 100 * n / N : 100;
    const level = rate > 50 ? 'high' : rate >= 10 ? 'medium' : allT ? 'info' : 'low';
    const again = o.retried ? ', even when asked again a little later' : '';
    const what = allT ? who + ' did not answer' + again + '. This happens now and then on the AI engines\' side' + (rate < 10 ? ', not on your website' : '')
      : who + ' could not be asked' + (o.retried ? ', also on a second try' : '');
    // R84 kept: what came back this run and what the rates count (pulse answers included) are two numbers, never one phrase
    const counted = ' ' + (N - n) + ' of ' + N + ' came back' + (o.counted ? '; the rates count only real answers: ' + String(o.counted).replace(/\.+$/, '') : '') + '.'
      + (rate >= 10 ? ' With fewer answers than usual, their ranges are wider.' : '');
    return { level, transient: allT,
      text: n + ' of ' + N + ' AI answer' + (N === 1 ? '' : 's') + (n === 1 ? ' is' : ' are') + ' missing this time: ' + what + '. ' + (n === 1 ? 'That question is' : 'Those questions are') + ' asked again on the next run.' + counted };
  };
  return { transient, why, note };
})();

// ---- AI entities (F1a, 2026-10-23; docs/ai-visibility-2026-10-23/ENGINE_AUDIT.md E3 E4 E5 E8 E10 E16, PROD_STATE.md section 5) ----
// WHO an AI answer names, as ONE entity per business, and in which ROLE. Inlined by build_monitors.py (the AI_ENTITIES placeholder) into
// Parse AI Answers (weekly and pulse), Apply Analysis, Analyst Jobs, AI Cache Rows, Prompt Rows, AI Plan and Pulse Plan.
//  * one entity per business: its id is the registrable domain of its main site. Subdomains fold in (europe.thomsonreuters.com), so do the
//    country / brand variants of one label (cleartax.com + cleartax.in, edicom.com + edicomgroup.com), the names AI uses for it (learned
//    aliases, every spelling of one name), and a former name or an owner written in the answer ("Thomson Reuters (formerly Pagero)").
//    PROD_STATE.md found one business counted 2-3 times, which put the client 4th where it was 2nd.
//  * a role per entity in THAT answer: self (the client), competitor (configured by the owner, or offered by the answer as an option),
//    platform (named as what something integrates with, is built on, or partners with - or a platform the client itself works with),
//    source (cited, or a publisher / directory / review site / government body / association / research firm) or other. Only self and
//    competitor count in the share of voice and in the client's position (E3: a cited directory was a "rival").
//  * short names are matched, not dropped (E4: SAP, Zoho, Xero, Sage): word-bounded, and case-sensitive under 5 letters (an acronym in
//    capitals, a name with its capital) so "asap", "Sapient" and "sage advice" never match.
//  * a domain label that is a common or category word is not a brand name (E5: payroll.ae -> "payroll"); the business name and the
//    owner's brand names are. A word inside a cited domain is never located with indexOf (E8: "small business" is not business.com), and a
//    framework (ASP.NET) is not a business.
// No URL constructor (the n8n Code sandbox has none): hosts are parsed with regexes.
// CR17-F (2026-11-17, client report C5, section 196): the one role classifier (CMP.role) comes with this kit; the build inlines it once per node.
// ---- KW-COMP (2026-10-21, K6 / A-24 / RV-6): who is a COMPETITOR, one answer for research, the ladder and the full report ----
// Research took its competitors from ONE results page and its #2 was a job board (naukrigulf.com): 545 of 1,168 pool keywords came from
// job and directory sites. On 2026-10-21 the set held help.ardoq.com and job boards again. The leaders (Semrush, Ahrefs) pick organic
// competitors by keyword OVERLAP. A competitor here is a business that ranks for several of the client's in-topic keywords and sells
// something comparable; never a job board, directory, marketplace, review site, news or media site, government or free-zone authority,
// search engine, social network, Q&A site, the help / docs / community pages of another product, a course provider, an encyclopedia, a
// global platform, a "top 10 companies" list, or the client itself.
//  * CMP.kindOf(domain, url, title, snippet) -> { kind, label, by: 'host' | 'result' }: 'business' when nothing rules it out.
//    A HOST kind (naukrigulf.com, help.ardoq.com, difc.ae) rules the whole domain out; a RESULT kind (a jobs page, a list article, a
//    course page on an ordinary business domain) only means that one result is no evidence of competing.
//  * CMP.select({ serps: [{ keyword, items }], declared, own_domain, n, boost }) -> { picked, excluded, too_few, serps_read, note }
//    Scores each business by how many of the results pages the run already bought it appears in, weighted by position. With three or more
//    pages read a business must appear on at least two ("several of your keywords"). The competitors the owner declared stay first.
//    Nothing here buys anything.
const CMP = (() => {
  const S = (v) => String(v == null ? '' : v);
  // KIT-LINEAR (2026-11-18, CodeQL on PR #71): s cut at the first of `chars` with no line break after it, which is exactly
  // s.replace(/[chars].*$/, '') in one pass (that pattern backtracks over every "#" of "####...\n": quadratic on a crafted address)
  const cutTail = (s, chars) => { let i = s.length; while (i > 0 && !'\n\r\u2028\u2029'.includes(s[i - 1])) i--;
    for (; i < s.length; i++) if (chars.includes(s[i])) return s.slice(0, i); return s; };
  const host = (h) => cutTail(S(h).toLowerCase().trim().replace(/^[a-z]+:\/\//, '').replace(/^www\d?\./, ''), '/?#:').replace(/\.$/, '');
  const reg = (h) => { const x = host(h); const p = x.split('.').filter(Boolean); if (p.length <= 2) return x;
    const sl = p.slice(-2).join('.'); return /^(co|com|org|net|gov|ac|edu|ltd|plc|sch|nic|mil|gob|gouv)\.[a-z]{2}$/.test(sl) ? p.slice(-3).join('.') : sl; };
  const LABEL = { you: 'your own site', job: 'job board', directory: 'business directory', marketplace: 'marketplace or freelance platform',
    review: 'review or comparison site', media: 'news or media site', gov: 'government or free-zone authority', search: 'search engine',
    social: 'social network', qa: 'Q&A site or forum', help: 'help, docs or community pages of another product', education: 'course or education provider',
    reference: 'encyclopedia or reference site', platform: 'global software platform', list: 'list of companies, not a seller', business: 'business', unknown: 'unreadable address' };
  // the name, then only a public suffix (indeed.com, uk.indeed.com, indeed.ae, x.co.uk): a business's own subdomain "connect.acme.com" is not "connect"
  // KIT-LINEAR: a host list is read label by label, never built into a pattern: test(h) is true when the host ends in one of `names` as
  // whole labels, then one public ending (SUF_ONE or two letters) and an optional two-letter country. The same answer as the pattern
  // /(^|\.)(names)\.(?:com|net|org|co|io|ai|info|biz|me|tv|ly|app|fyi|news|[a-z]{2})(?:\.[a-z]{2})?$/ it replaces (CR17 CodeQL test).
  const SUF_ONE = new Set(['com', 'net', 'org', 'co', 'io', 'ai', 'info', 'biz', 'me', 'tv', 'ly', 'app', 'fyi', 'news']);
  const cc2 = (l) => /^[a-z]{2}$/.test(l);
  const alt = (names) => { const set = new Set(names); const most = Math.max(1, ...names.map(n => n.split('.').length));
    return { names, test: (h) => { const p = String(h).split('.');
      for (const k of [1, 2]) {   // the ending: one label, or one label plus a two-letter country
        const e = p.length - k; if (e < 1 || !(SUF_ONE.has(p[e]) || cc2(p[e])) || (k === 2 && !cc2(p[e + 1]))) continue;
        for (let j = 1; j <= most && j <= e; j++) if (set.has(p.slice(e - j, e).join('.'))) return true;
      }
      return false; } }; };
  // host lists: the name before the public suffix, any country ending (indeed.com, indeed.ae)
  const HOSTS = [
    ['search', alt(['google', 'bing', 'yahoo', 'duckduckgo', 'baidu', 'yandex', 'ask', 'ecosia', 'naver', 'brave'])],
    ['social', alt(['linkedin', 'facebook', 'instagram', 'twitter', 'x', 'tiktok', 'youtube', 'youtu', 'pinterest', 'threads', 'snapchat', 'vimeo', 'telegram', 't', 'whatsapp', 'slideshare', 'scribd'])],
    ['qa', alt(['reddit', 'quora', 'stackoverflow', 'stackexchange', 'superuser', 'serverfault', 'answers', 'discord', 'spiceworks'])],
    ['job', alt(['naukrigulf', 'naukri', 'indeed', 'glassdoor', 'bayt', 'monster', 'monstergulf', 'foundit', 'gulftalent', 'ziprecruiter', 'jooble', 'careerjet',
      'simplyhired', 'wellfound', 'laimoon', 'drjobpro', 'jobsdb', 'jobstreet', 'seek', 'reed', 'totaljobs', 'careerbuilder', 'rozee', 'dubaicareers', 'gulfjobs', 'naukrigulf', 'akhtaboot', 'tanqeeb', 'wuzzuf', 'payscale', 'salary', 'levels'])],
    ['review', alt(['g2', 'capterra', 'getapp', 'softwareadvice', 'trustradius', 'trustpilot', 'peerspot', 'softwaresuggest', 'gartner', 'sitejabber', 'saashub',
      'alternativeto', 'producthunt', 'selecthub', 'financesonline', 'comparably', 'reviews', 'softwareworld', 'crozdesk', 'technologyadvice'])],
    ['directory', alt(['clutch', 'themanifest', 'goodfirms', 'sortlist', 'designrush', 'techbehemoths', '2gis', 'yellowpages', 'yelp', 'crunchbase', 'dnb', 'zoominfo',
      'kompass', 'hidubai', 'uaeyp', 'serchen', 'topdevelopers', 'itfirms', 'appfutura', 'f6s', 'owler', 'cbinsights', 'tracxn', 'pitchbook', 'dubaidirectory',
      'uaecompanies', 'yello', 'cybo', 'tradeindia', 'europages', 'expertmarket', 'agencyspotter', 'upcity', 'bark', 'thumbtack', 'emiratesyellowpages'])],
    ['marketplace', alt(['upwork', 'fiverr', 'freelancer', 'toptal', 'peopleperhour', 'guru', 'amazon', 'noon', 'daraz', 'ebay', 'alibaba', 'aliexpress', 'dubizzle',
      'bayut', 'propertyfinder', 'appsource.microsoft', 'apps.shopify', 'marketplace.microsoft', 'aws.amazon', 'apps.odoo', 'play.google', 'apps.apple'])],
    ['media', alt(['khaleejtimes', 'gulfnews', 'thenationalnews', 'thenational', 'arabianbusiness', 'zawya', 'gulfbusiness', 'emirates247', 'wam', 'bloomberg', 'reuters',
      'forbes', 'forbesmiddleeast', 'cnbc', 'bbc', 'cnn', 'nytimes', 'theguardian', 'businessinsider', 'techcrunch', 'wired', 'zdnet', 'computerweekly', 'itp', 'economymiddleeast',
      'wamda', 'medium', 'substack', 'entrepreneur', 'inc', 'fastcompany', 'venturebeat', 'techradar', 'theverge', 'engadget', 'mashable', 'hbr', 'techtarget', 'cio',
      'computerworld', 'infoworld', 'analyticsinsight', 'towardsdatascience', 'kdnuggets', 'marktechpost', 'abcmoney', 'ft', 'wsj', 'economist', 'aljazeera', 'alarabiya',
      'skynewsarabia', 'albayan', 'alkhaleej', 'emaratalyoum', 'gitex', 'menabytes', 'magnitt', 'smeadvisor', 'cxotoday', 'datacenterdynamics', 'itnewsafrica', 'tahawultech'])],
    ['reference', alt(['wikipedia', 'wikihow', 'wikidata', 'britannica', 'investopedia', 'merriam-webster', 'dictionary', 'thefreedictionary', 'wiktionary', 'statista'])],
    ['education', alt(['coursera', 'udemy', 'edx', 'simplilearn', 'greatlearning', 'mygreatlearning', 'upgrad', 'udacity', 'datacamp', 'skillshare', 'pluralsight',
      'euro-training', 'usaii', 'iabac', 'knowledgehut', 'edureka', 'intellipaat', 'futurelearn', 'khanacademy', 'britishcouncil', 'emeritus', 'classcentral', 'w3schools'])],
    // free zones and authorities of the UAE (a business sets up THROUGH them; they compete with no one), plus the region's tax portals
    ['gov', alt(['difc', 'dmcc', 'dafz', 'jafza', 'rakez', 'ifza', 'meydanfz', 'shams', 'adgm', 'dso', 'dwtc', 'kezad', 'saif-zone', 'srtip', 'hfz', 'dic', 'dubaiinternetcity',
      'dubaicommercity', 'fujairahfreezone', 'ajmanfreezone', 'uaqftz', 'adafz', 'twofour54', 'dubaichamber', 'abudhabichamber', 'sharjahchamber', 'ded', 'dubaided', 'tamm',
      'u', 'zatca', 'mof', 'mohre', 'dubai', 'abudhabi', 'investindubai', 'gdrfad', 'moec', 'tdra',
      // KWL-RES D10: government foundations and initiatives (dubaifuture.ae was a ladder's #1 "competitor"); the title rule below finds the rest
      'dubaifuture', 'digitaldubai', 'smartdubai', 'dub', 'dubaiai', 'museumofthefuture', 'mbrf', 'mbrsg', 'adio', 'dubaiaicampus', 'aiseer'])],
    ['platform', alt(['microsoft', 'dynamics', 'office', 'apple', 'oracle', 'sap', 'salesforce', 'hubspot', 'ibm', 'aws', 'azure', 'github', 'gitlab', 'atlassian', 'zoho',
      'shopify', 'wix', 'wordpress', 'squarespace', 'adobe', 'openai', 'nvidia', 'meta', 'notion', 'odoo', 'intuit', 'quickbooks', 'xero', 'netsuite', 'workday', 'servicenow', 'cloudflare'])],
  ];
  const HELP_SUB = /^(help|support|docs|doc|documentation|kb|knowledge|knowledgebase|community|communities|techcommunity|academy|developer|developers|dev|learn|forum|forums|answers|faq|status|wiki|careers|jobs|training|university|partners?)\./;
  const kindOfHost = (domainOrUrl, own) => {
    const h = host(domainOrUrl); if (!h || !/\./.test(h)) return 'unknown';
    const o = host(own); if (o && (h === o || h.endsWith('.' + o) || reg(h) === reg(o))) return 'you';
    if (/(^|\.)(gov|mil|int|gob|gouv|govt|government)(\.[a-z]{2})?$/.test(h) || /\.(gov|mil)\.[a-z]{2}$/.test(h)) return 'gov';
    if (/(^|\.)(edu|ac)\.[a-z]{2}$/.test(h) || /\.edu$/.test(h)) return 'education';
    for (const [k, re] of HOSTS) if (re.test(h)) return k;
    if (HELP_SUB.test(h) && h.split('.').length >= 3) return 'help';
    const lab = reg(h).split('.')[0];
    if (/(jobs|careers|recruit|vacanc|hiring)/.test(lab)) return 'job';
    if (/(freezone|free-zone|freezon)/.test(lab) || /^[a-z]{2,10}fz$/.test(lab)) return 'gov';
    if (/(news|times|magazine|herald|tribune|gazette|journal|chronicle|insider|digest|money)$/.test(lab) || /^(the)?news/.test(lab)) return 'media';
    if (/(directory|yellowpages|listings?)$/.test(lab) || /^(top|best)(firms|companies|agencies|developers|vendors)/.test(lab)) return 'directory';
    if (/(university|college|institute|academy|school)$/.test(lab) || /^(university|college)/.test(lab)) return 'education';
    return 'business';
  };
  // what ONE result is, on an ordinary business domain: a jobs page, a list of companies, a course page (the domain may still compete elsewhere)
  const JOB_T = /\b(jobs?|vacanc(?:y|ies)|careers?|hiring|recruit\w*|salar(?:y|ies)|job openings?)\b/i;
  const JOB_AR = /(وظائف|وظيفة|رواتب|توظيف)/;
  const LIST_T = /\b(?:top|best|leading)\s+(?:\d+\s+)?[\w\s&.,-]{0,50}?\b(?:companies|firms|agencies|providers|consultants|consultancies|partners|vendors|developers|integrators|implementers|tools)\b|\b\d+\s+(?:best|top|leading)\b|\blist of\b|\btop\s*\d+\b/i;
  // the address of a list article: /rankings/..., /top-10-ai-consulting-companies, /blog/ai-companies-in-dubai (r04: consultancy-me.com, leewayhertz.com)
  const LIST_P = /\/(?:rankings?\/|[^\/?#]*\b(?:top|best)-(?:\d+-)?[^\/?#]*(?:companies|firms|agencies|providers|consultants|consultancies|vendors|partners|developers|tools)\b|[^\/?#]*\b(?:companies|firms|agencies)-in-)/;   // not "consultants-in-dubai": that is a vendor's own service page (hlbhamt.com)
  const LIST_AR = /(أفضل\s*(?:\d+\s*)?شركات|قائمة)/;   // KIT-LINEAR: \s*\d*\s* (two space runs side by side) backtracked on long space runs
  const COURSE_T = /\b(course|courses|certification (?:course|program(?:me)?|exam|training)|certificate program(?:me)?|bootcamp|diploma|program fee|enrol(?:l|ment)?|syllabus|curriculum|online training)\b/i;
  const COURSE_AR = /(دورة|دورات|شهادة معتمدة)/;
  const kindOfResult = (url, title, snippet) => {
    const t = S(title); const u = S(url).toLowerCase(); const p = u.replace(/^[a-z]+:\/\/[^\/]+/, '');
    if (JOB_T.test(t) || JOB_AR.test(t) || /\/(jobs?|careers?|vacanc\w*)(\/|$|-|\?)/.test(p)) return 'job';
    if (LIST_T.test(t) || LIST_AR.test(t) || LIST_P.test(p)) return 'list';
    if (COURSE_T.test(t) || COURSE_AR.test(t) || /\/(courses?|certifications?|training-courses?)(\/|$|-)/.test(p)) return 'education';
    return 'business';
  };
  // KWL-RES D10 (2026-10-21 live keyword test, exec 125): dubaifuture.ae (Dubai Future Foundation) was the ladder's top competitor: no host list
  // can name every authority, foundation, council or chamber, but their own results say what they are. A NAMED body ("Dubai Future Foundation",
  // "Roads and Transport Authority", "UAE Cyber Security Council", "Dubai Chamber") in the title, or a snippet that calls the site a government
  // entity / initiative, rules the whole domain out (a business result that merely mentions government work is not one: the name must end in
  // the word, or the snippet must say the site is the government's).
  // the name must be a whole segment of the title (the site name before or after "|", " - ", ":"), so a case study titled "How we helped
  // the Roads and Transport Authority" on a business's site is not read as the authority's own page
  const GOV_NAME_SEG = /^(?:the\s+)?(?:[A-Z][\w'&.-]*\s+(?:(?:of|and|for|the|de)\s+)?){1,6}(?:Foundation|Authority|Council|Chamber(?: of Commerce(?: and Industry)?)?|Municipality)(?:\s*\([A-Z]{2,6}\))?$|^(?:the\s+)?(?:Ministry|Government) of\s+[A-Z][\w\s&'-]{1,60}$/;
  // KIT-LINEAR: the parts of a title around "|" (any spaces) and a spaced " - ", " \u2013 ", " \u2014 ", " : ", exactly what
  // split(/\s+[|\u2013\u2014:-]\s+|\s*\|\s*/) gives, in one pass (that pattern re-read every space of a long run from each space)
  const isWs = (c) => /\s/.test(c);
  const titleParts = (t) => { const out = []; const n = t.length; let seg = '', i = 0;
    const skipWs = (k) => { while (k < n && isWs(t[k])) k++; return k; };
    while (i < n) {
      if (t[i] === '|') { out.push(seg); seg = ''; i = skipWs(i + 1); continue; }
      if (isWs(t[i])) { const j = skipWs(i);
        if (j < n && (t[j] === '|' || ('\u2013\u2014:-'.includes(t[j]) && j + 1 < n && isWs(t[j + 1])))) { out.push(seg); seg = ''; i = skipWs(j + 1); continue; }
        seg += t.slice(i, j); i = j; continue; }
      seg += t[i]; i++;
    }
    out.push(seg); return out; };
  const GOV_NAME_T = { test: (t) => titleParts(S(t)).map(x => x.trim()).filter(Boolean).some(x => GOV_NAME_SEG.test(x)) };
  const GOV_SNIP = /\b(?:(?:a|an|the)\s+(?:federal|government|governmental|public)\s+(?:entity|initiative|agency|body|authority|department|foundation|organi[sz]ation|program(?:me)?|platform)|government[- ](?:owned|backed|led|initiative|entity)|established by (?:the )?(?:government|(?:an? |royal |emiri )?decree|law)|chamber of commerce|ministry of)\b/i;
  const govSignal = (title, snippet) => GOV_NAME_T.test(S(title)) || GOV_SNIP.test(S(title) + ' ' + S(snippet));
  const kindOf = (domain, url, title, snippet, own) => {
    const hk = kindOfHost(domain || url, own);
    if (hk !== 'business') return { kind: hk, label: LABEL[hk] || hk, by: 'host' };
    if (govSignal(title, snippet)) return { kind: 'gov', label: LABEL.gov, by: 'host' };
    const rk = kindOfResult(url, title, snippet);
    return { kind: rk, label: LABEL[rk] || rk, by: rk === 'business' ? '' : 'result' };
  };
  const weight = (p) => { const n = Number(p) || 99; return n <= 10 ? +(1 - (n - 1) * 0.07).toFixed(2) : n <= 20 ? 0.25 : n <= 30 ? 0.1 : 0; };
  const listOf = (v) => (Array.isArray(v) ? v : S(v).split(/[,;\n]+/)).map(host).filter(Boolean);
  const select = (o) => {
    o = o || {}; const own = host(o.own_domain); const n = Math.max(1, Number(o.n) || 3);
    const serps = (Array.isArray(o.serps) ? o.serps : []).filter(s => s && Array.isArray(s.items) && s.items.some(x => x && (!x.type || x.type === 'organic')));
    const read = serps.length;
    const cand = new Map(); const excl = new Map();
    // KWL-RES D10: a domain one of whose results names it a government body is a government body on every results page
    const govRegs = new Set(); for (const s of serps) for (const it of s.items) { if (!it || (it.type && it.type !== 'organic')) continue; const h = host(it.domain || it.url);
      if (h && kindOfHost(h, own) === 'business' && govSignal(it.title, it.description || it.snippet)) govRegs.add(reg(h)); }
    serps.forEach((s, si) => {
      const kw = S(s.keyword).trim();
      const seenHere = new Set();
      for (const it of s.items) {
        if (!it || (it.type && it.type !== 'organic')) continue;
        const h = host(it.domain || it.url); if (!h) continue;
        const pos = Number(it.rank_group || it.rank_absolute || it.rank || it.position) || 99;
        const k0 = kindOf(h, it.url, it.title, it.description || it.snippet, own);
        const k = (k0.kind === 'business' || k0.by === 'result') && govRegs.has(reg(h)) ? { kind: 'gov', label: LABEL.gov, by: 'host' } : k0;
        const d = k.by === 'host' ? (k.kind === 'gov' && govRegs.has(reg(h)) ? reg(h) : h) : reg(h);
        if (k.kind === 'you') continue;
        if (k.kind !== 'business') {
          const e = excl.get(d) || { domain: d, kind: k.kind, label: k.label, by: k.by, seen_in: 0, best_position: 99, example: '', kinds: {} };
          e.best_position = Math.min(e.best_position, pos);
          e.kinds[k.kind] = (e.kinds[k.kind] || 0) + 1;
          if (!seenHere.has('x:' + d)) { e.seen_in++; seenHere.add('x:' + d); }
          if (!e.example) e.example = S(it.title).replace(/\s+/g, ' ').trim().slice(0, 90) + (kw ? ' (for "' + kw + '")' : '');
          excl.set(d, e); continue;
        }
        if (seenHere.has(d)) continue; seenHere.add(d);
        const c = cand.get(d) || { domain: d, serps: 0, score: 0, best_position: 99, keywords: [] };
        const b = typeof o.boost === 'function' ? (Number(o.boost(it, d)) || 1) : 1;
        c.serps++; c.score = +(c.score + weight(pos) * b).toFixed(3); c.best_position = Math.min(c.best_position, pos);
        if (kw && c.keywords.length < 6) c.keywords.push(kw + ' #' + pos);
        cand.set(d, c);
      }
    });
    // a domain with result-level exclusions AND a counting appearance is a business: its list / jobs page is not held against it
    for (const d of cand.keys()) { const e = excl.get(d); if (e && e.by === 'result') excl.delete(d); }
    for (const e of excl.values()) if (e.by === 'result') { const top = Object.entries(e.kinds).sort((a, b) => b[1] - a[1])[0]; e.kind = top[0]; e.label = LABEL[e.kind] || e.kind; }
    const minSerps = read >= 3 ? 2 : 1;
    const ev = (c) => read <= 1 ? 'ranks #' + c.best_position + (c.keywords[0] ? ' for "' + c.keywords[0].replace(/ #\d+$/, '') + '"' : '') + ' (the only results page read)'
      : 'ranks for ' + c.serps + ' of your ' + read + ' keywords (best #' + c.best_position + ')';
    const ranked = [...cand.values()].sort((a, b) => b.score - a.score || b.serps - a.serps || a.best_position - b.best_position || a.domain.localeCompare(b.domain));
    const too_few = ranked.filter(c => c.serps < minSerps).map(c => ({ domain: c.domain, serps: c.serps, why: 'seen on only ' + c.serps + ' of your ' + read + ' results pages' }));
    const fromSerps = ranked.filter(c => c.serps >= minSerps);
    // the owner's own list first: kept unless the address itself is a job board, a directory, an authority… (said, not silently dropped)
    const declared = []; const declaredRefused = [];
    for (const d0 of [...new Set(listOf(o.declared))]) {
      const hk = kindOfHost(d0, own); if (hk === 'you') continue;
      const d = hk === 'business' || hk === 'unknown' ? reg(d0) : d0;
      if (hk !== 'business' && hk !== 'unknown') { declaredRefused.push({ domain: d, kind: hk, label: LABEL[hk], by: 'host', seen_in: 0, example: 'you named it as a competitor, but it is a ' + LABEL[hk] }); continue; }
      if (declared.some(x => x.domain === d)) continue;
      const c = cand.get(d);
      declared.push({ domain: d, source: 'declared', serps: c ? c.serps : 0, of: read, score: c ? c.score : 0, best_position: c ? c.best_position : null,
        keywords: c ? c.keywords : [], evidence: 'declared by you as a competitor' + (c ? '; ' + ev(c) : read ? '; not seen on the ' + read + ' results page(s) read' : '') });
    }
    const picked = [...declared, ...fromSerps.filter(c => !declared.some(x => x.domain === c.domain))
      .map(c => ({ domain: c.domain, source: 'results', serps: c.serps, of: read, score: c.score, best_position: c.best_position, keywords: c.keywords, evidence: ev(c) }))].slice(0, Math.max(n, declared.length));
    const excluded = [...declaredRefused, ...[...excl.values()].sort((a, b) => b.seen_in - a.seen_in || a.best_position - b.best_position || a.domain.localeCompare(b.domain))]
      .map(({ kinds, ...e }) => e);
    const exText = excluded.slice(0, 6).map(e => e.domain + ' (' + e.label + ')').join(', ');
    const note = !read
      ? (declared.length ? 'No results page was read on this run, so only the competitor(s) you declared are used: ' + declared.map(d => d.domain).join(', ') + '.'
        : 'No results page was read on this run and you declared no competitor, so no competitor was used.')
      : (declared.length ? declared.length + ' competitor(s) you declared, then ' : '')
        + (read === 1 ? (picked.length > declared.length ? 'the businesses on Google\'s results page for "' + S(serps[0].keyword) + '"' : 'no other business on Google\'s results page for "' + S(serps[0].keyword) + '"')
          + ' (one results page only, so this is a thin read)'
          : picked.length > declared.length ? 'the businesses that rank for the most of your ' + read + ' keywords on the results pages this run read' : 'no other business ranked often enough on the ' + read + ' results pages read')
        + (minSerps > 1 ? '; a business must rank for at least ' + minSerps + ' of them' : '')
        + (exText ? '. Passed over: ' + exText : '') + '.';
    return { picked, excluded: excluded.slice(0, 20), too_few: too_few.slice(0, 10), serps_read: read, min_serps: minSerps, note };
  };
  // ---- CR17-F (2026-11-17, client report C5, build section 196): ONE role per site, for every screen and every engine path ----
  // devaicon.com saw LinkedIn, Clutch and edX called "a competing site of yours" (the Link Builder), and SAP, Salesforce and Oracle as the
  // businesses AI recommends instead of it (AI visibility), while the keyword research labelled the same hosts a platform, a directory and an
  // education site. Five kits held five host lists (_ki.js, _rivals.js, _ai_entities.js, _link_kit.js and this one) and the consumers that put
  // the word "competitor" on screen used the weakest. CMP.role is the one answer; every list below is the union of theirs (the harness holds
  // each kit's list to it, scenarios_cr17_f.js CR17F1).
  //  * CMP.role(host, ctx) -> { role, class, by, reason, words }
  //    role: competitor (sells a comparable service, or chosen by the client), listing (directories, review sites, marketplaces: a place to be
  //    listed, never a rival), also_ranks (platforms, social networks, publishers, education portals, Q&A, code hosts: they rank, they compete
  //    for no customer), authority (government, regulators, standards bodies), software (a maker of software the buyer may consider, named by
  //    AI or ranking: SAP, Salesforce, Zapier), your_platform (the maker of the platform the client builds on, named by its own services:
  //    Microsoft for a Dynamics partner, openedx.org for an Open edX shop), not_competitor (the client said so), you, unknown.
  //    ctx: { own_domain, services, topics, principals, chosen, declared, not_competitors, overrides: { host: 'chosen' | 'not_competitor' },
  //           ki: { host: KI class }, url }. The client's word wins (chosen, then not_competitor), then the platform the client builds on,
  //    then the host lists, then the KI class read from evidence, then the host's own name; a host nothing rules out is a business: competitor.
  //  * CMP.partnerDirectory(url) - a principal's partner / marketplace directory (openedx.org/partners, microsoftpartners.microsoft.com,
  //    appsource.microsoft.com): a place to be listed, whoever's site it is on.
  //  * CMP.listPage(title, url) - a page that lists companies ("AI / Automation Agencies in Pakistan", "/agencies/..."), beyond "best" / "top".
  //  * CMP.oneList({ declared, ki_rows, not_competitors, own_domain, max }) - THE competitor list of a site: what the client declared in Site
  //    settings, plus what it chose on the Competitors page, minus what it marked not a competitor (or dismissed there). Monitors and the app
  //    read this one list.
  //  * CMP.LEFT_OUT - the reason codes (and plain words) of a prospect the competitor gate leaves out; the Link Builder stores the code.
  const RX = alt;   // the role lists use the one host-list reader above (KIT-LINEAR)
  const ROLE_LISTS = {
    // makers of software a buyer may consider (KI PLATFORM_HOSTS / PRINCIPALS, AIE PLATFORMS, CMP platform): never a competitor of a services firm
    software: RX(['microsoft', 'dynamics', 'office', 'azure', 'sap', 'oracle', 'netsuite', 'salesforce', 'hubspot', 'zoho', 'odoo', 'infor', 'epicor', 'ifs', 'unit4', 'sage', 'acumatica',
      'syspro', 'xero', 'quickbooks', 'intuit', 'freshbooks', 'tally', 'tallysolutions', 'workday', 'servicenow', 'shopify', 'magento', 'adobe', 'atlassian', 'notion', 'slack', 'zapier', 'make',
      'monday', 'asana', 'trello', 'clickup', 'airtable', 'freshworks', 'freshdesk', 'zendesk', 'pipedrive', 'intercom', 'mailchimp', 'dropbox', 'box', 'docusign', 'stripe', 'paypal',
      'twilio', 'okta', 'bitrix24', 'insightly', 'keap', 'sugarcrm', 'vtiger', 'creatio', 'openai', 'anthropic', 'nvidia', 'ibm', 'aws', 'apple', 'meta', 'canva', 'figma', 'uipath',
      'automationanywhere', 'blueprism', 'n8n', 'moodle', 'openedx', 'axim', 'totara', 'docebo', 'talentlms', 'cornerstoneondemand', 'wave', 'cloudflare', 'mulesoft', 'tableau', 'qlik',
      'snowflake', 'databricks', 'elastic', 'mongodb', 'redhat', 'vmware', 'cisco', 'google']),
    // places to be listed (CMP directory / review / marketplace, KI DIRECTORY_HOSTS, AIE DIRECTORY, RV NOT_RIVAL directories)
    listing: RX(['clutch', 'themanifest', 'goodfirms', 'sortlist', 'designrush', 'techbehemoths', 'topdevelopers', 'itfirms', 'appfutura', 'f6s', 'g2', 'capterra', 'getapp', 'softwareadvice',
      'trustradius', 'trustpilot', 'peerspot', 'softwaresuggest', 'gartner', 'saashub', 'alternativeto', 'producthunt', 'selecthub', 'financesonline', 'softwareworld', 'crozdesk',
      'technologyadvice', 'appvizer', 'softwarefinder', 'softwareconnect', 'top10erp', 'erpfocus', 'upcity', 'agencyspotter', 'expertise', 'yelp', 'yell', 'yellowpages', '2gis', 'crunchbase',
      'zoominfo', 'dnb', 'kompass', 'hidubai', 'uaeyp', 'serchen', 'bark', 'thumbtack', 'rightfirms', 'techreviewer', 'vendorland', 'builtin', 'zoftwarehub', 'sitejabber', 'comparably',
      'reviews', 'owler', 'cbinsights', 'tracxn', 'pitchbook', 'dubaidirectory', 'uaecompanies', 'yello', 'cybo', 'tradeindia', 'europages', 'expertmarket', 'emiratesyellowpages',
      'selectedfirms', 'featuredcustomers', 'justdial', 'sulekha', 'businesslist', 'ensun', 'wadline', 'softwarereviews', 'sourceforge', 'dubizzle', 'upwork', 'fiverr', 'freelancer',
      'toptal', 'peopleperhour', 'guru', 'appsource.microsoft', 'marketplace.microsoft', 'microsoftpartners.microsoft', 'apps.shopify', 'apps.odoo', 'itprofiles', 'brandmentions', 'connect', 'expatwoman']),
    // they rank, they compete for no customer (CMP social / qa / reference / education / media / search / job, KI PLATFORM_HOSTS publishers and
    // code hosts, KI MEDIA_HOSTS, AIE MEDIA / SOCIAL / RESEARCH, LK social, RV NOT_RIVAL social / news)
    also_ranks: RX(['linkedin', 'lnkd', 'facebook', 'fb', 'instagram', 'twitter', 'x', 'tiktok', 'youtube', 'youtu', 'pinterest', 'threads', 'snapchat', 'vimeo', 'telegram', 'whatsapp',
      'slideshare', 'scribd', 'issuu', 'reddit', 'quora', 'stackoverflow', 'stackexchange', 'superuser', 'serverfault', 'discord', 'spiceworks', 'tumblr', 'medium', 'substack',
      'github', 'gitlab', 'bitbucket', 'npmjs', 'readthedocs', 'wordpress', 'blogspot', 'wix', 'weebly', 'squarespace', 'fandom', 'wikipedia', 'wikimedia', 'wikihow', 'wikidata',
      'britannica', 'investopedia', 'merriam-webster', 'dictionary', 'statista', 'researchgate', 'academia', 'sciencedirect', 'springer', 'ieee', 'arxiv', 'mdpi', 'ncbi',
      'forrester', 'idc', 'mckinsey', 'bcg', 'bain', 'business', 'khaleej', 'marketsandmarkets', 'mordorintelligence', 'grandviewresearch', 'frost',
      'coursera', 'udemy', 'edx', 'simplilearn', 'greatlearning', 'mygreatlearning', 'upgrad', 'udacity', 'datacamp', 'skillshare', 'pluralsight', 'edureka', 'intellipaat',
      'futurelearn', 'khanacademy', 'classcentral', 'w3schools', 'emeritus', 'knowledgehut',
      'google', 'bing', 'yahoo', 'duckduckgo', 'baidu', 'yandex', 'ecosia', 'brave', 'chatgpt', 'perplexity', 'gemini', 'claude',
      'indeed', 'glassdoor', 'naukri', 'naukrigulf', 'bayt', 'monster', 'gulftalent', 'rozee', 'mustakbil', 'wuzzuf', 'bebee', 'ziprecruiter', 'jooble',
      'gulfnews', 'khaleejtimes', 'thenationalnews', 'thenational', 'zawya', 'arabianbusiness', 'gulfbusiness', 'reuters', 'bloomberg', 'forbes', 'forbesmiddleeast', 'cnbc', 'bbc', 'cnn',
      'ft', 'wsj', 'techcrunch', 'entrepreneur', 'economist', 'businessinsider', 'arabnews', 'timesofindia', 'dawn', 'tribune', 'propakistani', 'techjuice', 'techradar', 'pcmag', 'zdnet',
      'cio', 'computerweekly', 'itpro', 'techtarget', 'wired', 'theverge', 'engadget', 'mashable', 'venturebeat', 'inc', 'fastcompany', 'hbr', 'nytimes', 'theguardian', 'itp',
      'economymiddleeast', 'wamda', 'magnitt', 'cxotoday', 'tahawultech', 'menabytes', 'analyticsinsight', 'towardsdatascience', 'kdnuggets', 'marktechpost', 'erpresearch',
      'erpsoftwareblog', 'msdynamicsworld', 'dynamicscommunity', 'technologyevaluation', 'panorama-consulting', 'erpnews', 'tradearabia', 'emirates247', 'wam', 'albayan', 'alkhaleej',
      'argaam', 'saudigazette', 'nerdwallet', 'aljazeera', 'alarabiya', 'about', 'linktr', 'carrd', 'bio', 'beacons']),
    // regulators and public bodies whose addresses do not end in .gov (KI GOV_HOSTS, AIE GOV, CMP gov)
    authority: RX(['centralbank', 'cbuae', 'ico', 'fca', 'cma', 'sbp', 'secp', 'pta', 'fbr', 'sama', 'zatca', 'rbi', 'sebi', 'ecb', 'europa', 'edpb', 'vara', 'dfsa', 'fsra',
      'tdra', 'citra', 'qcb', 'cbb', 'cbo', 'cbk', 'mas', 'bnm', 'bis', 'imf', 'worldbank', 'oecd', 'who', 'difc', 'adgm', 'dmcc', 'dafz', 'dafza', 'jafza', 'rakez', 'dso', 'ifza', 'shams',
      'kezad', 'dwtc', 'dubaichamber', 'abudhabichamber', 'dubaided', 'saifzone', 'ajmanfreezone', 'fujairahfreezone', 'hamriyahfz', 'mof', 'mohre', 'u', 'ai.gov', 'peppol', 'openpeppol', 'w3', 'iso',
      // CR26-R (section 209): the regulators of CMP.REGULATORS that were not here yet (one list: a regulator is always an authority)
      'qfcra', 'bankofengland', 'ofcom', 'cnil', 'bafin', 'finma', 'dataprotection', 'uaelegislation']),
    // global consultancies and the Big Four: they sell IT and AI consulting, so they compete (class enterprise; owner decision, HANDOFF_F.md)
    enterprise: RX(['deloitte', 'pwc', 'kpmg', 'ey', 'accenture', 'capgemini', 'cognizant', 'infosys', 'wipro', 'tcs', 'hcltech', 'kearney', 'protiviti', 'grantthornton', 'bdo'])
  };
  // the platform a client builds on, named by its own services (the KI table of principals, kept in step by CR17F1)
  const PRINCIPALS = [
    { re: /\b(microsoft|dynamics|d365|business central|power platform|power bi|power apps|power automate|fabric|copilot|azure|sharepoint|office 365|microsoft 365|m365|navision|nav|great plains|dynamics gp|dynamics ax)\b/i,
      hosts: ['microsoft.com', 'dynamics.com', 'microsoft.ae', 'azure.com', 'powerbi.com', 'powerplatform.com', 'office.com', 'microsoftonline.com', 'windows.net', 'sharepoint.com'] },
    { re: /\bopen ?edx\b/i, hosts: ['openedx.org', 'axim.org', 'edx.readthedocs.io', 'openedx.atlassian.net'] },
    { re: /\bodoo\b/i, hosts: ['odoo.com'] }, { re: /\bsap\b|s\/?4 ?hana/i, hosts: ['sap.com'] }, { re: /\bsalesforce\b/i, hosts: ['salesforce.com'] },
    { re: /\bhubspot\b/i, hosts: ['hubspot.com'] }, { re: /\bzoho\b/i, hosts: ['zoho.com'] }, { re: /\bnetsuite\b/i, hosts: ['netsuite.com', 'oracle.com'] },
    { re: /\boracle\b/i, hosts: ['oracle.com'] }, { re: /\bsage\b/i, hosts: ['sage.com'] }, { re: /\bshopify\b/i, hosts: ['shopify.com'] },
    { re: /\baws\b|amazon web services/i, hosts: ['aws.amazon.com', 'amazonaws.com'] }, { re: /\bgoogle cloud\b|\bgcp\b/i, hosts: ['cloud.google.com'] },
    { re: /\bgoogle workspace\b/i, hosts: ['workspace.google.com'] }, { re: /\bpeppol\b/i, hosts: ['peppol.org', 'peppol.eu'] },
    { re: /\bmoodle\b/i, hosts: ['moodle.org', 'moodle.com'] }, { re: /\bservicenow\b/i, hosts: ['servicenow.com'] }, { re: /\bacumatica\b/i, hosts: ['acumatica.com'] },
    { re: /\bwordpress\b/i, hosts: ['wordpress.org', 'wordpress.com'] }, { re: /\bmagento\b|adobe commerce/i, hosts: ['magento.com', 'adobe.com'] }
  ];
  // a software maker COMPETES with a client that sells the same kind of software (Odoo for a Dynamics 365 ERP partner, SAP and Oracle for an
  // Odoo partner, Zoho Payroll for a payroll firm: harness accuracy set ai_entities.json T06 T13 T30); for anyone else (an AI or software
  // services firm named next to SAP and Salesforce in an AI-automation answer) it is a software maker. A client "sells" a category when two of
  // its services name it (or one of three or fewer); with no services known nothing can be judged and the maker stays a competitor, as before.
  const SOFT_CAT = {
    erp: { client: /\b(?:erp|dynamics 365|d365|business central|navision|nav|great plains|dynamics (?:gp|ax|nav)|finance (?:&|and) operations|odoo|netsuite|sap|acumatica|sage|syspro|epicor|infor|tally|zoho books|erpnext)\b/i,
      makers: RX(['sap', 'oracle', 'netsuite', 'odoo', 'sage', 'xero', 'quickbooks', 'intuit', 'tally', 'tallysolutions', 'infor', 'epicor', 'ifs', 'unit4', 'acumatica', 'syspro', 'workday', 'microsoft', 'dynamics', 'zoho', 'freshbooks']) },
    crm: { client: /\b(?:crm|salesforce|hubspot|customer engagement|dynamics 365 sales|pipedrive|zoho crm|sugarcrm)\b/i,
      makers: RX(['salesforce', 'hubspot', 'pipedrive', 'freshworks', 'zendesk', 'sugarcrm', 'vtiger', 'creatio', 'bitrix24', 'insightly', 'keap', 'zoho', 'microsoft', 'dynamics', 'oracle', 'sap']) },
    lms: { client: /\b(?:lms|open ?edx|moodle|learning management|e-?learning platform|docebo|totara)\b/i,
      makers: RX(['moodle', 'openedx', 'axim', 'docebo', 'totara', 'talentlms', 'cornerstoneondemand']) },
    payroll: { client: /\b(?:payroll|wps|hr software|hrms|hcm)\b/i, makers: RX(['zoho', 'sage', 'xero', 'quickbooks', 'intuit', 'workday', 'sap', 'oracle']) },
    ecommerce: { client: /\b(?:shopify|magento|woocommerce|e-?commerce platform)\b/i, makers: RX(['shopify', 'magento', 'adobe', 'wix', 'squarespace', 'bigcommerce']) }
  };
  const clientCats = (ctx) => { const o = ctx || {}; const sv = [].concat(o.services || []).map(x => S(x && typeof x === 'object' ? (x.name || x.label || '') : x)).filter(Boolean);
    if (!sv.length) return null; const out = new Set();
    for (const [k, c] of Object.entries(SOFT_CAT)) { const n = sv.filter(x => c.client.test(x)).length; if (n >= 2 || (n >= 1 && sv.length <= 3)) out.add(k); }
    return out; };
  const sellsSameSoftware = (h, ctx) => { const cats = clientCats(ctx); if (cats === null) return true; for (const k of cats) if (SOFT_CAT[k].makers.test(h)) return true; return false; };
  const ROLES = ['competitor', 'listing', 'also_ranks', 'authority', 'software', 'your_platform', 'not_competitor', 'you', 'unknown'];
  // the words a client reads for each role (Rankings "Above you", AI visibility, the Link Builder's left-out list)
  const ROLE_WORDS = { competitor: 'a competitor', listing: 'a directory or list where companies are listed', also_ranks: 'a platform or publisher that also ranks',
    authority: 'a government or public body', software: 'a software maker', your_platform: 'the maker of the platform you work with', not_competitor: 'not a competitor (your choice)',
    you: 'your own site', unknown: 'not a web address' };
  // KI classes -> roles (the KI page's evidence, when the caller has it)
  const KI_ROLE = { direct: 'competitor', adjacent: 'competitor', principal: 'your_platform', directory: 'listing', publisher_list: 'listing', platform: 'also_ranks', media: 'also_ranks',
    education: 'also_ranks', job_board: 'also_ranks', government: 'authority' };
  // CMP host kinds -> roles
  const KIND_ROLE = { job: 'also_ranks', directory: 'listing', review: 'listing', marketplace: 'listing', media: 'also_ranks', gov: 'authority', search: 'also_ranks', social: 'also_ranks',
    qa: 'also_ranks', reference: 'also_ranks', education: 'also_ranks', help: 'also_ranks', platform: 'software' };
  const listOfH = (v) => (Array.isArray(v) ? v : S(v).split(/[,;\n]+/)).map(x => host(x && typeof x === 'object' ? (x.domain || x.host || x.comp_domain) : x)).filter(Boolean);
  const sameOrSub = (h, d) => !!d && (h === d || h.endsWith('.' + d) || reg(h) === reg(d));
  const principalHosts = (ctx) => { const o = ctx || {}; const txt = [].concat(o.services || [], o.topics || []).map(x => S(x && typeof x === 'object' ? (x.name || x.label || '') : x)).join(' | ');
    const out = new Set(listOfH(o.principals)); for (const p of PRINCIPALS) if (p.re.test(txt)) p.hosts.forEach(x => out.add(x)); return [...out]; };
  // a principal's partner / app directory: a place to be listed, whoever's site it is on
  const PARTNER_HOST = /^(microsoftpartners\.microsoft\.com|appsource\.microsoft\.com|marketplace\.microsoft\.com|partner\.microsoft\.com|partners\.salesforce\.com|appexchange\.salesforce\.com|ecosystem\.hubspot\.com|apps\.odoo\.com|apps\.shopify\.com|partnerfinder\.sap\.com|aws\.amazon\.com\/partners|marketplace\.zoho\.com)/;
  const PARTNER_PATH = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:partners?|partner-directory|find-a-partner|partner-finder|service-providers|providers|marketplace|solution-providers)(?:\/|$|\?)/i;
  const partnerDirectory = (url) => { const u = S(url).toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, ''); if (!u) return false;
    if (PARTNER_HOST.test(u)) return true; const p = u.replace(/^[^\/?#]+/, '') || '/'; return PARTNER_PATH.test(p); };
  // a page that lists companies: CMP's list rule, or a plural seller noun as its head ("AI / Automation Agencies in Pakistan"), or an address
  // made for listings (/agencies/..., /companies/..., /directory/...)
  const SELLERS_HEAD = /(?:^|[|\-:]\s*)(?:[\w&\/.+-]+\s+){0,5}(?:companies|firms|agencies|providers|consultants|consultancies|vendors|partners|developers|integrators|specialists|studios)(?:\s+(?:in|for|near|across)\s+[\w\s,&-]{2,40})?\s*(?:$|[|\-:(])/i;
  const LISTING_PATH = /\/(?:agencies|companies|firms|vendors|providers|directory|directories|listings?|rankings?|top-[\w-]+)\//i;
  const listPage = (title, url) => { const t = S(title); const p = S(url).replace(/^[a-z]+:\/\/[^\/]+/i, '');
    return kindOfResult(url, title, '') === 'list' || SELLERS_HEAD.test(t) || LISTING_PATH.test(p + '/'); };
  /** CMP.role(host, ctx) -> { role, class, by, reason, words } (see above) */
  const role = (h0, ctx) => {
    const o = ctx || {}; const h = host(h0 && typeof h0 === 'object' ? (h0.domain || h0.host) : h0);
    const out = (r, cls, by, reason) => ({ role: r, class: cls, by, reason, words: ROLE_WORDS[r] || r, host: h, reg: h ? reg(h) : '' });
    if (!h || !/\./.test(h)) return out('unknown', '', 'rule', 'not a web address');
    const own = host(o.own_domain); if (own && sameOrSub(h, own)) return out('you', '', 'rule', 'your own site');
    const R = reg(h);
    const ov = o.overrides && typeof o.overrides === 'object' ? (o.overrides[h] || o.overrides[R] || '') : '';
    const inL = (v) => listOfH(v).some(d => sameOrSub(h, d) || reg(d) === R);
    if (ov === 'not_competitor' || inL(o.not_competitors)) return out('not_competitor', 'user', 'user', 'you marked it as not a competitor');
    if (ov === 'chosen' || inL(o.chosen) || inL(o.declared)) return out('competitor', 'user', 'user', 'you chose it as a competitor');
    const pr = principalHosts(o);
    if (pr.some(d => sameOrSub(h, d))) return out('your_platform', 'principal', 'rule', 'the maker of a platform your services are built on');
    if (/(^|\.)(gov|mil|int|gob|gouv|govt|government)(\.[a-z]{2})?$/.test(h) || /\.(gov|mil)\.[a-z]{2}$/.test(h)) return out('authority', 'government', 'rule', 'a government or public body');
    if (/(^|\.)(edu|ac)\.[a-z]{2}$/.test(h) || /\.edu$/.test(h)) return out('also_ranks', 'education', 'rule', 'a school or university');
    if (ROLE_LISTS.authority.test(h)) return out('authority', 'government', 'rule', 'a government, regulator or standards body');
    if (ROLE_LISTS.listing.test(h)) return out('listing', 'directory', 'rule', 'a directory, review site or marketplace where companies are listed');
    if (ROLE_LISTS.software.test(h)) return sellsSameSoftware(h, o) ? out('competitor', 'software_vendor', 'rule', 'it makes software of a kind you sell') : out('software', 'software', 'rule', 'a maker of software buyers may consider');
    if (ROLE_LISTS.also_ranks.test(h)) return out('also_ranks', 'platform', 'rule', 'a platform, network, publisher or course site that ranks for searches but sells no comparable service');
    if (ROLE_LISTS.enterprise.test(h)) return out('competitor', 'enterprise', 'rule', 'a global consultancy that sells IT and AI services');
    const kc = o.ki && typeof o.ki === 'object' ? (o.ki[h] || o.ki[R] || '') : '';
    if (KI_ROLE[kc]) return out(KI_ROLE[kc], kc, 'ki', 'read from its own pages on the Competitors page');
    const k = kindOfHost(h, own);
    if (k === 'you') return out('you', '', 'rule', 'your own site');
    if (KIND_ROLE[k]) return out(KIND_ROLE[k], k, 'rule', LABEL[k] || k);
    return out('competitor', 'business', 'rule', 'a business site');
  };
  const isCompetitor = (h, ctx) => role(h, ctx).role === 'competitor';
  // the left-out reasons of the competitor gate (the Link Builder stores the code in seo_link_outreach.reason_code; the app reads the words)
  const LEFT_OUT = {
    competitor: 'a competitor of yours: it does not link to a competitor',
    competitor_list: 'a competitor of yours: its own list ranks itself, not you',
    listing: 'a directory or list where companies are listed: add yourself to it instead (see Listings)',
    your_platform: 'the maker of the platform you work with, not a competitor: get listed in its partner directory instead',
    software: 'a software maker, not a competitor: its pages link to its own product, not to service providers'
  };
  /** CMP.oneList({ declared, ki_rows, not_competitors, own_domain, max }) -> { list, chosen, declared, removed } - THE competitor list of a site */
  const oneList = (o0) => {
    const o = o0 || {}; const own = host(o.own_domain); const max = Math.max(1, Number(o.max) || 5);
    const rows = (Array.isArray(o.ki_rows) ? o.ki_rows : []).filter(r => r && r.comp_domain && (!o.site_id || !r.site_id || S(r.site_id) === S(o.site_id)));
    const st = (r) => S(r.status).toLowerCase();
    // FX-LINKS (review R2 M3, 2026-11-18): the client's LATEST decision on a domain wins, whichever row holds it (the market-less row of
    // "Not a competitor" on AI visibility, or a market row of the Competitors page). Site Admin now writes every row of the domain at once;
    // this keeps rows written before that consistent too. A domain with no decision of the client keeps the old rule.
    const at = (r) => { const t = Date.parse(S(r.updated_at)); return Number.isFinite(t) ? t : 0; };
    const latest = new Map();
    for (const r of rows) { if (S(r.status_by) !== 'user' || !['chosen', 'watch', 'dismissed', 'not_competitor'].includes(st(r))) continue;
      const d = host(r.comp_domain); const was = latest.get(d); const offR = ['dismissed', 'not_competitor'].includes(st(r));
      if (!was || at(r) > at(was) || (at(r) === at(was) && offR && !['dismissed', 'not_competitor'].includes(st(was)))) latest.set(d, r); }   // same time (or none): "not a competitor" wins, as before
    const decided = (d) => latest.has(d) ? st(latest.get(d)) : '';
    const chosen = [...new Set(rows.filter(r => st(r) === 'chosen').map(r => host(r.comp_domain)))].filter(d => !decided(d) || decided(d) === 'chosen');
    const offOf = (d) => decided(d) ? ['dismissed', 'not_competitor'].includes(decided(d)) : rows.some(r => host(r.comp_domain) === d && st(r) === 'not_competitor');
    const off = new Set([...listOfH(o.not_competitors), ...[...new Set(rows.map(r => host(r.comp_domain)))].filter(offOf)]);   // the undated list (seo_monitors.not_competitors) has no time to compare: it stays off, as before
    const declared = listOfH(o.declared);
    const list = []; for (const d of [...declared, ...chosen]) { if (!d || (own && sameOrSub(d, own)) || off.has(d) || [...off].some(x => reg(x) === reg(d)) || list.includes(d)) continue; list.push(d); }
    return { list: list.slice(0, max), chosen, declared, removed: [...off] };
  };
  // ---- CR26-R (2026-11-27, client report 2026-11-26 I4, build section 209): who a client may be told to get featured on, listed on or pitch ----
  // devaicon.com read "Get featured on brainboxautomations.com / lumay.ai / rixdigi.com / rulebook.centralbank.ae": three AI agencies selling
  // what it sells (the pages AI cited were their OWN "top companies" lists) and the UAE Central Bank's rulebook; techand.ai read "Get featured on
  // azdan.com" (a Dynamics partner's own partner list) and on microsoft.com (the platform it builds on). The Link Builder had refused two of
  // them the same night, the AI visibility row typed rixdigi.com a rival, and the central bank was in no government list of the regex copies.
  // ONE answer now, for AI visibility (its pr / media / directory / official items and the prospects it hands on), AI Growth's earned media and
  // the app's filter of stored items:
  //  * CMP.REGULATORS / CMP.regulator(host) - a government address or a regulator (central banks, financial / data / telecom regulators) whose
  //    address does not end in .gov. The fit gate (fitGovHost) and the Link Builder (OK.isGov) carry the same list (section 209 holds it equal).
  //  * CMP.registryPage(title, url) - an official list of accredited / approved / registered providers: the one page of an authority a business
  //    can be listed on ("Be listed on"); a rulebook, a law or a strategy page is not one.
  //  * CMP.categoryList(title, url, ctx) - a page that lists companies of the client's own category (its services / topics name it): on a
  //    business's own site it is that business's own list, which ranks itself first and never adds a competitor.
  //  * CMP.pitchTarget({ host, url, title, ctx, named, refused }) -> { ok, as, code, role, why, host }
  //      as: featured (a business site: a guest article, a quote, a mention) | comment (a news site: an expert comment) | listed (a directory,
  //          review site, marketplace or a platform maker's partner directory) | register (an official list of approved providers) |
  //          publish (a social network or forum: post there yourself) | '' (never a target; `code` says why)
  //      code (refused): competitor (chosen, read from its own pages, a global consultancy, or named by an AI answer as a business like yours:
  //          ONE answer is enough), competitor_list (a list of your category on a business's own site), you, your_platform, software,
  //          authority (a government or regulator page that is no registry), search_engine, analyst, also_ranks (a reference, course, job or
  //          code site), not_a_page (a booking, sign-up or contact page), unknown, and the Link Builder's own stored verdicts (refused: { host: code },
  //          read before anything else: it read their pages). ctx is CMP.role's context; named the hosts AI answers name as businesses.
  // CR26 fix round (REVIEW_ENGINE L6): each regulator by its own registrable domain, matched exactly (the address or a subdomain of it): a label
  // with any ending made vara.com (a business) and dataprotection.com "government" everywhere the fit gate types a site
  const REGULATORS = ['centralbank.ae', 'centralbank.ie', 'cbuae.gov.ae', 'rbi.org.in', 'sbp.org.pk', 'fca.org.uk', 'ico.org.uk', 'cma.org.sa', 'dfsa.ae', 'vara.ae', 'qfcra.com', 'bankofengland.co.uk', 'ofcom.org.uk', 'cnil.fr', 'bafin.de', 'finma.ch', 'dataprotection.ie', 'uaelegislation.gov.ae'];
  const REG_LIST = { test: (h) => REGULATORS.some(d => h === d || h.endsWith('.' + d)) };
  const GOV_HOST = (h) => /(^|\.)(gov|mil|int|gob|gouv|govt|government)(\.[a-z]{2})?$/.test(h) || /\.(gov|mil)\.[a-z]{2}$/.test(h);
  const regulator = (h0) => { const h = host(h0 && typeof h0 === 'object' ? (h0.domain || h0.host) : h0); return !!h && (GOV_HOST(h) || REG_LIST.test(h)); };
  // the page of an authority a business can be on: an official list or register of approved providers (never "licensed financial institutions",
  // which is who a rule applies to)
  const REGISTRY_T = /\b(?:accredited|approved|registered|certified|authori[sz]ed|licen[cs]ed)\s+(?:[a-z&-]+\s+){0,2}(?:providers?|vendors?|partners?|suppliers?|consultants?|agents?)\b|\b(?:list|register|registry|directory)\s+of\s+(?:the\s+)?(?:accredited|approved|registered|certified|licen[cs]ed|authori[sz]ed|members|providers|partners|vendors|suppliers)\b|\bmembers?(?:hip)?\s+(?:directory|list)\b|\bpublic\s+register\b|\bpartner\s+(?:directory|finder|list)\b/i;
  const slugText = (u) => S(u).toLowerCase().replace(/^[a-z]+:\/\/[^\/]+/, '').replace(/[\/_?.&=#+-]+/g, ' ').trim();
  const registryPage = (title, url) => REGISTRY_T.test(S(title)) || REGISTRY_T.test(slugText(url));
  // the client's category words: its services and topics, without the words every list carries
  const CAT_STOP = new Set(('companies company firms firm agencies agency providers provider services service solutions solution partners partner vendors vendor consultants consultant '
    + 'consultancy consultancies consulting developers developer experts expert specialists best top leading list lists guide guides review reviews ranking rankings compared comparison '
    + 'the and for with near across based your our you are what which who how why from into custom new official complete ultimate picks options year '
    + 'uae dubai abu dhabi sharjah ajman emirates gcc saudi ksa riyadh jeddah qatar doha oman muscat bahrain kuwait pakistan karachi lahore islamabad india uk usa london middle east mena').split(/\s+/));
  const SHORT_CAT = new Set(['ai', 'ml', 'bi', 'hr', 'crm', 'erp', 'lms', 'rpa', 'seo', 'iot', 'ux', 'ui']);
  const catWords = (t) => S(t).toLowerCase().replace(/[^a-z0-9& ]+/g, ' ').split(/\s+/).filter(w => w && !CAT_STOP.has(w) && !/^\d+$/.test(w) && (w.length >= 3 || SHORT_CAT.has(w)));
  const categoryList = (title, url, ctx) => {
    if (!listPage(title, url)) return false;
    const o = ctx || {}; const mine = new Set([].concat(o.services || [], o.topics || []).map(x => S(x && typeof x === 'object' ? (x.name || x.label || '') : x)).flatMap(catWords));
    if (!mine.size) return true;   // nothing known of what the client sells: a list of companies on a business's site is taken as that business's own list
    return catWords(S(title) + ' ' + slugText(url)).some(w => mine.has(w));
  };
  const ANALYSTS = RX(['forrester', 'idc', 'mckinsey', 'bcg', 'bain', 'statista', 'marketsandmarkets', 'mordorintelligence', 'grandviewresearch', 'frost', 'cbinsights']);
  const PUBLISH = RX(['linkedin', 'lnkd', 'medium', 'substack', 'reddit', 'quora', 'youtube', 'youtu', 'x', 'twitter', 'facebook', 'instagram', 'tiktok', 'threads', 'pinterest', 'vimeo', 'slideshare', 'tumblr', 'wordpress', 'blogspot']);
  // a business's own blog (lumay.ai/blogs/, rixdigi.com/blog-post/, azdan.com/blog/): its list of companies of your category ranks itself first;
  // a list at a site's root or under /top/ or /rankings/ is an independent list site's own product, judged by the Link Builder on its page
  const BLOG_PATH = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:blog|blogs|blog-post|blog-posts|post|posts|insights|articles|resources|knowledge-base|learn)\//i;
  const NOT_A_PAGE = /\/(?:widget|booking|bookings|book-a-(?:call|demo|meeting)|calendar|schedule|checkout|cart|login|log-in|signin|sign-in|signup|sign-up|register|contact(?:-us)?|pricing)(?:\/|$|\?)/i;
  // the Link Builder's stored verdicts (seo_link_outreach.reason_code) that rule a site out as a place to get featured
  const LB_REFUSED = new Set(['competitor', 'competitor_list', 'government', 'platform', 'job_board', 'not_a_site', 'sells_links', 'low_authority', 'page_gone', 'your_platform', 'software', 'client_declined']);
  // CR26 fix round (REVIEW_ENGINE M6): which verdicts are about the SITE (it is a competitor, a government body, sells links, is a platform, the
  // client declined it ...) and which about ONE page (page_gone: the cited article no longer opens). A page verdict never rules out the whole
  // site: it is keyed by the page's address ('url:' + its key); verdicts older than LB_VERDICT_DAYS are read again by the Link Builder, not here
  const HOST_REFUSED = new Set(['competitor', 'competitor_list', 'government', 'platform', 'job_board', 'not_a_site', 'sells_links', 'low_authority', 'your_platform', 'software', 'client_declined']);
  const LB_VERDICT_DAYS = 180;
  const urlKeyOf = (u) => S(u).toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  /** the Link Builder's not_fit rows -> { host / registrable domain / 'url:' + page key: code } (rows: seo_link_outreach; now: ms or ISO) */
  const lbVerdicts = (rows, now0) => { const now = typeof now0 === 'number' ? now0 : (Date.parse(S(now0)) || Date.now()); const out = {};
    for (const r of (Array.isArray(rows) ? rows : [])) { if (!r || S(r.status) !== 'not_fit') continue; const c = S(r.reason_code); const h = host(r.prospect_domain); if (!c || !h) continue;
      const at = Date.parse(S(r.checked_at || r.updatedAt || r.updated_at || r.createdAt || r.created_at)); if (c !== 'client_declined' && Number.isFinite(at) && now - at > LB_VERDICT_DAYS * 864e5) continue;   // CR26 final round (REVIEW_VERIFY N8): the client's own "not a fit" never ages out (a person decided it; only our checks are read again)
      if (HOST_REFUSED.has(c) || c === 'listing') { if (!out[h] || c !== 'listing') out[h] = c; const R = reg(h); if (R && !out[R]) out[R] = c; }
      else if (S(r.page_url)) out['url:' + urlKeyOf(r.page_url)] = c; }
    return out; };
  const LB_WORDS = { government: 'a government site: you get on its lists by applying or being accredited, not by a pitch', platform: 'a platform page: a post there belongs to whoever wrote it',
    job_board: 'a job board', not_a_site: 'not a website whose editor could add you', sells_links: 'a site that sells links or posts', low_authority: 'too little authority to matter',
    page_gone: 'the page AI cited no longer opens', client_declined: 'you marked it not a fit' };
  const pitchTarget = (o0) => {
    const o = o0 || {}; const url = S(o.url); const title = S(o.title); const ctx = o.ctx || {};
    const h = host(o.host || (o.domain) || url); const R = h ? reg(h) : '';
    const r = role(h, { ...ctx, url });
    const out = (as, code, why) => ({ ok: !!as, as, code, role: r.role, why, host: h });
    if (r.role === 'unknown') return out('', 'unknown', 'not a web address');
    if (r.role === 'you') return out('', 'you', 'your own site');
    // the Link Builder read their pages: its verdict on the site comes first (a directory verdict is "get listed", every other one rules it out)
    const lb = o.refused && typeof o.refused === 'object' ? S(o.refused[h] || o.refused[R] || (url ? o.refused['url:' + urlKeyOf(url)] : '') || '') : '';
    if (lb === 'listing') return out('listed', 'listing', LEFT_OUT.listing);
    if (LB_REFUSED.has(lb)) return out('', lb, 'the Link Builder checked it and left it out: ' + (LEFT_OUT[lb] || LB_WORDS[lb] || lb));
    if (r.role === 'not_competitor') return out('featured', 'not_competitor', 'you marked it as not a competitor');
    if ((r.role === 'software' || r.role === 'also_ranks') && h === R && kindOfHost(h) === 'search') return out('', 'search_engine', 'a search engine: where AI looked, not a place to be featured');
    if (r.role === 'authority') return registryPage(title, url) ? out('register', 'registry', 'an official list of approved or registered providers: you get on it by applying')
      : out('', 'authority', 'a government or regulator page: it publishes rules, nobody is featured or listed there; cite it on your own page instead');
    if (r.role === 'your_platform' || r.role === 'software') return partnerDirectory(url) ? out('listed', 'partner_directory', 'the partner directory of a platform maker: get listed there')
      : out('', r.role, LEFT_OUT[r.role]);
    if (r.role === 'listing') return out('listed', 'listing', 'a directory, review site or marketplace where companies are listed');
    if (r.role === 'also_ranks') {
      const k = kindOfHost(h);
      if (k === 'search') return out('', 'search_engine', 'a search engine: where AI looked, not a place to be featured');
      if (PUBLISH.test(h) || k === 'social' || k === 'qa') return out('publish', 'platform', 'a network or forum where you post yourself');
      if (ANALYSTS.test(h)) return out('', 'analyst', 'a research firm: it does not feature providers on request');
      if (k === 'media') return out('comment', 'media', 'a news or media site: editors quote experts');
      if (['reference', 'education', 'job', 'platform', 'help'].includes(k)) return out('', 'also_ranks', 'a reference, course, job or code site: it does not feature providers');
      return out('comment', 'publisher', 'a publisher that covers your topics');
    }
    // a business site: competitor by default (CMP.role); only a page whose publisher shows no sign of selling what you sell may be "featured on"
    if (r.class === 'software_vendor') return out('', 'software', LEFT_OUT.software);   // a software maker (of a kind you may sell): it features its own product
    if (r.by === 'user' || r.by === 'ki' || r.class === 'enterprise') return out('', 'competitor', 'a competitor of yours: a competitor does not feature you');
    const named = listOfH(o.named || []).some(d => sameOrSub(h, d) || reg(d) === R);
    if (named) return out('', 'competitor', 'AI answers name it as a business like yours: a competitor does not feature you');
    if (categoryList(title, url, ctx) && BLOG_PATH.test(url.replace(/^[a-z]+:\/\/[^\/]+/i, ''))) return out('', 'competitor_list', LEFT_OUT.competitor_list);
    if (NOT_A_PAGE.test(url.replace(/^[a-z]+:\/\/[^\/]+/i, '') || '/')) return out('', 'not_a_page', 'a booking, sign-up or contact page, not an article that could name you');
    return out('featured', 'business', 'a business site whose page AI cites; nothing we read says it sells what you sell');
  };
  return { kindOf, kindOfHost, kindOfResult, govSignal, titleParts, select, weight, host, reg, LABEL, role, isCompetitor, oneList, partnerDirectory, listPage, principalHosts, ROLES, ROLE_WORDS, LEFT_OUT, ROLE_LISTS, PRINCIPALS, KI_ROLE, SOFT_CAT,
    REGULATORS, regulator, registryPage, categoryList, pitchTarget, LB_REFUSED, HOST_REFUSED, LB_VERDICT_DAYS, lbVerdicts };
})();
const AIE = (() => {
  const L = (s) => String(s == null ? '' : s).normalize('NFKC');
  const low = (s) => L(s).toLowerCase();
  const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hostOf = (u) => { const m = String(u || '').match(/^https?:\/\/(?:[^@\/?#]*@)?([^\/?#:]+)/i); return m ? m[1].toLowerCase().replace(/^www\d?\./, '') : ''; };
  const normD = (x) => low(x).trim().replace(/^https?:\/\//, '').replace(/^www\d?\./, '').replace(/[\/?#:].*$/, '').replace(/\.+$/, '');
  const SL2 = /^(co|com|org|net|gov|ac|edu|ltd|plc|sch|nic|mil|or|ne|go|gob|gouv|biz|info)\.[a-z]{2}$/;
  const regD = (h) => { const x = normD(h); if (!x || x.indexOf('.') < 0) return x; const p = x.split('.').filter(Boolean); if (p.length <= 2) return p.join('.');
    const sl = p.slice(-2).join('.'); return SL2.test(sl) ? p.slice(-3).join('.') : sl; };
  const isDom = (x) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(String(x || '').trim());
  const labelOf = (d) => regD(d).split('.')[0].replace(/[^a-z0-9]/g, '');
  // words that say what a business does, where, or nothing at all: a label made only of them is a description, not a name (E5, E8)
  const GEN = new Set(('ai software softwares service services erp crm hrms hcm pos tax taxes vat invoice invoices invoicing einvoice einvoicing accounting accountant accountants payroll payrolls '
    + 'finance financial cloud digital online web data tech technology technologies solution solutions system systems business businesses company companies group global international gulf arab '
    + 'arabia emirates national consulting consultant consultants consultancy partner partners network news blog guide guides info best top free app apps shop store market media academy institute '
    + 'university school bank pay pro plus hub one first smart easy get go home house world city daily times post review reviews compare comparison list directory jobs careers firm firms wiki '
    + 'expert experts specialist specialists advisor advisors advisory agency agencies design marketing seo legal law clinic health care property travel logistics trading auto insurance printing events '
    + 'cleaning security training courses implementation integration migration support hosting it hr audit bookkeeping now link links line zone point center centre source labs studio works '
    + 'small medium large enterprise enterprises office offices team people work job salary salaries portal portals check status register registration login account accounts book books '
    + 'summary overview conclusion introduction step steps benefits pros cons cost costs price prices pricing features feature requirements requirement timeline deadline deadlines '
    + 'recommendation recommendations note notes tips tip example examples option options faq faqs answer answers question questions key core scope model format provider providers vendor vendors '
    + 'website websites contact about home details detail notable market players player leading leader leaders other others more why how what when where which who '
    + 'uae dubai abu dhabi sharjah ajman saudi ksa riyadh jeddah qatar doha oman bahrain kuwait egypt india uk usa us middle east mena gcc europe '
    + 'january february march april may june july august september october november december official accredited approved certified local regional '
    + 'e invoice invoicing electronic peppol standard standards compliance compliant ready readiness new top10 ranking rankings lists listing listings yellow pages').split(/\s+/).filter(Boolean));
  const STOPW = new Set(['the', 'a', 'an', 'and', 'of', 'for', 'to', 'in', 'on', 'with', 'by', 'at', 'from', 'or', 'vs', 'is', 'are', 'my', 'your', 'our']);
  const splits = (w) => { const n = w.length; const ok = new Array(n + 1).fill(false); ok[0] = true;
    for (let i = 1; i <= n; i++) for (let j = Math.max(0, i - 20); j < i; j++) if (ok[j] && i - j >= 2 && GEN.has(w.slice(j, i))) { ok[i] = true; break; }
    return ok[n]; };
  /** a word (or a domain label) that describes rather than names: in the list, its plural, or made only of such words */
  const commonWord = (w) => { const x = low(w).replace(/[^a-z0-9]/g, ''); if (!x || x.length < 3) return true; return GEN.has(x) || GEN.has(x.replace(/s$/, '')) || splits(x); };
  const CORP = /(group|global|holding|holdings|hq|corp|inc|llc|ltd|intl|international|online|official|software|solutions|systems|technologies|tech|consulting|erp|mea|me|uae|ae|ksa)$/;
  const core = (d) => { const l = labelOf(d); const c = l.length > 6 ? l.replace(CORP, '') : l; return c.length >= 4 ? c : l; };
  const coreOk = (c) => c && c.length >= 4 && !commonWord(c);
  const nn = (s) => low(s).replace(/[^\p{L}\p{N}&]+/gu, '');   // one key per spelling: "EDICOM" = "Edicom", "Tech &" = "Tech&"

  // ---- what kind of site or name a thing is ----
  const GOV = /\.gov(\.[a-z]{2,3})?$|(^|\.)(gouv|gob|go|gv)\.[a-z]{2}$|\.mil(\.[a-z]{2})?$|(^|\.)u\.ae$|\.int$|\.edu(\.[a-z]{2})?$|\.ac\.[a-z]{2}$|(^|\.)(difc|adgm|dmcc|dafz|dafza|jafza|rakez|dso|ifza|shams|kezad|dwtc|dubaichamber|abudhabichamber|dubaided|government|europa|saifzone|ajmanfreezone|fujairahfreezone|hamriyahfz)\.(com|ae|org|eu)$|(^|\.)[a-z]{3,}fz\.(ae|com)$|freezone/i;
  const MEDIA = /(^|\.)(gulfnews|khaleejtimes|thenationalnews|thenational|zawya|arabianbusiness|gulfbusiness|reuters|bloomberg|forbes|cnbc|bbc|ft|wsj|techcrunch|entrepreneur|economist|businessinsider|arabnews|timesofindia|dawn|business|nerdwallet|investopedia|techradar|pcmag|zdnet|cio|computerweekly|itpro|tradearabia|wam|emirates247|khaleej|alkhaleej|albayan|argaam|saudigazette|medium|substack|wikipedia|wikimedia|britannica)\.[a-z.]+$/i;
  const DIRECTORY = /(^|\.)(g2|capterra|clutch|trustpilot|goodfirms|getapp|softwareadvice|crunchbase|yelp|sortlist|designrush|themanifest|softwaresuggest|sourceforge|saashub|alternativeto|producthunt|glassdoor|indeed|hidubai|connect|zoominfo|owler|selectedfirms|topdevelopers|techbehemoths|itfirms|appfutura|softwareworld|featuredcustomers|bark|yell|dubizzle|2gis|justdial|sulekha|expatwoman|upcity|trustradius|peerspot|softwarereviews|wadline|goodfirms|businesslist|cybo|ensun)\.[a-z.]+$|yellowpages|directory|review|compare|listing|ranking|top10|aspl?ist|uaeasp|einvoicinglist/i;
  const RESEARCH = /(^|\.)(gartner|forrester|statista|idc|mckinsey|bcg|bain|frost|marketsandmarkets|mordorintelligence|grandviewresearch)\.[a-z.]+$/i;
  const SOCIAL = /(^|\.)(youtube|youtu|linkedin|facebook|instagram|x|twitter|tiktok|reddit|quora|github|pinterest|t)\.(com|be|co|me)$|(^|\.)(google|bing|yahoo|duckduckgo|yandex|baidu|ecosia|ask|chatgpt|openai|perplexity|anthropic|claude|gemini|gstatic|goo)\.[a-z.]+$|vertexaisearch|peppol\.(org|eu)$/i;
  const NAME_SRC = /\b(ministry|authority|federal|government|municipality|chamber|association|council|institute|foundation|commission|department|free ?zone|yellow ?pages|directory|gazette|news|times|journal|magazine|wikipedia|openpeppol|gartner|forrester|statista)\b/i;
  const NAME_OTHER = /^(google|bing|linkedin|youtube|facebook|instagram|twitter|reddit|quora|chatgpt|openai|perplexity|gemini|claude|anthropic|peppol|whatsapp|wikipedia)$/i;
  const kindOfDomain = (d) => { const x = normD(d); return !x ? '' : GOV.test(x) ? 'gov' : SOCIAL.test(x) ? 'other' : MEDIA.test(x) ? 'media' : RESEARCH.test(x) ? 'research' : DIRECTORY.test(x) ? 'directory' : 'site'; };
  const SOURCE_KINDS = new Set(['gov', 'media', 'research', 'directory']);

  // ---- the platforms buyers connect to: named as an integration target, or worked with by the client, they are never rivals ----
  const P_B = '(?<![\\p{L}\\p{N}])', P_E = '(?![\\p{L}\\p{N}])';
  const PLATFORMS = [
    ['microsoft.com', 'Microsoft', P_B + '(?:microsoft(?:\\s+dynamics(?:\\s+365)?)?|dynamics\\s*365|ms\\s+dynamics|d365|business\\s+central|navision|azure|power\\s*bi|power\\s+(?:apps|automate|platform)|office\\s+365|microsoft\\s+365|sharepoint|(?:microsoft\\s+)?copilot(?:\\s+studio)?)' + P_E, 'giu'],
    ['sap.com', 'SAP', P_B + '(?:SAP(?:\\s+Business\\s+One|\\s+S\\/4\\s?HANA|\\s+B1)?|S\\/4\\s?HANA|SuccessFactors)' + P_E, 'gu'],
    ['oracle.com', 'Oracle', P_B + '(?:Oracle|ORACLE)(?!\\s+NetSuite)(?:\\s+(?:Fusion|Cloud|ERP|E-Business\\s+Suite))?' + P_E, 'gu'],
    ['netsuite.com', 'NetSuite', P_B + '(?:oracle\\s+)?netsuite' + P_E, 'giu'],
    ['zoho.com', 'Zoho', P_B + '(?:Zoho|ZOHO)(?:\\s+(?:Books|Payroll|CRM|People|One|Invoice|Inventory|Expense))?' + P_E, 'gu'],
    ['odoo.com', 'Odoo', P_B + '(?:Odoo|ODOO)' + P_E, 'gu'],
    ['sage.com', 'Sage', P_B + '(?:Sage|SAGE)(?:\\s+(?:X3|300|50|100|200|Intacct|Accounting|Business\\s+Cloud))?' + P_E, 'gu'],
    ['xero.com', 'Xero', P_B + '(?:Xero|XERO)' + P_E, 'gu'],
    ['intuit.com', 'QuickBooks', P_B + '(?:quickbooks(?:\\s+online)?|intuit)' + P_E, 'giu'],
    ['tallysolutions.com', 'Tally', P_B + '(?:TallyPrime|Tally(?:\\s+ERP\\s*9)?|TALLY)' + P_E, 'gu'],
    ['salesforce.com', 'Salesforce', P_B + 'salesforce' + P_E, 'giu'], ['hubspot.com', 'HubSpot', P_B + 'hubspot' + P_E, 'giu'],
    ['shopify.com', 'Shopify', P_B + 'shopify' + P_E, 'giu'], ['amazon.com', 'AWS', P_B + '(?:AWS|Amazon\\s+Web\\s+Services)' + P_E, 'gu'],
    ['servicenow.com', 'ServiceNow', P_B + 'servicenow' + P_E, 'giu'], ['workday.com', 'Workday', P_B + 'Workday' + P_E, 'gu'],
    ['openedx.org', 'Open edX', P_B + '(?:open\\s*edx|edx\\s+platform)' + P_E, 'giu'], ['moodle.com', 'Moodle', P_B + '(?:Moodle(?:\\s+Workplace|\\s+LMS)?|MOODLE)' + P_E, 'gu'],
    ['epicor.com', 'Epicor', P_B + 'epicor' + P_E, 'giu'], ['acumatica.com', 'Acumatica', P_B + 'acumatica' + P_E, 'giu'], ['infor.com', 'Infor', P_B + 'Infor' + P_E, 'gu']];
  const PLAT_DOMS = new Set(PLATFORMS.map(p => p[0]));
  // F-53: open-source platforms a whole market builds on (openedx.org ranked as an Open edX shop's top rival).
  // FX-B RB-1 (2026-11-06, REVIEW_B_SAFETY.md): they were a platform for EVERY site, so a client that competes with Moodle (an LMS vendor that
  // builds on neither) lost it as a rival. They are a platform only for a client that itself builds on one of them (its own words name Open edX
  // or Moodle: an Open edX shop treats Moodle as the other platform, not a business), and a competitor whenever the owner named them one.
  const OPEN_PLAT = new Set(['openedx.org', 'moodle.com']);
  // FX-B RB-1: the version of the entity rule (who counts as a competitor). F-53 changed it; every stored figure that depends on it (share of
  // voice, the competitor table, a pulse morning's competitors) carries it, and a week is never compared with one counted under another rule.
  // CR17-F (2026-11-17, section 196): a software maker (SAP, Salesforce, Oracle, Zapier), the platform the client builds on, a directory, a
  // platform or an authority is never a competitor, whatever the answer says (CMP.role, the one classifier): SAP, Salesforce, Oracle, HubSpot and
  // Zapier filled 5 of devaicon's 8 "businesses AI recommends instead of you", all 8 of techand's. A new rule version: no week counted under it
  // is compared with one counted under f53 (a new baseline, as F-53 did).
  const RULE = 'c17f';   // ENTITY_RULE (the harness reads it here)

  // ---- how a name is found in a text ----
  const B = '(?<![\\p{L}\\p{M}\\p{N}])', E = '(?![\\p{L}\\p{M}\\p{N}])';
  const AR = /[؀-ۿ]/;
  const tokRe = (n) => (n.match(/[\p{L}\p{M}\p{N}]+|[^\s\p{L}\p{M}\p{N}]/gu) || []).map(esc).join('[\\s\\-]*');
  /** a name -> a global regex: a domain literally; an Arabic name with its one-letter prefixes (و ب ل ف ك, ال); a short name (4 letters or
   *  fewer) case-sensitive - as written, or in capitals; a longer one case-insensitive. A name ending in a symbol ("Tech&") may be written
   *  with a space ("Tech &") but not followed by another capitalised word ("Tech & Co Ltd" is another company). */
  const nameRe = (name, o) => {
    const n = L(name).replace(/\s+/g, ' ').trim(); if (n.length < 2) return null;
    if (isDom(n)) return new RegExp('(?<![\\p{L}\\p{N}@.\\-])(?:www\\.)?' + esc(n.toLowerCase()) + '(?![\\p{L}\\p{N}\\-]|\\.[\\p{L}\\p{N}])', 'giu');
    if (AR.test(n)) return new RegExp(B + '(?:ال|[وبلفك])?' + tokRe(n) + E, 'gu');
    const tail = /[^\p{L}\p{M}\p{N}]$/u.test(n) ? '(?![\\p{L}\\p{M}\\p{N}]|\\s+[\\p{Lu}\\p{N}])' : E;
    const alnum = n.replace(/[^\p{L}\p{N}]/gu, '').length;
    if (alnum > 4 && !(o && o.strict)) return new RegExp(B + tokRe(n) + tail, 'giu');
    const forms = new Set();
    if (n === n.toLowerCase()) { if (alnum <= 3) forms.add(n.toUpperCase()); else { forms.add(n[0].toUpperCase() + n.slice(1)); forms.add(n.toUpperCase()); } }
    else { forms.add(n); forms.add(n.toUpperCase()); }
    return new RegExp(B + '(?:' + [...forms].map(tokRe).join('|') + ')' + tail, 'gu');
  };
  /** a name an answer gives a business: a short phrase of capitalised words, not a heading, a category or a field label */
  const DENY = /^(pint-?ae|peppol|uae|ksa|fta|vat|erp|crm|asps?|b2b|b2g|b2c|xml|api|apis|pdf|aed|usd|sar|mof|faq|ceo|cfo|it|ai|ml|saas|sme|smes|ubl|edi|ctc|wps|kyc|gdpr|iso|roi|tco|kpi|kpis|sla|slas|ipcs?|lms|hrms|mvp|poc|rfp|rfq|sow|tdra|cbuae|sca|dfsa|fsra|zatca|gazt|sama|citra|mohre|moec|ded|dld|rera|nesa|adek|khda|dha|doh|mohap|icp|gdrfa|vara|pdpl|nca)$/i;
  // ---- F-53 (AIR P3, 2026-11-06, prod review 2026-10-31): 1,011 of 2,221 "competitors" in production were not businesses: table headings and row
  // labels ("Factor", "Partner Name", "Initial Cost", "Deployment Speed"), bold labels ("Customization:"), plan steps ("Phase 2"), dates ("30 Oct"),
  // price ranges ("AED 20k-100k"), "Yes", regulators, and the platforms the client works on. A name is now refused when it is money, a date or a
  // step, a regulator, a place, an answer word, or made only of heading and category words; a name the answer gives no business signal for (a
  // list label with no domain, no company suffix, no brand-shaped word and no "offers / partner / clients ..." next to it) is not a competitor.
  // The word list and the patterns are mirrored in fix_ai_entities_cache.py (the purge of the stored rows); harness AF4 holds the two together.
  const HEADING_WORDS = ('customization customisation customizations inventory factor factors retention scalability maintenance consideration considerations contingency infrastructure area areas '
    + 'reporting testing retail expansion reconciliation operations operation deployment deployments scale upgrades upgrade milestones milestone criterion criteria phase phases stage stages '
    + 'initial upfront annual monthly yearly speed multi branch access licensing license licenses licence licences red flag flags recommended next evaluate evaluation verify industry industries '
    + 'specific track records record expertise regulatory staff needed structure breakdown drivers driver served differences difference workstream automation governed traditional agentic premise '
    + 'premises category categories expense expenses budget budgets risk risks onboarding performance reliability flexibility usability customer customers user users experience verdict final '
    + 'thoughts takeaway takeaways bottom highlights highlight advantages disadvantages limitations limitation capabilities strengths weaknesses ideal choice choosing choose approach approaches '
    + 'strategy strategies process processes roadmap checklist insights insight alternatives alternative tradeoffs quick facts fact total ownership value warranty uptime managed self premium '
    + 'essentials professional basic advanced edition editions plan plans tier tiers module modules functionality functionalities workflow workflows dashboard dashboards analytics '
    + 'transparency documentation scope duration effort complexity size ease use cases case studies study getting started fit suitability verdicts typical estimated estimate estimates range '
    + 'ranges average minimum maximum factor considerations tips pitfalls mistakes common important notes summary specialized specialised trusted verified preferred registered '
    + 'experienced established independent dedicated popular notable shortlist options examples check assess compare confirm review ensure avoid prioritize prioritise '
    + 'define identify understand request look before after during recurring subscription subscriptions commerce ecommerce rollout rollouts offered included computer vision '
    + 'machine learning deep generative conversational natural language processing off shelf tools community standing name names accreditation accreditations certification certifications strength reputation presence coverage availability '
    + 'bilingual fully hosted authentication target audience residency visibility centralized centralised reduced overhead standout middleware third party edtech integrators '
    + 'implementers consultancies across mandates policy policies heritage distinction selection fees gap control execution relay streamlined independent built '
    // TR28-E (tester report 2026-11-28, M15): the labels production still took for businesses ("Fixed-price", "Human-in-the-loop", "Banking",
    // "Typical Ongoing Operating Expenses", "Common Engagement Models", "On-Ground Engineering", "Implementation Success")
    + 'fixed time material human loop banking procurement communication communications engagement practical budgeting ongoing operating document '
    + 'documents ground true success standalone need rpa phased pilot targeted mid platform operational governance engineering project based retainer focus custom sales revise credit generation automate').split(/\s+/).filter(Boolean);
  const HEADW = new Set(HEADING_WORDS);
  const ANSWER_WORD = /^(yes|no|maybe|none|n\/a|na|tbd|varies|depends|optional|required|included|unlimited|custom)$/i;
  const MONEY = /(?:\b(?:aed|usd|sar|qar|kwd|bhd|omr|egp|inr|pkr|eur|gbp|dhs?|dirhams?|riyals?|rupees?)\b|[$\u20ac\u00a3\u20b9])\s*[\d.,]+|\d[\d.,]*\s*(?:k|m|bn|aed|usd|sar|dhs?|million|billion|thousand)\b/i;
  const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
  const DATE_RE = new RegExp('^(?:\\d{1,2}(?:st|nd|rd|th)?\\s+' + MONTH + '(?:,?\\s+\\d{2,4})?|' + MONTH + '\\s+\\d{1,4}(?:,?\\s+\\d{4})?|(?:q[1-4]|h[12]|fy\\s?\\d{2,4})(?:\\s+\\d{2,4})?)$', 'i');
  const STEP_RE = /^(?:phase|step|stage|tier|level|option|wave|part|week|month|year|day|round|milestone|module|scenario|case|example|type|model|plan)\s*(?:\d+|[ivx]+|[a-d])?$/i;
  const FZ_ONLY = /^(?:dmcc|difc|adgm|dso|jafza|dafza|rakez|ifza|kezad|shams|saif ?zone|hamriyah|dwtc|dic|dmc)$/i;   // a free zone named alone is a place (as a company's suffix it stays)
  const PLACE = /\b(bay|oasis|marina|downtown|district|street|road|tower|towers|island|islands|jumeirah|deira|karama|barsha|internet city|media city|knowledge park|free ?zone|freezone|emirate|province|governorate|county)\b/i;
  const CORP_SFX = /(?:^|\s)(?:llc|l\.l\.c\.?|ltd\.?|limited|inc\.?|corp\.?|corporation|fz-?llc|fze|fzco|fzc|fz|llp|dmcc|jlt|gmbh|plc|pvt|pte|s\.a\.?|ag|bv|technologies|technology|tech|solutions|systems|consulting|consultants|consultancy|services|group|labs|partners|software|global|international|mea|me|accountants|digital|studio|studios|agency|ventures|holding|holdings|infotech|softwares|it)\.?$/i;
  /** a word that describes, labels or heads a section: the category words (GEN), the heading words, the denied acronyms, a number */
  const headingWord = (w) => { const x = low(w).replace(/[^\p{L}\p{N}]/gu, ''); if (!x) return true; if (/^\d+$/.test(x) || DENY.test(x) || STOPW.has(x)) return true; return commonWord(x) || HEADW.has(x) || HEADW.has(x.replace(/s$/, '')) || HEADW.has(x.replace(/(?<=[a-z]{3})(es|ies)$/, '')); };
  /** a name that is never a business: money, a date or a plan step, a regulator, a place, an answer word, or only heading / category words */
  const junkName = (name) => { const n = L(name).replace(/[*_`]+/g, '').replace(/\s+/g, ' ').trim(); if (!n) return true;
    if (MONEY.test(n) || DATE_RE.test(n) || STEP_RE.test(n) || ANSWER_WORD.test(n) || FZ_ONLY.test(n)) return true;
    const w = n.split(/[\s\-\u2013\u2014/]+/).filter(Boolean); if (!w.length) return true;
    // a company suffix after a compound word ("Infotech Solutions": info + tech) is a name; after plain words ("Smart Solutions") it stays a description
    const direct = (x0) => { const x = low(x0).replace(/[^\p{L}\p{N}]/gu, ''); return !x || x.length < 3 || /^\d+$/.test(x) || DENY.test(x) || STOPW.has(x) || GEN.has(x) || GEN.has(x.replace(/s$/, '')) || HEADW.has(x) || HEADW.has(x.replace(/s$/, '')); };
    if (w.every(headingWord) && !(w.length >= 2 && CORP_SFX.test(n) && w.some(x => !direct(x)))) return true;
    if (PLACE.test(n) && !CORP_SFX.test(n)) return true;
    return false; };
  /** a word shaped like a brand: a capital inside it (eduNEXT, OpenCraft, iSys) or a digit beside a letter (10Pearls, Folio3) */
  const brandShaped = (name) => L(name).split(/\s+/).some(x => /\p{Ll}\p{Lu}/u.test(x) || /\p{L}\p{N}|\p{N}\p{L}/u.test(x));
  const BIZ_WORDS = /\b(?:partners?|compan(?:y|ies)|firms?|vendors?|providers?|consultan(?:cy|cies|ts?)|agenc(?:y|ies)|integrators?|resellers?|implementers?|developers?|specialists?|contributors?|founded|headquartered|based\s+in|[a-z]+-based|offices?\s+in|clients?|customers\s+(?:in|across|include)|offers?|offering|provides?|providing|delivers?|known\s+for|speciali[sz]\w*|focus(?:es|ed|ing)?\s+on|helps?|serves?|serving|works?\s+(?:extensively\s+)?with|supports?|gold|certified|premier|accredited|award\w*|years?\s+of|\d+\+?\s+years\b|portfolio|track\s+record|they(?:'ve|\u2019ve|\s+have|\s+are|\s+were)?\s+(?:manage|offer|provide|build|built|deliver|delivered|help|helped|work|worked|speciali[sz]e|focus|serve|support|run|operate|migrated|implemented|deployed|developed)|best\s+for|pricing|priced|per\s+(?:user|month|seat)|\/month|plans?\s+(?:start|from)|free\s+trial|solutions?\s+(?:for|provider)|software\s+(?:for|company)|platform\s+for|app\s+for|tool\s+for|crm\s+for|erp\s+for)\b/i;
  /** the business signal of a name read off a list or an engine's list: a company suffix, a brand-shaped word, or business words in its own description */
  const bizSignal = (name, spans) => CORP_SFX.test(L(name).trim()) || brandShaped(name) || (spans || []).some(t => BIZ_WORDS.test(String(t || '')));
  const nameLike = (name) => {
    const n = L(name).replace(/\s+/g, ' ').trim();
    if (n.length < 2 || n.length > 48 || /[:;,|\\?!]|\.{2}/.test(n) || /(^|\s)(and|or|for|with|in|on|of|the|a|an|to|at|by|vs|versus|&|from|your|our|how|what|why|when)(\s|$)/i.test(n)) return false;
    const w = n.split(' '); if (w.length > 5) return false;
    if (w.every(x => DENY.test(x.replace(/[^\p{L}\p{N}-]/gu, '')) || commonWord(x) || /^\d+$/.test(x))) return false;
    if (junkName(n)) return false;   // F-53
    return w.every(x => /^[\p{Lu}\p{N}]/u.test(x) || /^[\p{Ll}]+\p{Lu}/u.test(x) || AR.test(x));
  };
  const DOMAIN_RE = /(?<![\p{L}\p{N}@-])((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|net|org|io|ai|co|ae|sa|qa|om|kw|bh|eg|uk|de|fr|es|it|nl|in|pk|sg|au|ca|nz|za|br|mx|us|biz|info|tech|app|cloud|global|digital|solutions|consulting|agency|me|network|one|online|site|store|group|eu))(?![\p{L}\p{N}-])/giu;
  const TECH_TERM = /^(asp|ado|vb|dot|c|f|j)\.net$|^(socket|chart|node|vue|next|react|express)\.(io|js)$/i;
  /** the text a reader sees: link targets and footnote markers dropped (they are citations, not names), anchors kept */
  const visible = (text) => String(text || '')
    .replace(/\[\[\d+\]\]\([^)]*\)/g, ' ').replace(/\[\d+\]\((?:https?:)?\/\/[^)]*\)/g, ' ')
    .replace(/\]\((?:https?:)?\/\/[^)\s]*\)/g, ']').replace(/[?&](utm_[a-z]+|srsltid)=[^\s)&\]]*/gi, '').replace(/\[\d+\]/g, ' ');

  // ---- the client's own names (E5) ----
  /** the brand names to look for: the domain, the business name, the owner's brand names, and the domain label only when it is a NAME (5+
   *  letters, not a common or category word: "techand" yes, "payroll" no) */
  const brandNames = (o) => {
    const dom = normD(o && o.domain); const label = dom.split('.')[0] || '';
    const lab = label.replace(/-/g, '');
    const names = [dom, (o && o.business_name) || '', ...((o && o.brand_names) || [])];
    if (lab.length >= 5 && !commonWord(lab)) names.push(label);
    return [...new Set(names.map(x => L(x).replace(/\s+/g, ' ').trim()).filter(x => x.length >= 3))];
  };
  /** names a plan may still carry from before the rule: the bare label of a common-word domain is dropped (payroll.ae -> "payroll") */
  const ownNames = (plan) => { const dom = normD(plan.domain); const label = dom.split('.')[0];
    return [...new Set([dom, ...(plan.brand_names || [])].map(x => L(x).trim()).filter(x => x.length >= 3 && !(low(x) === label && commonWord(label) && low(plan.business_name || '') !== label)))]; };

  /** what a site row says it sells (seo_sites: declared_services, services_json) - the pulse has no site model of its own */
  const servicesOf = (row) => { const r = row || {}; const out = []; const add = (v) => { if (Array.isArray(v)) v.forEach(add); else if (v) String(v).split(/\n|;|\|/).forEach(x => { const t = x.trim(); if (t) out.push(t.slice(0, 120)); }); };
    add(r.services); add(r.declared_services); try { add(JSON.parse(r.services_json || '[]')); } catch (e) {} return [...new Set(out)].slice(0, 30); };
  // ---- the client's platforms: what its services, topics and facts name ----
  const clientText = (plan) => [plan.business_type, ...(plan.services || []), ...(plan.topics || []), plan.business_facts, plan.accreditation].filter(Boolean).map(String).join(' \n ');
  const clientPlatforms = (plan) => { const t = clientText(plan); return PLATFORMS.filter(([, , src, fl]) => new RegExp(src, fl.replace('g', '')).test(t)).map(p => p[0]); };

  // ---- the book of a site: entities learned in earlier runs (seo_cache ai_entities:<site_id>) ----
  const bookOf = (rows, siteId) => { for (const r of (rows || [])) { const j = r && r.json ? r.json : r; if (j && j.key === 'ai_entities:' + siteId) { try { const v = typeof j.value === 'string' ? JSON.parse(j.value) : j.value; return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } } } return {}; };

  // ---- the directory of a site: every known business, one group per business ----
  const DIRS = new Map();
  const dir = (plan, book) => {
    const key = plan.site_id + '|' + plan.domain + '|' + (plan.run_id || '');
    if (DIRS.has(key)) return DIRS.get(key);
    const P = new Map(); const add = (k) => { if (!P.has(k)) P.set(k, k); };
    const find = (k) => { add(k); let r = k; while (P.get(r) !== r) r = P.get(r); let x = k; while (P.get(x) !== r) { const nx = P.get(x); P.set(x, r); x = nx; } return r; };
    const uni = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) P.set(ra, rb); };
    const display = new Map();   // name key -> how it is written
    const aliasCount = new Map();   // domain -> how many names point to it
    const own = regD(plan.domain); const owned = new Set([own, ...((plan.owned_domains || []).map(regD))].filter(Boolean));
    const configured = [...new Set((Array.isArray(plan.configured_competitors) ? plan.configured_competitors : (plan.competitors || [])).map(regD).filter(x => x && !owned.has(x)))];
    const soft = [...new Set((plan.competitors || []).map(regD).filter(x => x && !owned.has(x)))];
    const selfNames = ownNames(plan);
    const selfKeys = new Set(selfNames.map(nn));
    const doms = new Set([...configured, ...soft]);
    const explicit = new Set();
    const nameKey = (n) => 'n:' + nn(n);
    const putName = (n) => { const k = nameKey(n); if (!display.has(k)) display.set(k, L(n).trim()); return k; };
    for (const [n, d] of Object.entries(plan.aliases || {})) { if (!n || selfKeys.has(nn(n))) continue; const k = putName(n); if (d && isDom(normD(d))) { const r = regD(d); if (owned.has(r)) continue; doms.add(r); uni(k, 'd:' + r); explicit.add(k); aliasCount.set(r, (aliasCount.get(r) || 0) + 1); } else add(k); }
    const roleOfBook = new Map();
    for (const [id, e] of Object.entries(book || {})) { if (!e || typeof e !== 'object') continue; const ds = (e.d || []).map(regD).filter(x => x && !owned.has(x)); const anchor = ds.length ? 'd:' + ds[0] : nameKey(id);
      if (!ds.length && !isDom(id)) putName(id); if (isDom(id)) { const r = regD(id); if (!owned.has(r)) { doms.add(r); uni(anchor, 'd:' + r); } }
      for (const d of ds) { doms.add(d); uni(anchor, 'd:' + d); } for (const n of (e.n || [])) { if (!n || selfKeys.has(nn(n))) continue; const k = putName(n); uni(k, anchor); explicit.add(k); }
      if (e.r) roleOfBook.set(anchor, String(e.r)); }
    for (const d of PLAT_DOMS) add('d:' + d);
    for (const d of doms) add('d:' + d);
    // one business on several domains: the same distinctive core label (edicom.com / edicomgroup.com, cleartax.com / cleartax.in)
    const byCore = new Map(); for (const d of [...doms, ...PLAT_DOMS]) { const c = core(d); if (!coreOk(c)) continue; if (byCore.has(c)) uni('d:' + d, 'd:' + byCore.get(c)); else byCore.set(c, d); }
    // a name with no explicit website joins the domain its spelling names (ClearTax -> cleartax.com, Azentio Software -> azentio.com)
    const nameToDom = (n, list) => { const c = nn(n).replace(/&/g, ''); const first = (low(n).split(/[^\p{L}\p{N}]+/u).filter(Boolean)[0]) || '';
      return list.find(d => { const l = labelOf(d), co = core(d); if (commonWord(l) && commonWord(co)) return false;
        return l === c || co === c || (first.length >= 5 && (first === l || first === co)) || (l.length >= 6 && c.startsWith(l)) || (coreOk(co) && co.length >= 5 && c.startsWith(co)); }) || null; };
    for (const k of display.keys()) if (!explicit.has(k)) { const d = nameToDom(display.get(k), [...doms]); if (d) uni(k, 'd:' + d); }
    // the id of a group: the owner's competitor, else the domain most names point to, else a .com, the shortest, the first alphabetically
    const groups = new Map(); for (const k of P.keys()) { const r = find(k); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(k); }
    const idOfRoot = new Map(), membersOf = new Map();
    const pickId = (keys) => { const ds = keys.filter(k => k.startsWith('d:')).map(k => k.slice(2)); if (!ds.length) { const nk = keys.find(k => k.startsWith('n:')); return nk ? display.get(nk) : keys[0]; }
      const conf = ds.find(d => configured.includes(d)); if (conf) return conf;
      return ds.slice().sort((a, b) => (aliasCount.get(b) || 0) - (aliasCount.get(a) || 0) || (/\.com$/.test(b) ? 1 : 0) - (/\.com$/.test(a) ? 1 : 0) || a.length - b.length || a.localeCompare(b))[0]; };
    for (const [r, keys] of groups) { idOfRoot.set(r, pickId(keys)); membersOf.set(r, keys); }
    const scans = [];   // [{ re, root }] - every known business, found by its names and domains
    const roots = new Set();
    for (const [r, keys] of groups) {
      const id = idOfRoot.get(r); const ds = keys.filter(k => k.startsWith('d:')).map(k => k.slice(2));
      const conf = ds.some(d => configured.includes(d)); const softC = ds.some(d => soft.includes(d));
      const names = new Set();
      for (const k of keys) if (k.startsWith('n:')) names.add(display.get(k));
      for (const d of ds) { names.add(d); if (conf || softC) { const l = labelOf(d), co = core(d);
        for (const x of [l, co]) if (x.length >= 3 && !commonWord(x) && (conf || x.length >= 5)) names.add(x); } }
      for (const n of names) { if (!n || selfKeys.has(nn(n))) continue; if (!isDom(n) && !conf && junkName(n)) continue;   // F-53: a stored or learned label that is not a business is never looked for
        if (!isDom(n) && !/\./.test(n) && !conf && !nameLike(n) && !AR.test(n) && !keys.some(k => k === nameKey(n) && explicit.has(k))) continue;
        const re = nameRe(n, { strict: !isDom(n) && n === n.toLowerCase() && n.replace(/[^a-z0-9]/g, '').length <= 4 }); if (re) scans.push({ re, root: r }); }
      roots.add(r); void id;
    }
    for (const [d, , src, fl] of PLATFORMS) scans.push({ re: new RegExp(src, fl), root: find('d:' + d) });
    const selfScans = selfNames.map(n => nameRe(n)).filter(Boolean);
    const cp = new Set(clientPlatforms(plan).map(d => find('d:' + d)));
    const ct = clientText(plan);
    // F-53: the client's own words, as squashed 2-3 word runs ("Open edX" -> openedx; one word alone, "dynamics", names too much), so a domain whose name the client's services or topics use
    // (openedx.org for an Open edX shop) reads as the client's platform, not its rival
    const clientSquash = new Set(); { const ws = low(ct).split(/[^\p{L}\p{N}]+/u).filter(Boolean); for (let i = 0; i < ws.length; i++) for (let k = 2; k <= 3 && i + k <= ws.length; k++) clientSquash.add(ws.slice(i, i + k).join('')); }
    const out = { plan, own, owned, configured, soft, find, idOfRoot, membersOf, display, nameKey, nameToDom, doms, scans, selfScans, selfNames, selfKeys, clientRoots: cp, clientText: ct, clientSquash, roleOfBook, explicit,
      openShop: [...OPEN_PLAT].some(d => clientPlatforms(plan).includes(d)),   // FX-B RB-1: the client builds on an open platform itself
      confRoots: new Set(configured.map(d => find('d:' + d))) };
    DIRS.set(key, out);
    return out;
  };

  // CR17-F: the entity role of a business's sites by the one classifier: software maker / the client's platform -> platform; directory,
  // authority, publisher or platform that ranks -> source; a site the client marked not a competitor -> other; '' when any site is a competitor
  const CMP_TO_ROLE = { software: 'platform', your_platform: 'platform', listing: 'source', authority: 'source', also_ranks: 'source', not_competitor: 'other' };
  const cmpRoleOf = (ds, plan) => { if (typeof CMP !== 'object' || !CMP || !CMP.role || !ds || !ds.length) return '';
    const ctx = { own_domain: (plan && plan.domain) || '', services: (plan && plan.services) || [], topics: (plan && plan.topics) || [], not_competitors: (plan && plan.not_competitors) || [] };
    const roles = ds.map(d => CMP.role(d, ctx).role); if (roles.some(r => r === 'competitor' || r === 'you' || r === 'unknown')) return '';
    return CMP_TO_ROLE[roles[0]] || ''; };

  // ---- the context of one mention ----
  // a sentence ends at . ! ? ; or a line break - not at the dot of "e.g." / "i.e." / "etc." / "Inc." (masked, same length, before the search)
  const maskAbbr = (t) => t.replace(/\b(e\.g|i\.e|etc|vs|approx|inc|ltd|co|no|st)\./gi, (m) => m.replace(/\./g, '_'));
  const sentenceBefore = (vis, at, max) => { const s0 = vis.slice(Math.max(0, at - (max || 140)), at); const s = maskAbbr(s0); let cut = -1; for (const m of s.matchAll(/[.!?;\n]/g)) cut = m.index; return cut >= 0 ? s0.slice(cut + 1) : s0; };
  const sentenceAfter = (vis, end, max) => { const s0 = vis.slice(end, end + (max || 90)); const m = maskAbbr(s0).match(/[.!?;\n]/); return m ? s0.slice(0, m.index) : s0; };
  const REL = /(?:integrat\w*|connect\w*|connectivity|compatib\w*|interoperab\w*|built\s+(?:on|for|with)|runs?\s+on|running\s+on|on\s+top\s+of|plugs?\s+(?:in|into)|plug-?ins?\s+for|add-?ons?\s+for|sync\w*|interfac\w*|works?\s+with|(?:existing|current|legacy)\s+(?:\*\*)?(?:erp|accounting|billing|finance|software|systems?|infrastructure|stack|platforms?|tools?)|(?:erp|accounting|billing|crm)\s+(?:systems?|software|platforms?|tools?)(?:\*\*)?\s*(?:\(|such\s+as|like|e\.g\.|including)|speciali[sz]\w*\s+in|certified\s+(?:in|for|on)|partners?\s+(?:of|for)|resellers?\s+of|implement(?:s|ing|ed|ation\s+of)?|deploy\w*|customi[sz]\w*|migrat\w*\s+(?:to|from)|licen[cs]\w*\s+(?:of|for))/gi;
  const GAP_OK = new Set(['and', 'or', 'e.g', 'eg', 'such', 'as', 'like', 'including', 'the', 'a', 'an', 'your', 'existing', 'current', 'legacy', 'erp', 'software', 'system', 'systems', 'platform', 'platforms',
    'infrastructure', 'accounting', 'billing', 'crm', 'tools', 'stack', 'with', 'etc', 'mainly', 'especially', 'other', 'into', 'to', 'for', 'in', 'on', 'of', 'i.e', 'ie', 'for example', 'example', 'custom', 'cloud', 'finance']);
  const platformBefore = (vis, at) => { const s = sentenceBefore(vis, at, 160); let last = null; for (const m of s.matchAll(REL)) last = m; if (!last) return false;
    const gap = s.slice(last.index + last[0].length); if (gap.length > 90) return false;
    const words = gap.replace(/[*()"'’:,]/g, ' ').split(/\s+/).filter(Boolean);
    return words.every(w => /^[\p{Lu}\p{N}]/u.test(w) || /&$/.test(w) || GAP_OK.has(w.toLowerCase().replace(/\.$/, ''))); };
  const PLAT_AFTER = /^\s*(?:\*\*)?\s*(?:[\p{Lu}\p{N}][\p{L}\p{N}]*\s+){0,3}?(?:(?:gold|silver|certified|solutions?|implementation|authori[sz]ed|official|premier)\s+)*(?:partners?|integrators?|resellers?|implementers?|consultan(?:t|ts|cy|cies)|specialists?|add-?ons?|plug-?ins?|connectors?|integrations?|modules?)(?![\p{L}])/u;
  const platformAfter = (vis, end) => PLAT_AFTER.test(sentenceAfter(vis, end, 60));
  const SRC_BEFORE = /(?:according\s+to|cited\s+by|reported\s+by|sources?:|data\s+from|listed\s+(?:on|in|by)|published\s+(?:by|on|in)|as\s+(?:reported|noted|listed)\s+(?:by|on|in)|via)\s*(?:the\s+)?$/i;
  const SRC_AFTER = /^\s*(?:reports?|reported|notes?|noted|says|said|lists?|listed|ranks?|ranked|publishes?|published|estimates?|found|explains?|writes?)\b/i;

  // ---- one answer -> its entities ----
  const LINE_NAME = [/^\s*#{1,4}\s*(?:\d+[.)]\s*)?(?:\*\*)?([^*\n]+?)(?:\*\*)?\s*$/, /^\s*(?:[-*•]|\d+[.)])\s+(?:\*\*|__)([^*\n]+?)(?:\*\*|__)/, /^\s*(?:\*\*|__)([^*\n]+?)(?:\*\*|__)/,
    /^\s*\|\s*(?:\*\*)?([^|*\n]+?)(?:\*\*)?\s*\|/, /^\s*\d+[.)]\s+([^\n]+?)\s*(?:\s[-–—]\s|$)/];
  const OWN_PHRASE = /(?:formerly(?:\s+known\s+as)?|previously(?:\s+known\s+as)?|now\s+part\s+of|now\s+owned\s+by|acquired\s+by|a\s+subsidiary\s+of|part\s+of)\s+|\(\s*an?\s+(?=[^()]{2,40}?\s+company\s*\))/gi;
  const read = (ans, D) => {
    const plan = D.plan; const text = String(ans.text || ''); const vis = visible(text); const cites = ans.cites || [];
    const isOurs = (h) => { const r = regD(h); return !!r && D.owned.has(r); };
    // local groups for the domains this answer brings
    const local = new Map(); const localRoot = (d) => { const r = regD(d); if (!r) return null; if (D.owned.has(r)) return 'self';
      const known = 'd:' + r; if (D.idOfRoot.has(D.find(known)) && D.membersOf.get(D.find(known)).includes(known)) return D.find(known);
      const c = core(r); if (coreOk(c)) { for (const d of D.doms) if (core(d) === c) return D.find('d:' + d); for (const p of PLAT_DOMS) if (core(p) === c) return D.find('d:' + p); }
      const lk = coreOk(c) ? 'c:' + c : 'd:' + r; if (!local.has(lk)) local.set(lk, { root: 'L:' + lk, doms: new Set() }); local.get(lk).doms.add(r); return 'L:' + lk; };
    const M = [];   // mentions { s, e, root, name }
    const scanRe = (re, root, name) => { re.lastIndex = 0; for (const m of vis.matchAll(re)) { const dm = isDom(m[0]); M.push({ s: m.index, e: m.index + m[0].length, root, name: name || (dm ? normD(m[0]) : m[0]), dom: dm }); } };
    for (const re of D.selfScans) scanRe(re, 'self');
    for (const x of D.scans) scanRe(x.re, x.root);
    // business domains written in the text (an anchor, a bare address); a framework is not one
    DOMAIN_RE.lastIndex = 0;
    for (const m of vis.matchAll(DOMAIN_RE)) { const d = normD(m[1]); if (TECH_TERM.test(d) || !/\.[a-z]{2,}$/.test(d)) continue; const r = localRoot(d); if (r) M.push({ s: m.index, e: m.index + m[0].length, root: r, name: d, dom: true }); }
    // names the engine itself lists (ChatGPT / Gemini brand entities), and the leading names of list items and table rows
    // F-53: a name that is a platform plus tier or category words ("SAP S/4HANA Cloud", "Business Central Premium", "Managed Open edX") is that platform
    const platOf = (n) => { for (const [d, , src, fl] of PLATFORMS) { const re = new RegExp(src, fl.replace('g', '')); const m = L(n).match(re); if (!m) continue;
      const rest = (L(n).slice(0, m.index) + ' ' + L(n).slice(m.index + m[0].length)).split(/[\s\-()/&,]+/).filter(Boolean); if (rest.every(headingWord)) return d; } return null; };
    const nameRoot = (n) => { const k = D.nameKey(n); if (D.selfKeys.has(nn(n))) return 'self'; if (D.display.has(k)) return D.find(k);
      { const pd = platOf(n); if (pd) return D.find('d:' + pd); }
      const d = D.nameToDom(n, [...D.doms, ...PLAT_DOMS, ...[...local.values()].flatMap(x => [...x.doms])]); if (d) return localRoot(d); return 'N:' + nn(n); };
    const listNames = [];
    // F-53: a table's header row is never a name, and its first column says what the rows are: businesses ("Partner Name", "Company", "Provider")
    // or something else ("Factor", "Feature", "Cost item"), whose row labels are then not names at all. With no header the rows are judged as before.
    const SEP = /^\s*\|?\s*:?-{2,}/; const BIZ_HEAD = /\b(partner|company|companies|vendor|provider|firm|consultan\w*|agency|integrator|name|brand|platform|solution|tool|software|product|option|implementer|reseller|business)s?\b/i;
    // and the line that introduces a list says what its items are: businesses ("A few options in the Islamabad market:", "Top partners in the UAE")
    // or criteria ("Factors to consider when choosing a partner:"); the items of a business list carry that signal.
    const BIZ_INTRO = /\b(options|compan(?:y|ies)|providers?|vendors?|firms?|partners?|agencies|consultanc(?:y|ies)|integrators?|tools|platforms|alternatives|shortlist|players|contenders|worth\s+(?:evaluating|considering|a\s+look))\b/i;
    const NOT_BIZ_INTRO = /\b(factors?|criteria|considerations|questions?|steps?|tips|checklist|red\s+flags?|mistakes|things\s+to|look\s+for|evaluat\w*|features?|benefits|costs?|phases?|pros|cons)\b/i;
    const LIST_ITEM = /^\s*(?:[-*\u2022]|\d+[.)])\s+/;
    { let off = 0; const LINES = vis.split('\n'); let tableBiz = null; let introBiz = false;
      for (let li = 0; li < LINES.length; li++) { const line = LINES[li]; const isRow = /^\s*\|/.test(line); const isItem = LIST_ITEM.test(line);
      if (!isRow) tableBiz = null;
      // a heading decides for what follows it; another line decides only when it says something either way
      if (!isRow && !isItem && line.trim()) { const yes = BIZ_INTRO.test(line) && !NOT_BIZ_INTRO.test(line), no = NOT_BIZ_INTRO.test(line); if (/^\s*#/.test(line) || yes || no) introBiz = yes; }
      if (isRow && !SEP.test(line) && li + 1 < LINES.length && SEP.test(LINES[li + 1])) { const head = (line.match(/^\s*\|\s*([^|]*)\|/) || [])[1] || ''; tableBiz = BIZ_HEAD.test(head.replace(/[*_]+/g, '')); off += line.length + 1; continue; }
      if (isRow && tableBiz === false) { off += line.length + 1; continue; }
      if (!SEP.test(line)) for (const re of LINE_NAME) { const m = line.match(re); if (!m) continue; let raw = m[1];
        // F-53: a bold label ending in a colon ("**Overview:**", "**Customization:**") is a label, unless what follows it describes a business
        // ("**Ravelin (by Sable):** One of the leading Open edX service providers"): then the label is the business's name
        let colonBiz = false;
        // (and the label itself looks like a name: a "(by X)" owner, a company suffix, a brand-shaped word, or an item of a list introduced as businesses;
        // "**Bilingual Support:** providers who offer it" is a criterion, however business-like its description)
        if (/:\s*$/.test(raw) || (re !== LINE_NAME[4] && re !== LINE_NAME[3] && /:/.test(raw))) { const lab = raw.replace(/:\s*$/, '').replace(/[*_]+/g, '').trim();
          const named0 = /\((?:by|from|part of)\s+[^()]+\)\s*$/i.test(lab) || CORP_SFX.test(lab.replace(/\s*\([^()]*\)\s*$/, '')) || brandShaped(lab) || (isItem && introBiz);
          if (!(/:\s*$/.test(raw) && named0 && BIZ_WORDS.test(line.slice(line.indexOf(m[0]) + m[0].length)))) break; raw = lab; colonBiz = true; }
        raw = raw.replace(/^\s*\d+[.)]\s+/, '');   // F-53: "3. Cubite" is Cubite (a numbered item inside the bold)
        raw = raw.split(/\s[-–—]\s|:|,|\s\|/)[0].replace(/[*_]+/g, '').trim();
        const par = raw.match(/^(.*?)\s*\(([^()]+)\)\s*$/); let name = par ? par[1].trim() : raw; const alt = par && !/^(formerly|previously|now|a |an |part|owned|acquired|by )/i.test(par[2]) ? par[2].trim() : '';
        if (!nameLike(name)) { if (alt && nameLike(alt)) name = alt; else break; }
        const at = off + Math.max(0, line.indexOf(name)); listNames.push({ name, alt: alt && nameLike(alt) ? alt : '', at, lineEnd: off + line.length, sig: (isRow && tableBiz === true) || (isItem && introBiz) || colonBiz }); break; }
      off += line.length + 1; } }
    for (const x of listNames) { let root = nameRoot(x.name); if (root.startsWith('N:') && x.alt) { const r2 = nameRoot(x.alt); if (!r2.startsWith('N:')) root = r2; }
      // the website on the item's line or the lines under it, until the next item
      const next = listNames.find(y => y.at > x.at); const span = vis.slice(x.at, next ? next.at : Math.min(vis.length, x.at + 320));
      DOMAIN_RE.lastIndex = 0; const dm = [...span.matchAll(DOMAIN_RE)].map(m => normD(m[1])).find(d => !TECH_TERM.test(d) && !PLAT_DOMS.has(regD(d)) && kindOfDomain(d) === 'site');   // F-53: a partner directory or platform page linked on the item (openedx.org/partners/...) is where the item is listed, not its website
      x.root = root; x.dom = dm || '';
      M.push({ s: x.at, e: x.at + x.name.length, root, name: x.name, list: true, span: span.slice(x.name.length, 400), sig: !!x.sig }); }
    for (const n of (ans.entities || [])) { const name = L(n).trim(); if (!name) continue; const root = nameRoot(name); if (root.startsWith('N:') && !nameLike(name)) continue;
      const re = nameRe(name); let hit = false; if (re) { re.lastIndex = 0; for (const m of vis.matchAll(re)) { M.push({ s: m.index, e: m.index + m[0].length, root, name, span: sentenceAfter(vis, m.index + m[0].length, 200), sig: true }); hit = true; } }
      if (!hit) M.push({ s: 1e8 + M.length, e: 1e8 + M.length, root, name, engine_list: true, sig: true }); }   // F-53: the engine's own list of brands is a business signal (junk names are refused before)
    // a name inside a longer name of ANOTHER business is not a mention ("Oracle" in "Oracle NetSuite")
    M.sort((a, b) => (b.e - b.s) - (a.e - a.s) || a.s - b.s);
    const kept = []; for (const m of M) { if (kept.some(k => k.root !== m.root && m.s < k.e && k.s < m.e && m.s < 1e8)) continue; kept.push(m); }
    // one business: union-find over the roots of this answer
    const U = new Map(); const uf = (k) => { if (!U.has(k)) U.set(k, k); let r = k; while (U.get(r) !== r) r = U.get(r); return r; };
    const join = (a, b) => { if (a === 'self' || b === 'self') return; const ra = uf(a), rb = uf(b); if (ra !== rb) U.set(ra, rb); };
    for (const x of listNames) if (x.dom && x.root !== 'self') { const r = localRoot(x.dom); const known = (k) => !String(k).startsWith('N:') && !String(k).startsWith('L:');
      if (r && r !== 'self' && !(known(r) && known(x.root) && r !== x.root)) join(x.root, r); }
    OWN_PHRASE.lastIndex = 0;
    for (const m of vis.matchAll(OWN_PHRASE)) { const a = m.index, z = m.index + m[0].length;
      const left = kept.filter(k => k.e <= a && a - k.e <= 12 && k.s < 1e8).sort((p, q) => q.e - p.e)[0]; const right = kept.filter(k => k.s >= z && k.s - z <= 8).sort((p, q) => p.s - q.s)[0];
      if (left && right && left.root !== right.root) join(left.root, right.root); }
    // entities
    const ents = new Map();
    const ent = (root) => { const r = root === 'self' ? 'self' : uf(root); if (!ents.has(r)) ents.set(r, { r, roots: new Set(), mentions: [], cited: false, cites: [] }); const e = ents.get(r); e.roots.add(root); return e; };
    for (const m of kept) ent(m.root).mentions.push(m);
    const ourUrls = [];
    for (const c of cites) { const h = c.host || hostOf(c.url); if (!h) continue; if (isOurs(h)) { const e = ent('self'); e.cited = true; if (c.url) ourUrls.push(c.url); continue; }
      const r = localRoot(h); if (!r) continue; const e = ent(r); e.cited = true; e.cites.push(c); }
    // what is known about each entity: its id, domains, names, kind
    const domsOf = (e) => { const out = new Set(); for (const root of e.roots) { if (String(root).startsWith('L:')) { for (const v of local.values()) if (v.root === root) v.doms.forEach(d => out.add(d)); }
      else if (D.membersOf.has(root)) D.membersOf.get(root).filter(k => k.startsWith('d:')).forEach(k => out.add(k.slice(2))); } for (const m of e.mentions) if (m.dom) out.add(regD(m.name)); for (const c of e.cites) out.add(regD(c.host || hostOf(c.url))); return [...out].filter(Boolean); };
    const idOf = (e, ds) => { for (const root of e.roots) if (D.idOfRoot.has(root) && /\./.test(D.idOfRoot.get(root))) return D.idOfRoot.get(root);
      if (ds.length) return ds.slice().sort((a, b) => (D.configured.includes(b) ? 1 : 0) - (D.configured.includes(a) ? 1 : 0) || (/\.com$/.test(b) ? 1 : 0) - (/\.com$/.test(a) ? 1 : 0) || a.length - b.length || a.localeCompare(b))[0];
      for (const root of e.roots) if (D.idOfRoot.has(root)) return D.idOfRoot.get(root);
      const n = e.mentions.find(m => !m.dom); return n ? L(n.name).replace(/\s+/g, ' ').trim() : ''; };
    const list = [];
    for (const e of ents.values()) {
      const named = e.mentions.filter(m => m.s < 1e8 || m.engine_list);
      const at = named.length ? Math.min(...named.map(m => m.s)) : Infinity;
      if (e.r === 'self') { list.push({ id: normD(plan.domain), name: (plan.business_name || D.selfNames.find(x => !isDom(x)) || plan.domain), role: 'self', at, cited: e.cited, named: named.length > 0, domains: [D.own] }); continue; }
      const ds = domsOf(e); const id = idOf(e, ds); if (!id) continue;
      const name = (named.find(m => !m.dom && m.s < 1e8) || named.find(m => !m.dom) || {}).name || (ds[0] || id);
      const rootsF = [...e.roots].map(r => String(r));
      const isConf = rootsF.some(r => D.confRoots.has(r)) || ds.some(d => D.configured.includes(d));
      const isClientPlat = rootsF.some(r => D.clientRoots.has(r)) || (named.some(m => !m.dom && m.name.length >= 5 && D.clientText && nameRe(m.name) && nameRe(m.name).test(D.clientText)))
        || ds.some(d => { const l = labelOf(d); return l.length >= 5 && !commonWord(l) && !!D.clientSquash && D.clientSquash.has(l); });   // F-53: a domain the client's own words name
      const kinds = new Set(ds.map(kindOfDomain)); const names = named.map(m => m.name);
      const srcKind = [...kinds].some(k => SOURCE_KINDS.has(k)) && !ds.some(d => kindOfDomain(d) === 'site' && named.some(m => m.dom && regD(m.name) === d)) || names.some(n => NAME_SRC.test(n));
      const otherKind = (kinds.has('other') && !kinds.has('site')) || names.some(n => NAME_OTHER.test(L(n).trim()));
      let role;
      const cr = cmpRoleOf(ds, D.plan);   // CR17-F: the one role of its sites ('' = a business, or no site known)
      if (isConf) role = 'competitor';
      else if (cr) role = cr;
      else if (!named.length) role = isClientPlat ? 'platform' : 'source';
      else if (srcKind) role = 'source';
      else if (otherKind) role = 'other';
      else if (isClientPlat || (D.openShop && ds.some(d => OPEN_PLAT.has(d)))) role = 'platform';   // FX-B RB-1: an open platform only for a client on one
      else if (named.filter(m => m.s < 1e8).length && named.filter(m => m.s < 1e8).every(m => platformBefore(vis, m.s) || platformAfter(vis, m.e))) role = 'platform';
      else if (named.filter(m => m.s < 1e8).length && named.filter(m => m.s < 1e8).every(m => SRC_BEFORE.test(vis.slice(Math.max(0, m.s - 40), m.s)) || SRC_AFTER.test(vis.slice(m.e, m.e + 30)))) role = 'source';
      else if (ds.length || nameLike(name) || AR.test(name) || rootsF.some(r => D.explicit.has(r)))
        // F-53: a name nothing else knows (no domain, not configured, not learned) is a competitor only with a business signal
        role = (!ds.length && rootsF.length && rootsF.every(r => r.startsWith('N:')) && !named.some(m => m.sig) && !bizSignal(name, named.map(m => m.span))) ? 'other' : 'competitor';
      else role = 'other';
      list.push({ id, name: L(name).replace(/\s+/g, ' ').trim().slice(0, 60), role, at, cited: e.cited, named: named.length > 0, domains: ds });
    }
    // two entities with one id (a learned alias and a local domain met separately) are one
    const byId = new Map(); for (const x of list) { const k = low(x.id); const y = byId.get(k); if (!y) { byId.set(k, x); continue; }
      y.at = Math.min(y.at, x.at); y.cited = y.cited || x.cited; y.named = y.named || x.named; y.domains = [...new Set([...y.domains, ...x.domains])];
      const rank = { self: 5, competitor: 4, platform: 3, source: 2, other: 1 }; if (rank[x.role] > rank[y.role]) y.role = x.role; }
    const all = [...byId.values()].sort((a, b) => a.at - b.at);
    let pos = 0; for (const x of all) x.position = (x.role === 'self' || x.role === 'competitor') && x.named && x.at < Infinity ? ++pos : null;
    const self = all.find(x => x.role === 'self') || null;
    const named = !!(self && self.named);
    return { vis, named, cited: !!(self && self.cited), position: named ? self.position : null, ourAt: named ? self.at : -1, ourUrls,
      entities: all.map(x => ({ id: x.id, name: x.name, role: x.role, position: x.position, cited: !!x.cited, at: x.at, domains: x.domains })) };
  };

  /** the stored / in-memory form of a row's entities (F1b and the app read this) */
  const compact = (ents) => (ents || []).slice(0, 16).map(x => ({ id: String(x.id).slice(0, 80), name: String(x.name || '').slice(0, 60), role: x.role, position: x.position == null ? null : Number(x.position), cited: !!x.cited }));
  const entitiesOf = (row) => { if (row && Array.isArray(row.entities)) return row.entities; try { const v = JSON.parse((row && row.entities_json) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  /** two ids name one business (subdomain, country / brand variant) */
  const sameEntity = (a, b) => { if (!a || !b) return false; if (low(a) === low(b)) return true; if (!isDom(a) || !isDom(b)) return false; const ra = regD(a), rb = regD(b); if (ra === rb) return true; const ca = core(ra); return coreOk(ca) && ca === core(rb); };

  // ---- E10: a question that names another vendor ----
  /** the first company a question names that is not the client's own (its brand, or a platform its services name): { name, why } or null */
  const vendorIn = (text, o) => {
    const t = L(text); const plan = { site_id: (o && o.site_id) || 'q', domain: (o && o.domain) || '', business_name: (o && o.business_name) || '', brand_names: (o && o.brand_names) || [],
      competitors: (o && o.competitors) || [], configured_competitors: (o && o.configured_competitors) || (o && o.competitors) || [], aliases: (o && o.aliases) || {}, services: (o && o.services) || [], topics: (o && o.topics) || [], business_facts: (o && o.business_facts) || '' };
    const D = dir(plan, (o && o.book) || {});
    const hits = [];
    for (const x of D.scans) { x.re.lastIndex = 0; const m = x.re.exec(t); if (!m) continue; if (D.clientRoots.has(x.root) && !D.confRoots.has(x.root)) continue;
      const role = D.roleOfBook.get(x.root); if (role && role !== 'competitor' && !D.confRoots.has(x.root)) continue;
      hits.push({ at: m.index, name: m[0], why: D.confRoots.has(x.root) ? 'a competitor you track' : PLAT_DOMS.has(D.idOfRoot.get(x.root)) ? 'another vendor\'s product' : 'a business AI names for this topic' }); }
    for (const n of ((o && o.vendors) || [])) { if (!n || D.selfKeys.has(nn(n)) || nn(n).length < 3) continue; const re = nameRe(n); if (!re) continue; re.lastIndex = 0; const m = re.exec(t); if (m && !(D.clientText && nameRe(n).test(D.clientText))) hits.push({ at: m.index, name: m[0], why: 'a company AI names for this topic' }); }
    hits.sort((a, b) => a.at - b.at); return hits[0] || null;
  };

  // ---- E16: one wrong claim, one key, whatever the wording ----
  const CLAIM_STOP = new Set([...STOPW, 'based', 'located', 'headquartered', 'company', 'firm', 'business', 'provider', 'it', 'its', 'they', 'their', 'this', 'that', 'which', 'who', 'has', 'have', 'was', 'were', 'be', 'been', 'as', 'also', 'only', 'offers', 'offer', 'provides', 'provide']);
  const stems = (s) => new Set(low(s).replace(/[’']/g, '').split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1 && !CLAIM_STOP.has(w)).map(w => w.length > 4 ? w.replace(/(ings|ing|ies|ers|er|ed|es|s)$/, '') : w));
  const jac = (a, b) => { if (!a.size && !b.size) return 1; let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i); };
  const splitIssue = (t) => { const s = String(t || ''); const i = s.indexOf(' → '); return i >= 0 ? [s.slice(0, i), s.slice(i + 3).replace(/^[\p{L} ]{2,30}:\s*/u, '')] : [s, '']; };   // the fact side without its fact-sheet label ("City: Dubai" = "Dubai")
  /** the same wrong claim: it contradicts the same fact (the correct side) and says it in overlapping words (Jaccard >= 0.5 on stems) */
  const sameClaim = (a, b) => { const [ca, fa] = splitIssue(a), [cb, fb] = splitIssue(b); const F1 = stems(fa), F2 = stems(fb);
    if ((F1.size || F2.size) && jac(F1, F2) < 0.6) return false; return jac(stems(ca), stems(cb)) >= 0.5; };
  const claimKey = (t) => { const [c, f] = splitIssue(t); return [...stems(f)].sort().join(' ') + '|' + [...stems(c)].sort().join(' '); };

  return { RULE, servicesOf, L, low, normD, regD, hostOf, labelOf, core, commonWord, nameLike, junkName, bizSignal, HEADING_WORDS, nameRe, visible, kindOfDomain, brandNames, ownNames, clientPlatforms, bookOf, dir, read, compact, entitiesOf, sameEntity, vendorIn, sameClaim, claimKey, PLATFORMS };
})();
// ---- W2-E1 (2026-10-23, docs/ai-visibility-2026-10-23/WAVE2_CONTRACTS.md §1 §2, fixes/W2-E1.md): the answer-level data every engine call
// already returns and the tracker used to throw away. Inlined (AAD) into Parse AI Answers (weekly and pulse), Analyst Jobs, Apply Analysis,
// AI Metrics, AI Report and Prompt Jobs by build_monitors.py (placeholder AI_ANSWER_DATA).
//   per answer (seo_ai_answers): the full answer text (capped at 12,000 characters, the analyst re-reads it in a run's last part when the part
//     that paid for it died before its analysis), every source cited in order (cited_json), the pages the engine READ but did not cite
//     (retrieved_json: the ChatGPT interface's search_results minus its sources), the searches it ran (fanout_json), product cards
//     (products_json: ChatGPT chat_gpt_products, AI Mode / AI Overview ai_overview_shopping), ads (ads_json: ChatGPT chat_gpt_ad, AI Mode
//     ai_overview_paid), local-business cards (local_json: ChatGPT chat_gpt_local_businesses) and the model the response reports.
//     An empty list '[]' is "the engine can show these and showed none"; '' is "this engine does not report them" (or an older row).
//   per run (seo_ai_visibility): urls_json (your pages read / cited, the page cited instead), sources_json (rule-based source types, first /
//     last seen, half-life from stored history), shopping_json (trigger rate with n; "no shopping results", never 0%), ads_local_json.
// No URL constructor in the n8n sandbox: hosts are read with a regex.
const AAD = (() => {
  const TEXT_CAP = 12000, LIST_CAP = 40, FANOUT_CAP = 20;
  const S = (v) => v == null ? '' : String(v);
  const tb = (v) => v === true || S(v) === 'true';
  const hostOf = (u) => { const m = S(u).match(/^https?:\/\/(?:[^@\/?#]*@)?([^\/?#:]+)/i); return m ? m[1].toLowerCase().replace(/^www\d?\./, '') : ''; };
  const normH = (h) => S(h).toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\d?\./, '').replace(/[\/?#:].*$/, '');
  const TRACK = /^(utm_[a-z_]*|srsltid|gclid|gbraid|wbraid|dclid|fbclid|msclkid|yclid|twclid|igshid|mc_cid|mc_eid|ref|ref_src|referrer|_hsenc|_hsmi|hsa_[a-z]+|spm|at_[a-z_]+)$/i;
  const clean = (u) => { const s = S(u).trim(); const m = s.match(/^(https?):\/\/([^/?#]+)([^?#]*)(\?[^#]*)?/i); if (!m) return s.replace(/#.*$/, '');
    const q = (m[4] || '').replace(/^\?/, '').split('&').filter(kv => kv && !TRACK.test(kv.split('=')[0])).join('&');
    return m[1].toLowerCase() + '://' + m[2].toLowerCase().replace(/^www\./, '').replace(/:(?:80|443)$/, '') + (m[3] || '/') + (q ? '?' + q : ''); };
  const SL2 = /^(co|com|org|net|gov|ac|edu|ltd|plc|sch|nic|mil|go|or|ne|gob|gouv)\.[a-z]{2}$/;
  const regD = (h) => { const x = normH(h); const p = x.split('.').filter(Boolean); if (p.length <= 2) return p.join('.'); return SL2.test(p.slice(-2).join('.')) ? p.slice(-3).join('.') : p.slice(-2).join('.'); };
  const J = (v, d) => { if (v && typeof v === 'object') return v; if (v == null || v === '') return d; try { const x = JSON.parse(String(v)); return x == null ? d : x; } catch (e) { return d; } };
  const pctOf = (a, b) => b ? Math.round(1000 * a / b) / 10 : null;
  const wilson = (k, n) => { if (!n) return null; const z = 1.96, p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
    return [Math.max(0, Math.round(1000 * (c - h)) / 10), Math.min(100, Math.round(1000 * (c + h)) / 10)]; };
  const num = (v) => { const x = Number(v); return v == null || v === '' || !Number.isFinite(x) ? null : x; };
  // the answer's full text: whitespace normalised (runs of spaces / tabs to one, 3+ line breaks to 2: the list structure the analyst and
  // the app read stays), capped at TEXT_CAP characters
  const textOf = (t) => { const s = S(t).replace(/\r\n?/g, '\n').replace(/[ \t\f\v ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return { text: s.slice(0, TEXT_CAP), cut: s.length > TEXT_CAP, len: s.length }; };

  // ---- which engines report what (an engine that cannot show a thing stores '', never '[]') ----
  const SHOWS = { products: new Set(['chatgpt', 'ai_mode', 'ai_overview']), ads: new Set(['chatgpt', 'ai_mode', 'ai_overview']), local: new Set(['chatgpt']), retrieved: new Set(['chatgpt']) };
  const isScraper = (engine, res) => engine === 'chatgpt' || (engine === 'gemini' && !!res && (res.markdown != null || (res.items || []).some(x => /^gemini_/.test(S(x && x.type)))));

  /** One answer's data (WAVE2_CONTRACTS §1). ctx: { engine, res (the task result), answered, text, cites [{url, host, title}], fanout [..],
   *  isOurs(host), ownNames [lower-case brand names], entities (AIE.read(...).entities), sameEntity, kindOfDomain } */
  const answerFields = (ctx) => {
    const c = ctx || {}; const e = S(c.engine); const res = c.res || null;
    const empty = { answer_text: '', cited_json: '', retrieved_json: '', fanout_json: '', products_json: '', ads_json: '', local_json: '', model: '', detail_json: '' };
    if (!c.answered || !res) return { ...empty, model: res ? S(res.model || res.model_name).slice(0, 80) : '' };
    const isOurs = typeof c.isOurs === 'function' ? c.isOurs : () => false;
    const own = (c.ownNames || []).map(x => S(x).toLowerCase()).filter(x => x.length >= 3);
    const ents = Array.isArray(c.entities) ? c.entities : [];
    const same = typeof c.sameEntity === 'function' ? c.sameEntity : (a, b) => regD(a) === regD(b);
    const entityOf = (host) => { const h = normH(host); if (!h) return { id: '', role: '' }; if (isOurs(h)) return { id: regD(h), role: 'self' };
      const r = regD(h); const x = ents.find(en => en && en.id && /\./.test(S(en.id)) && same(en.id, r)); return x ? { id: S(x.id), role: S(x.role) || 'source' } : { id: r, role: 'source' }; };
    const ownName = (s) => { const t = S(s).toLowerCase(); return !!t && own.some(n => t === n || (n.length >= 5 && t.indexOf(n) >= 0)); };
    const T = textOf(c.text);
    // every source cited, in order (1-based), one entry per page
    const seen = new Set(); const cited = [];
    for (const x of (c.cites || [])) { const url = x && x.url ? clean(x.url).slice(0, 300) : ''; const host = normH((x && x.host) || hostOf(url)); if (!host && !url) continue;
      const k = url || ('host:' + host); if (seen.has(k)) continue; seen.add(k); const en = entityOf(host);
      cited.push({ url, host, entity_id: en.id, role: en.role, position: cited.length + 1 }); if (cited.length >= LIST_CAP) break; }
    const citedUrls = new Set(cited.map(x => x.url).filter(Boolean));
    // pages the engine read but did not cite: the ChatGPT interface returns everything it retrieved (search_results) beside what it cited
    let retrieved = null;
    if (SHOWS.retrieved.has(e) && isScraper(e, res)) { retrieved = []; const rs = new Set();
      for (const x of (Array.isArray(res.search_results) ? res.search_results : [])) { const url = x && x.url ? clean(x.url).slice(0, 300) : ''; if (!url || citedUrls.has(url) || rs.has(url)) continue; rs.add(url);
        const host = normH(hostOf(url) || (x && x.domain)); retrieved.push({ url, host, entity_id: entityOf(host).id }); if (retrieved.length >= LIST_CAP) break; } }
    const fanout = Array.isArray(c.fanout) ? [...new Set(c.fanout.map(q => S(q).replace(/\s+/g, ' ').trim().slice(0, 200)).filter(Boolean))].slice(0, FANOUT_CAP) : [];
    const items = Array.isArray(res.items) ? res.items : [];
    const ao = items.find(x => x && x.type === 'ai_overview') || null;
    const sub = ao && Array.isArray(ao.items) ? ao.items : [];
    // product cards: ChatGPT's carousel (chat_gpt_products) and Google's shopping block inside the AI answer (ai_overview_shopping)
    let products = null;
    if (SHOWS.products.has(e) && (e === 'chatgpt' ? isScraper(e, res) : !!ao)) { products = [];
      const groups = e === 'chatgpt' ? [...items.filter(x => x && x.type === 'chat_gpt_products'), ...(Array.isArray(res.chat_gpt_products) ? [{ items: res.chat_gpt_products }] : [])] : sub.filter(x => x && x.type === 'ai_overview_shopping');
      for (const g of groups) for (const p of (Array.isArray(g.items) ? g.items : [])) { if (!p) continue;
        const url = p.url ? clean(p.url).slice(0, 300) : ''; const host = normH(p.domain || hostOf(url));
        const merchant = S(e === 'chatgpt' ? (p.merchants || p.merchant || p.seller || host) : (p.seller || p.marketplace || host)).replace(/\s+/g, ' ').trim().slice(0, 80);
        const pr = p.price && typeof p.price === 'object' ? p.price : null;
        const price = pr ? num(pr.current != null ? pr.current : pr.max_value) : num(p.price);
        const currency = S(pr ? pr.currency : p.currency).slice(0, 8);
        const en = entityOf(host);
        products.push({ title: S(p.title).replace(/\s+/g, ' ').trim().slice(0, 160), merchant, price, currency, url, position: products.length + 1, entity_id: en.id, own: (!!host && isOurs(host)) || ownName(merchant) });
        if (products.length >= LIST_CAP) break; } }
    // ads: ChatGPT's ad unit (is_rendered: false = in the response but not shown) and the paid block inside Google's AI answer
    let ads = null;
    if (SHOWS.ads.has(e) && (e === 'chatgpt' ? isScraper(e, res) : !!ao)) { ads = [];
      if (e === 'chatgpt') for (const a of items.filter(x => x && x.type === 'chat_gpt_ad')) { const adv = a.advertiser || {}; const url = clean(a.url || adv.url || '').slice(0, 300); const host = normH(a.domain || hostOf(url) || hostOf(adv.url));
        ads.push({ advertiser: S(adv.name || a.title || host).slice(0, 80), url, host, rendered: a.is_rendered !== false }); }
      else for (const g of sub.filter(x => x && x.type === 'ai_overview_paid')) for (const a of (Array.isArray(g.items) ? g.items : [])) { if (!a) continue; const url = clean(a.url || '').slice(0, 300); const host = normH(a.domain || hostOf(url));
        ads.push({ advertiser: S(a.website_name || a.title || host).slice(0, 80), url, host, rendered: true }); }
      ads = ads.slice(0, 12); }
    // local-business cards (ChatGPT)
    let local = null;
    if (SHOWS.local.has(e) && isScraper(e, res)) { local = [];
      for (const g of items.filter(x => x && x.type === 'chat_gpt_local_businesses')) for (const b of (Array.isArray(g.items) ? g.items : [])) { if (!b) continue; const url = clean(b.url || '').slice(0, 300); const host = normH(b.domain || hostOf(url));
        local.push({ name: S(b.title || b.name).replace(/\s+/g, ' ').trim().slice(0, 100), url, host, position: local.length + 1, own: (!!host && isOurs(host)) || ownName(b.title || b.name) }); }
      local = local.slice(0, 20); }
    const detail = { v: 1, answer_len: T.len }; if (T.cut) detail.answer_cut = true;
    return { answer_text: T.text, cited_json: JSON.stringify(cited), retrieved_json: retrieved ? JSON.stringify(retrieved) : '',
      fanout_json: (res.fan_out_queries !== undefined || fanout.length) ? JSON.stringify(fanout) : '',
      products_json: products ? JSON.stringify(products) : '', ads_json: ads ? JSON.stringify(ads) : '', local_json: local ? JSON.stringify(local) : '',
      model: S(res.model || res.model_name).slice(0, 80), detail_json: JSON.stringify(detail) };
  };

  // ---- the analyst's mark (detail_json.analysed) and a stored row read back (Load AI Run Answers: strings for booleans and numbers) ----
  const analysed = (r) => !!J(r && r.detail_json, {}).analysed;
  const markAnalysed = (detailJson) => { const d = J(detailJson, {}); d.v = d.v || 1; d.analysed = true; return JSON.stringify(d); };
  const fromStored = (r) => ({ ...r, answered: tb(r.answered), mentioned: tb(r.mentioned), cited: tb(r.cited), named: r.named === '' || r.named == null ? r.named : tb(r.named),
    rank: Number(r.rank) || 0, position: num(r.position), cost: Number(r.cost) || 0, _text: S(r.answer_text), _stored: true });

  // ---- source types (rule-based; MARKET_RND §3.1 gap 11). Typed on the FULL host (community.x.com is a forum), keyed by registrable domain ----
  const T_GOV = /\.gov(\.[a-z]{2,3})?$|(^|\.)gov\.[a-z]{2}$|(^|\.)(gouv|gob|go|gv|govt|gc)\.[a-z]{2}$|\.mil(\.[a-z]{2})?$|(^|\.)u\.ae$|\.int$|(^|\.)europa\.eu$|(^|\.)(canada\.ca|admin\.ch|bund\.de|service-public\.fr|nhs\.uk|usa\.gov)$|(^|\.)(difc|adgm|dmcc|dafz|dafza|jafza|rakez|dso|ifza|shams|kezad|dwtc|dubaided|saifzone|dubaichamber|abudhabichamber)\.(com|ae|org)$|(^|\.)[a-z]{3,}fz\.(ae|com)$|freezone/i;
  const T_REF = /(^|\.)(wikipedia|wikimedia|wikidata|wiktionary|britannica|investopedia|merriam-webster|dictionary|thefreedictionary|collinsdictionary|arxiv|researchgate|jstor|sciencedirect|springer|semanticscholar|ssrn|w3|iso|ieee|ietf|openstax|khanacademy|plato\.stanford)\.[a-z.]+$|(^|\.)scholar\.google\.[a-z.]+$|(^|\.)developer\.mozilla\.org$|\.edu(\.[a-z]{2})?$|(^|\.)ac\.[a-z]{2}$/i;
  const T_UGC = /(^|\.)(reddit|redd|youtube|youtu|quora|stackoverflow|stackexchange|superuser|serverfault|askubuntu|medium|substack|linkedin|facebook|fb|twitter|x|instagram|tiktok|pinterest|github|gitlab|discord|telegram|tumblr|blogspot|wordpress|hashnode|dev|vimeo|twitch|threads|bsky|mastodon|steamcommunity|xda-developers|spiceworks|tripadvisor-forum)\.(com|be|co|me|io|net|to|org|app|social|it)$|(^|\.)(community|communities|forum|forums|discuss|discussion|discussions|answers|boards|groups|talk)\.[a-z0-9-]+\.[a-z.]+$|(^|[.-])forums?([.-]|$)/i;
  const T_DIR = /(^|\.)(g2|capterra|clutch|trustpilot|goodfirms|getapp|softwareadvice|crunchbase|yelp|sortlist|designrush|themanifest|softwaresuggest|sourceforge|saashub|alternativeto|producthunt|glassdoor|zoominfo|owler|tripadvisor|bbb|angi|angieslist|houzz|thumbtack|hidubai|dnb|kompass|europages|justdial|sulekha|trustradius|gartnerpeerinsights|peerspot|appsumo|bayt|indeed|yellowpages|yell|hotfrog|cylex|foursquare|manta|chamberofcommerce|expertise|upcity|bark|fiverr|upwork)\.[a-z.]+$|yellow-?pages|directory|listings?\b|(^|\.)aspl?ist|uaeasp|einvoicinglist/i;
  const T_EDIT = /(^|\.)(gulfnews|khaleejtimes|thenationalnews|thenational|zawya|arabianbusiness|gulfbusiness|tradearabia|wam|emirates247|khaleej|alkhaleej|albayan|argaam|arabnews|saudigazette|reuters|bloomberg|forbes|cnbc|bbc|cnn|nytimes|washingtonpost|wsj|ft|economist|techcrunch|theverge|wired|engadget|venturebeat|zdnet|cnet|techradar|pcmag|computerworld|computerweekly|itpro|cio|infoworld|theregister|entrepreneur|inc|fortune|fastcompany|businessinsider|marketwatch|axios|apnews|aljazeera|theguardian|guardian|telegraph|independent|timesofindia|hindustantimes|economictimes|livemint|dawn|nerdwallet|hbr|mckinsey|gartner|forrester|statista|idc|frost|marketsandmarkets|mordorintelligence|grandviewresearch|searchenginejournal|searchengineland|thedrum|adweek|campaignme|pcworld|tomsguide|tomshardware|lifewire|makeuseof|howtogeek|digitaltrends|mashable|gizmodo|vox|politico|npr|abc|cbsnews|nbcnews|foxnews|usatoday|time|newsweek)\.[a-z.]+$/i;
  const T_EDIT_WORD = /(^|[.-])(news|times|post|herald|tribune|gazette|journal|magazine|mag|daily|weekly|chronicle|telegraph|observer|express|courier|insider|today|wire|press|media|reporter)([.-]|$)|news\.|magazine/i;
  const SOURCE_TYPES = ['own', 'rival', 'ugc', 'reference', 'editorial', 'government', 'directory', 'other'];
  /** ctx: { own: domain, isOurs(host)?, isRival(host)? } -> one of SOURCE_TYPES */
  const sourceType = (host, ctx) => { const h = normH(host); const c = ctx || {}; if (!h) return 'other';
    const own = normH(c.own); if ((typeof c.isOurs === 'function' && c.isOurs(h)) || (own && (h === own || h.endsWith('.' + own)))) return 'own';
    if (typeof c.isRival === 'function' && c.isRival(h)) return 'rival';
    if (T_GOV.test(h) || (typeof CMP === 'object' && !!CMP && typeof CMP.regulator === 'function' && CMP.regulator(h))) return 'government';   // CR26-R (section 209): + the regulators (centralbank.ae was 'other')
    if (T_REF.test(h)) return 'reference';
    if (T_UGC.test(h)) return 'ugc';
    if (T_DIR.test(h)) return 'directory';
    if (T_EDIT.test(h) || T_EDIT_WORD.test(h)) return 'editorial';
    return 'other'; };
  const TYPE_WORDS = { own: 'your site', rival: 'businesses AI names instead of you', ugc: 'forums, video and social posts', reference: 'reference sites (encyclopedias, academic)', editorial: 'news, magazines and analysts',
    government: 'government and official bodies', directory: 'directories and review sites', other: 'other company and product sites' };

  // ---- one run's answers -> the visibility row's four JSON columns (WAVE2_CONTRACTS §2) ----
  /** a: { rows (the run's answered rows, stored or in memory), domain, isOurs(host), isRival(host), rivalIds (Set of entity ids), history (earlier
   *  seo_ai_visibility rows of the site, any order), checked_at, ENG (engine names) } */
  const aggregate = (a) => {
    const A = a || {}; const rows = (A.rows || []).filter(r => r && tb(r.answered) && !r.error);
    const isOurs = typeof A.isOurs === 'function' ? A.isOurs : (h) => { const o = normH(A.domain); const x = normH(h); return !!x && (x === o || x.endsWith('.' + o)); };
    const rivalIds = A.rivalIds instanceof Set ? A.rivalIds : new Set(A.rivalIds || []);
    const isRivalH = (h, idHint, role) => role === 'competitor' || (typeof A.isRival === 'function' && A.isRival(h)) || rivalIds.has(regD(h)) || (!!idHint && rivalIds.has(S(idHint)));
    const citedOf = (r) => { const v = J(r.cited_json, null); if (Array.isArray(v)) return v.filter(x => x && (x.url || x.host));
      // an older row (before W2-E1): its own pages (our_urls) and the third-party pages it cited (cited_urls), order unknown
      const o = S(r.our_urls).split(/\s+/).filter(Boolean).map(u => ({ url: clean(u), host: hostOf(u), role: 'self' }));
      const t = J(r.cited_urls, []); return [...o, ...(Array.isArray(t) ? t : []).filter(x => x && x.u).map(x => ({ url: clean(x.u), host: hostOf(x.u) }))]; };
    const retrOf = (r) => { const v = J(r.retrieved_json, null); return Array.isArray(v) ? v.filter(x => x && x.url) : null; };
    // -- urls_json: your pages AI read and cited; the page AI cited instead
    const ownU = new Map(); const rivU = new Map(); const reportsRetrieval = rows.filter(r => retrOf(r) !== null).length;
    const bump = (m, k, o) => { const x = m.get(k) || { ...o, n: 0 }; x.n++; m.set(k, x); return x; };
    for (const r of rows) {
      const cited = citedOf(r); const retr = retrOf(r) || [];
      const citedOwn = new Set(cited.filter(x => x.url && isOurs(x.host || hostOf(x.url))).map(x => clean(x.url)));
      const readOwn = new Set(retr.filter(x => isOurs(x.host || hostOf(x.url))).map(x => clean(x.url)));
      const rivalsCited = cited.filter(x => x.url && !isOurs(x.host || hostOf(x.url)) && isRivalH(x.host || hostOf(x.url), x.entity_id, x.role));
      const othersCited = cited.filter(x => x.url && !isOurs(x.host || hostOf(x.url)));
      for (const x of rivalsCited) { const y = rivU.get(clean(x.url)) || { url: clean(x.url), host: normH(x.host || hostOf(x.url)), entity_id: S(x.entity_id) || regD(x.host || hostOf(x.url)), cited_n: 0 }; y.cited_n++; rivU.set(y.url, y); }
      for (const u of new Set([...citedOwn, ...readOwn])) {
        const o = ownU.get(u) || { url: u, cited_n: 0, retrieved_n: 0, engines: new Set(), questions: new Set(), instead: new Map(), competing: new Map(), read_not_cited_n: 0 };
        o.retrieved_n++; o.engines.add(S(r.engine)); if (r.prompt_id) o.questions.add(S(r.prompt_id));
        if (citedOwn.has(u)) o.cited_n++;
        else { o.read_not_cited_n++; for (const x of rivalsCited) bump(o.instead, clean(x.url), { url: clean(x.url), host: normH(x.host || hostOf(x.url)) });
          for (const x of othersCited) bump(o.competing, clean(x.url), { url: clean(x.url), host: normH(x.host || hostOf(x.url)) }); }
        ownU.set(u, o); } }
    const topN = (m, k) => [...m.values()].sort((x, y) => y.n - x.n || S(x.url).localeCompare(S(y.url))).slice(0, k).map(x => ({ url: x.url, host: x.host, n: x.n }));
    const ownRows = [...ownU.values()].sort((x, y) => y.cited_n - x.cited_n || y.retrieved_n - x.retrieved_n || x.url.localeCompare(y.url));
    const urls = { answers_n: rows.length, retrieval_answers_n: reportsRetrieval,
      own: ownRows.slice(0, 25).map(o => ({ url: o.url, cited_n: o.cited_n, retrieved_n: o.retrieved_n, cited_rate: pctOf(o.cited_n, o.retrieved_n), rate_n: o.retrieved_n, answers_n: rows.length,
        engines: [...o.engines].sort(), questions: [...o.questions].slice(0, 20), rival_cited_instead: topN(o.instead, 3) })),
      rivals: [...rivU.values()].sort((x, y) => y.cited_n - x.cited_n || x.url.localeCompare(y.url)).slice(0, 20),
      retrieved_not_cited: ownRows.filter(o => o.read_not_cited_n > 0).sort((x, y) => y.read_not_cited_n - x.read_not_cited_n || x.url.localeCompare(y.url)).slice(0, 15)
        .map(o => ({ url: o.url, retrieved_n: o.retrieved_n, cited_n: o.cited_n, read_not_cited_n: o.read_not_cited_n, top_competing: topN(o.competing, 3) })),
      note: reportsRetrieval ? '' : 'no engine of this run reports the pages it read (only the ChatGPT interface does), so "read but not cited" is not measured' };
    // -- sources_json: where AI gets its answers, by type; first / last seen and half-life from the stored history
    const dom = new Map(); let pairs = 0; let citingAnswers = 0;
    for (const r of rows) { const hs = new Map(); for (const x of citedOf(r)) { const h = normH(x.host || hostOf(x.url)); if (!h) continue; const k = regD(h); if (!hs.has(k)) hs.set(k, { h, x }); }
      if (hs.size) citingAnswers++;
      for (const [k, { h, x }] of hs) { const d = dom.get(k) || { host: k, type: '', cited_n: 0, engines: new Set() }; d.cited_n++; d.engines.add(S(r.engine)); if (!d.type) d.type = isOurs(h) ? 'own' : isRivalH(h, x.entity_id, x.role) ? 'rival' : sourceType(h, { own: A.domain, isOurs }); dom.set(k, d); pairs++; } }
    const today = S(A.checked_at || new Date().toISOString()).slice(0, 10);
    const hist = (A.history || []).map(v => ({ at: S(v && v.checked_at).slice(0, 10), s: J(v && v.sources_json, null) })).filter(v => v.at && v.at < today && v.s && !Array.isArray(v.s) && Array.isArray(v.s.domains))
      .sort((x, y) => x.at.localeCompare(y.at));
    const last = hist.length ? hist[hist.length - 1].s : null;
    const prevD = new Map(((last && last.domains) || []).map(d => [S(d.host), d]));
    const shareAt = (s, host) => { const d = (s.domains || []).find(x => S(x.host) === host); const n = Number(s.n) || 0; return d && n ? 100 * (Number(d.cited_n) || 0) / n : 0; };
    const daysBetween = (a0, b0) => Math.round((Date.parse(b0 + 'T00:00:00Z') - Date.parse(a0 + 'T00:00:00Z')) / 864e5);
    const decayOf = (host, firstSeen, nowShare) => {
      const pts = [...hist.filter(v => v.at >= firstSeen).map(v => ({ at: v.at, y: shareAt(v.s, host) })), { at: today, y: nowShare }];
      if (pts.length < 3 || daysBetween(pts[0].at, today) < 14) return { half_life_days: null, decay: 'too little history', weeks: pts.length };
      let pk = 0; pts.forEach((p, i) => { if (p.y > pts[pk].y) pk = i; });
      if (!(pts[pk].y > 0)) return { half_life_days: null, decay: 'not cited', weeks: pts.length };
      for (let i = pk + 1; i < pts.length; i++) if (pts[i].y <= pts[pk].y / 2) { const a = pts[i - 1], b = pts[i]; const f = (a.y - pts[pk].y / 2) / Math.max(1e-9, a.y - b.y);
        return { half_life_days: Math.max(1, Math.round(daysBetween(pts[pk].at, a.at) + f * daysBetween(a.at, b.at))), decay: 'halved', weeks: pts.length }; }
      return { half_life_days: null, decay: pk === pts.length - 1 ? 'at its peak now' : 'holding', weeks: pts.length }; };
    const out = [];
    for (const d of dom.values()) { const p0 = prevD.get(d.host); const first = p0 && p0.first_seen ? S(p0.first_seen).slice(0, 10) : today; const share = pctOf(d.cited_n, pairs);
      out.push({ host: d.host, type: d.type, cited_n: d.cited_n, share, engines: [...d.engines].sort(), first_seen: first < today ? first : today, last_seen: today, ...decayOf(d.host, first < today ? first : today, share || 0) }); }
    // a domain cited before and not this run keeps its dates for 120 days, so its first-seen date and its decay stay readable
    for (const [h, p0] of prevD) { if (dom.has(h) || !p0.last_seen || daysBetween(S(p0.last_seen).slice(0, 10), today) > 120) continue; const first = S(p0.first_seen || p0.last_seen).slice(0, 10);
      out.push({ host: h, type: S(p0.type) || sourceType(h, { own: A.domain, isOurs }), cited_n: 0, share: 0, engines: [], first_seen: first, last_seen: S(p0.last_seen).slice(0, 10), ...decayOf(h, first, 0) }); }
    out.sort((x, y) => y.cited_n - x.cited_n || S(y.last_seen).localeCompare(S(x.last_seen)) || x.host.localeCompare(y.host));
    const types = {}; for (const t of SOURCE_TYPES) { const k = out.filter(d => d.type === t).reduce((s, d) => s + d.cited_n, 0); types[t] = { n: k, share: pairs ? pctOf(k, pairs) : null }; }
    const sources = { v: 2, n: pairs, answers_n: rows.length, citing_answers_n: citingAnswers, types, domains: out.slice(0, 80), history_runs: hist.length, method: 'rule-based type by host (own, rival, ugc, reference, editorial, government, directory, other); share = a domain\'s citations out of every (answer, domain) citation; half-life = days from the domain\'s peak share to half of it, from 3 or more stored runs over 14 days or more' };
    // -- shopping_json: how often an answer shows product cards, whose, and where you are
    const shopRows = rows.filter(r => Array.isArray(J(r.products_json, null)));
    const byE = {}; let trig = 0, prodN = 0, ownAns = 0; const ownPos = []; const merch = new Map(); const prods = new Map();
    for (const r of shopRows) { const ps = J(r.products_json, []); const e = S(r.engine); const b = byE[e] || (byE[e] = { name: (A.ENG || {})[e] || e, answers_n: 0, trigger_n: 0, products_n: 0 }); b.answers_n++;
      if (!ps.length) continue; trig++; b.trigger_n++; b.products_n += ps.length; prodN += ps.length;
      const mine = ps.filter(p => p && p.own); if (mine.length) { ownAns++; ownPos.push(Math.min(...mine.map(p => Number(p.position) || 99))); }
      for (const p of ps) { const m0 = S(p.merchant || p.entity_id || 'unknown').trim() || 'unknown'; const k = m0.toLowerCase(); const x = merch.get(k) || { merchant: m0, n: 0 }; x.n++; merch.set(k, x);
        const tk = S(p.title).toLowerCase(); if (tk) { const y = prods.get(tk) || { title: S(p.title), merchant: m0, n: 0, pos: 0, own: !!p.own }; y.n++; y.pos += Number(p.position) || 0; prods.set(tk, y); } } }
    for (const b of Object.values(byE)) b.trigger_rate = b.trigger_n ? pctOf(b.trigger_n, b.answers_n) : null;
    const shopping = trig ? { status: 'measured', answers_n: shopRows.length, trigger_n: trig, trigger_rate: pctOf(trig, shopRows.length), trigger_ci: wilson(trig, shopRows.length), products_n: prodN,
        own_presence_rate: pctOf(ownAns, trig), own_presence_n: trig, own_answers_n: ownAns, own_avg_position: ownPos.length ? Math.round(10 * ownPos.reduce((s, x) => s + x, 0) / ownPos.length) / 10 : null,
        merchants: [...merch.values()].sort((x, y) => y.n - x.n).slice(0, 10).map(x => ({ merchant: x.merchant, n: x.n, share: pctOf(x.n, prodN) })),
        products: [...prods.values()].sort((x, y) => y.n - x.n).slice(0, 10).map(x => ({ title: x.title, merchant: x.merchant, n: x.n, avg_position: Math.round(10 * x.pos / x.n) / 10, own: x.own })), by_engine: byE }
      : { status: 'no shopping results', answers_n: shopRows.length, trigger_n: 0, trigger_rate: null, products_n: 0, own_presence_rate: null, own_avg_position: null, merchants: [], by_engine: byE,
        note: shopRows.length ? 'no answer showed product cards (' + shopRows.length + ' answers on engines that can show them)' : 'no engine of this run can show product cards' };
    // -- ads_local_json: who advertises inside the answers to your questions; local-business cards and whether you are in them
    const adRows = rows.filter(r => Array.isArray(J(r.ads_json, null))); const adv = new Map(); let adSeen = 0, adShown = 0;
    for (const r of adRows) { const as = J(r.ads_json, []); if (!as.length) continue; adSeen++; if (as.some(x => x && x.rendered !== false)) adShown++;
      for (const x of as) { if (!x) continue; const k = S(x.host || x.advertiser).toLowerCase(); const y = adv.get(k) || { name: S(x.advertiser || x.host), host: S(x.host), n: 0, own: isOurs(x.host) }; y.n++; adv.set(k, y); } }
    const locRows = rows.filter(r => Array.isArray(J(r.local_json, null))); const loc = new Map(); let locSeen = 0, locOwn = 0;
    for (const r of locRows) { const ls = J(r.local_json, []); if (!ls.length) continue; locSeen++; if (ls.some(x => x && x.own)) locOwn++;
      for (const x of ls) { if (!x || x.own) continue; const k = S(x.name || x.host).toLowerCase(); const y = loc.get(k) || { name: S(x.name || x.host), host: S(x.host), n: 0 }; y.n++; loc.set(k, y); } }
    const ads_local = { ads: { seen_n: adSeen, rendered_n: adShown, answers_n: adRows.length, rate: adSeen ? pctOf(adSeen, adRows.length) : null, advertisers: [...adv.values()].sort((x, y) => y.n - x.n).slice(0, 10) },
      local: { seen_n: locSeen, own_n: locOwn, answers_n: locRows.length, rate: locSeen ? pctOf(locSeen, locRows.length) : null, own_rate: locSeen ? pctOf(locOwn, locSeen) : null, rivals: [...loc.values()].sort((x, y) => y.n - x.n).slice(0, 10) } };
    return { urls, sources, shopping, ads_local };
  };

  // ---- the panel: a "shopping" stage only for a site whose services or pages show it sells products ----
  const SHOP_TYPE = /\b(e-?commerce|online (shop|store)|retail(er)?|shop|store|marketplace|brand|d2c|dtc|direct[- ]to[- ]consumer|manufacturer|wholesale|boutique)\b/i;
  const SHOP_WORD = /\b(buy|shop|store|products?|collections?|catalogue|catalog|add to cart|free shipping|delivery)\b/i;
  const SHOP_PATH = /\/(products?|shop|store|collections?|catalog(ue)?|item|items|p|dp|buy|cart)\/[^\/?#]+/i;
  const sellsProducts = (p, pages) => { const P = p || {}; const svc = [...(P.services || []), ...(P.topics || [])].map(S);
    const urls = (pages || []).map(x => S(x && (x.url || x))).filter(Boolean); const productPages = urls.filter(u => SHOP_PATH.test(u)).length;
    const byType = SHOP_TYPE.test(S(P.business_type)); const bySvc = svc.filter(s => SHOP_WORD.test(s)).length;
    const sells = productPages >= 3 || (byType && (productPages >= 1 || bySvc >= 1)) || bySvc >= 2;
    return { sells, why: sells ? [productPages ? productPages + ' product page(s) on the site' : '', byType ? 'business type "' + S(P.business_type) + '"' : '', bySvc ? bySvc + ' service(s) about products' : ''].filter(Boolean).join(', ') : '' }; };

  // ---- the report: four short sections, each only when it has something to say; n beside every rate ----
  const reportHtml = (D, k) => {
    if (!D) return ''; const h3 = k.h3, p_ = k.p_, table = k.table, esc = k.esc, n = k.n, link = k.link || ((u) => esc(u)); let html = '';
    const U = D.urls || {}; const SRC = D.sources || {}; const SH = D.shopping || {}; const AL = D.ads_local || {};
    if ((U.retrieved_not_cited || []).length) html += h3('Pages AI reads but does not cite') + p_('ChatGPT shows the pages it read before answering. These pages of yours were read in '
      + n(U.retrieval_answers_n) + ' answer(s) that could show it, but another page was cited. The page cited instead is the one to beat: match what it answers, how directly it answers it, and its date.')
      + table(['Your page', 'Read in', 'Cited in', 'Cited instead'], U.retrieved_not_cited.slice(0, 10).map(x => [link(x.url), n(x.retrieved_n) + ' answer' + (x.retrieved_n === 1 ? '' : 's'), n(x.cited_n),
        (x.top_competing || []).map(c => link(c.url, S(c.url).replace(/^https?:\/\//, '').slice(0, 90)) + ' (' + n(c.n) + ')').join('<br>') || '—']));
    if ((SRC.n || 0) > 0) { const T = SRC.types || {}; const rowsT = SOURCE_TYPES.filter(t => T[t] && T[t].n > 0).sort((a, b) => T[b].n - T[a].n);
      html += h3('Where AI gets its answers') + p_('Every site the answers cited, grouped by kind: ' + n(SRC.n) + ' citations in ' + n(SRC.citing_answers_n) + ' of ' + n(SRC.answers_n) + ' answers.')
        + table(['Kind of source', 'Citations', 'Share'], rowsT.map(t => [esc(TYPE_WORDS[t] || t), n(T[t].n), T[t].share + '% of ' + n(SRC.n)]))
        + table(['Site', 'Kind', 'Cited in', 'First seen', 'How long it stays cited'], (SRC.domains || []).filter(d => d.cited_n > 0).slice(0, 12).map(d => [esc(d.host), esc(d.type), n(d.cited_n) + ' answer' + (d.cited_n === 1 ? '' : 's'), esc(d.first_seen || '—'),
          d.half_life_days != null ? 'its share halved in ' + n(d.half_life_days) + ' days' : esc(d.decay === 'too little history' ? 'too little history (' + d.weeks + ' run' + (d.weeks === 1 ? '' : 's') + ')' : d.decay || '—')])); }
    if (SH.status === 'measured' && SH.trigger_n > 0) html += h3('AI shopping results') + p_('Product cards appeared in ' + n(SH.trigger_n) + ' of ' + n(SH.answers_n) + ' answers that can show them (' + SH.trigger_rate + '%'
      + (SH.trigger_ci ? ', 95% range ' + SH.trigger_ci[0] + '–' + SH.trigger_ci[1] + '%' : '') + '), ' + n(SH.products_n) + ' cards in all. Your products were in ' + n(SH.own_answers_n) + ' of those ' + n(SH.trigger_n) + ' answers'
      + (SH.own_avg_position != null ? ', at card ' + SH.own_avg_position + ' on average' : '') + '.')
      + table(['Seller', 'Cards', 'Share of cards'], (SH.merchants || []).map(x => [esc(x.merchant), n(x.n), x.share + '% of ' + n(SH.products_n)]));
    const AD = AL.ads || {}, LO = AL.local || {};
    if (AD.seen_n > 0) html += h3('Ads inside AI answers') + p_('An ad was part of ' + n(AD.seen_n) + ' of ' + n(AD.answers_n) + ' answers that can carry one (' + n(AD.rendered_n) + ' shown to the reader).')
      + table(['Advertiser', 'Answers'], (AD.advertisers || []).map(x => [esc(x.name) + (x.own ? ' (you)' : ''), n(x.n)]));
    if (LO.seen_n > 0) html += h3('Local business cards in AI answers') + p_('ChatGPT showed local business cards in ' + n(LO.seen_n) + ' of ' + n(LO.answers_n) + ' answers; you were among them in ' + n(LO.own_n) + ' of those ' + n(LO.seen_n) + '.')
      + ((LO.rivals || []).length ? table(['Business shown', 'Answers'], LO.rivals.map(x => [esc(x.name), n(x.n)])) : '');
    return html; };

  return { TEXT_CAP, SOURCE_TYPES, TYPE_WORDS, hostOf, normH, regD, clean, textOf, answerFields, analysed, markAnalysed, fromStored, sourceType, aggregate, sellsProducts, reportHtml, tb };
})();
// CR1201-CLAIM (client report 2026-12-01, devaicon.com issues 2 and 4): every "wrong" claim the analyst lists passes the one claim judge (AIC,
// v5/code/_ai_claims.js) against the run's fact sheet before it is stored: a claim the facts only do not mention (unknown) or the facts say
// is dropped; only a concrete fact on file that differs keeps it. What was dropped is counted on the answer's detail_json (claims_dropped,
// with the verdicts), never in client text.
// ---- CR1201-CLAIM (client report 2026-12-01, devaicon.com issues 2 and 4): ONE judge of a claim an AI answer makes about the client (AIC) ----
// The Answer Analyst (Claude) lists claims about the business that "contradict the facts". Production 2026-11-27 (execution 19149): it called
// "Devaicon offers Open edX services" wrong because "Services listed do not include Open edX" (a missing fact is unknown, never wrong: its own
// prompt says so), and nothing deterministic read its list. A claim stored once was never judged again against the facts the client keeps
// current, and "18+ years, 550+ projects" (read by the AI on the client's own website, since corrected) had no way to end. This kit is the one
// rule, pure (no network, no n8n globals; inlined by build_monitors.py into Analyst Jobs, Apply Analysis and AI Metrics, and written for the app
// as app/shared/src/ai-claims.generated.js):
//   factLines / sheet  ONE builder of the fact sheet (the analyst's text, the engine's judge, the app's judge);
//   judge      the one evidence rule (review round 2, owner decision): a claim is wrong only when the analyst's "correct" QUOTES a fact of the
//              current sheet and that fact disagrees, decided narrowly (numbers with their unit and phones on every claim; where the business
//              is against its own location lines; an offer only against a fact that denies it; a negated claim never);
//   markers    the distinctive words of a kept claim a website can carry ("18+ years", "550+ projects", a phone, "based in Dubai"), and `found`
//              reads a page's visible text for them (the app checks the client's own pages: is the old text still there?);
//   nextAsk    when the same engine is asked the same question again (weekly, or the monthly brand question / monthly engine).
// Accuracy set: harness/accuracy/ai_claims.json (labelled real and realistic claims; the build and the app's parity test run it).
const AIC = (() => {
  const S = (v) => (v == null ? '' : String(v));
  const ARROW = /\s*(?:→|->|=>)\s*/;
  const lower = (s) => S(s).toLowerCase().replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|&lsquo;|[‘’]/g, "'").replace(/[“”]/g, '"').replace(/ /g, ' ');
  const STOP = new Set(('a an the and or of in on at to for with by from as is are was were be been it its this that these those our your their his her we you they '
    + 'has have had do does did can will would should may might also than then into over about across including include includes such via per more most very '
    + 'which who whom what when where while there here all any both each few other some only own same so too just not no nor').split(' '));
  // words that say nothing about WHAT is offered: "Open edX services" is about "open edx"
  const GENERIC = new Set(('service services solution solutions company companies provider providers business businesses offer offers offering offerings provide provides '
    + 'providing deliver delivers delivering platform platforms firm agency partner partners organisation organization organisations organizations client clients customer '
    + 'customers team teams expertise expert experts specialist specialists range full comprehensive end wide various leading trusted global industry industries based '
    + 'professional professionals consulting consultancy support work works working help helps building build builds develop develops development offered including').split(' '));
  const stem = (w) => (w.length > 4 && /ies$/.test(w) ? w.slice(0, -3) + 'y' : w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);
  const tokens = (s) => lower(s).replace(/(\d),(\d{3})/g, '$1$2').match(/[a-z0-9]+(?:\.[0-9]+)?/g) || [];
  const brandSet = (names) => new Set((names || []).flatMap((n) => tokens(n)).filter((t) => t.length > 2));
  const content = (s, brand) => [...new Set(tokens(s).filter((t) => (t.length > 1 || /\d/.test(t)) && !STOP.has(t) && !GENERIC.has(t) && !(brand && brand.has(t))).map(stem))];
  const NEG_OFFER = /\b(?:do(?:es)?\s*n[o']?t|never|no\s+longer)\s+(?:offer|provide|sell|serve|deliver|work|operate|support)\b/;
  const numsOf = (s) => (lower(s).replace(/(\d),(\d{3})/g, '$1$2').match(/\d+(?:\.\d+)?/g) || []);

  /** "claim → correct" as the analyst row stores it (the arrow is the separator Apply Analysis writes). */
  function split(text) {
    const t = S(text);
    const m = t.match(ARROW);
    if (!m) return { claim: t.trim(), correct: '' };
    return { claim: t.slice(0, m.index).trim(), correct: t.slice(m.index + m[0].length).trim() };
  }

  // ---- places (CR1201 review round 2: one evidence rule, narrow place reading) ----
  const PLACE_ALIAS = { 'united arab emirates': 'uae', emirates: 'uae', emirati: 'uae', ksa: 'saudi arabia', saudi: 'saudi arabia', 'kingdom of saudi arabia': 'saudi arabia',
    'united kingdom': 'uk', england: 'uk', britain: 'uk', british: 'uk', 'united states': 'usa', america: 'usa', american: 'usa', pakistani: 'pakistan', indian: 'india',
    qatari: 'qatar', egyptian: 'egypt', turkish: 'turkey', german: 'germany', french: 'france', bengaluru: 'bangalore', 'new delhi': 'delhi', omani: 'oman', bahraini: 'bahrain', kuwaiti: 'kuwait' };
  const CITY_OF = { dubai: 'uae', 'abu dhabi': 'uae', sharjah: 'uae', ajman: 'uae', 'ras al khaimah': 'uae', fujairah: 'uae', 'umm al quwain': 'uae', 'al ain': 'uae',
    riyadh: 'saudi arabia', jeddah: 'saudi arabia', dammam: 'saudi arabia', khobar: 'saudi arabia', doha: 'qatar', muscat: 'oman', manama: 'bahrain', 'kuwait city': 'kuwait', cairo: 'egypt',
    amman: 'jordan', beirut: 'lebanon', karachi: 'pakistan', lahore: 'pakistan', islamabad: 'pakistan', multan: 'pakistan', rawalpindi: 'pakistan', faisalabad: 'pakistan', peshawar: 'pakistan',
    mumbai: 'india', delhi: 'india', bangalore: 'india', hyderabad: 'india', chennai: 'india', pune: 'india', kolkata: 'india', london: 'uk', manchester: 'uk', birmingham: 'uk',
    'new york': 'usa', 'san francisco': 'usa', california: 'usa', texas: 'usa', toronto: 'canada', vancouver: 'canada', sydney: 'australia', melbourne: 'australia', berlin: 'germany',
    munich: 'germany', paris: 'france', amsterdam: 'netherlands', dublin: 'ireland', singapore: 'singapore', 'kuala lumpur': 'malaysia', istanbul: 'turkey', lagos: 'nigeria', nairobi: 'kenya' };
  // countries only: a region (GCC, Middle East, Europe) is where a business sells, never a place it is (review round 2, N-M2)
  const COUNTRIES = ['uae', 'saudi arabia', 'qatar', 'oman', 'bahrain', 'kuwait', 'egypt', 'jordan', 'lebanon', 'pakistan', 'india', 'uk', 'usa', 'canada', 'australia', 'germany', 'france',
    'netherlands', 'ireland', 'singapore', 'malaysia', 'turkey', 'nigeria', 'kenya', 'south africa', 'china', 'japan'];
  const PLACE_WORDS = [...new Set([...Object.keys(PLACE_ALIAS), ...Object.keys(CITY_OF), ...COUNTRIES])].sort((a, b) => b.length - a.length);
  const PW = '(' + PLACE_WORDS.map((w) => w.replace(/ /g, '\\s+')).join('|') + ')';
  const PLACE_RE = new RegExp('(?:^|[^a-z])' + PW + '(?![a-z])', 'g');
  const canonPlace = (w) => { const k = w.replace(/\s+/g, ' '); return PLACE_ALIAS[k] || k; };
  function placesIn(text) {
    const t = lower(text).replace(/[-_]/g, ' ');
    const out = [];
    let m;
    PLACE_RE.lastIndex = 0;
    while ((m = PLACE_RE.exec(t))) { const c = canonPlace(m[1]); if (!out.includes(c)) out.push(c); PLACE_RE.lastIndex = m.index + m[0].length; }
    return out;
  }
  // where the business IS: "headquartered in X" / "headquarters are in X" / "head office in X" (hq), "based / located / registered in X",
  // "operates out of X", "offices in X", "X-based", "a X (...) company", "a company / firm / studio / partner in X". "serving clients in X",
  // "for universities in X", "in the GCC" are not where it is.
  const ORG = '(?:company|firm|studio|agency|business|provider|startup|consultancy|partner|integrator|house|clinic|practice|store|shop|office|school|hospital)';   // review round 3: business nouns
  const LOC_PATTERNS = [
    [new RegExp('\\b(?:headquartered|headquarters(?:\\s+(?:are|is))?|head\\s*office|hq)\\s+(?:is\\s+|are\\s+)?(?:in|at)\\s+(?:the\\s+)?' + PW + '(?:\\s*,\\s*' + PW + ')?', 'g'), true],
    [new RegExp('\\b(?:based|located|registered|incorporated)\\s+(?:in|at)\\s+(?:the\\s+)?' + PW + '(?:\\s*,\\s*' + PW + ')?', 'g'), false],
    [new RegExp('\\boperat\\w*\\s+(?:out\\s+of|from)\\s+(?:the\\s+)?' + PW + '(?:\\s*,\\s*' + PW + ')?', 'g'), false],
    [new RegExp('\\boffices?\\s+in\\s+(?:the\\s+)?' + PW + '(?:\\s*(?:,|and)\\s*' + PW + ')?', 'g'), false],
    [new RegExp(PW + '[\\s-]based\\b', 'g'), false],
    [new RegExp(PW + '[\\s-]headquartered\\b', 'g'), true],   // review round 3 (N3-L1): "a Multan-headquartered company"
    [new RegExp('\\ban?\\s+' + PW + '(?:\\s+and\\s+' + PW + ')?\\s+(?:[a-z&]+\\s+){0,2}?' + ORG + '\\b', 'g'), false],
    [new RegExp('\\b' + ORG + '\\s+in\\s+(?:the\\s+)?' + PW, 'g'), false],
  ];
  /** The places a claim says the business IS in ({ places, hq }), or null. */
  function locationOf(claim) {
    const c = lower(claim).replace(/_/g, ' ');
    const places = [];
    let hq = false;
    for (const [re, isHq] of LOC_PATTERNS) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(c))) { for (const g of m.slice(1)) if (g) { const p = canonPlace(g); if (!places.includes(p)) places.push(p); } if (isHq) hq = true; }
    }
    return places.length ? { places, hq } : null;
  }
  const placeMarker = (claim) => {
    const c = lower(claim);
    const m = c.match(/\b(based|headquartered|located|registered|incorporated|offices?|head\s*office)\s+in\s+([a-z][a-z .'-]{1,40}?)(?=[,.;(]|\s+(?:and|with|since|for|serving|offering)\b|$)/)
      || c.match(/\b([a-z]+)-based\b/);
    if (!m) return '';
    return m[2] ? m[1] + ' in ' + m[2].trim() : m[1] + '-based';
  };

  // ---- one builder of the fact sheet, for the Answer Analyst's text (Analyst Jobs), the engine's judge (Apply Analysis, AI Metrics) and the
  // app's judge (review M4): the same fields in the same words. `o`: business_name, domain, brand_names, business_type, profile ({ city,
  // region, country, street_address, phone, public_email, price_range, service_areas, opening_hours }), country (the website's MARKET:
  // context, never where the business is: review round 2, N-M6), services (read off the site), declared_services (what the client said it
  // sells), topics (context), accreditation, business_facts (one a line). ----
  function factLines(o) {
    const x = o || {};
    const P = x.profile || {};
    const j = (v) => (Array.isArray(v) ? v.map(S).filter(Boolean).join(', ') : S(v));
    return [['Business name', S(x.business_name), 'name'], ['Website', S(x.domain), 'context'], ['Type', S(x.business_type || P.business_type), 'fact'], ['City', S(P.city), 'city'], ['Region', S(P.region), 'city'],
      ['Country of the business', S(P.country), 'city'], ['Country', S(x.country), 'context'],   /* the market keeps its old label for the analyst (P34-3) and is never a location fact */ ['Address', S(P.street_address), 'city'], ['Phone', S(P.phone), 'fact'], ['E-mail', S(P.public_email), 'fact'], ['Price range', S(P.price_range), 'fact'],
      ['Areas served', j(P.service_areas), 'area'], ['Opening hours', S(P.opening_hours), 'fact'], ['Services on the site', j(x.services), 'services'],
      ['Services the business says it sells', j(x.declared_services), 'services'], ['Topics', j(x.topics), 'context'], ['Accreditation', j(x.accreditation), 'fact'],
      ['Other facts', S(x.business_facts).slice(0, 2000), 'facts'], ['Other names', (x.brand_names || []).map(S).filter((b) => b && !/\./.test(b)).join(', '), 'context']].filter(([, v]) => v);
  }

  // ---- numbers with their unit (review round 2: number words read as digits; a "combined / total" count is not the business's own) ----
  const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
    seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100 };
  const NUM_WORD_RE = new RegExp('\\b(' + Object.keys(NUM_WORDS).join('|') + ')\\b', 'g');
  const digitsFor = (t) => lower(t).replace(/(\d),(\d{3})/g, '$1$2').replace(NUM_WORD_RE, (w) => String(NUM_WORDS[w]));
  const UNIT = '(years?|yrs|projects?|clients?|customers?|employees?|engineers?|developers?|experts?|specialists?|offices?|people|staff|members?|partnerships?|certifications?|awards?|implementations?|deployments?|apps?|websites?|users?|students?|learners?|courses?|branches?|consultants?|clinics?|stores?|shops?|locations?)';
  const COUNT_RE = new RegExp('(\\d+(?:\\.\\d+)?)\\s*(\\+|plus)?\\s*((?:[a-z&-]+\\s+){0,2}?)' + UNIT + '\\b(\\s+(?:of\\s+)?(?:combined|collective|total|cumulative))?', 'g');
  const nounStem = (w) => stem(w.replace(/^yrs$/, 'years'));
  const countsOf = (text) => { const out = []; const t = digitsFor(text).replace(YEAR_RANGE, ' '); let m; COUNT_RE.lastIndex = 0;
    while ((m = COUNT_RE.exec(t))) { if (m[5] || /\b(?:combined|collective|total|cumulative)\b/.test(m[3])) continue; out.push({ n: Number(m[1]), raw: m[1], plus: !!m[2], noun: nounStem(m[4]), text: m[1] + (m[2] ? '+' : '') + ' ' + m[4] }); }
    return out; };
  const YEAR_RANGE = /\b(?:19|20)\d{2}\s*(?:-|–|to)\s*(?:19|20)\d{2}\b/g;
  // a phone is a run of 8 to 15 digits with separators (review round 2, N-L2: with or without "+" or a leading 0)
  const PHONE_RE = /\(?\+?\d[\d\s().-]{6,}\d/g;
  const phonesOf = (text) => (S(text).replace(YEAR_RANGE, ' ').match(PHONE_RE) || []).map((p) => ({ text: p.trim(), d: p.replace(/\D/g, '') })).filter((p) => p.d.length >= 8 && p.d.length <= 15);
  const FOUNDED_RE = /\b(?:founded|established|started|launched|since|est\.?)\s*(?:in\s+)?((?:19|20)\d{2})\b/;

  /** The fact sheet a claim is judged against: every fact line split into items (each service, each business fact line, each profile value);
   *  the website, topics, the market and other names are context, never facts (review M4, round 2 N-M6). */
  function sheet(o) {
    const x = o || {};
    const items = [];
    const splitList = (v) => S(v).split(/\s*,\s*(?![^()]*\))/).map((y) => y.trim()).filter(Boolean);
    for (const [label, v, kind] of factLines(x)) {
      if (kind === 'context' || kind === 'name') continue;
      if (kind === 'services') for (const y of splitList(v)) items.push({ t: y, kind: 'service' });
      else if (kind === 'facts') for (const y of S(v).split(/\n+|\.\s+(?=[A-Z])/).map((z) => z.trim()).filter(Boolean)) {
        const l = lower(y);
        items.push({ t: y, kind: /\b(?:headquarter\w*|head\s+office|hq|based|registered|incorporated)\b/.test(l) ? 'hq' : /\boffices?\b/.test(l) ? 'office' : 'fact' });
      } else items.push({ t: v, kind, label });
    }
    for (const y of (Array.isArray(x.titles) ? x.titles : [])) if (S(y)) items.push({ t: S(y), kind: 'title' });
    const brand = brandSet([x.business_name, ...(x.brand_names || []).filter((b) => !/\./.test(S(b))), S(x.domain).split('.')[0]].filter(Boolean));
    const bag = items.map((it) => ({ text: it.t.slice(0, 600), kind: it.kind, label: it.label || '', norm: normQ(it.t), words: new Set(content(it.t, brand)), nums: new Set(numsOf(it.t)), neg: NEG_OFFER.test(lower(it.t)) || /\b(?:not|never|no longer)\b|n't\b/.test(lower(it.t)) }));
    const own = [];
    for (const b of bag.filter((y) => y.kind === 'city' || y.kind === 'hq' || y.kind === 'office')) for (const pl of placesIn(b.text)) if (!own.includes(pl)) own.push(pl);
    return { items: bag, all: new Set(bag.flatMap((b) => [...b.words])), nums: new Set(bag.flatMap((b) => [...b.nums])), brand, text: lower(bag.map((b) => b.text).join(' \n ')), own };
  }
  const asSheet = (s) => (s && Array.isArray(s.items) && s.all && Array.isArray(s.own) ? s : sheet(s));
  /** The canonical input of an AI Plan item (the engine's fields). */
  const planInput = (p) => { const x = p || {}; return { business_name: x.business_name, domain: x.domain, brand_names: x.brand_names, business_type: x.business_type, profile: x.profile, country: x.country,
    services: x.services, declared_services: x.declared_services, topics: x.topics, accreditation: x.accreditation, business_facts: x.business_facts }; };
  const planSheet = (p) => sheet(planInput(p));

  // ---- the one evidence rule (review round 2, owner decision) ----
  // 1. a claim is wrong ONLY when the analyst's "correct" QUOTES a fact of the current sheet: the whole fact (normalised), or a run of at least
  //    four words with at least two that carry meaning. No quote, not wrong: an absence ("not listed"), "confused with another company", a
  //    list of other services, a fact since removed.
  // 2. and the quoted fact really disagrees, decided narrowly:
  //    a negated claim ("not based in Dubai")               -> not wrong (we do not invert language);
  //    a number with its unit, or a phone, in ANY claim       -> wrong when a quoted fact has the same unit and another value (a "+" on file
  //                                                            allows more); same value -> not wrong; a number nothing quoted can check
  //                                                            -> not wrong; a founding year only against a founding year quoted;
  //    where the business IS                                  -> wrong when a quoted fact is its own city / region / profile country /
  //                                                            address / an office or head office line and a claimed place is not in
  //                                                            it (a head office only against city, address, head office lines);
  //    an offer ("offers / provides / is a ... partner")       -> wrong only when a quoted fact denies it ("We do not offer X");
  //    anything else                                          -> NOT wrong (review round 3, owner: never tell a client a true or unknown
  //                                                            fact is wrong; a missed real error costs far less).
  const normQ = (s) => ' ' + lower(s).replace(/&/g, ' and ').replace(/(\d),(\d{3})/g, '$1$2').replace(/[^a-z0-9À-￿]+/g, ' ').trim() + ' ';
  function quoted(correct, sh) {
    const c = normQ(correct);
    const toks = c.trim().split(' ').filter(Boolean);
    const out = [];
    for (const it of sh.items) {
      if (it.norm.trim().length >= 3 && c.includes(it.norm)) { out.push(it); continue; }
      for (let i = 0; i + 4 <= toks.length; i++) {
        const w = toks.slice(i, i + 4);
        if (w.filter((t) => !STOP.has(t)).length >= 2 && it.norm.includes(' ' + w.join(' ') + ' ')) { out.push(it); break; }
      }
    }
    return out;
  }
  const OFFER = /\b(?:offers?|offering|provides?|providing|delivers?|delivering|specializ(?:es|ing)\s+in|specialis(?:es|ing)\s+in|focus(?:es|ing)?\s+on|works?\s+with|builds?|develops?|sells?|supports?|helps?\s+(?:with|businesses\s+with|organi[sz]ations\s+with)|has\s+expertise\s+in|is(?:\s+an?)?(?=\s[^.]*\b(?:partner|provider|company|agency|firm|consultanc\w*|specialist|expert|reseller|integrator|developer|studio|certified|accredited)\b)|has(?:\s+an?)?(?=\s+(?:iso|certification)))\s+(.+)$/;
  const negClaim = (c) => /\b(?:not|never|no longer)\b|n't\b/.test(lower(c));
  const partsOf = (obj) => obj.replace(/\s*\(.*?\)\s*/g, ' ').split(/\s*(?:,|;|\band\b|\bas well as\b|&|\/)\s*/).map((p) => p.trim()).filter(Boolean);
  function offerOf(claim) { const c = lower(claim); if (negClaim(c)) return null; const m = c.match(OFFER); return m ? m[1] : null; }
  /** An offer claim the sheet says (each part of what it offers is one positive item): used by callers that want to know, never to keep. */
  function supported(claim, sh) {
    const obj = offerOf(claim);
    if (!obj) return null;
    const hits = [];
    for (const part of partsOf(obj)) {
      const w = content(part, sh.brand);
      if (!w.length) continue;
      const item = sh.items.find((it) => !it.neg && it.kind !== 'area' && w.every((t) => it.words.has(t)));
      if (!item) return null;
      hits.push(item.text);
    }
    return hits.length ? hits : null;
  }
  // the numbers of a claim against the quoted facts: 'differs' | 'same' | 'unchecked' (numbers nothing quoted has) | '' (no number)
  function numbersVerdict(claim, q) {
    const cPhones = phonesOf(claim), qPhones = q.flatMap((it) => phonesOf(it.text));
    if (cPhones.length && qPhones.length) return cPhones.every((p) => qPhones.some((x) => x.d.slice(-7) === p.d.slice(-7))) ? 'same' : 'differs';
    const fy = lower(claim).match(FOUNDED_RE), qy = q.map((it) => lower(it.text).match(FOUNDED_RE)).find(Boolean);
    if (fy && qy) return fy[1] === qy[1] ? 'same' : 'differs';
    // review round 3 (N3-L4): a count of years is compared only with a line about the business's own years (a journey, experience, in
    // business, operating, founded), never with "an average client relationship of 2 years"
    const YEARS_LINE = /\b(?:journey|experience|experienced|in business|operating|founded|established|old)\b/;
    const cc = countsOf(claim), qc = q.flatMap((it) => countsOf(it.text).filter((f) => f.noun !== 'year' || YEARS_LINE.test(lower(it.text))));
    let compared = 0;
    for (const c of cc) {
      const same = qc.filter((f) => f.noun === c.noun);
      if (!same.length) continue;
      compared++;
      if (!same.some((f) => (f.plus ? c.n >= f.n : c.n === f.n))) return 'differs';
    }
    if (compared) return 'same';
    const cMail = lower(claim).match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g) || [], qMail = q.flatMap((it) => lower(it.text).match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g) || []);
    if (cMail.length && qMail.length) return cMail.every((m) => qMail.includes(m)) ? 'same' : 'differs';   // an e-mail address against the one quoted
    return '';
  }

  // ---- markers: what a website could still say ----
  function markers(claim, sh0) {
    const sh = sh0 ? asSheet(sh0) : null;
    const out = [];
    const seen = new Set();
    const add = (m) => { const k = m.kind + ':' + m.n + ':' + (m.noun || m.text); if (!seen.has(k)) { seen.add(k); out.push(m); } };
    for (const c of countsOf(claim)) {
      // a number the facts carry with the same noun is not what makes the claim wrong
      if (sh && sh.items.some((it) => it.nums.has(c.raw) && it.words.has(c.noun))) continue;
      add({ kind: 'number', n: c.raw, plus: c.plus, noun: c.noun, text: c.text });
    }
    const fy = lower(claim).match(FOUNDED_RE);
    if (fy && !(sh && sh.nums.has(fy[1]))) add({ kind: 'year', n: fy[1], text: fy[0] });
    for (const p of phonesOf(claim)) if (!(sh && sh.text.replace(/\D/g, '').includes(p.d.slice(-7)))) add({ kind: 'phone', n: p.d, text: p.text });
    for (const e of lower(claim).match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g) || []) if (!(sh && sh.text.includes(e))) add({ kind: 'text', n: '', text: e });
    const pm = placeMarker(claim);
    if (pm && !(sh && sh.text.includes(pm))) add({ kind: 'text', n: '', text: pm });
    return out.slice(0, 6);
  }

  const R = (verdict, keep, reason, mk) => ({ verdict, keep, reason, markers: mk || [] });
  /** Judge one claim with the one evidence rule above. `item`: { claim, correct } (or the stored "claim → correct" text). Returns
   *  { verdict, keep, reason, markers }: unverified | unsure | supported | absence -> keep false; contradiction -> keep true. */
  function judge(item, sheet0) {
    const sh = asSheet(sheet0);
    const it = typeof item === 'string' ? split(item) : { claim: S(item && item.claim), correct: S(item && item.correct) };
    if (!it.claim.trim()) return R('unsure', false, 'no claim');
    const q = quoted(it.correct, sh);
    if (!q.length) return R('unverified', false, 'the correction quotes no fact on file');
    if (negClaim(it.claim)) return R('unsure', false, 'a negated claim is not judged');
    const keep = (why) => R('contradiction', true, why, markers(it.claim, sh));
    // review round 3 (owner): a claim is wrong ONLY through one of these narrow checks; anything else is not wrong (N3-H1)
    // 1. an offer a quoted fact denies ("We do not offer cosmetic surgery"), first: a number beside it ("7 days a week", "both of its two
    //    clinics") never hides it (N3-M1)
    const obj = offerOf(it.claim);
    if (obj) {
      const cw = new Set(content(obj, sh.brand));
      for (const part of partsOf(obj)) {
        const w = content(part, sh.brand);
        const d = q.find((x) => x.neg && x.words.size && ((w.length && w.every((t) => x.words.has(t))) || [...x.words].every((t) => cw.has(t))));
        if (d) return keep('your facts say it is not offered: ' + d.text.slice(0, 120));
      }
    }
    // 2. a number with its unit, a phone, an e-mail address, a founding year against the one quoted
    const nv = numbersVerdict(it.claim, q);
    if (nv === 'differs') return keep('a number on file differs');
    if (nv === 'same') return R('supported', false, 'the number on file is the same');
    // 3. where the business is, against its own location quoted
    const loc = locationOf(it.claim);
    if (loc) {
      const lq = q.filter((x) => (loc.hq ? x.kind === 'city' || x.kind === 'hq' : x.kind === 'city' || x.kind === 'hq' || x.kind === 'office'));
      if (!lq.length) return R('unsure', false, 'no location of the business quoted');
      const at = lq.flatMap((x) => placesIn(x.text));
      const countries = at.map((p) => CITY_OF[p] || p);
      const cityOnFile = at.some((p) => !!CITY_OF[p]) || lq.some((x) => x.label === 'Address' || x.kind === 'hq' || x.kind === 'office');
      let unsure = false;
      for (const p of loc.places) {
        if (at.includes(p) || (!CITY_OF[p] && countries.includes(p))) continue;
        // review round 3 (N3-M2): a city inside the business's own country, when only the country is on file, is unknown
        if (CITY_OF[p] && !cityOnFile && countries.includes(CITY_OF[p])) { unsure = true; continue; }
        return keep('a location on file differs');
      }
      return unsure ? R('unsure', false, 'only the country is on file') : R('supported', false, 'the location quoted says it');
    }
    if (obj) return R('absence', false, 'an offer is wrong only against a fact that denies it');
    return R('unsure', false, 'no narrow check says it differs');
  }

  /** The visible text of a page (scripts, styles and tags out, the usual entities decoded), lower-case, one space. */
  function pageText(html) {
    return lower(S(html).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<!--[\s\S]*?-->/gi, ' ')
      .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#43;|&plus;/g, '+').replace(/&#(\d+);/g, (a, d) => String.fromCharCode(Number(d)))).replace(/\s+/g, ' ').trim();
  }
  const esc = (s) => S(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  /** The markers a page's visible text still carries ("18+ Years of Expertise" carries "18+ years"). */
  function found(mk, text) {
    const t = lower(text).replace(/(\d),(\d{3})/g, '$1$2');
    return (mk || []).filter((m) => {
      if (m.kind === 'number') {
        const noun = esc(m.noun).replace(/y$/, '(?:y|ies)');
        return new RegExp('(?:^|[^\\d.])' + esc(m.n) + '\\s*(?:\\+|plus)?\\s*(?:[a-z&-]+\\s+){0,3}?' + noun + 's?\\b').test(t);
      }
      // review L1: a phone is one run of its own digits with separators between them, never digits joined across the page
      if (m.kind === 'phone') { const d = S(m.n).slice(-9); return d.length >= 7 && new RegExp(d.split('').join('[\\s().-]{0,2}') + '(?:[^\\d]|$)').test(t); }
      if (m.kind === 'year') return new RegExp('\\b(?:founded|established|started|launched|since|est\\.?)\\s*(?:in\\s+)?' + esc(m.n) + '\\b').test(t);
      return t.includes(lower(m.text));
    });
  }

  /** The step key of a claim (a site task): its words (negations kept, review L5) and a short hash of the whole claim, so two opposite or
   *  long claims never share a step and a claim with no Latin letters still has a valid key. Stable across case and punctuation. */
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
  const key = (claim) => { const c = lower(split(claim).claim).replace(/n't\b/g, ' not').replace(/\s+/g, ' ').trim();
    const slug = tokens(c).filter((t) => !STOP.has(t) || t === 'not' || t === 'no' || t === 'never').join('-').slice(0, 60).replace(/-+$/, '');
    return 'ai_claim:' + (slug ? slug + '-' : '') + hash(c.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()); };

  /** When the same engine is asked the same question again: a week after, or (monthly: the brand question, a monthly engine) the first run of
   *  the next month, on the weekday of the run that asked it. ISO date (YYYY-MM-DD); '' without a date. */
  function nextAsk(seenAt, cadence) {
    const t = Date.parse(S(seenAt));
    if (!Number.isFinite(t)) return '';
    const d = new Date(t);
    if (cadence !== 'monthly') return new Date(t + 7 * 864e5).toISOString().slice(0, 10);
    const first = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    const wd = new Date(first).getUTCDay();
    const add = (d.getUTCDay() - wd + 7) % 7;
    return new Date(first + add * 864e5).toISOString().slice(0, 10);
  }

  return { split, factLines, sheet, planInput, planSheet, judge, quoted: (correct, s) => quoted(correct, asSheet(s)).map((x) => x.text), supported: (claim, s) => supported(claim, asSheet(s)), placesIn, locationOf, markers, pageText, found, key, nextAsk };
})();
const COLS = ["site_id", "domain", "run_id", "checked_at", "prompt_id", "prompt", "kind", "topic", "engine", "answered", "mentioned", "cited", "rank", "our_urls", "competitors", "sources", "excerpt", "cost", "error", "run_kind", "sentiment", "brands", "issues", "fanout", "cited_urls", "named", "position", "entities_json", "answer_text", "cited_json", "retrieved_json", "fanout_json", "products_json", "ads_json", "local_json", "model", "detail_json"];   // W2-E1: the seo_ai_answers columns, written in by build_monitors.py (was a copy that missed every new column)
let rows = []; try { rows = $('Parse AI Answers').all().map(i => i.json).filter(r => !r.skip && r.engine); } catch (e) {}
let jobs = [], outs = []; try { jobs = $('Analyst Jobs').all().map(i => i.json).filter(j => !j.skip); outs = $('Answer Analyst').all().map(i => i.json || {}); } catch (e) {}
// W2-E1 (2026-10-23, F2's open item): in a run's last part the analyst also read answers an earlier part stored and never analysed (that part
// died before its analysis); they are read back from Load AI Run Answers with their full text and written back like this part's own
{ const have = new Set(rows.map(r => r.site_id + '|' + r.prompt_id + '|' + r.engine)); const want = new Set(); for (const j of jobs) for (const id of (j.stored_ids || [])) want.add(j.site_id + '|' + id);
  if (want.size) { let st = []; try { st = $('Load AI Run Answers').all().map(i => i.json).filter(r => r && r.run_id && r.engine); } catch (e) {}
    const plans0 = $('AI Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
    for (const r of st) { const k = r.site_id + '|' + r.prompt_id + '|' + r.engine; if (!want.has(k) || have.has(k) || !plans0.some(p => p.site_id === r.site_id && p.run_id === r.run_id)) continue; have.add(k); rows.push(AAD.fromStored(r)); } } }
if (!rows.length) return [{ json: { skip: true } }];
const plans = $('AI Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
let stored = []; try { stored = $('Load AI Run Answers').all().map(i => i.json).filter(r => r && r.issues); } catch (e) {}
const parse = (raw) => { if (raw && typeof raw === 'object') return raw; const s = String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, ''); try { return JSON.parse(s); } catch (e) { const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return JSON.parse(s.slice(a, b + 1)); } catch (e2) { return null; } } };
const normD = (x) => String(x || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '');
const SENT = ['positive', 'neutral', 'negative'];
const sheets = new Map();   // CR1201-CLAIM: one fact sheet per site
const sheetOf = (p) => { if (!sheets.has(p.site_id)) sheets.set(p.site_id, AIC.planSheet(p)); return sheets.get(p.site_id); };
const ROLES = ['competitor', 'platform', 'source'];
const read = new Map();
jobs.forEach((j, i) => { const o = outs[i] && !outs[i].error ? parse(outs[i].output) : null; if (!o || !Array.isArray(o.answers)) return;
  for (const a of o.answers) { const id = j.ids[(Number(a && a.n) || 0) - 1]; if (id) read.set(j.site_id + '|' + id, { ...a, facts_ok: j.facts_ok !== false }); } });   // G10: facts_ok says whether a wrong claim could be judged at all
// E16: the wordings already on record per site - last week's issues, then this run's (stored parts and the answers below), first wording wins
const known = new Map();
for (const p of plans) known.set(p.site_id, (((p.previous || {}).perception || {}).issues || []).map(x => String((x && x.text) || '')).filter(Boolean));
for (const r of stored) { const k = known.get(r.site_id); if (k) for (const t of String(r.issues).split(' | ').filter(Boolean)) if (!k.some(x => AIE.sameClaim(x, t))) k.push(t); }
const canonClaim = (site, t) => { const k = known.get(site) || []; known.set(site, k); const hit = k.find(x => AIE.sameClaim(x, t)); if (hit) return hit; k.push(t); return t; };
return rows.map(r => {
  const a = read.get(r.site_id + '|' + r.prompt_id + '|' + r.engine); const out = {};
  for (const k of COLS) out[k] = r[k] === undefined ? '' : r[k];
  if (out.position === '') out.position = null;
  if (r._stored) out._stored = true;   // W2-E1: AI Metrics counts its money once (an earlier part paid for it)
  if (a && r.answered) {
    out.detail_json = AAD.markAnalysed(out.detail_json);   // W2-E1: the analyst read this answer (a later part never reads it again)
    const p = plans.find(x => x.site_id === r.site_id) || { brand_names: [r.domain], domain: r.domain, competitors: [], configured_competitors: [] };
    const ours = (b) => { const d = normD(b.domain); const nm = String(b.name || '').toLowerCase(); return (d && (d === p.domain || d.endsWith('.' + p.domain))) || (p.brand_names || []).some(x => String(x).toLowerCase() === nm || (nm && nm.includes(String(x).toLowerCase()) && String(x).length >= 5)); };
    // D19 (2026-10-11): a brand must map to a website or read like a business name - headings ("Tax technology and e-invoicing software") are not
    const brands = (Array.isArray(a.brands) ? a.brands : []).filter(b => b && b.name)
      .filter(b => ours(b) || /\./.test(normD(b.domain)) || brandish(b.name)).slice(0, 10);
    const ents = AIE.entitiesOf(r).map(e => ({ ...e }));
    const text = String(r._text || '');
    const conf = (Array.isArray(p.configured_competitors) ? p.configured_competitors : (p.competitors || [])).map(AIE.regD);
    const atOf = (name) => { const re = AIE.nameRe(name); if (!re) return -1; re.lastIndex = 0; const m = re.exec(AIE.visible(text)); return m ? m.index : -1; };
    let self = ents.find(e => e.role === 'self');
    brands.forEach((b, i) => {
      const dom = /\./.test(normD(b.domain)) ? AIE.regD(normD(b.domain)) : '';
      const role0 = ROLES.includes(String(b.role || '').toLowerCase()) ? String(b.role).toLowerCase() : 'competitor';
      if (ours(b)) { if (!self) { self = { id: p.domain, name: String(b.name).trim(), role: 'self', position: null, cited: !!r.cited }; ents.push(self); } self._named = true; self._ai = i; return; }
      const e = ents.find(x => x.role !== 'self' && ((dom && AIE.sameEntity(x.id, dom)) || String(x.name || '').toLowerCase() === String(b.name).toLowerCase().trim() || AIE.sameEntity(x.id, String(b.name).trim())));
      const isConf = (dom && conf.some(c => AIE.sameEntity(c, dom))) || (e && conf.some(c => AIE.sameEntity(c, e.id)));
      const hard = e && (e.role === 'source' && AIE.kindOfDomain(e.id) !== 'site');   // a government body, a directory or a news site stays a source
      const role = isConf ? 'competitor' : hard ? 'source' : role0;
      if (e) { e.role = e.role === 'self' ? 'self' : role; e._ai = i; if (e._at == null) e._at = atOf(e.name); return; }
      ents.push({ id: dom || String(b.name).trim().slice(0, 60), name: String(b.name).trim().slice(0, 60), role, position: null, cited: false, _ai: i, _at: atOf(b.name) });
    });
    // the client: named by the analyst, or a brand word that matched something else (the analyst says the business is not mentioned)
    let named = !!out.named;
    if (self && self._named) named = true;
    else if (named && String(a.sentiment) === 'not_mentioned') named = false;   // the brand word matched something else (a common word, another company)
    // positions: the client and its competitors in the ANALYST's order (it read the answer: "the business's place in the list is read, not
    // guessed from text positions"); a competitor only the parser found joins that order where the text puts it, before the first business
    // the analyst listed after it in the text
    for (const e of ents) if (e._at == null) e._at = atOf(e.name);
    const offered = ents.filter(e => (e.role === 'competitor' && (e._at >= 0 || e._ai != null)) || (e.role === 'self' && named));
    const spine = offered.filter(e => e._ai != null).sort((x, y) => x._ai - y._ai);
    const key = (e) => { if (e._ai != null) return spine.indexOf(e); const t = e._at >= 0 ? e._at : 1e9; const k2 = spine.findIndex(x => x._at >= 0 && x._at > t);
      return (k2 >= 0 ? k2 : spine.length) - 0.5 + (t / 1e10); };
    offered.sort((x, y) => key(x) - key(y));
    for (const e of ents) e.position = null; offered.forEach((e, i) => { e.position = i + 1; });
    out.named = named;
    out.mentioned = named || !!out.cited;
    out.position = named && self ? self.position : null;
    out.rank = out.position || 0;
    const C = AIE.compact(ents.sort((x, y) => (x.position == null ? 1e9 : x.position) - (y.position == null ? 1e9 : y.position)));
    out.entities_json = C.length ? JSON.stringify(C) : '';
    out.competitors = C.filter(e => e.role === 'competitor').map(e => e.id).slice(0, 12).join(', ');
    out.brands = C.filter(e => e.role === 'self' || e.role === 'competitor' || e.role === 'platform').map(e => e.name).join(', ');
    out.sentiment = out.mentioned && SENT.includes(String(a.sentiment)) ? String(a.sentiment) : '';
    // G10: with no fact sheet on file nothing can contradict it — the run reports "not checked", so a claim the model volunteered anyway is dropped
    // CR1201-CLAIM: the judge decides what is wrong; the analyst only proposes
    const wrong0 = a.facts_ok === false ? [] : (Array.isArray(a.wrong) ? a.wrong : []).filter(w => w && w.claim);
    const judged = wrong0.map(w => ({ w, j: AIC.judge({ claim: String(w.claim), correct: String(w.correct || '') }, sheetOf(p)) }));
    const dropped = judged.filter(x => !x.j.keep);
    if (dropped.length) { let d = {}; try { d = JSON.parse(out.detail_json || '{}') || {}; } catch (e) { d = {}; }
      d.claims_dropped = dropped.length; d.claims_dropped_why = dropped.map(x => x.j.verdict).slice(0, 6); out.detail_json = JSON.stringify(d); }
    out.issues = [...new Set(judged.filter(x => x.j.keep).map(x => x.w)
      .map(w => canonClaim(r.site_id, String(w.claim).slice(0, 160) + (w.correct ? ' → ' + String(w.correct).slice(0, 120) : ''))))].join(' | ').slice(0, 600);
  }
  return { json: out };
});
