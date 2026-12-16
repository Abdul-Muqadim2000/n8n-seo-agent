// RP1-RP9 (rank protection, 2026-12-15, package E1 "the kit": docs/rank-protect-2026-12-15/CONTRACTS.md C5 + C12).
//   RP1  CONFIG: bands, fall lines (#5 -> #15 slips, #2 -> #6 line only, #30 -> #32 no event), clean readings (live / few results / social /
//        moved / no anchor), the share test, Google's figure (windows, thin, best page of ours, lambda), gscRange
//   RP2  states from Google's figure: #5 -> #15 slips only after confirmation (cur window AND last 7 days), #2 -> #8 top-3 grace (tier 1 for
//        28 days), #2 -> #12 a card at once, #30 -> #32 no event, honeymoon (new, never a fall), demand_down, volatile
//   RP3  Search Console thin cannot confirm alone: watch (thin) until 2 clean readings >= 7 days apart AND the page's share falls; the lost
//        lambda rule (lost needs 3 clean not-found readings over 14 days AND no page impressions for max(14, 4.6 / lambda) days; never under 1/7)
//   RP4  hysteresis + "a -1 / failed / not-clean reading never moves a state"; episodes; decisions (stop -> parked, refresh -> recovering ->
//        outcome, leave -> no card, reopened once by a further fall)
//   RP5  displaced: a one-reading / one-window flicker is not displaced; both windows / 2 of 3 clean readings are (holding + displaced, D4)
//   RP6  diagnosis order (D0 D1 D1b D2 D4 D3o D5 D7 D9), D5 sure only with a control, choices per diagnosis, Look after limits
//   RP7  site-wide incident (3 searches fall within 14 days: one incident id on every row, D5 sure inside an update window), settle + freeze
//   RP8  PRODUCTION: techand "ms 365 erp" in the UAE (desktop live readings 30, 39, -1, 0, 32, 0, 5, 0, 0; Search Console's real daily UAE rows)
//        never reaches slipping or lost, also with the readings as if they were clean and past the honeymoon (V1 section 1 fragile variant)
//   RP9  PRODUCTION-BASED FALL: techand "microsoft dynamics erp" (UAE, real daily rows 10-24 .. 12-13 at about 16) followed by a fall to about
//        32 reaches slipping within 3-4 weekly cycles, D7 named from the clean readings, held as tier 1 while Google's December core update
//        rolls out; plus the real "dynamics 365 erp system" (climbing in Google while the tracker read 0) never falls
// The kit is read from v5/code/_rank_state.js as the build inlines it (no workflow carries it in step 1 except through other packages).
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, guard, reset, begin } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const ROOT = path.join(__dirname, '..');
  const RST = new Function(fs.readFileSync(path.join(ROOT, 'v5', 'code', '_rank_state.js'), 'utf8') + '\nreturn RST;')();
  const DAY = 864e5;
  const add = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  const T = 'https://www.example-site.ae';
  const TARGET = T + '/erp-guide', OTHER = T + '/erp-services';
  // daily query x page rows from `from` to `to`; fn(day, i) -> { pos, imp, page? } or null (no impressions that day)
  const gen = (from, to, fn) => { const out = []; for (let d = from, i = 0; d <= to; d = add(d, 1), i++) { const v = fn(d, i); if (v && v.imp > 0) out.push({ date: d, page: v.page || TARGET, impressions: v.imp, clicks: 0, position: v.pos }); } return out; };
  const pageRows = (q, url) => { const m = new Map(); for (const r of q) if (RST.sameUrl(r.page, url)) { const o = m.get(r.date) || { date: r.date, impressions: 0, clicks: 0, w: 0 }; o.impressions += r.impressions; o.w += r.position * r.impressions; m.set(r.date, o); }
    return [...m.values()].map(o => ({ date: o.date, impressions: o.impressions, clicks: 0, position: o.w / o.impressions })); };
  const siteRows = (from, to, imp) => gen(from, to, () => ({ imp, pos: 20 })).map(r => ({ date: r.date, impressions: r.impressions, clicks: Math.round(r.impressions / 10) }));
  const goog = (q, now, o = {}) => RST.google({ q_rows: q, p_rows: o.p_rows === undefined ? pageRows(q, o.target || TARGET) : o.p_rows, site_rows: o.site_rows, target_url: o.target || TARGET, domain: 'example-site.ae', end: RST.gscRange(now).end });
  const top = (doms) => J(doms.map(d => ({ domain: d, kind: 'organic' })));
  const RIVALS = ['rival-1.ae', 'rival-2.com', 'rival-3.ae', 'rival-4.com', 'rival-5.ae', 'rival-6.com', 'rival-7.ae', 'rival-8.com', 'rival-9.ae'];
  const reading = (day, pos, o = {}) => ({ checked_at: day + 'T09:00:00Z', site_position: pos, site_url: pos > 0 ? (o.url || TARGET) : '', target_position: pos > 0 && !o.url ? pos : 0, n: o.n == null ? 50 : o.n,
    src: o.src || 'queue', failed: o.failed || '', top10_json: o.top10 || top(pos > 0 && pos <= 10 ? [...RIVALS.slice(0, pos - 1), 'example-site.ae', ...RIVALS.slice(pos - 1)].slice(0, 10) : RIVALS.concat(['rival-10.ae'])), ...(o.extra || {}) });
  // fix-kit2 M-3: a reading kept with its top 20 (the slots below the top 10 filled by deep-11 .. deep-20)
  const deep = (r) => ({ ...r, top20_json: J(JSON.parse(r.top10_json).concat(Array.from({ length: 10 }, (_, i) => ({ domain: 'deep-' + (i + 11) + '.ae', kind: 'organic' })))) });
  const SITE = 'site_example-site-ae';
  const input = (now, o = {}) => ({ now: now + 'T10:00:00Z', site_id: SITE, domain: 'example-site.ae', keyword: o.keyword || 'erp guide uae', location_code: 2784, ladder_id: 'lad_x', rung: 4,
    target_url: o.target || TARGET, first_published: o.first_published == null ? '2026-01-10' : o.first_published, readings: o.readings || [], google: o.google, freeze: o.freeze, decision: o.decision, mode: 'shadow' });
  // weekly runs: fn(now) -> input; returns the rows, run after run
  const weekly = (start, n, fn, prev0 = null) => { const rows = []; let prev = prev0; for (let i = 0; i < n; i++) { const now = add(start, 7 * i); const r = RST.step(prev, fn(now, i)); rows.push(r); prev = r; } return rows; };
  const states = (rows) => rows.map(r => r.state).join(',');

  await guard('RP1 kit config', async () => {
    reset(); const SN = 'RP1 (C5.1 / C5.4 / C5.3) the kit\'s numbers: bands, fall lines, clean readings, share test, Google\'s figure'; begin(SN); const check = mkCheck(SN);
    check('the kit evaluates and keeps its [stable] skeleton (mode, killed fails closed, stateKey, ALPHA3)', RST.mode(null, 's') === 'off' && RST.killed(null) === true && RST.stateKey('s', 'MS 365  ERP', 2784) === 's|ms 365 erp|2784' && RST.alpha3(2784) === 'are', '');
    check('bands: 3 top3, 4 p1, 10 p1, 10.3 p2, 21 p3, 31 deep, 51 / 0 beyond, -1 unread', J([3, 4, 10, 10.3, 21, 31, 51, 0, -1].map(RST.band)) === J(['top3', 'p1', 'p1', 'p2', 'p3', 'deep', 'beyond', 'beyond', '']), J([3, 4, 10, 10.3, 21, 31, 51, 0, -1].map(RST.band)));
    const L = [2, 5, 8, 16, 30].map(b => RST.fallLine(b));
    check('fall lines: B 2 -> 6, B 5 -> 11, B 8 -> 13, B 16 -> 24, B 30 -> none (never slipping)', J(L.map(l => l.line)) === J([6, 11, 13, 24, null]) && !L[4].can_slip && L[0].grace, J(L));
    check('#5 -> #15 is past its line, #2 -> #6 is not (line only), #30 -> #32 has no line', RST.pastLine(15, L[1].line) && !RST.pastLine(6, L[0].line) && !RST.pastLine(32, L[4].line), '');
    check('not found among 50 results is past a line of 24; among 20 results it is not past a line of 24', RST.pastLine(0, 24, 50) && !RST.pastLine(0, 24, 20), '');
    const c = (r, last) => RST.clean(r, last).why || 'clean';
    const base = reading('2026-11-01', 12);
    check('clean: a queue reading with 50 results and our site found is clean', c(base) === 'clean', c(base));
    check('not clean: a live weekly reading, a failed one, -1, flagged poisoned, 12 results', J([c({ ...base, src: 'live' }), c({ ...base, failed: 'not_ready' }), c({ ...base, site_position: -1 }), c({ ...base, poisoned: true }), c({ ...base, n: 12 })])
      === J(['not_queue', 'failed', 'unread', 'poisoned', 'few_results']), '');
    const soc = reading('2026-11-01', 12, { top10: top(['facebook.com', 'www.linkedin.com', 'medium.com', 'rival-1.ae', 'rival-2.com']) });
    // fix-kit M4 (REVIEW_SEO M4): this assertion used to say a FOUND reading with 3 social hosts is not clean (the defect: a real reading of our
    // page thrown away); the cap now judges only a not-found reading, where a page of social results may be a substitute page that hides ours
    const socNf = reading('2026-11-01', 0, { top10: top(['facebook.com', 'www.linkedin.com', 'medium.com', 'rival-1.ae', 'rival-2.com']) });
    check('more than 2 social / forum hosts in the top 10 of a NOT-FOUND reading (maybe a poisoned page) is not clean', c(socNf, reading('2026-10-25', 12)) === 'social', c(socNf, reading('2026-10-25', 12)));
    check('fix-kit M4: a reading that FOUND our page at #12 with 3 social hosts in the top 10 is clean (the poison check passed)', c(soc) === 'clean', c(soc));
    const nf = reading('2026-11-08', 0);
    check('not found: clean only when the results page is the same as the last clean one (>= 40%); no anchor -> not clean', c(nf, reading('2026-11-01', 12)) === 'clean' && c(nf) === 'no_anchor'
      && c(reading('2026-11-08', 0, { top10: top(['a.com', 'b.com', 'c.com', 'd.com', 'e.com', 'f.com', 'g.com', 'h.com', 'i.com', 'j.com']) }), reading('2026-11-01', 12)) === 'moved', '');
    const st = RST.shareTest(2, 40, 1000, 2000);
    check('share test: 2 page impressions in cur vs 40 in base with flat site demand falls (p < 0.05, n 42)', st.falls && st.n === 42 && st.p < 0.05, J(st));
    const sd = RST.shareTest(7, 40, 500, 2000);
    check('share test: the page falls with the whole site (demand down): not a share fall', !sd.falls, J(sd));
    check('share test: n under 20 never falls', !RST.shareTest(0, 15, 100, 200).falls, '');
    check('gscRange: 73 days ending 3 days before now (final data)', J(RST.gscRange('2026-12-15T10:00:00Z')) === J({ start: '2026-10-01', end: '2026-12-12' }), J(RST.gscRange('2026-12-15')));
    const q = gen('2026-10-01', '2026-12-12', (d) => (d >= '2026-11-29' ? { pos: 9, imp: 4, page: OTHER } : { pos: 6, imp: 5 })).concat(gen('2026-10-01', '2026-12-12', () => ({ pos: 40, imp: 1, page: OTHER })));
    const g = goog(q, '2026-12-15');
    check('Google figure: cur window 2026-11-29..12-12, best page of ours per day (9, not the 40 of the other page), not thin', g.read && g.windows.cur.from === '2026-11-29' && g.windows.cur.position === 9 && !g.thin, J(g.windows.cur));
    check('base window = the 28 days before cur at 6; 4 baseline windows of 14 days; the top page per window', g.windows.base.position === 6 && g.windows.baseline.length === 4 && RST.sameUrl(g.windows.cur.top_page, OTHER) && RST.sameUrl(g.windows.base.top_page, TARGET), J([g.windows.base.position, g.windows.cur.top_page, g.windows.base.top_page]));
    check('page lambda from the 56 baseline days, zero_days counts days since the last page impression', g.page.lambda > 3 && g.page.zero_days === 14, J(g.page));
    check('q_rows null -> not read (never "no impressions")', RST.google({ q_rows: null, end: '2026-12-12' }).read === false, '');
    const th = goog(gen('2026-10-01', '2026-12-12', (d, i) => (i % 9 === 0 ? { pos: 8, imp: 1 } : null)), '2026-12-15');
    check('thin: a search with one impression every 9 days is thin', th.thin, J([th.windows.cur.impressions, th.windows.cur.days]));
  });

  await guard('RP2 states from Google', async () => {
    reset(); const SN = 'RP2 (C5.5 / C5.9) states from Google\'s figure: fall lines per start position, confirmation, top-3 grace, honeymoon, demand down, no event at #30'; begin(SN); const check = mkCheck(SN);
    // an established page (first published 2026-01-10) at `from` until `fallDay`, then at `to`; 6 impressions a day
    const series = (from, to, fallDay, imp = 6, impAfter = imp) => gen('2026-08-01', '2027-02-28', (d) => (d < fallDay ? { pos: from, imp } : { pos: to, imp: impAfter }));
    const run1 = (q, now, o = {}) => RST.step(o.prev || null, input(now, { google: goog(q, now, o), ...o }));
    const q515 = series(5, 15, '2026-12-01');
    const a = run1(q515, '2026-12-07');   // 3 final days after the fall (end 12-04)
    check('#5 -> #15, three days in: not a fall yet (the 14-day window is not past the line)', !RST.fell(a.state) && a.earned === true && a.baseline === 5, J([a.state, a.baseline, a.g_position]));
    const rows = weekly('2026-11-23', 5, (now) => input(now, { google: goog(q515, now) }));
    check('#5 -> #15 weekly: holding until the cur window AND the last 7 days are past 11, then slipping (a card, tier 2)', /^holding,holding,(watch|holding),(watch,)?slipping/.test(states(rows)) && rows[rows.length - 1].state === 'slipping' && rows[rows.length - 1].tier === 2, states(rows) + ' ' + J(rows.map(r => r.g_position)));
    const sl = rows[rows.length - 1];
    check('the fallen row: one episode open since it entered watch / slipping, baseline kept, band p2, events', /^ep2026/.test(sl.episode) && sl.baseline === 5 && sl.band === 'p2' && JSON.parse(sl.events_json).some(e => e.kind === 'episode_open'), J([sl.episode, sl.episode_at, sl.baseline, sl.band]));
    const r26 = weekly('2026-11-23', 6, (now) => input(now, { google: goog(series(2, 6, '2026-12-01'), now) }));
    check('#2 -> #6: never a fall (6 is not past the line of 6): a line only', r26.every(r => !RST.fell(r.state) && r.tier <= 1), states(r26));
    const r28 = weekly('2026-11-23', 8, (now) => input(now, { google: goog(series(2, 8, '2026-12-01'), now) }));
    const s28 = r28.filter(r => r.state === 'slipping');
    check('#2 -> #8: slipping, but tier 1 (top3_grace) for 28 days, then a card', s28.length >= 2 && s28[0].hold_reason === 'top3_grace' && s28[0].tier === 1 && r28[r28.length - 1].tier === 2 && r28[r28.length - 1].hold_reason === '', J(r28.map(r => [r.state, r.hold_reason, r.tier])));
    const r212 = weekly('2026-11-23', 5, (now) => input(now, { google: goog(series(2, 12, '2026-12-01'), now) }));
    const i212 = r212.findIndex(r => r.state === 'slipping'), c212 = r212.findIndex(r => r.tier === 2);
    check('#2 -> #12 (off page one): a card as soon as Google\'s 14-day figure is worse than 10 (the next week), not after the 28-day grace', i212 >= 0 && c212 >= i212 && c212 - i212 <= 1 && r212[c212].hold_reason === '', J(r212.map(r => [r.state, r.hold_reason, r.tier, r.g_position])));
    const r3032 = weekly('2026-11-23', 6, (now) => input(now, { google: goog(series(30, 32, '2026-12-01'), now) }));
    check('#30 -> #32: no event at all (no watch, no fall, tier 0 after the first run)', r3032.every(r => ['holding'].includes(r.state)) && r3032.slice(1).every(r => r.tier === 0), J(r3032.map(r => [r.state, r.tier, r.earned])));
    const r3040 = weekly('2026-11-23', 6, (now) => input(now, { google: goog(series(18, 30, '2026-12-01'), now) }));
    check('#18 -> #30 (baseline 18, line 26): slipping', r3040.some(r => r.state === 'slipping'), states(r3040));
    // honeymoon: a page first published 2026-11-01 at 8, then at 30 from 12-01: new, never earned, never a fall
    const hq = gen('2026-11-01', '2027-02-28', (d) => (d < '2026-12-01' ? { pos: 8, imp: 6 } : { pos: 30, imp: 6 }));
    const hr = weekly('2026-11-20', 6, (now) => input(now, { google: goog(hq, now), first_published: '2026-11-01' }));
    check('honeymoon: a new page that sat higher in its first weeks and settled lower is new, never earned, never a fall', hr.every(r => !RST.fell(r.state) && r.state !== 'watch') && hr.slice(0, 5).every(r => r.state === 'new') && hr.every(r => !r.earned), J(hr.map(r => [r.state, r.earned])));
    // demand down: position steady at 8, impressions halve, the whole site's impressions halve too
    const dq = gen('2026-08-01', '2027-02-28', (d) => ({ pos: 8, imp: d < '2026-11-25' ? 10 : 4 }));
    const site = gen('2026-08-01', '2027-02-28', (d) => ({ pos: 20, imp: d < '2026-11-25' ? 200 : 80 })).map(r => ({ date: r.date, impressions: r.impressions, clicks: 10 }));
    const dd = RST.step(null, input('2026-12-15', { google: goog(dq, '2026-12-15', { site_rows: site }) }));
    check('demand_down: fewer searches with the position unchanged and the share not falling: no state change, a tier 1 line', dd.state === 'holding' && dd.hold_reason === 'demand_down' && dd.tier === 1, J([dd.state, dd.hold_reason, dd.tier, dd.share, dd.share_prev]));
    // volatile: Google itself swings past its noise both ways within 4 weeks
    const vq = gen('2026-08-01', '2027-02-28', (d) => ({ pos: d < '2026-11-16' ? 8 : d < '2026-11-23' ? 8 : d < '2026-11-30' ? 16 : d < '2026-12-07' ? 7 : 8, imp: 6 }));
    const vr = RST.step(null, input('2026-12-10', { google: goog(vq, '2026-12-10') }));
    check('volatile: Google moved past its noise in both directions within 4 weeks (Unsettled)', vr.state === 'volatile', J([vr.state, RST.google({ q_rows: vq, end: RST.gscRange('2026-12-10').end, target_url: TARGET }).windows.weeks.map(w => w.position)]));
    const climb = RST.step(null, input('2026-12-15', { google: goog(gen('2026-08-01', '2027-01-30', (d) => ({ pos: d < '2026-11-28' ? 16 : 9, imp: 6 })), '2026-12-15') }));
    check('climbing: Google\'s position improved >= 3 places window over window', climb.state === 'climbing', J([climb.state, climb.g_position, climb.g_prev_position]));
    const won = RST.step(null, input('2026-12-15', { google: goog(gen('2026-08-01', '2027-01-30', () => ({ pos: 2, imp: 9 })), '2026-12-15') }));
    check('won: Google median <= 3 on >= 5 days', won.state === 'won', won.state);
  });

  await guard('RP3 thin and lost', async () => {
    reset(); const SN = 'RP3 (C5.9, V1 F1) thin Search Console cannot confirm alone; the lost lambda rule'; begin(SN); const check = mkCheck(SN);
    // earned through 3 clean readings at 7-9 after the honeymoon; Search Console nearly empty (1 impression every 10 days)
    const early = [reading('2026-10-05', 8), reading('2026-10-12', 7), reading('2026-10-19', 9), reading('2026-10-26', 8)];
    const thinQ = gen('2026-08-01', '2027-02-28', (d, i) => (i % 10 === 0 ? { pos: 8, imp: 1 } : null));
    const one = RST.step(null, input('2026-11-06', { google: goog(thinQ, '2026-11-06'), readings: early.concat([reading('2026-11-02', 25)]) }));
    check('one clean reading past the line with Google thin: watch, hold_reason thin, no card', one.state === 'watch' && one.hold_reason === 'thin' && one.tier <= 1 && one.earned, J([one.state, one.hold_reason, one.tier, one.baseline, one.earned]));
    const two = RST.step(one, input('2026-11-13', { google: goog(thinQ, '2026-11-13'), readings: early.concat([reading('2026-11-02', 25), reading('2026-11-09', 27)]) }));
    check('two clean readings 7 days apart past the line, Google thin, the page share does not fall (no data): still watch thin (no confirmation by our own reads alone)', two.state === 'watch' && two.hold_reason === 'thin', J([two.state, two.hold_reason, two.share]));
    // the same with page impressions that fall: 2 a day until 10-27, then none (share test n >= 20 falls)
    const pq = gen('2026-08-01', '2027-02-28', (d) => (d < '2026-10-27' ? { pos: 8, imp: 2 } : null));
    const siteFlat = siteRows('2026-08-01', '2027-02-28', 100);
    const three = RST.step(one, input('2026-11-13', { google: RST.google({ q_rows: thinQ, p_rows: pageRows(pq, TARGET), site_rows: siteFlat, target_url: TARGET, domain: 'example-site.ae', end: RST.gscRange('2026-11-13').end }),
      readings: early.concat([reading('2026-11-02', 25), reading('2026-11-09', 27)]) }));
    check('thin query, 2 clean readings past the line AND the page share falls (binomial): slipping', three.state === 'slipping', J([three.state, three.hold_reason, three.share, three.share_prev]));
    // lost: lambda 2 a day: needs 3 clean not-found readings over 14 days and 14 days without a page impression
    const nfR = early.concat([reading('2026-11-02', 0), reading('2026-11-09', 0), reading('2026-11-16', 0)]);
    const lost = RST.step(three, input('2026-11-20', { google: RST.google({ q_rows: thinQ, p_rows: pageRows(pq, TARGET), site_rows: siteFlat, target_url: TARGET, end: RST.gscRange('2026-11-20').end }), readings: nfR }));
    check('lost: 3 clean not-found readings over 14 days AND no page impressions for >= max(14, 4.6 / lambda) days', lost.state === 'lost' && lost.tier === 2, J([lost.state, lost.hold_reason]));
    // lambda under 1/7 (a page with 1 impression a fortnight): never lost
    const rare = gen('2026-08-01', '2027-02-28', (d, i) => (i % 14 === 0 && d < '2026-10-27' ? { pos: 8, imp: 1 } : null));
    const nl = RST.step(one, input('2026-11-20', { google: RST.google({ q_rows: rare, p_rows: pageRows(rare, TARGET), site_rows: siteFlat, target_url: TARGET, end: RST.gscRange('2026-11-20').end }), readings: nfR }));
    check('lambda < 1/7: never lost (at most watch with lost_unsure)', nl.state !== 'lost' && nl.hold_reason === 'lost_unsure', J([nl.state, nl.hold_reason]));
    // lambda 0.5 a day: 4.6 / 0.5 = 9.2 -> 14 days; page impressions stopped only 10 days before the end: not lost yet
    const pq2 = gen('2026-08-01', '2027-02-28', (d, i) => (d < '2026-11-07' && i % 2 === 0 ? { pos: 8, imp: 1 } : null));
    const nl2 = RST.step(one, input('2026-11-20', { google: RST.google({ q_rows: thinQ, p_rows: pageRows(pq2, TARGET), site_rows: siteFlat, target_url: TARGET, end: RST.gscRange('2026-11-20').end }), readings: nfR }));
    check('lambda 0.5: page impressions stopped 10 days ago (< 14): not lost yet', nl2.state !== 'lost', J([nl2.state, nl2.hold_reason]));
  });

  await guard('RP4 hysteresis and decisions', async () => {
    reset(); const SN = 'RP4 (C5.9 / C6.3 / C9) hysteresis, unread readings never move a state, episodes and decisions'; begin(SN); const check = mkCheck(SN);
    const early = [reading('2026-10-05', 8), reading('2026-10-12', 7), reading('2026-10-19', 9)];
    const pq = gen('2026-08-01', '2027-02-28', (d) => (d < '2026-10-27' ? { pos: 8, imp: 2 } : null));
    const G = (now) => RST.google({ q_rows: [], p_rows: pageRows(pq, TARGET), site_rows: siteRows('2026-08-01', '2027-02-28', 100), target_url: TARGET, end: RST.gscRange(now).end });
    const fallR = early.concat([reading('2026-11-02', 25), reading('2026-11-09', 27)]);
    const s1 = RST.step(null, input('2026-11-13', { google: G('2026-11-13'), readings: fallR }));
    check('setup: slipping on thin Google (share falls) with 2 clean readings past the line', s1.state === 'slipping', J([s1.state, s1.hold_reason]));
    // -1 / failed / live / poisoned readings never move a state (Google unread: nothing new)
    const junk = fallR.concat([reading('2026-11-16', -1), reading('2026-11-16', 4, { failed: 'not_ready' }), reading('2026-11-16', 3, { src: 'live' }), reading('2026-11-17', 3, { extra: { poisoned: true } })]);
    const s2 = RST.step(s1, input('2026-11-18', { google: { read: false }, readings: junk }));
    check('-1, failed, live and poisoned readings never move a state (slipping stays, nothing changed)', s2.state === 'slipping' && !RST.changed(s1, s2), J([s2.state, RST.changed(s1, s2)]));
    const h0 = RST.step(null, input('2026-11-01', { readings: early.concat([reading('2026-10-26', 8)]) }));
    const h1 = RST.step(h0, input('2026-11-08', { google: { read: false }, readings: early.concat([reading('2026-10-26', 8), reading('2026-11-05', 0, { src: 'live' }), reading('2026-11-06', -1)]) }));
    check('a holding row stays holding on a live 0 and a -1 (never watch)', h0.state === 'holding' && h1.state === 'holding' && !RST.changed(h0, h1), J([h0.state, h1.state]));
    // hysteresis: one good clean reading does not end slipping; two do
    const b1 = RST.step(s1, input('2026-11-20', { google: G('2026-11-20'), readings: fallR.concat([reading('2026-11-16', 8)]) }));
    const b2 = RST.step(b1, input('2026-11-27', { google: G('2026-11-27'), readings: fallR.concat([reading('2026-11-16', 8), reading('2026-11-23', 9)]) }));
    check('leaving slipping needs 2: one good clean reading keeps slipping, the second ends it (episode closed)', b1.state === 'slipping' && b2.state !== 'slipping' && !RST.episodeOpen(b2) && JSON.parse(b2.events_json).some(e => e.kind === 'episode_close'), J([b1.state, b2.state]));
    const w0 = RST.step(null, input('2026-11-06', { readings: early.concat([reading('2026-10-26', 8), reading('2026-11-02', 14)]) }));
    const w1 = RST.step(w0, input('2026-11-13', { readings: early.concat([reading('2026-10-26', 8), reading('2026-11-02', 14), reading('2026-11-09', 9)]) }));
    check('leaving watch needs one clean reading back at or better than the line', w0.state === 'watch' && w1.state === 'holding', J([w0.state, w1.state]));
    // decisions
    const ep = s1.episode;
    const pk = RST.step(s1, input('2026-11-20', { google: G('2026-11-20'), readings: fallR, decision: { choice: 'stop', episode: ep, at: '2026-11-19T10:00:00Z', by: 'u1' } }));
    check('stop -> parked (Resting): the episode closes, no card, no diagnosis', pk.state === 'parked' && pk.tier <= 1 && !pk.choices_json && pk.action === 'stop', J([pk.state, pk.tier, pk.action]));
    const lv = RST.step(s1, input('2026-11-20', { google: G('2026-11-20'), readings: fallR, decision: { choice: 'leave', episode: ep, at: '2026-11-19T10:00:00Z' } }));
    check('leave: still slipping, no card this episode (tier 1, decided)', lv.state === 'slipping' && lv.tier === 1 && lv.hold_reason === 'decided', J([lv.state, lv.tier, lv.hold_reason]));
    const lv2 = RST.step(lv, input('2026-11-27', { google: G('2026-11-27'), readings: fallR.concat([reading('2026-11-23', 0)]), decision: { choice: 'leave', episode: ep, at: '2026-11-19T10:00:00Z' } }));
    check('leave, then a further fall past the next line (27 -> not found): reopened once in a new episode, a card again', lv2.episode !== ep && lv2.tier === 2 && JSON.parse(lv2.events_json).some(e => e.kind === 'reopened'), J([lv2.episode, ep, lv2.tier, lv2.state]));
    const rw = RST.step(s1, input('2026-11-20', { google: G('2026-11-20'), readings: fallR, decision: { choice: 'refresh', episode: ep, at: '2026-11-19T10:00:00Z', request_id: 'r1' } }));
    check('refresh chosen, not live yet: still slipping, tier 1 (refresh_waiting), action recorded, attempts 1', rw.state === 'slipping' && rw.hold_reason === 'refresh_waiting' && rw.tier === 1 && rw.action === 'refresh' && rw.action_ref === 'r1' && rw.attempts === 1, J([rw.state, rw.hold_reason, rw.attempts]));
    const rc = RST.step(rw, input('2026-11-27', { google: G('2026-11-27'), readings: fallR, decision: { choice: 'refresh', episode: ep, at: '2026-11-19T10:00:00Z', request_id: 'r1', published_at: '2026-11-24T08:00:00Z' } }));
    check('the refresh went live: recovering (Being watched after a change) until outcome_at = publish + 56 days', rc.state === 'recovering' && rc.outcome_at === '2027-01-19', J([rc.state, rc.outcome_at]));
    // fix-kit (app fixer note 3): the app deletes the decision row of a refresh whose run failed; a refresh never published is not live
    const gone = RST.step(rw, input('2026-11-27', { google: G('2026-11-27'), readings: fallR }));
    check('fix-kit: the refresh decision row is gone (its run failed): undecided again (no refresh_waiting, no recovering, the refresh action dropped)',
      gone.state !== 'recovering' && gone.hold_reason !== 'refresh_waiting' && gone.action === '' && gone.action_ref === '', J([gone.state, gone.hold_reason, gone.action, gone.action_ref]));
    const dead = RST.step(rw, input('2026-12-24', { google: G('2026-12-24'), readings: fallR, decision: { choice: 'refresh', episode: ep, at: '2026-11-19T10:00:00Z', request_id: 'r1' } }));
    check('fix-kit: a refresh with no published content-log row 35 days after the decision (window 28) never went live: undecided again, not recovering',
      dead.state !== 'recovering' && dead.hold_reason !== 'refresh_waiting' && dead.action === '', J([dead.state, dead.hold_reason, dead.action]));
    const wait2 = RST.step(rw, input('2026-12-10', { google: G('2026-12-10'), readings: fallR, decision: { choice: 'refresh', episode: ep, at: '2026-11-19T10:00:00Z', request_id: 'r1' } }));
    check('fix-kit: ...21 days after the decision it is still waiting for its publish (refresh_waiting, action kept)', wait2.hold_reason === 'refresh_waiting' && wait2.action === 'refresh', J([wait2.state, wait2.hold_reason, wait2.action]));
    const gLow = RST.google({ q_rows: gen('2026-11-01', '2027-02-28', () => ({ pos: 26, imp: 5 })), target_url: TARGET, end: RST.gscRange('2027-01-20').end });
    const oc = RST.step(rc, input('2027-01-20', { google: gLow, readings: [reading('2026-12-20', 26), reading('2027-01-10', 28)], decision: { choice: 'refresh', episode: ep, published_at: '2026-11-24T08:00:00Z', request_id: 'r1' } }));
    const oc2 = RST.step(rc, input('2027-01-20', { google: G('2027-01-20'), readings: [reading('2026-12-20', 26), reading('2027-01-10', 28)], decision: { choice: 'refresh', episode: ep, published_at: '2026-11-24T08:00:00Z', request_id: 'r1' } }));
    check('after outcome_at with Google too thin to confirm: outcome cant_tell (never "not back" on our own reads)', oc2.outcome === 'cant_tell', J([oc2.state, oc2.outcome]));
    check('after outcome_at, still past the line: outcome not_back and a new episode (the next step can be decided)', oc.outcome === 'not_back' && oc.episode !== ep && RST.fell(oc.state), J([oc.state, oc.outcome, oc.episode]));
  });

  await guard('RP5 displaced', async () => {
    reset(); const SN = 'RP5 (C5.10) displaced needs both windows or 2 of 3 clean readings; displaced + holding is never a fall'; begin(SN); const check = mkCheck(SN);
    const early = [reading('2026-10-05', 8), reading('2026-10-12', 7), reading('2026-10-19', 9)];
    const one = RST.displaced({ target_url: TARGET, readings: early.concat([reading('2026-10-26', 8, { url: OTHER })]), now: '2026-11-01' });
    check('one clean reading showing another of our pages is a flicker: not displaced', !one.displaced, J(one));
    const two = RST.displaced({ target_url: TARGET, readings: early.concat([reading('2026-10-26', 8, { url: OTHER }), reading('2026-11-02', 9, { url: OTHER })]), now: '2026-11-05' });
    check('2 of the last 3 clean readings show another page of ours: displaced, holder named', two.displaced && RST.sameUrl(two.holder_url, OTHER) && two.src === 'clean', J(two));
    const qCur = gen('2026-08-01', '2026-12-12', (d) => ({ pos: 8, imp: 5, page: d >= '2026-11-29' ? OTHER : TARGET }));
    const g1 = RST.displaced({ target_url: TARGET, google: goog(qCur, '2026-12-15'), now: '2026-12-15' });
    check('Google\'s top page is another of ours in the cur window only: not displaced', !g1.displaced, J(g1));
    const qBoth = gen('2026-08-01', '2026-12-12', (d) => ({ pos: 8, imp: 5, page: d >= '2026-10-25' ? OTHER : TARGET }));
    const row = RST.step(null, input('2026-12-15', { google: goog(qBoth, '2026-12-15') }));
    check('Google shows another of ours in both windows, the site holds at 8: holding + displaced (a line), never a fall', row.state === 'holding' && row.displaced === true && RST.sameUrl(row.holder_url, OTHER) && row.hold_reason === 'displaced' && row.tier === 1, J([row.state, row.displaced, row.hold_reason, row.tier]));
  });

  await guard('RP6 diagnosis and choices', async () => {
    reset(); const SN = 'RP6 (C5.11 / C5.13 / C7.2) diagnosis order, D5 sure only with a control, choices per cause, Look after limits'; begin(SN); const check = mkCheck(SN);
    const now = '2026-12-20';
    const q = gen('2026-08-01', '2027-02-28', (d) => (d < '2026-11-28' ? { pos: 6, imp: 6 } : { pos: 25, imp: 6 }));
    const g = goog(q, now);
    const pre = [reading('2026-10-20', 6), reading('2026-11-01', 6), reading('2026-11-15', 5)].map(deep);
    const post = [reading('2026-12-01', 24, { top10: top(['new-a.ae', 'new-b.com', ...RIVALS.slice(0, 8)]) }), reading('2026-12-08', 25, { top10: top(['new-a.ae', 'new-b.com', ...RIVALS.slice(0, 8)]) }), reading('2026-12-15', 26, { top10: top(['new-a.ae', 'facebook.com', 'new-b.com', ...RIVALS.slice(0, 7)]) })];
    const base = { google: g, readings: pre.concat(post) };
    const row = RST.next(null, input(now, base));
    check('setup: slipping from 6 to 25, not thin', row.state === 'slipping' && row.baseline === 6, J([row.state, row.baseline, row.g_position]));
    const D = (ctx) => RST.diagnose({ row, now: now + 'T10:00:00Z', google: g, readings: base.readings, domain: 'example-site.ae', ...ctx });
    check('D9 with nothing else known... except the new pages above: D7 sure (entrants in >= 2 clean readings, social hosts excluded)', (() => { const d = D({}); return d.code === 'D7' && d.sure === 'sure' && J(d.reason_args.entrants) === J(['new-a.ae', 'new-b.com']); })(), J(D({})));
    check('D1 first: Page Watch read the page answering 404 (bypasses everything)', D({ page_watch: [{ url: TARGET, status: 404, checked_at: '2026-12-18' }], alerts: [{ kind: 'manual_action', status: 'new', received_at: '2026-12-10' }] }).code === 'D1', '');
    check('D1 also for noindex and a canonical elsewhere', D({ page_watch: [{ url: TARGET, status: 200, noindex: true }] }).reason_args.why === 'noindex' && D({ page_watch: [{ url: TARGET, status: 200, canonical_ok: false, canonical: OTHER }] }).reason_args.why === 'canonical', '');
    check('D1b: an open manual action (Console Alerts) before D2', D({ alerts: [{ kind: 'manual_action', status: 'new', received_at: '2026-12-10', subject: 'Manual action' }], index_rows: [{ url: TARGET, state: 'not_indexed' }] }).code === 'D1b', '');
    check('a resolved manual action is not D1b', D({ alerts: [{ kind: 'manual_action', status: 'resolved', received_at: '2026-12-10' }] }).code !== 'D1b', '');
    check('D2: Index coverage says the page is not in Google', D({ index_rows: [{ url: TARGET, state: 'not_indexed', cause: 'crawled_not_indexed' }] }).code === 'D2', '');
    check('D3o: our publish 3-28 days before the first bad day (sure)', (() => { const d = D({ logs: [{ status: 'published', published_url: TARGET, published_at: '2026-11-15T09:00:00Z' }] }); return d.code === 'D3o' && d.sure === 'sure'; })(), J(D({ logs: [{ status: 'published', published_url: TARGET, published_at: '2026-11-15T09:00:00Z' }] })));
    check('a publish 2 days before is not D3o (too close), nor 40 days before', D({ logs: [{ status: 'published', published_url: TARGET, published_at: '2026-11-26T09:00:00Z' }] }).code !== 'D3o' && D({ logs: [{ status: 'published', published_url: TARGET, published_at: '2026-10-19T09:00:00Z' }] }).code !== 'D3o', '');
    const ev = [{ kind: 'core', title: 'November 2026 core update', started_at: '2026-11-20T10:00:00Z', ended_at: '2026-12-01T10:00:00Z', status: 'complete' }];
    check('D5 without a control is only likely: the diagnosis goes on (D7 sure wins)', D({ events: ev }).code === 'D7', J(D({ events: ev })));
    const noEntrants = { ...base, readings: pre.concat(post.map(r => ({ ...r, top10_json: top(RIVALS) }))) };
    const D2 = (ctx) => RST.diagnose({ row, now, google: g, readings: noEntrants.readings, ...ctx });
    check('D5 likely is returned when nothing sure follows; D5 sure with the site-wide rule', D2({ events: ev }).code === 'D5' && D2({ events: ev }).sure === 'likely' && D2({ events: ev, sitewide: true }).sure === 'sure', J([D2({ events: ev }), D2({ events: ev, sitewide: true }).sure]));
    check('D9 unknown (unsure) when nothing else holds', D2({}).code === 'D9' && D2({}).sure === 'unsure', J(D2({})));
    const disp = { ...row, displaced: true, holder_url: OTHER };
    check('D4 before D3o / D5: another page of ours holds the search', RST.diagnose({ row: disp, now, google: g, readings: base.readings, logs: [{ status: 'published', published_url: TARGET, published_at: '2026-11-15' }] }).code === 'D4', '');
    check('D0 first when our check disagrees with Google (hold_reason our_check_disagrees)', RST.diagnose({ row: { ...row, state: 'holding', hold_reason: 'our_check_disagrees' }, now }).code === 'D0', '');
    // choices
    const C = (code, sure, extra = {}) => RST.choices({ ...row, diagnosis: code, diagnosis_sure: sure, diagnosis_json: J({ reason_args: { first_bad_at: '2026-11-28' } }), ...extra }, null, { now, ...(extra.ctx || {}) });
    const ids = (cs) => cs.map(c => c.choice + (c.variant ? ':' + c.variant : '') + (c.suggested ? '*' : '')).join(',');
    check('D1 / D1b / D2: the page fix first, no rewrite choice', ids(C('D1', 'sure')) === 'fix*,snooze' && !C('D2', 'sure').some(c => c.choice === 'refresh'), ids(C('D1', 'sure')));
    check('D4: let the holder carry it / keep the target (both a re-plan), then leave', ids(C('D4', 'sure', { holder_url: OTHER })) === 'replan:holder*,replan:keep_target,leave', ids(C('D4', 'sure', { holder_url: OTHER })));
    check('D5 sure: remind (wait for the update), no refresh', ids(C('D5', 'sure')) === 'remind*,leave,snooze', ids(C('D5', 'sure')));
    check('D3o: leave suggested (restore comes in step 2), no refresh', ids(C('D3o', 'sure')) === 'leave*,snooze,replan,stop', ids(C('D3o', 'sure')));
    check('D9 unsure: leave, refresh, plan again, stop, nothing suggested', ids(C('D9', 'unsure')) === 'leave,refresh,replan,stop,snooze', ids(C('D9', 'unsure')));
    check('D7 sure, not a large lasting fall (6 -> 25 for 22 days): leave suggested', ids(C('D7', 'sure')) === 'leave*,refresh,replan,stop,snooze', ids(C('D7', 'sure')));
    const big = { g_position: 25, baseline: 6, basis_json: J({ g_thin: false, first_bad_at: '2026-11-10' }) };
    check('D7 sure, top 10 to worse than 20 for >= 28 days: refresh suggested', ids(C('D7', 'sure', big)) === 'leave,refresh*,replan,stop,snooze', ids(C('D7', 'sure', big)));
    const blocked = C('D7', 'sure', { ...big, ctx: { settle: { settling: true, until: '2027-01-05' } } }).find(c => c.choice === 'refresh');
    check('a refresh while the page settles carries blocked settle + until', blocked.blocked === 'settle' && blocked.until === '2027-01-05', J(blocked));
    check('D0: no choices (ours)', C('D0', 'sure').length === 0, '');
    const laRow = { ...row, ...big, diagnosis: 'D7', diagnosis_sure: 'sure' };
    const LA = (la, ctx = {}) => RST.lookAfterMay(laRow, la, { now, ...ctx }).why || 'ok';
    check('Look after: off by default; on + D7 sure + large lasting fall + Google not thin: ok', LA(null) === 'off' && LA({ on: true }) === 'ok', LA({ on: true }));
    check('Look after refuses: a monthly cap used, 2 per page in 6 months, 2 misses (paused), an update, settling, Google thin, D9', LA({ on: true, used_month: 1 }) === 'cap_month' && LA({ on: true, used_page_6m: 2 }) === 'cap_page'
      && LA({ on: true, misses: 2 }) === 'paused' && LA({ on: true }, { freeze: { frozen: true } }) === 'update' && LA({ on: true }, { settle: { settling: true } }) === 'settle'
      && RST.lookAfterMay({ ...laRow, basis_json: J({ g_thin: true, first_bad_at: '2026-11-10' }) }, { on: true }, { now }).why === 'google_thin' && RST.lookAfterMay({ ...laRow, diagnosis: 'D9', diagnosis_sure: 'unsure' }, { on: true }, { now }).why === 'cause_not_sure', '');
    const stepRow = RST.step(null, input(now, base), { lookAfter: { on: true } });
    check('step: diagnosis + choices stored on the row (D7 sure, choices_json, first_bad_at in basis_json, tier 2)', stepRow.diagnosis === 'D7' && JSON.parse(stepRow.choices_json).length === 5 && /2026-11-2/.test(JSON.parse(stepRow.basis_json).first_bad_at) && stepRow.tier === 2, J([stepRow.diagnosis, stepRow.tier, JSON.parse(stepRow.basis_json).first_bad_at]));
    const bad = RST.step(null, input(now, base), { page_watch: [{ url: TARGET, status: 500 }] });
    check('a broken ranked page is tier 3 (same-day alert) with the fix choice', bad.diagnosis === 'D1' && bad.tier === 3 && JSON.parse(bad.choices_json)[0].choice === 'fix', J([bad.diagnosis, bad.tier]));
  });

  await guard('RP7 site-wide, settle, freeze', async () => {
    reset(); const SN = 'RP7 (C5.12 / C5.8) a site-wide fall is one incident; settle wraps SP.settle; freeze copies IX.freeze'; begin(SN); const check = mkCheck(SN);
    const now = '2026-12-20';
    const mk = (kw, fall) => { const page = T + '/' + kw.replace(/ /g, '-');
      const q = gen('2026-08-01', '2027-02-28', (d) => (d < fall ? { pos: 7, imp: 6, page } : { pos: 22, imp: 6, page }));
      return { prev: null, input: input(now, { keyword: kw, target: page, google: goog(q, now, { target: page }) }) }; };
    const items = [mk('erp uae', '2026-11-28'), mk('crm uae', '2026-11-30'), mk('hr software uae', '2026-12-01'), { prev: null, input: input(now, { keyword: 'steady', target: T + '/steady', google: goog(gen('2026-08-01', '2027-02-28', () => ({ pos: 7, imp: 6, page: T + '/steady' })), now, { target: T + '/steady' }) }) }];
    const ev = [{ kind: 'core', title: 'November 2026 core update', started_at: '2026-11-20T10:00:00Z', ended_at: '2026-12-01T10:00:00Z', status: 'complete' }];
    const S = RST.site({ now, items, ctx: { events: ev } });
    check('3 of 4 earned searches fall within 14 days: one incident id on the three, not on the steady one', !!S.incident && S.incident_keys.length === 3 && S.rows.slice(0, 3).every(r => r.incident === S.incident) && !S.rows[3].incident, J([S.incident, S.rows.map(r => [r.state, r.incident])]));
    check('inside an update window with the site-wide rule: D5 sure, a line with the date (tier 1, no card)', S.rows.slice(0, 3).every(r => r.diagnosis === 'D5' && r.diagnosis_sure === 'sure' && r.tier === 1), J(S.rows.map(r => [r.diagnosis, r.diagnosis_sure, r.tier, r.hold_reason])));
    const one = RST.site({ now, items: [items[0], items[3]], ctx: { events: ev } });
    check('one fall on its own is never an incident (D5 only likely)', !one.incident && one.rows[0].diagnosis !== 'D5' || (one.rows[0].diagnosis === 'D5' && one.rows[0].diagnosis_sure === 'likely'), J([one.incident, one.rows[0].diagnosis, one.rows[0].diagnosis_sure]));
    const two = RST.site({ now, items: [items[0], items[1], items[3]] });
    check('2 of 3 earned searches (>= 30%) is an incident', !!two.incident && two.incident_keys.length === 2, J(two.incident_keys));
    // settle: SP.settle's answer is the rule; title-only adds 14 days; unread fails safe
    check('settle passes SP.settle\'s answer through', RST.settle({ settling: true, until: '2027-01-02', since: '2026-12-05', why: 'x' }, { now }).settling === true && RST.settle({ settling: false }, { now }).settling === false, '');
    check('settle adds a title-only change (14 days); an unread answer blocks actions', RST.settle({ settling: false }, { now, title_changed_at: '2026-12-10' }).until === '2026-12-24' && RST.settle(null, { now }).settling === true, J(RST.settle({ settling: false }, { now, title_changed_at: '2026-12-10' })));
    // freeze (the production events of 2026-12-14 plus a static seo_events.json mark)
    const prod = [{ kind: 'core', title: 'November 2026 core update', started_at: '2026-11-10T18:06:00+00:00', ended_at: '2026-11-24T14:03:00+00:00', status: 'complete' },
      { kind: 'core', title: 'December 2026 core update', started_at: '2026-11-24T15:02:00+00:00', ended_at: '', status: 'rolling_out' },
      { kind: 'spam', title: 'December 2026 spam update', started_at: '2026-12-08T08:29:00+00:00', ended_at: '2026-12-09T12:45:00+00:00', status: 'complete' }, { name: 'December 2025 core update', start: '2025-12-11', end: '2025-12-29' }];
    const f1 = RST.freeze(prod, '2026-12-15');
    check('2026-12-15: the December core update rolls out (21 days): actions and verdicts held', f1.frozen && f1.verdicts_held && /December 2026 core update/.test(f1.reason), J(f1));
    const f2 = RST.freeze(prod, '2026-12-30');
    check('a rollout still open after 30 days no longer holds (as IX.freeze); the spam update ended 12-09: verdicts to 12-23 only', !f2.frozen && !f2.verdicts_held, J(f2));
    const f3 = RST.freeze(prod, '2026-12-20');
    check('12-20 (26 days into the December rollout): frozen', f3.frozen, J(f3));
    const f4 = RST.freeze([{ name: 'March 2026 core update', start: '2026-03-27', end: '2026-04-08' }], '2026-04-12');
    check('a finished update: actions to end + 7, verdicts to end + 7 too (fix-kit2 L5: cards open with the actions; static seo_events.json marks work too)', f4.frozen && f4.until_actions === '2026-04-15' && f4.until_verdicts === '2026-04-15' && !RST.freeze([{ name: 'March 2026 core update', start: '2026-03-27', end: '2026-04-08' }], '2026-04-18').frozen
      && !RST.freeze([{ name: 'March 2026 core update', start: '2026-03-27', end: '2026-04-08' }], '2026-04-18').verdicts_held, J(f4));
    check('an announced update starting within 7 days: due (refreshes wait)', RST.freeze([{ kind: 'core', title: 'January 2027 core update', started_at: '2027-01-05', status: 'announced' }], '2027-01-01').due, '');
  });

  // ---- production: techand "ms 365 erp", UAE (r5 2026-12-15, live Search Console by country; desktop readings from seo_rank_history) ----
  const P0 = 'https://www.techand.ai/insights/is-microsoft-dynamics-365-an-erp-system', P1 = 'https://www.techand.ai/ms-365-erp-uae';
  const MS365 = [['2026-10-25', 0, 2, 31.5], ['2026-10-28', 0, 2, 36.5], ['2026-10-29', 0, 2, 28.5], ['2026-10-29', 1, 1, 1], ['2026-10-30', 1, 1, 10], ['2026-11-04', 0, 1, 47],
    ['2026-11-11', 0, 1, 36], ['2026-11-18', 0, 1, 8], ['2026-11-18', 1, 1, 27], ['2026-11-25', 1, 1, 8]].map(([date, p, imp, pos]) => ({ date, page: p ? P1 : P0, impressions: imp, clicks: 0, position: pos }));
  const MS365_LIVE = [['2026-10-25', 30], ['2026-10-29', 39], ['2026-11-05', -1], ['2026-11-08', 0], ['2026-11-12', 32], ['2026-11-19', 0], ['2026-11-26', 5], ['2026-12-03', 0], ['2026-12-10', 0]];
  await guard('RP8 production ms 365 erp', async () => {
    reset(); const SN = 'RP8 PRODUCTION techand "ms 365 erp" (UAE): Google has about one impression a week; the live readings 30, 39, -1, 0, 32, 0, 5, 0, 0 never make a fall'; begin(SN); const check = mkCheck(SN);
    const live = (upto) => MS365_LIVE.filter(([d]) => d <= upto).map(([d, p]) => ({ checked_at: d + 'T08:00:00Z', site_position: p, site_url: p > 0 ? P0 : '', n: 44, src: 'live' }));
    const mk = (now, o = {}) => ({ now: now + 'T10:00:00Z', site_id: 'site_techand-ai', domain: 'techand.ai', keyword: 'ms 365 erp', location_code: 2784, ladder_id: 'lad_mvjsa7995bsr', rung: 2,
      target_url: P1, first_published: '2026-10-28', readings: o.readings || live(now), google: RST.google({ q_rows: MS365.filter(r => r.date <= RST.gscRange(now).end), p_rows: null, target_url: P1, domain: 'techand.ai', end: RST.gscRange(now).end }), mode: 'shadow' });
    let prev = null; const out = [];
    for (const [d] of MS365_LIVE) { const r = RST.step(prev, mk(d)); out.push(r); prev = r; }
    for (const d of ['2026-12-17', '2026-12-24', '2026-12-31', '2027-01-07', '2027-01-14', '2027-02-04']) { const r = RST.step(prev, mk(d, { readings: live('2026-12-10') })); out.push(r); prev = r; }
    console.log('      ms 365 erp weekly: ' + out.map(r => r.updated_at.slice(5, 10) + ' ' + r.state + (r.hold_reason ? '(' + r.hold_reason + ')' : '')).join(' | '));
    check('never slipping or lost, never a card, across 15 weekly runs (2026-10-25 .. 2027-02-04)', out.every(r => !RST.fell(r.state) && r.tier < 2), J(out.map(r => [r.state, r.tier])));
    check('never even watch (nothing holds the page): new in its 8-week honeymoon, then holding', out.every(r => r.state === 'new' || r.state === 'holding') && out[0].state === 'new' && out[out.length - 1].state === 'holding', states(out));
    check('not earned (Search Console median ~31, never <= 20 on 5 days; live readings never count); Google thin (R5: < 4 impressions in 14 days) exactly on the weeks with under 4, moderate on the 7-9 weeks, never strong', out.every(r => r.earned === false) && out.every(r => { const bj = JSON.parse(r.basis_json); return (Number(r.g_impressions) < 4) === (bj.g_thin !== false) && Number(r.g_impressions) < 10; }), J(out.map(r => [r.earned, r.g_impressions, r.g_days, JSON.parse(r.basis_json).g_thin])));
    check('no clean reading counted (live readings are shown, never used)', out.every(r => JSON.parse(r.basis_json).clean_n === 0), '');
    // the fragile variant (V1 section 1): the same positions as if they were CLEAN queue readings, a #5 and a #9 next to each other, judged after the
    // honeymoon with Search Console still at one impression a week: two not-found readings 14 days apart must not make a fall
    const fr = [['2026-12-24', 5], ['2026-12-31', 9], ['2027-01-07', 8], ['2027-01-14', 0], ['2027-01-21', 0], ['2027-01-28', 0]]
      .map(([d, p]) => ({ checked_at: d + 'T08:00:00Z', site_position: p, site_url: p > 0 ? P1 : '', n: 50, src: 'queue', top10_json: J(['microsoft.com', 'oracle.com', 'sap.com', 'erp-one.ae', 'erp-two.com', 'erp-three.ae', 'erp-four.com', 'erp-five.ae', 'erp-six.com', 'erp-seven.ae'].map(d0 => ({ domain: d0 }))) }));
    const q2 = MS365.concat(gen('2026-12-01', '2027-02-28', (d, i) => (i % 7 === 0 ? { pos: 8, imp: 1, page: P1 } : null)));
    let pv = out[out.length - 1]; const fv = [];
    for (const d of ['2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08']) { const x = mk(d, { readings: fr.filter(r => r.checked_at.slice(0, 10) <= d) });
      x.google = RST.google({ q_rows: q2.filter(r => r.date <= RST.gscRange(d).end), p_rows: null, target_url: P1, domain: 'techand.ai', end: RST.gscRange(d).end }); const r = RST.step(pv, x); fv.push(r); pv = r; }
    console.log('      fragile variant: ' + fv.map(r => r.updated_at.slice(5, 10) + ' ' + r.state + (r.hold_reason ? '(' + r.hold_reason + ')' : '') + ' e=' + r.earned + ' B=' + r.baseline).join(' | '));
    check('fragile variant (clean 5, 9, 8 then 0, 0, 0 with Search Console at 1 a week): never slipping or lost, no card (watch at most: Google too thin to confirm)', fv.every(r => !RST.fell(r.state) && r.tier < 2), J(fv.map(r => [r.state, r.hold_reason, r.earned, r.baseline])));
  });

  // ---- production-based fall: techand "microsoft dynamics erp", UAE, real daily rows (guide at about 16), then a fall to about 32 ----
  const MDE = [['2026-10-24', 1, 17], ['2026-10-25', 4, 27.25], ['2026-10-26', 2, 21.5], ['2026-10-29', 1, 12], ['2026-10-31', 2, 16], ['2026-11-02', 1, 11], ['2026-11-03', 5, 14], ['2026-11-05', 2, 26.5],
    ['2026-11-07', 2, 15.5], ['2026-11-11', 1, 12], ['2026-11-13', 2, 20.5], ['2026-11-14', 1, 23], ['2026-11-15', 4, 19.75], ['2026-11-16', 8, 17.5], ['2026-11-17', 1, 19], ['2026-11-18', 3, 15], ['2026-11-19', 2, 10],
    ['2026-11-21', 1, 18], ['2026-11-23', 1, 75], ['2026-11-26', 2, 44], ['2026-11-27', 3, 15.67], ['2026-11-28', 3, 14], ['2026-11-29', 7, 14.14], ['2026-11-30', 7, 11.71], ['2026-12-01', 2, 14.5],
    ['2026-12-02', 2, 14.5], ['2026-12-03', 5, 19.2], ['2026-12-04', 7, 20], ['2026-12-05', 4, 20.75], ['2026-12-06', 4, 14.25], ['2026-12-07', 7, 14.14], ['2026-12-08', 1, 14], ['2026-12-09', 3, 21.33],
    ['2026-12-10', 2, 10], ['2026-12-11', 4, 18], ['2026-12-12', 4, 20], ['2026-12-13', 1, 24]].map(([date, imp, pos]) => ({ date, page: P0, impressions: imp, clicks: 0, position: pos }));
  const D365 = [['2026-10-25', 4, 25.5], ['2026-10-26', 2, 14], ['2026-10-28', 2, 23], ['2026-10-29', 1, 25], ['2026-10-31', 2, 27], ['2026-11-02', 5, 15.8], ['2026-11-04', 7, 20.86], ['2026-11-08', 3, 29.67],
    ['2026-11-09', 2, 10], ['2026-11-11', 3, 30.67], ['2026-11-16', 3, 9.33], ['2026-11-18', 3, 5.67], ['2026-11-23', 2, 29], ['2026-11-30', 7, 10.14], ['2026-12-07', 5, 10.6]].map(([date, imp, pos]) => ({ date, page: P0, impressions: imp, clicks: 0, position: pos }));
  await guard('RP10 R5 calibration', async () => {
    reset(); const SN = 'RP10 (R5 2026-12-15) Google strength: thin < 4 impressions in 14 days or < 3 days in 28; moderate 4-9; strong 10+'; begin(SN); const check = mkCheck(SN);
    const at = (every, imp) => goog(gen('2026-09-01', '2026-12-31', (d, i) => (i % every === 0 ? { pos: 8, imp } : null)), '2026-12-10');
    const t = at(7, 1), m = at(2, 1), st = at(1, 1);
    check('one impression a week: thin (few_impressions)', t.thin && t.strength === 'thin' && t.thin_why === 'few_impressions', J([t.windows.cur.impressions, t.strength]));
    check('one impression every other day (7 in 14): moderate, not thin', !m.thin && m.strength === 'moderate', J([m.windows.cur.impressions, m.strength]));
    check('one impression a day (14 in 14): strong', !st.thin && st.strength === 'strong', J([st.windows.cur.impressions, st.strength]));
    const burst = goog(gen('2026-09-01', '2026-12-31', (d) => (d === '2026-12-05' ? { pos: 8, imp: 9 } : null)), '2026-12-10');
    check('9 impressions on one day: thin (few_days: under 3 days with impressions in 28)', burst.thin && burst.thin_why === 'few_days', J([burst.windows.cur.impressions, burst.windows.cur.days, burst.thin_why]));
    check('the kit keeps the agreement tolerance and the moderate margin in CONFIG', RST.CONFIG.agree_places === 12 && RST.CONFIG.thin.moderate_margin === 2, '');
  });

  await guard('RP9 production-based fall', async () => {
    reset(); const SN = 'RP9 PRODUCTION-BASED: "microsoft dynamics erp" (UAE, real rows at about 16) then a fall to about 32 reaches slipping within 3-4 weekly cycles; "dynamics 365 erp system" never falls'; begin(SN); const check = mkCheck(SN);
    // the real rows as the settled before-period (the guide treated as published 2026-08-01, so the honeymoon is over), the same impressions
    // pattern repeated, and from 2026-12-14 the positions 16 places worse with 60% of the impressions (a real fall loses impressions too)
    const before = MDE.concat(MDE.map(r => ({ ...r, date: add(r.date, -42) })));
    const after = []; for (let k = 0; k < 3; k++) for (const r of MDE.filter(x => x.date >= '2026-11-27')) { const d = add(r.date, 17 + k * 17); if (d >= '2026-12-14') after.push({ ...r, date: d, position: r.position + 16, impressions: Math.max(1, Math.round(r.impressions * 0.6)) }); }
    const q = before.concat(after);
    const tops = (us) => J([...['erp-a.ae', 'erp-b.com', 'erp-c.ae'], ...(us ? ['techand.ai'] : []), 'microsoft.com', 'oracle.com', 'sap.com', 'erp-d.com', 'erp-e.ae', 'erp-f.com'].slice(0, 10).map(d => ({ domain: d })));
    const topsAfter = J(['new-rival.ae', 'erp-a.ae', 'other-new.com', 'erp-b.com', 'erp-c.ae', 'microsoft.com', 'oracle.com', 'sap.com', 'erp-d.com', 'erp-e.ae'].map(d => ({ domain: d })));
    const clean = [['2026-11-20', 17, tops(true)], ['2026-11-27', 15, tops(true)], ['2026-12-04', 16, tops(true)], ['2026-12-11', 14, tops(true)], ['2026-12-18', 31, topsAfter], ['2026-12-25', 33, topsAfter], ['2027-01-01', 34, topsAfter], ['2027-01-08', 32, topsAfter]]
      .map(([d, p, t]) => ({ checked_at: d + 'T08:00:00Z', site_position: p, site_url: P0, target_position: p, n: 60, src: 'queue', top10_json: t })).map(r => (r.checked_at < '2026-12-14' ? deep(r) : r));
    const ev = [{ kind: 'core', title: 'December 2026 core update', started_at: '2026-11-24T15:02:00+00:00', ended_at: '', status: 'rolling_out' }];
    const mk = (now) => ({ now: now + 'T10:00:00Z', site_id: 'site_techand-ai', domain: 'techand.ai', keyword: 'microsoft dynamics erp', location_code: 2784, ladder_id: 'lad_mvjsa7995bsr', rung: 3,
      target_url: P0, first_published: '2026-08-01', readings: clean.filter(r => r.checked_at.slice(0, 10) <= now),
      google: RST.google({ q_rows: q.filter(r => r.date <= RST.gscRange(now).end), p_rows: null, target_url: P0, domain: 'techand.ai', end: RST.gscRange(now).end }), freeze: RST.freeze(ev, now), mode: 'shadow' });
    let prev = null; const out = [];
    for (const d of ['2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31', '2027-01-07', '2027-01-14']) { const r = RST.step(prev, mk(d), { events: ev }); out.push(r); prev = r; }
    console.log('      microsoft dynamics erp: ' + out.map(r => r.updated_at.slice(5, 10) + ' ' + r.state + (r.hold_reason ? '(' + r.hold_reason + ')' : '') + ' g=' + r.g_position + ' B=' + r.baseline + ' t' + r.tier + ' ' + r.diagnosis).join(' | '));
    check('before the fall: earned through Google (not thin, median about 16), holding, baseline from Search Console', out[0].earned === true && ['holding', 'climbing'].includes(out[0].state) && out[0].baseline_src === 'gsc' && out[0].baseline > 13 && out[0].baseline < 20, J([out[0].state, out[0].baseline, out[0].baseline_src]));
    const firstSlip = out.findIndex(r => r.state === 'slipping');
    check('the fall from 2026-12-14 reaches slipping within 3-4 weekly cycles after it started', firstSlip >= 1 && firstSlip <= 4, states(out));
    const s = out[firstSlip];
    check('while Google\'s December core update rolls out (30 days from 11-24) the fall is a line with the date (tier 1, update), then a card', s && (s.updated_at.slice(0, 10) > '2026-12-24' ? s.tier === 2 : s.tier === 1 && s.hold_reason === 'update') && out[out.length - 1].tier === 2, J(out.map(r => [r.updated_at.slice(0, 10), r.state, r.hold_reason, r.tier])));
    check('cause: the update is only likely without a control, so the new pages above ours in the clean readings name it (D7 sure: new-rival.ae, other-new.com)', out[out.length - 1].diagnosis === 'D7' && /new-rival\.ae/.test(out[out.length - 1].diagnosis_json), out[out.length - 1].diagnosis_json);
    check('choices: leave suggested (16 -> 32 is not from the top 10), refresh offered', /"choice":"leave","suggested":true/.test(out[out.length - 1].choices_json) && /"choice":"refresh"/.test(out[out.length - 1].choices_json), out[out.length - 1].choices_json);
    // the real "dynamics 365 erp system" series: Google 25 -> 10 (climbing) while the tracker read 0 four weeks running (live, never clean)
    const live0 = [['2026-11-19', 0], ['2026-11-26', 0], ['2026-12-03', 0], ['2026-12-10', 0]].map(([d, p]) => ({ checked_at: d + 'T08:00:00Z', site_position: p, n: 44, src: 'live' }));
    let pv = null; const dr = [];
    for (const d of ['2026-11-19', '2026-11-26', '2026-12-03', '2026-12-10', '2026-12-17']) { const r = RST.step(pv, { now: d + 'T10:00:00Z', site_id: 'site_techand-ai', domain: 'techand.ai', keyword: 'dynamics 365 erp system', location_code: 2784,
      target_url: P0, first_published: '2026-10-23', readings: live0.filter(x => x.checked_at.slice(0, 10) <= d), google: RST.google({ q_rows: D365.filter(x => x.date <= RST.gscRange(d).end), target_url: P0, domain: 'techand.ai', end: RST.gscRange(d).end }) }); dr.push(r); pv = r; }
    check('"dynamics 365 erp system" (tracker 0 four weeks, Google climbing): never watch / slipping / lost', dr.every(r => !RST.isHeld(r.state)), states(dr));
  });

  // RP11 (fix-kit, REVIEW_SEO 2026-12-16 H2 / H3 / H5 / M1 / M2 / M3 / L1 / L2 / M7): the reviewer's replays (review_sim/sim.js, d7.js) as tests.
  // Each fails on the kit of c389ee6d and passes on the fixed kit. sim: a search at #6 (or #5) whose Google figure and our clean readings
  // follow a fall from 2026-10-01; impressions per day by position (page 1 = vol, page 2 = 8%, page 3 = 2%, deeper 0)
  await guard('RP11 fix-kit replays', async () => {
    reset(); const SN = 'RP11 fix-kit: real falls of searches with a modest figure slip in time, a slow slide slips, a slot filler is not a competitor gain, an organic place that held is not a fall'; begin(SN); const check = mkCheck(SN);
    const ST = 'https://www.ex.ae/erp-uae', SDOM = 'ex.ae';
    const STOP = J(['a.ae', 'b.com', 'c.ae', 'd.com', 'e.ae', 'f.com', 'g.ae', 'h.com', 'i.ae', 'j.com'].map(d => ({ domain: d })));
    const impAt = (vol, pos) => pos <= 10 ? vol : pos <= 20 ? vol * 0.08 : pos <= 30 ? vol * 0.02 : 0;
    const sim = (posFn, o = {}) => { const start = o.start || '2026-06-01', fallAt = o.fallAt || '2026-10-01', weeks = o.weeks || 14, other = Math.round(o.pageOther || 0);
      const tgt = o.target === undefined ? ST : o.target; const q = [], pr = [], sr = [];
      for (let d = start; d <= add(fallAt, weeks * 7 + 7); d = add(d, 1)) { const x = posFn(d, fallAt);
        const n = Math.floor(x.imp) + ((Date.parse(d) / DAY) % 100 < (x.imp % 1) * 100 ? 1 : 0);
        if (n > 0) q.push({ date: d, page: ST, impressions: n, clicks: 0, position: x.pos });
        pr.push({ date: d, impressions: n + other, clicks: 0, position: x.pos }); sr.push({ date: d, impressions: 50 + n + other, clicks: 5, position: 20 }); }
      let prev = null; const out = [], rd = [];
      for (let w = -6; w <= weeks; w++) { const now = add(fallAt, w * 7); const end = RST.gscRange(now).end; const x = posFn(add(now, -1), fallAt);
        const rp = o.readFn ? o.readFn(now, fallAt) : x.pos;
        rd.push({ checked_at: now + 'T08:00:00Z', site_position: rp, site_url: rp > 0 ? ST : '', target_position: rp, n: 50, src: 'queue', top10_json: STOP, ...(o.extra ? o.extra(now, fallAt) : {}) });
        const g = RST.google({ q_rows: q.filter(r => r.date <= end), p_rows: pr.filter(r => r.date <= end), site_rows: sr.filter(r => r.date <= end), target_url: tgt, domain: SDOM, end });
        const r = RST.step(prev, { now: now + 'T10:00:00Z', site_id: 's', domain: SDOM, keyword: 'erp uae', location_code: 2784, target_url: tgt, first_published: '2026-01-01', readings: rd.slice(), google: g, freeze: RST.freeze([], now), mode: 'on' }, { events: [] });
        if (w >= -1) out.push({ at: now, state: r.state, hold: r.hold_reason || '', B: r.baseline, d: r.diagnosis || '' }); prev = r; }
      return out; };
    const sh = (o) => o.map(r => r.at.slice(5) + ' ' + r.state + (r.hold ? '(' + r.hold + ')' : '') + (r.d ? ' ' + r.d : '')).join(' | ');
    const firstAt = (o, f) => (o.find(f) || {}).at || 'never';
    const fall = (to, vol) => (d, f) => { const pos = d < f ? 6 : to; return { pos, imp: impAt(vol, pos) }; };
    // H2: Google's figure must not turn itself off because of the fall
    for (const vol of [10, 2]) {
      const c2 = sim(fall(35, vol), { pageOther: 10 });
      check('fix-kit H2: ' + vol + ' impressions a day, #6 -> #35, the page earns 10 a day from other searches: slipping within 3 weekly runs (by 10-22; was watch (thin) for ever)',
        firstAt(c2, r => r.state === 'slipping') <= '2026-10-22' && c2.slice(-6).every(r => r.state === 'slipping'), sh(c2));
      check('fix-kit2 M-2: ' + vol + ' a day, #6 -> #35 with other searches: once slipping / lost the hold reason is never a not-confirmed one (thin, lost_unsure, our_check_disagrees)',
        c2.filter(r => RST.fell(r.state)).length > 0 && c2.filter(r => RST.fell(r.state)).every(r => !['thin', 'lost_unsure', 'our_check_disagrees', 'organic_held', 'ai_answer', 'drifting', 'demand_down'].includes(r.hold)), sh(c2));
      const c = sim(fall(35, vol));
      check('fix-kit H2: ' + vol + ' a day, #6 -> #35, only this search: slipping by 10-22 and stays slipping', firstAt(c, r => r.state === 'slipping') <= '2026-10-22' && c.slice(-6).every(r => r.state === 'slipping'), sh(c));
      const a = sim(fall(18, vol), { pageOther: 10 });
      check('fix-kit H2: ' + vol + ' a day, #6 -> #18 with other searches on the page: slipping by 10-22 (was watch (thin) until December at 2 a day)', firstAt(a, r => r.state === 'slipping') <= '2026-10-22', sh(a));
    }
    // M3: no "our check disagrees" in the weeks Google's 14-day figure lags the fall
    const c10 = sim(fall(35, 10));
    check('fix-kit M3: #6 -> #35 at 10 a day: never D0 "our check disagrees" while the last 7 days already show the fall', !c10.some(r => r.hold === 'our_check_disagrees' || r.d === 'D0'), sh(c10));
    // M2: "fewer people searched" never on a real fall
    const b10 = sim(fall(18, 10), { pageOther: 10 });
    check('fix-kit M2: #6 -> #18 at 10 a day: never holding (demand_down) on the way down', !b10.some(r => r.hold === 'demand_down'), sh(b10));
    // RP phase 8 L3: a watched search we never ranked for (no publish date, no Google figure, never found) reads `new` like a rung, never `holding`
    { const w = RST.step(null, input('2026-12-15', { first_published: '', google: null, readings: [reading('2026-11-24', 0), reading('2026-12-01', 0), reading('2026-12-08', 0)] }));
      const w2 = RST.step(null, input('2026-12-15', { first_published: '2026-01-10', google: null, readings: [reading('2026-11-24', 0), reading('2026-12-01', 0), reading('2026-12-08', 0)] }));
      check('RP phase 8 L3: never ranked, not earned, no Google figure: `new` for a watched search and for a rung past its honeymoon alike', w.state === 'new' && w2.state === 'new' && !w.earned, J([w.state, w2.state, w.earned])); }
    // M1: a slow slide (1 place every 2 weeks from #5) is measured against the place it earned
    const slide = sim((d, f) => { const k = d < f ? 0 : Math.floor((Date.parse(d) - Date.parse(f)) / DAY / 14); const pos = 5 + k; return { pos, imp: impAt(10, pos) }; }, { weeks: 26 });
    check('fix-kit M1: slow slide #5 -> #17 over 26 weeks: a "drifting" line first, then slipping by February (was holding to March, baseline sliding to 13.9)',
      slide.some(r => r.hold === 'drifting') && firstAt(slide, r => r.state === 'slipping') <= '2027-02-28' && firstAt(slide, r => r.hold === 'drifting') < firstAt(slide, r => r.state === 'slipping')
      && slide.filter(r => r.state === 'slipping').every(r => r.B === 5), sh(slide));
    const steady = sim(() => ({ pos: 8, imp: impAt(10, 8) }), { readFn: (now) => [8, 0, 14, 0, 9, 0, 0, 12][(Date.parse(now) / DAY / 7 | 0) % 8] });
    check('fix-kit (guard): stable #8 in Google with noisy readings (8, 0, 14, 0, 9, 0, 0, 12): never held', steady.every(r => !RST.isHeld(r.state)), sh(steady));
    // fix-kit2 H5 residue: our check reads a steady #14 while Google says #6 all along (a stable gap: another market view, an AI Overview slot):
    // a disagreement that was there before the window is not news, so no "our check disagrees" hold and no D0 card on it
    const gap = sim(() => ({ pos: 6, imp: impAt(10, 6) }), { readFn: () => 14 });
    check('fix-kit2 H5: a stable gap (our #14 vs Google #6 for months) never raises "our check disagrees" / D0', !gap.some(r => r.hold === 'our_check_disagrees' || r.d === 'D0'), sh(gap));
    // fix-kit2 M8: per earned search, could Look after EVER act? google_thin when Google shows the search too rarely (the rule stays: no refresh on thin evidence)
    {
      const gThin = { read: true, thin: true, base_thin: true }, gOk = { read: true, thin: false, base_thin: false };
      const LR = RST.lookAfterReach;
      check('fix-kit2 M8: lookAfterReach: earned top-10 search shown too rarely -> {can:false, why:google_thin}; enough data -> can; not earned / not top 10 / unread named',
        LR({ earned: true, baseline: 6, state: 'holding' }, gThin).why === 'google_thin' && LR({ earned: true, baseline: 6, state: 'holding' }, gThin).can === false
        && LR({ earned: true, baseline: 6, state: 'holding' }, gOk).can === true && LR({ earned: false, baseline: 6 }, gOk).why === 'not_earned'
        && LR({ earned: true, baseline: 14 }, gOk).why === 'not_top10' && LR({ earned: true, baseline: 6 }, null).why === 'google_unread', '');
      const thinRow = RST.step(null, input('2026-12-15', { google: goog(gen('2026-08-01', '2026-12-31', () => ({ pos: 6, imp: 0.2 })), '2026-12-15'), readings: [reading('2026-11-20', 6), reading('2026-12-01', 6), reading('2026-12-08', 6)] }));
      const tb = JSON.parse(thinRow.basis_json || '{}');
      check('fix-kit2 M8: the state row\'s basis_json carries look_after_can / look_after_why for the app (a thin search: google_thin unless it was never earned)',
        'look_after_why' in tb && 'look_after_can' in tb && (tb.look_after_why === 'google_thin' || tb.look_after_why === 'not_earned'), J({ st: thinRow.state, earned: thinRow.earned, tb: { can: tb.look_after_can, why: tb.look_after_why, g_thin: tb.g_thin } }));
      const fallen = { state: 'slipping', diagnosis: 'D9', diagnosis_sure: 'unsure', basis_json: J({ g_thin: true, look_after_why: 'google_thin' }) };
      check('fix-kit2 M8: a fallen row on a search Look after could never act on: the refresh choice says google_thin (not cause_not_sure)',
        RST.lookAfterMay(fallen, { on: true, cap: 1 }, {}).why === 'google_thin' && (RST.choices(fallen, { on: true, cap: 1 }, {}).find(c => c.choice === 'refresh') || {}).look_after_why === 'google_thin', J(RST.choices(fallen, { on: true, cap: 1 }, {})));
    }
    // H5: Google's figure falls while our clean ORGANIC readings in the same weeks hold #6: not a fall
    const org = sim(fall(18, 10), { readFn: () => 6, pageOther: 10 });
    check('fix-kit H5: Google\'s figure #6 -> #18 while 2+ clean organic readings in its window hold #6: never slipping / lost, a watch line "organic_held"', org.every(r => !RST.fell(r.state)) && org.some(r => r.hold === 'organic_held'), sh(org));
    const aio = sim(fall(18, 10), { readFn: () => 6, pageOther: 10, extra: (now, f) => (now >= f ? { aio: 'cited' } : {}) });
    check('fix-kit H5: the same with the readings naming an AI Overview: hold "ai_answer", never a fall', aio.every(r => !RST.fell(r.state)) && aio.some(r => r.hold === 'ai_answer'), sh(aio));
    // H3 (d7.js): we fell from #6; k.com was #11 and moved up one slot into the top 10: a slot filler, not a competitor gain
    const before10 = ['a.ae', 'b.com', 'c.ae', 'd.com', 'e.ae', 'ex.ae', 'f.com', 'g.ae', 'h.com', 'i.ae'], after10 = ['a.ae', 'b.com', 'c.ae', 'd.com', 'e.ae', 'f.com', 'g.ae', 'h.com', 'i.ae', 'k.com'];
    const R = (d, p, t, t20) => ({ checked_at: d + 'T08:00:00Z', site_position: p, site_url: p > 0 ? ST : '', n: 50, src: 'queue', top10_json: J(t.map(x => ({ domain: x }))), ...(t20 ? { top20_json: J(t20.map(x => ({ domain: x }))) } : {}) });
    const before20 = before10.concat(['k.com', 'l.ae', 'm.com', 'o.ae', 'p.com', 'q.ae', 'r.com', 's.ae', 't.com', 'u.ae']);
    const d7r = (t2, b20) => [R('2026-09-03', 6, before10, b20), R('2026-09-10', 6, before10, b20), R('2026-09-17', 6, before10, b20), R('2026-09-24', 6, before10, b20), ...['2026-10-01', '2026-10-08', '2026-10-15', '2026-10-22', '2026-10-29', '2026-11-05'].map((d, i) => R(d, 24 + (i % 3), t2))];
    const row7 = { state: 'slipping', target_url: ST, site_url: ST, baseline: 6, domain: SDOM, g_position: 25, basis_json: J({ g_thin: false }), episode_at: '2026-10-01' };
    const LA = { on: true, cap: 1 }, CX = { now: '2026-11-06T10:00:00Z', first_bad_at: '2026-10-01' };
    const dk = RST.diagnose({ row: row7, now: '2026-11-06T10:00:00Z', readings: d7r(after10), domain: SDOM, google: null });
    const rk = { ...row7, diagnosis: dk.code, diagnosis_sure: dk.sure, diagnosis_json: J(dk) };
    const refresh = (r) => (RST.choices(r, LA, CX).find(c => c.choice === 'refresh') || {});
    check('fix-kit H3: k.com moved #11 -> #10 into the slot we left: no D7 (not a competitor gain), refresh not suggested, Look after may not act (cause_not_sure)',
      dk.code !== 'D7' && !refresh(rk).suggested && RST.lookAfterMay(rk, LA, CX).why === 'cause_not_sure', J({ dk, ch: RST.choices(rk, LA, CX), la: RST.lookAfterMay(rk, LA, CX) }));
    const newIn = ['a.ae', 'n.com', 'b.com', 'c.ae', 'd.com', 'e.ae', 'f.com', 'g.ae', 'h.com', 'i.ae'];
    const dn = RST.diagnose({ row: row7, now: '2026-11-06T10:00:00Z', readings: d7r(newIn, before20), domain: SDOM, google: null });
    check('fix-kit H3: n.com, NOT in the top 20 before the fall, now at #2 (above our old #6) in 6 checks: D7 sure, named, with a plain sentence',
      dn.code === 'D7' && dn.sure === 'sure' && J(dn.reason_args.entrants) === J(['n.com']) && dn.reason_args.depth === 20 && /not in the top 20 of our checks before the fall/.test(dn.evidence[0]) && !/[—“”‘’…]|because|caused|due to/i.test(dn.evidence[0]), J(dn));
    // fix-kit2 M-3: depth 20 is real. (a) before-readings kept only the top 10: the same n.com is D7 likely, never sure, and says why
    const dsh = RST.diagnose({ row: row7, now: '2026-11-06T10:00:00Z', readings: d7r(newIn), domain: SDOM, google: null });
    check('fix-kit2 M-3: before-readings with only a top 10: D7 likely (not sure), the sentence says the top 10 and that they may have been just below it',
      dsh.code === 'D7' && dsh.sure === 'likely' && dsh.reason_args.depth === 10 && /not in the top 10 of our checks/.test(dsh.evidence[0]) && /just below it/.test(dsh.evidence[0]), J(dsh));
    // (b) the entrant was at #12 in the baseline top 20 (o.ae there): not a new page, no D7
    const newO = ['a.ae', 'o.ae', 'b.com', 'c.ae', 'd.com', 'e.ae', 'f.com', 'g.ae', 'h.com', 'i.ae'];
    const doo = RST.diagnose({ row: row7, now: '2026-11-06T10:00:00Z', readings: d7r(newO, before20), domain: SDOM, google: null });
    check('fix-kit2 M-3: a page that was at #14 in the top 20 before the fall and is now #2: not counted as new (no D7 naming it)', !(doo.code === 'D7' && (doo.reason_args.entrants || []).includes('o.ae')), J(doo));
    // (c) a page new to the top 20 but only below our old place (#9) is not an entrant above us
    const lowIn = ['a.ae', 'b.com', 'c.ae', 'd.com', 'e.ae', 'f.com', 'g.ae', 'h.com', 'z.com', 'i.ae'];
    const dlo = RST.diagnose({ row: row7, now: '2026-11-06T10:00:00Z', readings: d7r(lowIn, before20), domain: SDOM, google: null });
    check('fix-kit2 M-3: a new page that ranks only below our old #6 is never named as D7', !(dlo.code === 'D7' && (dlo.reason_args.entrants || []).includes('z.com')), J(dlo));
    // L1: a watched search with no target page is followed on Google's own top page of ours for it
    const g1 = RST.google({ q_rows: [{ date: '2026-11-01', page: ST, impressions: 5, clicks: 0, position: 6 }], target_url: '', domain: SDOM, end: '2026-11-10' });
    check('fix-kit L1: no target page given: Google\'s top page of ours for the search is the target (target_from gsc)', g1.target_url === ST && g1.target_from === 'gsc', J({ t: g1.target_url, f: g1.target_from }));
    // L2: earned lapses after 180 days without evidence
    const prevE = (seen) => ({ earned: true, basis_json: J({ earned_seen: seen }), updated_at: seen + 'T00:00:00Z' });
    const e100 = RST.earned({ prev: prevE('2026-08-01'), now: '2026-11-09T10:00:00Z', readings: [], first_published: '2026-01-01' });
    const e200 = RST.earned({ prev: prevE('2026-04-20'), now: '2026-11-09T10:00:00Z', readings: [], first_published: '2026-01-01' });
    check('fix-kit L2: earned with no new evidence stays earned 100 days, lapses after 180', e100.earned === true && e200.earned === false, J({ e100, e200 }));
    // M7: the kit's sentences are true in the state they describe
    const rd7 = [6, 6, 6, 6, 24, 25, 24].map((p, i) => R(add('2026-09-03', 7 * i), p, after10));
    const ended = RST.diagnose({ row: row7, now: '2026-10-16T10:00:00Z', readings: rd7, domain: SDOM, google: null, events: [{ kind: 'core', title: 'October core update', start: '2026-09-28', end: '2026-10-10' }] });
    const rolling = RST.diagnose({ row: row7, now: '2026-10-16T10:00:00Z', readings: rd7, domain: SDOM, google: null, events: [{ kind: 'core', title: 'October core update', start: '2026-09-28', end: '' }] });
    check('fix-kit M7: D5 says whether the update is still rolling out (reason_args rolling / ended); after its end no sentence says "rolling out"',
      ended.code === 'D5' && ended.reason_args.ended === true && ended.reason_args.rolling === false && !/rolling out/.test(ended.evidence.join(' '))
      && rolling.code === 'D5' && rolling.reason_args.rolling === true && rolling.reason_args.ended === false, J({ ended, rolling }));
    const d3 = RST.diagnose({ row: row7, now: '2026-10-16T10:00:00Z', readings: rd7, domain: SDOM, google: null, logs: [{ status: 'published', published_url: ST, published_at: '2026-09-20' }] });
    check('fix-kit M7: D3o says the change was ours ("We published a new version ... on <date>; the fall started on <date>")', d3.code === 'D3o' && /^We published a new version of .+ on 2026-09-20; the fall started on 2026-10-01\.$/.test(d3.evidence[0]), J(d3));
  });
};
