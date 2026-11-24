import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { cadenceInputFromTables, planCadence, triggerOf, type CadenceTables } from '../src/services/cadence';

// CR23-E1 (2026-11-23, build section 202; PLAN D9 / D10 + ADOPT): one search, one page in the Content Cadence. The engine runs the same
// fixture through the real Cadence Plan (harness scenarios_cr23_e1.js, CR23E16); this suite runs it through the app's mirror, so the two
// cannot decide a page differently: techand.ai's ERP main page is never rewritten by a striking refresh for another search (11-19), devaicon's
// rung "ai app development" is written at its own address and never onto rung 52's page, and a rung with no page yet improves our live guide
// of the same search. CR23 fix round: a fourth case (M1 / H3) with the ERP page's real Search Console queries and a superset query.

const here = dirname(fileURLToPath(import.meta.url));
const FX = JSON.parse(readFileSync(resolve(here, '../../../n8n/seo-agent/harness/fixtures/cr23_e1_cadence.json'), 'utf8')) as {
  _doc: string;
  cases: {
    name: string;
    doc: string;
    now: string;
    trigger: Record<string, unknown>;
    tables: CadenceTables & Record<string, unknown>;
    expect: { keyword: string; never_existing?: string; owner_search?: string; target_url?: string; existing?: string; suggested?: boolean; also?: { keyword: string; never_existing: string; owner_search: string }[] };
  }[];
};

describe('CR23-E1: one search, one page in the cadence (shared fixture)', () => {
  it('names the engine scenario and this mirror', () => {
    expect(FX._doc).toMatch(/cadence\.ts/);
    expect(FX.cases.length).toBe(4);
  });
  for (const c of FX.cases)
    it(`${c.name}: ${c.doc}`, () => {
      const p = planCadence(cadenceInputFromTables(c.tables, { estPageUsd: 0.84 }), Date.parse(c.now), triggerOf(c.trigger));
      const e = c.expect;
      const pick = p.picks.find((x) => x.keyword === e.keyword);
      if (e.never_existing) {
        expect([...p.picks, ...p.suggestions].some((x) => x.keyword === e.keyword && x.existingPageUrl === e.never_existing)).toBe(false);
        expect((p.ownerHeld ?? []).some((x) => x.keyword === e.keyword && x.ownerSearch === e.owner_search)).toBe(true);
        expect(p.suggestions.some((x) => x.keyword === e.keyword && /would rewrite your page/.test(x.why))).toBe(true);
        // CR23 fix round (REVIEW_ENGINE M1 / H3): with the page's real Search Console queries the held item stays a suggestion (never "covered"
        // by the page it was held off), and a superset query of the head words is held the same way
        if (e.suggested) expect((p.coveredByLivePages ?? []).some((x) => x.keyword === e.keyword)).toBe(false);
        for (const a of e.also ?? []) {
          expect([...p.picks, ...p.suggestions].some((x) => x.keyword === a.keyword && x.existingPageUrl === a.never_existing)).toBe(false);
          expect(p.suggestions.some((x) => x.keyword === a.keyword && /would rewrite your page/.test(x.why))).toBe(true);
        }
      } else if (e.target_url != null) {
        expect(pick?.plannedUrl).toBe(e.target_url);
        expect(pick?.existingPageUrl ?? '').toBe(e.existing ?? '');
      } else {
        expect(pick?.existingPageUrl).toBe(e.existing);
      }
    });
});
