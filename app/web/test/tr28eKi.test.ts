import { describe, expect, it } from 'vitest';
import { kiCompOf, kiGapsEmptyText, kiOverviewOf, kiPartialNote, kiSplit, kiStaleNote } from '@/lib/ki';
import { TR28E_KI_ROWS, TR28E_KI_RUN } from './tr28eKiRows';

// TR28-E (tester report 2026-11-28): client D's Competitors page on its production rows (M17 stale reading, M18 gaps, L13 lists at 0 of 20).
const rows = TR28E_KI_ROWS.map((r) => kiCompOf(r as unknown as Record<string, unknown>));
const run = kiOverviewOf({ last_runs: { competitors: TR28E_KI_RUN } }).lastRuns.competitors;
const fmt = (iso: string) => iso.slice(0, 10);
const NOW = Date.parse('2026-11-28T09:00:00Z');

describe('TR28-E L13: lists and websites that win the searches come from the latest reading', () => {
  it('no list to join and no platform is shown at "0 of 20 of your searches" (capterra.com, sortlist.com, arxiv.org)', () => {
    const s = kiSplit(rows);
    expect(rows.some((r) => r.domain === 'sortlist.com' && r.seedsSeen === 0)).toBe(true);
    expect(s.listings.filter((l) => l.seedsSeen === 0).map((l) => l.domain)).toEqual([]);
    expect(s.formats.map((f) => f.domain)).not.toContain('arxiv.org');
    expect(s.listings.map((l) => l.domain)).toContain('clutch.co');
  });
});

describe('TR28-E M18: the gaps panel never asks to choose competitors that are chosen', () => {
  it('client D follows 5 and has no gap: the text says to run it again, with the last run date', () => {
    const chosen = kiSplit(rows).chosen.length;
    expect(chosen).toBe(5);
    const t = kiGapsEmptyText(chosen, 5, run, fmt);
    expect(t.title).not.toMatch(/choose/i);
    expect(t.text).toMatch(/Run it again/);
    expect(t.text).toContain('2026-11-10');
  });
  it('with nothing chosen it still asks to choose', () => {
    expect(kiGapsEmptyText(0, 5, run, fmt).text).toMatch(/Choose up to 5/);
  });
});

describe('TR28-E M17: an old reading says so and who updates it', () => {
  it('the 10 Nov reading is called old on 28 Nov; the partial note no longer promises an automatic run', () => {
    expect(run?.status).toBe('partial');
    expect(kiStaleNote(run, fmt, NOW)).toMatch(/2026-11-10.*run it again/);
    expect(kiStaleNote(run, fmt, Date.parse('2026-11-15T00:00:00Z'))).toBeNull();
    expect(kiPartialNote(run)).not.toMatch(/next run tries again/);
  });
});
