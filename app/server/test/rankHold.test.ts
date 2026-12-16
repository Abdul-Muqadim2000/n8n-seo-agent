import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { cadenceHoldWhy, cadenceInputFromTables, planCadence, triggerOf, type CadenceTables } from '../src/services/cadence';
import { rankHoldKilled, rankHoldMode, rankHoldRowsFor, rankHoldWhy, rankUrlKey } from '../src/services/rankHold';

// RANK PROTECTION (2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C8): the Content Cadence's hold. The engine's harness runs every case of ONE
// file through the real Cadence Plan node (n8n/seo-agent/harness/scenarios_rp_cadence.js RPC-1); this suite runs the same cases through the app's
// mirror (cadence.ts + rankHold.ts), so the Pipeline's Coming up never promises a page the engine holds (or hides one it writes).

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURE = resolve(here, '../../../n8n/seo-agent/harness/rank_hold_cases.json');
const AIR_FIXTURE = resolve(here, '../../../n8n/seo-agent/harness/air_cadence_cases.json');

interface Case {
  name: string;
  level: number;
  now: string;
  trigger: Record<string, unknown>;
  tables: CadenceTables & Record<string, unknown>;
  expect: {
    same_as_base?: string;
    mode: 'on' | 'shadow' | null;
    held?: { keyword: string; reason: string }[];
    would_block?: { keyword: string; reason: string }[];
    ladders_held?: string[];
    air_held?: { keyword: string; reason: string }[];
    approved?: string[];
    killed?: boolean;
    unread?: boolean;
  };
}
const FX = JSON.parse(readFileSync(FIXTURE, 'utf8')) as { _doc: string; contract: string; cases: Case[] };
const AIR = JSON.parse(readFileSync(AIR_FIXTURE, 'utf8')) as { cases: { name: string; expect: { picks: { keyword: string; source: string }[]; suggestions: { keyword: string; source: string }[] } }[] };
const ks = (a: { keyword: string; source: string }[]) => a.map((x) => ({ keyword: x.keyword, source: x.source }));
const planOf = (c: Pick<Case, 'tables' | 'now' | 'trigger'>) => planCadence(cadenceInputFromTables(c.tables, { estPageUsd: 0.84 }), Date.parse(c.now), triggerOf(c.trigger));
const kr = (a: { keyword: string; reason: string }[] | undefined) => (a ?? []).map((x) => ({ keyword: x.keyword, reason: x.reason }));
const DASHES = /[—‘’“”…]/;

describe('the shared rank hold cases (n8n/seo-agent/harness/rank_hold_cases.json)', () => {
  it('is the file the engine runs, names this mirror, and holds the 17 cases', () => {
    expect(FX._doc).toMatch(/rankHold/);
    expect(FX.contract).toBe('app/server/src/services/cadence.ts');
    expect(FX.cases.length).toBe(17);
  });

  for (const c of FX.cases) {
    it(`${c.name}: the same plan as the engine's`, () => {
      const p = planOf(c);
      const e = c.expect;
      const rp = p.rankProtect;
      if (e.same_as_base) {
        const b = AIR.cases.find((x) => x.name === e.same_as_base)!.expect;
        expect(ks(p.picks)).toEqual(b.picks);
        expect(ks(p.suggestions)).toEqual(b.suggestions);
      }
      if (e.mode === null) {
        expect(rp).toBeUndefined();
        expect([...p.picks, ...p.suggestions].some((x) => 'rpWouldBlock' in x)).toBe(false);
        return;
      }
      if (e.mode === 'shadow') {
        // C8.4 (REVIEW_ENGINE L2, the engine's rule): shadow marks the picks it would have held (rpWouldBlock) and carries no rankProtect block
        expect(rp).toBeUndefined();
        const marks = [...p.picks, ...p.suggestions].filter((x) => x.rpWouldBlock).map((x) => ({ keyword: x.keyword, reason: x.rpWouldBlock }));
        expect(marks.map((m) => m.keyword).sort()).toEqual((e.would_block ?? []).map((w: { keyword: string }) => w.keyword).sort());
        for (const w of e.would_block ?? []) expect(p.picks.find((x) => x.keyword === w.keyword)?.rpWouldBlock).toBe(w.reason);
        return;
      }
      expect(rp?.mode).toBe(e.mode);
      if (rp?.mode === 'on') {
        expect(kr(rp.held)).toEqual(e.held ?? []);
        expect(rp.killed).toBe(!!e.killed);
        expect(rp.unread).toBe(!!e.unread);
        const heldK = (e.held ?? []).map((x) => x.keyword);
        for (const k of heldK) {
          expect(p.picks.some((x) => x.keyword === k)).toBe(false);
          expect(p.candidates.some((x) => x.keyword === k)).toBe(false); // RP phase 8 M2: never listed as coming (the engine's upcoming)
          const s = p.suggestions.find((x) => x.keyword === k);
          expect(s?.why).toMatch(/ranks in Google|already ranks in Google|dropped in Google|could not read which of your pages rank/);
          expect(s?.why).not.toMatch(DASHES);
        }
        if (e.ladders_held) expect(rp.laddersHeld.map((x) => x.ladderId)).toEqual(e.ladders_held);
        if (e.air_held) expect(kr(p.air?.held)).toEqual(e.air_held);
        for (const k of e.approved ?? []) {
          const pk = p.picks.find((x) => x.keyword === k);
          expect(pk?.approved).toBe(true);
          expect(pk?.why).toMatch(/approved by you for this cycle/);
        }
        expect(p.picks.some((x) => 'rpWouldBlock' in x)).toBe(false);
      }
    });
  }

  it('a switch row of another website is off for this one', () => {
    const c = JSON.parse(JSON.stringify(FX.cases.find((x) => x.name === 'rp_on_holds_site_url'))) as Case;
    for (const r of c.tables.rank_protect as Record<string, unknown>[]) Object.assign(r, { key: 'site_other-com|_site', site_id: 'site_other-com', domain: 'other.com' });
    const p = planOf(c);
    expect(ks(p.picks)).toEqual(AIR.cases.find((x) => x.name === 'air_off_identical')!.expect.picks);
    expect(p.rankProtect).toBeUndefined();
  });
});

