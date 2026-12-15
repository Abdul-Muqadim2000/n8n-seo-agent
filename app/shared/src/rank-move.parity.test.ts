import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { OVERLAP_CASES } from './__fixtures__/rank-move-overlap';
import { poisonedSnapshot, serpOverlap, serpTopOf } from './rank-move';

// RANK PROTECTION C1.3 (2026-12-15, V2_ARCH_REVIEW M3): "the whole results page changed" is ONE measurement. The app's serpOverlap must give
// what the engine's RS.churn gives (overlap = 1 - entered / depth, null when churn says the pages cannot be compared) on every fixture
// pair, and its poisoned test must be RS.poisonedSnap. The kit is evaluated straight from the engine folder (with SU, which it reads), so
// a kit change that moves the measurement fails this suite. Skipped only where the engine folder is not mounted (the fixture's own
// expected values, computed from the kit, still run in rank-move.test.ts).

const here = dirname(fileURLToPath(import.meta.url));
const KIT = join(here, '../../../n8n/seo-agent/v5/code');
const has = existsSync(join(KIT, '_rank_serp.js')) && existsSync(join(KIT, '_serp_url.js'));

type Churn = { available: boolean; depth: number; entered: number | null };
type RSKit = { churn: (a: unknown, b: unknown, o: object) => Churn; poisonedSnap: (v: unknown) => boolean; CHURN: { min_depth: number; high_pct: number } };

describe.skipIf(!has)('the app measures a results page change as the engine does (RS.churn)', () => {
  const RS = has ? (new Function(`${readFileSync(join(KIT, '_serp_url.js'), 'utf8')}\n${readFileSync(join(KIT, '_rank_serp.js'), 'utf8')}\nreturn RS;`)() as RSKit) : null;

  it('the same thresholds: at least 5 results kept in both, half the page', () => {
    expect(RS!.CHURN.min_depth).toBe(5);
    expect(RS!.CHURN.high_pct).toBe(50);
  });

  for (const c of OVERLAP_CASES)
    it(c.name, () => {
      const ch = RS!.churn(c.older, c.newer, {});
      const kit = ch.available ? Math.round((1 - (ch.entered ?? 0) / ch.depth) * 1000) / 1000 : null;
      expect(kit).toBe(c.overlap);
      expect(serpOverlap(serpTopOf(c.older), serpTopOf(c.newer))).toBe(kit);
      expect(poisonedSnapshot(c.newer)).toBe(RS!.poisonedSnap(c.newer));
    });
});
