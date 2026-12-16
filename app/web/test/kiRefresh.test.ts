import { describe, expect, it } from 'vitest';
import { kiOverviewOf, kiRefreshLine, kiStaleNote } from '@/lib/ki';

// A3 (launch gaps 2026-12-16): the monthly refresh line on the Keyword research and Competitors pages.
const fmt = (iso: string) => iso.slice(0, 10);
const NOW = Date.parse('2026-12-16T10:00:00Z');

describe('the refresh line', () => {
  it('manual when the server says so, or says nothing', () => {
    expect(kiRefreshLine(kiOverviewOf({ refresh: { auto: false, nextAt: null } }), 'keyword_research', fmt, NOW)).toBe('Refresh is manual: run it again when you want fresh results.');
    expect(kiRefreshLine(kiOverviewOf({}), 'competitors', fmt, NOW)).toMatch(/^Refresh is manual/);
  });
  it('automatic: the next date and the credits of that page\'s run', () => {
    const o = kiOverviewOf({ refresh: { auto: true, nextAt: '2027-01-14T10:00:00Z' }, credits: { competitors: 21, research: 81 } });
    expect(kiRefreshLine(o, 'keyword_research', fmt, NOW)).toBe('Refreshed by itself once a month. Next refresh: 2027-01-14 (about 81 credits).');
    expect(kiRefreshLine(o, 'competitors', fmt, NOW)).toMatch(/about 21 credits/);
    const due = kiOverviewOf({ refresh: { auto: true, nextAt: new Date(NOW).toISOString() }, credits: { research: 81 } });
    expect(kiRefreshLine(due, 'keyword_research', fmt, NOW)).toMatch(/within the hour/);
  });
  it('no "not updated by themselves" note while the refresh runs by itself', () => {
    const run = kiOverviewOf({ last_runs: [{ kind: 'keyword_research', status: 'ok', started_at: '2026-11-10T10:00:00Z', finished_at: '2026-11-10T10:30:00Z' }] }).lastRuns.keyword_research;
    expect(kiStaleNote(run, fmt, NOW)).toMatch(/not updated by themselves/);
    expect(kiStaleNote(run, fmt, NOW, true)).toBeNull();
  });
});
