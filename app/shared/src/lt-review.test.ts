import { describe, expect, it } from 'vitest';
import { forecastWithChanges, type AutopilotRow } from './autopilot';
import { fixPlurals, inputValueLabel } from './format';
import { sinceReport } from './report-since';
import { rankCheckNote } from './ladders';

// LT review (2026-12-02): the independent review's should-fix findings on fix/launch-test-2026-12-01, each pinned here.

describe('settings forecast: a row that stays on with another setting', () => {
  const row = (usd: number): AutopilotRow => ({ id: 'ai_visibility', label: 'AI visibility', detail: '', on: true, usd });
  const credits = (usd: number) => Math.round(usd * 20 * 100) / 100;
  it('moves by the price difference from its measured figure, not the whole list price', () => {
    // measured 120 credits a month; the list price goes from 10 to 11 questions ($9.00 -> $9.90 = 180 -> 198 credits)
    const f = forecastWithChanges([row(9.9)], [row(9)], { monthly: 644, rows: { ai_visibility: 120 } }, credits);
    expect(f.rows[0]!.credits).toBe(138);
    expect(f.total).toBe(662);
  });
  it('switching a row off still removes its measured figure', () => {
    const f = forecastWithChanges([{ ...row(9), on: false }], [row(9)], { monthly: 644, rows: { ai_visibility: 120 } }, credits);
    expect(f.total).toBe(524);
  });
});

describe('fixPlurals: a count glued to a bracket or a colon', () => {
  it('reads the count inside "(1 page(s)" and after "1:"', () => {
    expect(fixPlurals('IndexNow (1 page(s) would be sent)')).toBe('IndexNow (1 page would be sent)');
    expect(fixPlurals('robots.txt (2 change(s): allow GPTBot)')).toBe('robots.txt (2 changes: allow GPTBot)');
    expect(fixPlurals('(1 reading(s))')).toBe('(1 reading)');
    expect(fixPlurals('1,308 page(s)')).toBe('1,308 pages');
  });
});

describe('run inputs never print an id from a settings object', () => {
  it('leaves internal ids out', () => {
    expect(inputValueLabel('monitors', { ladderId: 'lad_mv9wshpdy2jf', aiPulse: true })).not.toMatch(/lad|mv9/i);
  });
});

describe('sinceReport: a results sighting before the report keeps its own day', () => {
  const D = 'https://ai-studio.example';
  const line = `Page not indexed: ${D}/services/ai-app-development-companies (Crawled - currently not indexed)`;
  const base = { url: `${D}/services/ai-app-development-companies`, state: 'indexed', evidence: 'results', final_url: '' };
  it('a sighting before the report never says "since this report" (H18 still counts it, with its own day)', () => {
    const t = sinceReport(line, '2026-11-27T01:19:17Z', [{ ...base, sighted_at: '2026-11-22T08:00:00Z' }]);
    expect(t).not.toMatch(/Since this report/);
    expect(t).toMatch(/on 22 Nov 2026, after Google's last read/);
  });
  it('a sighting after the report: settled', () => {
    expect(sinceReport(line, '2026-11-27T01:19:17Z', [{ ...base, sighted_at: '2026-11-28T08:00:00Z' }])).toMatch(/Since this report/);
  });
});

describe('rank note when every check since go-live was unreadable', () => {
  it('says why, like the ladder status', () => {
    const note = rankCheckNote({ head: 'agentic ai development in uae', country: 'United Arab Emirates', iso: 'AE', publishedAt: '2026-11-13T09:30:00Z', history: [{ checkedAt: '2026-11-20T01:00:00Z', position: -1 }, { checkedAt: '2026-11-27T01:00:00Z', position: -1 }] });
    expect(note).toMatch(/could not read Google's results/);
  });
});
