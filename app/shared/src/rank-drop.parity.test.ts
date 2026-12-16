import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { confirmedDropOf, googleFigureOf, overlapAnnotations, poisonedSnapshot, readMethodOf, READ_METHOD_SWITCH_DATE, serpTopOf, type RankReading } from './rank-move';

// RP fix-kit H1 / H6 / M6 (2026-12-16): ONE confirmed-drop rule. The engine (RPT.dropOf, n8n/seo-agent/v5/code/_rp_tracker.js, harness
// scenarios_rp_tracker.js RPT-14) and the app run every case of the same file and must give the same answer.
const here = dirname(fileURLToPath(import.meta.url));
const FIXTURE = resolve(here, '../../../n8n/seo-agent/harness/rank_drop_cases.json');
type Case = {
  name: string;
  readings: { at: string; p: number; m?: string; poisoned?: boolean; bp?: boolean; snap?: unknown }[];
  google?: { position: number; impressions: number; prev_position?: number; prev_impressions?: number; period_end?: string };
  /** RP fix-kit2 M-1: Search Console rows of the search "k" (stored shape): the figure is the one known when the newest reading was taken */
  google_rows?: Record<string, unknown>[];
  expect: { drop: boolean; reason: string; baseline: number | null; line: number | null };
};
const F = JSON.parse(readFileSync(FIXTURE, 'utf8')) as { cases: Case[] };
const googleOf = (c: Case) => (c.google_rows ? googleFigureOf(c.google_rows, 'k') : c.google ? { position: c.google.position, impressions: c.google.impressions, prevPosition: c.google.prev_position ?? null, prevImpressions: c.google.prev_impressions ?? null, periodEnd: c.google.period_end } : null);

describe('the shared confirmed-drop cases (n8n/seo-agent/harness/rank_drop_cases.json)', () => {
  it('the file has the production series and the read-method cases', () => {
    expect(F.cases.length).toBeGreaterThanOrEqual(20);
    expect(F.cases.some((c) => /ms 365 erp/.test(c.name))).toBe(true);
  });
  for (const c of F.cases) {
    it(`${c.name} (pages carried)`, () => {
      const h: RankReading[] = c.readings.map((r) => ({ checkedAt: r.at, position: r.p, ...(r.m != null ? { readMethod: r.m } : {}), ...(r.bp ? { beforePublish: true } : {}),
        ...(r.poisoned || poisonedSnapshot(r.snap) ? { poisoned: true } : {}), ...(r.snap ? { top: serpTopOf(r.snap) } : {}) }));
      const d = confirmedDropOf(h, { google: googleOf(c) });
      expect({ drop: d.drop, reason: d.reason, baseline: d.baseline, line: d.line }).toEqual(c.expect);
    });
    it(`${c.name} (server annotations)`, () => {
      const rows = c.readings.map((r) => ({ checkedAt: r.at, position: r.p, snapshot: r.snap ?? null, poisoned: !!r.poisoned || poisonedSnapshot(r.snap) }));
      const ann = overlapAnnotations(rows);
      const h: RankReading[] = c.readings.map((r, i) => ({ checkedAt: r.at, position: r.p, ...(r.m != null ? { readMethod: r.m } : {}), ...(r.bp ? { beforePublish: true } : {}), ...(rows[i].poisoned ? { poisoned: true } : {}), ...ann[i] }));
      const d = confirmedDropOf(h, { google: googleOf(c) });
      expect({ drop: d.drop, reason: d.reason, baseline: d.baseline, line: d.line }).toEqual(c.expect);
    });
  }
});

describe('REVIEW_SEO H6: the read method of a reading with no stamp follows the date DataForSEO changed its default', () => {
  it('2026-12-20 is the old method, 2026-12-21 and later pr1; a stamp always wins', () => {
    expect(READ_METHOD_SWITCH_DATE).toBe('2026-12-21');
    expect(readMethodOf({ checkedAt: '2026-12-20T23:59:59Z' })).toBe('');
    expect(readMethodOf({ checkedAt: '2026-12-21T00:00:00Z' })).toBe('pr1');
    expect(readMethodOf({ checkedAt: '2027-01-04T08:00:00Z', readMethod: '' })).toBe('pr1');
    expect(readMethodOf({ checkedAt: '2026-12-01T08:00:00Z', readMethod: 'pr1' })).toBe('pr1');
    expect(readMethodOf({ checkedAt: '' })).toBe('');
  });
});
