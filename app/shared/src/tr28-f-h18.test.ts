import { describe, expect, it } from 'vitest';
import { buildIndexingData, resultsSightingsOf, withResultsSightings } from './indexing';
import type { IndexPageRow } from './tables';
import { D, ORIG, rankRow112, row112, row126 } from './__fixtures__/tr28-f-redirects';

// TR28-F H18 / M26 (tester report 2026-11-28, client D): "a page ranking #3-#10 is shown as not in Google" and "an indexed page is listed
// under Dropped out". Production: Google's URL Inspection of 27 Nov called /services/ai-app-development-companies "Crawled - currently not
// indexed" (last read 18 Nov; row 112 dropped_at 27 Nov) while the rank check found it at #10 on Google's results page the same morning.
const NOW = Date.parse('2026-11-28T09:00:00Z');
const plain = (r: Partial<IndexPageRow>): Partial<IndexPageRow> => ({ ...r, improved_at: '', improved_to: '', note: 'Google visited the page and decided not to show it in search for now.' });
const settings = { on: true, dailyCap: 300 };

describe('TR28-F H18: a page Google shows in its results is in Google search', () => {
  it('the results page names the page by its title (Google gives only the host)', () => {
    const sg = resultsSightingsOf([rankRow112], D);
    expect(sg).toEqual([{ url: '', title: 'AI App Development Companies in the UAE | Client D', host: D, position: 10, keyword: 'ai app development companies', at: '2026-11-27T01:13:32.000Z' }]);
  });
  it('production row 112 is in search, not dropped out, and counted once more in the page totals', () => {
    const rows = [plain(row112), row126];
    const before = buildIndexingData({ rows, runs: [], events: [], impacts: [], settings, now: NOW });
    expect(before.dropped.map((p) => p.url)).toEqual([ORIG]);   // today: listed under "Dropped out"
    const { rows: after, found } = withResultsSightings(rows, resultsSightingsOf([rankRow112], D), NOW);
    expect(found).toEqual({ all: 1, newLane: 1 });
    const d = buildIndexingData({ rows: after, runs: [], events: [], impacts: [], settings, now: NOW });
    expect(d.dropped).toEqual([]);
    expect(d.totals.indexed).toBe(before.totals.indexed + 1);
    const p = after[0];
    expect(p.state).toBe('indexed');
    expect(p.note).toMatch(/^Google showed this page at #10 for "ai app development companies" on 2026-11-27, so it is in Google search\./);
  });
  it('controls: an older sighting (before Google last read the page), another title, or a title two pages share change nothing', () => {
    const sg = resultsSightingsOf([rankRow112], D);
    expect(withResultsSightings([plain({ ...row112, last_crawl: '2026-11-27T12:00:00Z' })], sg, NOW).found.all).toBe(0);
    expect(withResultsSightings([plain({ ...row112, title: 'Another page' })], sg, NOW).found.all).toBe(0);
    expect(withResultsSightings([plain(row112), { ...row126, title: row112.title }], sg, NOW).found.all).toBe(0);
    expect(withResultsSightings([plain(row112)], sg, Date.parse('2026-12-20T00:00:00Z')).found.all).toBe(0);
  });
});