describe('the RST rules the mirror copies (v5/code/_rank_state.js)', () => {
  it('urlKey is host-agnostic: scheme, www., port, trailing dot, query, fragment and trailing slashes do not count; no scheme is no key', () => {
    expect(rankUrlKey('https://www.TechAnd.ai./crm-consulting/?x=1#y')).toBe('techand.ai/crm-consulting');
    expect(rankUrlKey('http://techand.ai:8080/crm-consulting')).toBe('techand.ai/crm-consulting');
    expect(rankUrlKey('techand.ai/crm-consulting')).toBe('');
    expect(rankUrlKey('')).toBe('');
  });
  it('the switch: the website row only; no row, an error row or an unread table is off', () => {
    const rows = [{ key: 'site_a|_site', mode: ' ON ' }, { key: 'site_b|_site', mode: 'shadow' }, { key: 'site_c|_site', mode: 'auto' }, { key: 'site_d|_site', mode: 'on', error: 'x' }];
    expect(rankHoldMode(rows, 'site_a')).toBe('on');
    expect(rankHoldMode(rows, 'site_b')).toBe('shadow');
    expect(rankHoldMode(rows, 'site_c')).toBe('off');
    expect(rankHoldMode(rows, 'site_d')).toBe('off');
    expect(rankHoldMode(rows, 'site_e')).toBe('off');
    expect(rankHoldMode(null, 'site_a')).toBe('off');
  });
  it('the kill switch fails closed (unread or an error row = killed)', () => {
    expect(rankHoldKilled(null)).toBe(true);
    expect(rankHoldKilled([{ error: 'x' }])).toBe(true);
    expect(rankHoldKilled([{ key: 'rp:kill', value: 'yes' }])).toBe(true);
    expect(rankHoldKilled([{ key: 'rp:kill', value: '0' }])).toBe(false);
    expect(rankHoldKilled([])).toBe(false);
  });
  it('the reasons are the engine\'s, in plain words, and the holder routes to them', () => {
    expect(rankHoldWhy({ code: 'rank_page', search: 'crm', url: 'https://a.ae/x' })).toBe('; https://a.ae/x ranks in Google for "crm", so it is not rewritten on its own: it is only suggested');
    expect(cadenceHoldWhy('https://a.ae/x', { kind: 'rank', keyword: 'crm', at: '', code: 'rank_fell', search: 'crm', url: '' })).toBe(
      '; the main keyword "crm" of this ladder dropped in Google, so the ladder\'s pages wait until you choose what to do about it on the ladder\'s page',
    );
    for (const code of ['rank_fell', 'rank_page', 'rank_search', 'rank_unread'] as const) expect(rankHoldWhy({ code, search: 's', url: 'u' })).not.toMatch(DASHES);
  });
});

describe('the Pipeline reads (rankHoldRowsFor)', () => {
  const sw = (mode: string) => async () => [{ key: 'site_a|_site', mode }];
  it('reads nothing more for an off or shadow website, or when the switch cannot be read', async () => {
    let more = 0;
    const read = { states: async () => (more++, []), decisions: async () => (more++, []), kill: async () => (more++, []) };
    expect(await rankHoldRowsFor('site_a', { switchRows: sw('off'), ...read })).toBeUndefined();
    expect(await rankHoldRowsFor('site_a', { switchRows: sw('shadow'), ...read })).toBeUndefined();
    expect(await rankHoldRowsFor('site_a', { switchRows: async () => Promise.reject(new Error('down')), ...read })).toBeUndefined();
    expect(more).toBe(0);
  });
  it('an on website: a failed state read is "could not be read" (null), a failed decisions read is no decision, a failed kill read is killed', async () => {
    const r = await rankHoldRowsFor('site_a', { switchRows: sw('on'), states: async () => Promise.reject(new Error('down')), decisions: async () => Promise.reject(new Error('down')), kill: async () => Promise.reject(new Error('down')) });
    expect(r?.states).toBeNull();
    expect(r?.decisions).toEqual([]);
    expect(r?.killRows).toBeNull();
  });
});
