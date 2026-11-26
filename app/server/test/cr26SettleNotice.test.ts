import { describe, expect, it } from 'vitest';
import { pipelineNotices, type PipelineData } from '@seo/shared';
import { settlingPagesOf } from '../src/services/pipeline';

// CR26 (client report 2026-11-26, devaicon.com I2): the cards wait while a page settles (SP.settle); a run started BY HAND to improve such a
// page (the keyword research's "Improve your page", the write form with "Existing page") warns once with Google's date and starts after a
// tick. Production facts: devaicon published /services/ai-development-companies on 2026-11-05 (content log 25); on 2026-11-18 the app
// offered "Improve the existing page" for it.
const PAGE = 'https://devaicon.com/services/ai-development-companies';
const logs = [
  { keyword: 'ai development companies', source: 'ladder', status: 'published', published_url: PAGE, published_at: '2026-11-05T09:38:51.409Z', started_at: '2026-11-04T15:36:47.469Z' },
  { keyword: 'old guide', source: 'cadence', status: 'published', published_url: 'https://devaicon.com/insights/old-guide', published_at: '2026-08-01T09:00:00.000Z', started_at: '2026-07-31T09:00:00.000Z' },
];
const at = (iso: string) => Date.parse(iso);
const data = (settlingPages: PipelineData['settlingPages']) =>
  ({ written: [], activeRuns: [], automations: [], queue: { next: [], later: [], waiting: [] }, ladders: [], ownedPages: [], settlingPages }) as unknown as PipelineData;

describe('CR26 settle: a run started by hand to improve a settling page warns first', () => {
  it('lists only the addresses that still settle, with the date (the August guide has settled)', () => {
    const s = settlingPagesOf(logs, [], [], at('2026-11-18T12:00:00Z'));
    expect(s.map((p) => p.url)).toEqual([PAGE]);
    expect(s[0].until >= '2026-12-03').toBe(true);
    expect(s[0].why.length).toBeGreaterThan(10);
  });
  it('warns with a tick for the devaicon page on 18 Nov, and says nothing once it has settled', () => {
    const now = at('2026-11-18T12:00:00Z');
    const n = pipelineNotices('keyword', { keyword: 'ai development companies', existingPageUrl: 'https://www.devaicon.com/services/ai-development-companies/' }, data(settlingPagesOf(logs, [], [], now)), { now: new Date(now) });
    const w = n.find((x) => x.id.startsWith('settle:'));
    expect(w?.tone).toBe('warning');
    expect(w?.confirm).toBe('Improve it anyway');
    expect(w?.title).toContain('/services/ai-development-companies');
    expect(`${w?.title} ${w?.body}`).not.toMatch(/[—‘’“”…]/);
    const later = at('2027-01-15T12:00:00Z');
    const n2 = pipelineNotices('keyword', { keyword: 'ai development companies', existingPageUrl: PAGE }, data(settlingPagesOf(logs, [], [], later)), { now: new Date(later) });
    expect(n2.some((x) => x.id.startsWith('settle:'))).toBe(false);
  });
  it('an older server without settlingPages shows no settle warning (no crash)', () => {
    const n = pipelineNotices('keyword', { keyword: 'ai development companies', existingPageUrl: PAGE }, data(undefined));
    expect(n.some((x) => x.id.startsWith('settle:'))).toBe(false);
  });
});
