import { describe, expect, it } from 'vitest';
import { kiCompetitorChanges, kiCompetitorsSnapOf, kiResearchChanges, kiResearchSnapOf } from '@seo/shared';
import { kiOverviewOf, kiRefreshLine, kiResearchChangeGroups, kiStaleNote } from '@/lib/ki';

// A3 (launch gaps 2026-12-16): the monthly refresh line on the Keyword research and Competitors pages, and the "what changed" card's words.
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

describe('the "what changed" card', () => {
  const cl = (head: string, verdict: string, demand: number | null) => ({ head, verdict, demand });
  const older = kiResearchSnapOf({ status: 'ok', run_id: 'r1', market: 'AE', clusters: [cl('erp software uae', 'months', 200), cl('sap b1 uae', 'go', 30)] }, '2026-11-13T09:00:00Z')!;
  const newer = kiResearchSnapOf({ status: 'ok', run_id: 'r2', market: 'AE', clusters: [cl('erp software uae', 'go', 320), cl('dynamics partner uae', 'go', 140)] }, '2026-12-13T09:00:00Z')!;

  it('reads from the overview and says each group in plain words', () => {
    const o = kiOverviewOf({ changes: { research: kiResearchChanges(newer, older), competitors: null } });
    expect(o.changes.competitors).toBeNull();
    const g = kiResearchChangeGroups(o.changes.research!);
    expect(g.map((x) => x.title)).toEqual(['New topics (1)', 'Verdict changed (1)', 'Searches moved (1)', 'No longer in your top topics (1)']);
    expect(g[0].lines).toEqual(['dynamics partner uae: Go, 140 searches a month']);
    expect(g[1].lines).toEqual(['erp software uae: now Go, was Takes a few months']);
    expect(g[2].lines).toEqual(['erp software uae: 320 searches a month, was 200']);
    expect(g.flatMap((x) => [x.title, ...x.lines]).join(' ')).not.toMatch(/[—“”]/);
  });

  it('nothing to show without a second reading (the server sends null)', () => {
    expect(kiOverviewOf({ changes: { research: null, competitors: null } }).changes).toEqual({ research: null, competitors: null });
    expect(kiOverviewOf({}).changes).toEqual({ research: null, competitors: null });
  });

  it('competitors pass through', () => {
    const a = kiCompetitorsSnapOf({ status: 'ok', run_id: 'c2', market: 'AE', competitors: [{ comp_domain: 'c.com', class: 'direct', status: 'candidate' }] }, 't2')!;
    const b = kiCompetitorsSnapOf({ status: 'ok', run_id: 'c1', market: 'AE', competitors: [{ comp_domain: 'a.com', class: 'direct', status: 'chosen' }] }, 't1')!;
    expect(kiOverviewOf({ changes: { research: null, competitors: kiCompetitorChanges(a, b) } }).changes.competitors).toMatchObject({ added: ['c.com'], gone: ['a.com'] });
  });
});
