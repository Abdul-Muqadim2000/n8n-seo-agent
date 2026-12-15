import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { RST } from './rank-state';
import type { RstInput, RstStateRow } from './rank-state';
import { RANK_HELD_STATES, RANK_STATES } from './rank-protect';

// Rank protection (2026-12-15, package E1): ONE set of rules for a protected search. The app's module (rank-state.generated.js, written by
// build_v4.py through rank_state_app.py) must be the engine's kit (n8n/seo-agent/v5/code/_rank_state.js) byte for byte and answer every case
// below exactly as the kit does. The kit is evaluated here straight from the engine folder, so a kit change without a rebuild fails this
// suite. Needs the repo root (CI checks it out whole). The full behaviour is pinned by the engine harness (scenarios_rank_protect.js RP1-RP9).

const here = dirname(fileURLToPath(import.meta.url));
const ENGINE = join(here, '../../../n8n/seo-agent');
const KIT_SRC = readFileSync(join(ENGINE, 'v5/code/_rank_state.js'), 'utf8').replace(/\n+$/, '');
const GENERATED = readFileSync(join(here, 'rank-state.generated.js'), 'utf8');
const KIT = new Function(KIT_SRC + '\nreturn RST;')() as typeof RST;

const DAY = 864e5;
const add = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const T = 'https://www.example-site.ae';
const TARGET = `${T}/erp-guide`;
const gen = (from: string, to: string, fn: (d: string, i: number) => { pos: number; imp: number; page?: string } | null) => {
  const out: { date: string; page: string; impressions: number; clicks: number; position: number }[] = [];
  for (let d = from, i = 0; d <= to; d = add(d, 1), i++) { const v = fn(d, i); if (v && v.imp > 0) out.push({ date: d, page: v.page || TARGET, impressions: v.imp, clicks: 0, position: v.pos }); }
  return out;
};
const reading = (day: string, pos: number, src = 'queue') => ({ checked_at: `${day}T09:00:00Z`, site_position: pos, site_url: pos > 0 ? TARGET : '', target_position: pos, n: 50, src,
  top10_json: JSON.stringify(['a.ae', 'b.com', 'c.ae', 'd.com', 'e.ae', 'f.com', 'g.ae', 'h.com', 'i.ae', 'j.com'].map((domain) => ({ domain }))) });
// #5 -> #15 from 2026-12-01, 6 impressions a day: the kit's own example of a fall that must be confirmed before it is one
const FALL = gen('2026-08-01', '2027-02-28', (d) => ({ pos: d < '2026-12-01' ? 5 : 15, imp: 6 }));
const input = (now: string, q: typeof FALL, extra: Partial<RstInput> = {}): RstInput => ({
  now: `${now}T10:00:00Z`, site_id: 'site_x', domain: 'example-site.ae', keyword: 'erp guide uae', location_code: 2784, ladder_id: 'lad_x', rung: 4, target_url: TARGET,
  first_published: '2026-01-10', google: KIT.google({ q_rows: q, target_url: TARGET, domain: 'example-site.ae', end: KIT.gscRange(now).end }), mode: 'shadow', ...extra,
});
const weekly = (R: typeof RST, start: string, n: number, q: typeof FALL) => {
  const rows: RstStateRow[] = []; let prev: RstStateRow | null = null;
  for (let i = 0; i < n; i++) { const r: RstStateRow = R.step(prev, input(add(start, 7 * i), q)); rows.push(r); prev = r; }
  return rows;
};

describe('the app runs the engine\'s rank state kit', () => {
  it('rank-state.generated.js is _rank_state.js unchanged (rebuild with python3 build_v4.py when this fails)', () => {
    expect(GENERATED.includes(KIT_SRC)).toBe(true);
  });
  it('the states and held states are the shared row types\' own lists', () => {
    expect([...RST.STATES]).toEqual([...RANK_STATES]);
    expect([...RST.HELD]).toEqual([...RANK_HELD_STATES]);
  });
  it('the same numbers: bands, fall lines, clean readings, share test, the Search Console range', () => {
    for (const p of [1, 3, 4, 10, 10.3, 21, 31, 51, 0, -1]) expect(RST.band(p)).toBe(KIT.band(p));
    for (const b of [2, 5, 8, 16, 30]) expect(RST.fallLine(b)).toEqual(KIT.fallLine(b));
    expect(RST.fallLine(5).line).toBe(11);
    expect(RST.fallLine(30).can_slip).toBe(false);
    const r = reading('2026-11-01', 12);
    for (const x of [r, { ...r, src: 'live' }, { ...r, n: 12 }, { ...r, failed: 'not_ready' }, { ...r, site_position: 0 }]) expect(RST.clean(x, r)).toEqual(KIT.clean(x, r));
    expect(RST.clean({ ...r, src: 'live' }).clean).toBe(false);
    expect(RST.shareTest(2, 40, 1000, 2000)).toEqual(KIT.shareTest(2, 40, 1000, 2000));
    expect(RST.gscRange('2026-12-15')).toEqual({ start: '2026-10-01', end: '2026-12-12' });
  });
  it('the same Google figure and the same weekly states on a #5 -> #15 fall (slipping only after confirmation)', () => {
    expect(RST.google({ q_rows: FALL, target_url: TARGET, end: '2026-12-12' })).toEqual(KIT.google({ q_rows: FALL, target_url: TARGET, end: '2026-12-12' }));
    const app = weekly(RST, '2026-11-23', 5, FALL); const eng = weekly(KIT, '2026-11-23', 5, FALL);
    expect(app).toEqual(eng);
    expect(app[0].state).toBe('holding');
    expect(app[app.length - 1].state).toBe('slipping');
    expect(app[app.length - 1].tier).toBe(2);
  });
  it('a -1, a failed and a live reading never move a state; an unread Google changes nothing', () => {
    const prev = weekly(RST, '2026-11-23', 5, FALL).pop()!;
    const junk = [reading('2026-12-22', -1), { ...reading('2026-12-22', 3), failed: 'not_ready' }, reading('2026-12-22', 2, 'live')];
    const x = { ...input('2026-12-24', FALL), google: { read: false as const }, readings: junk };
    expect(RST.step(prev, x)).toEqual(KIT.step(prev, x));
    expect(RST.changed(prev, RST.step(prev, x))).toBe(false);
  });
  it('the same diagnosis, choices, freeze and site-wide incident', () => {
    const row = weekly(RST, '2026-11-23', 5, FALL).pop()!;
    const ctx = { row, now: '2026-12-21', page_watch: [{ url: TARGET, status: 404, checked_at: '2026-12-20' }] };
    expect(RST.diagnose(ctx)).toEqual(KIT.diagnose(ctx));
    expect(RST.diagnose(ctx)!.code).toBe('D1');
    for (const code of ['D1', 'D4', 'D5', 'D3o', 'D7', 'D9']) {
      const r = { ...row, diagnosis: code, diagnosis_sure: code === 'D9' ? 'unsure' : 'sure', holder_url: `${T}/other` };
      expect(RST.choices(r, { on: true }, { now: '2026-12-21' })).toEqual(KIT.choices(r, { on: true }, { now: '2026-12-21' }));
    }
    const ev = [{ kind: 'core', title: 'December 2026 core update', started_at: '2026-11-24T15:02:00+00:00', ended_at: '', status: 'rolling_out' }];
    expect(RST.freeze(ev, '2026-12-15')).toEqual(KIT.freeze(ev, '2026-12-15'));
    expect(RST.freeze(ev, '2026-12-15').frozen).toBe(true);
    const items = ['erp uae', 'crm uae', 'hr uae'].map((kw, i) => {
      const page = `${T}/${kw.replace(/ /g, '-')}`;
      const q = gen('2026-08-01', '2027-02-28', (d) => ({ pos: d < add('2026-11-28', i) ? 7 : 22, imp: 6, page }));
      return { prev: null, input: { ...input('2026-12-20', q), keyword: kw, target_url: page, google: KIT.google({ q_rows: q, target_url: page, end: KIT.gscRange('2026-12-20').end }) } };
    });
    const site = RST.site({ now: '2026-12-20', items, ctx: { events: ev } });
    expect(site).toEqual(KIT.site({ now: '2026-12-20', items, ctx: { events: ev } }));
    expect(site.incident).toMatch(/^site_x:2026-1/);
    expect(site.rows.every((r) => r.incident === site.incident)).toBe(true);
  });
  it('production: techand "ms 365 erp" (UAE, about one impression a week, live readings only) is never a fall', () => {
    const P0 = 'https://www.techand.ai/insights/is-microsoft-dynamics-365-an-erp-system';
    const P1 = 'https://www.techand.ai/ms-365-erp-uae';
    const rows = ([['2026-10-25', 0, 2, 31.5], ['2026-10-28', 0, 2, 36.5], ['2026-10-29', 0, 2, 28.5], ['2026-10-29', 1, 1, 1], ['2026-10-30', 1, 1, 10], ['2026-11-04', 0, 1, 47],
      ['2026-11-11', 0, 1, 36], ['2026-11-18', 0, 1, 8], ['2026-11-18', 1, 1, 27], ['2026-11-25', 1, 1, 8]] as const).map(([date, p, impressions, position]) => ({ date, page: p ? P1 : P0, impressions, clicks: 0, position }));
    const live = [['2026-10-25', 30], ['2026-10-29', 39], ['2026-11-05', -1], ['2026-11-08', 0], ['2026-11-12', 32], ['2026-11-19', 0], ['2026-11-26', 5], ['2026-12-03', 0], ['2026-12-10', 0]] as const;
    let prev: RstStateRow | null = null; let prevK: RstStateRow | null = null;
    for (const d of [...live.map(([x]) => x), '2026-12-24', '2027-01-14']) {
      const x: RstInput = { now: `${d}T10:00:00Z`, site_id: 'site_techand-ai', domain: 'techand.ai', keyword: 'ms 365 erp', location_code: 2784, target_url: P1, first_published: '2026-10-28',
        readings: live.filter(([day]) => day <= d).map(([day, p]) => ({ checked_at: `${day}T08:00:00Z`, site_position: p, n: 44, src: 'live' })),
        google: RST.google({ q_rows: rows.filter((r) => r.date <= RST.gscRange(d).end), target_url: P1, domain: 'techand.ai', end: RST.gscRange(d).end }) };
      const r: RstStateRow = RST.step(prev, x); const k: RstStateRow = KIT.step(prevK, x);
      expect(r).toEqual(k);
      expect(RST.fell(r.state)).toBe(false);
      expect(r.tier).toBeLessThan(2);
      prev = r; prevK = k;
    }
    expect(prev!.state).toBe('holding');
  });
});
