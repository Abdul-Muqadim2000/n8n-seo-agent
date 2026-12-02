import { describe, expect, it } from 'vitest';
import type { ContentLogRow, LadderRow } from '@seo/shared';
import { buildLadders, ladderNeedsYou, type LadderSources } from '../src/services/ladders';

// LT TR-H2 (launch test 2026-12-01, techand): a draft written on 28 Nov said "written today" on 29 Nov in Asia/Karachi, because its age
// was counted in 24-hour blocks from UTC. The age is now in calendar days of the website's time zone. Anonymised rows (example.com).
const WRITTEN = '2026-11-28T12:00:00.000Z';   // 28 Nov, 17:00 in Karachi
const NOW = Date.parse('2026-11-29T03:00:00Z');   // 29 Nov, 08:00 in Karachi: 15 hours later
const lad = (o: Partial<LadderRow>) =>
  ({ ladder_id: 'l1', domain: 'example.com', head_keyword: 'crm service provider', keyword: '', status: 'planned', rung: 1, page_no: 1, page_type: 'Guide', target_url: '', page_exists: false, months: '1-2', start_date: '2026-10-01T00:00:00.000Z', country: 'United Arab Emirates', supporting: '', ...o }) as LadderRow;
const log = (o: Partial<ContentLogRow>) => ({ keyword: '', status: 'written', started_at: WRITTEN, published_url: '', published_at: '', request_id: '', ladder_id: '', source: 'app', ...o }) as ContentLogRow;
const src: LadderSources = {
  ladders: [lad({ keyword: 'crm service provider guide', status: 'writing', page_no: 1 }), lad({ keyword: 'crm service provider', rung: 4, page_no: 2 })],
  history: [],
  logs: [log({ keyword: 'crm service provider guide' })],
  queries: [],
  settings: [],
  plans: [],
  pageReports: [],
  runs: [],
};
const sched = { dated: [], cadenceRuns: ['2026-11-30T01:00:00.000Z'], rankNextAt: '2026-11-30T01:00:00.000Z' };

describe('LT TR-H2: a draft is aged in calendar days of the website', () => {
  it('a 28 Nov draft seen on 29 Nov in Asia/Karachi is "written yesterday", not "written today"', () => {
    const b = buildLadders(src, sched, { now: NOW, timeZone: 'Asia/Karachi' });
    expect(b.waiting.map((w) => [w.keyword, w.days])).toEqual([['crm service provider guide', 1]]);
    const item = ladderNeedsYou(b).find((x) => x.kind === 'publish');
    expect(item?.detail).toMatch(/"crm service provider guide" \(written yesterday\)/);
    expect(item?.detail).not.toMatch(/written today/);
  });
  it('the same moments are one calendar day in UTC too: still not "today"; and a draft of 00:30 the same Karachi day (8.5 hours before) is "written today"', () => {
    expect(buildLadders(src, sched, { now: NOW, timeZone: 'UTC' }).waiting[0].days).toBe(1);
    const same = buildLadders({ ...src, logs: [log({ keyword: 'crm service provider guide', started_at: '2026-11-28T19:30:00.000Z' })], pageReports: [{ reportId: 'rep-1', runId: null, keyword: 'crm service provider guide', ladderId: 'l1', receivedAt: '2026-11-28T19:45:00.000Z' }] }, sched, { now: NOW, timeZone: 'Asia/Karachi' });
    expect(same.waiting[0].days).toBe(0);
    expect(ladderNeedsYou(same).find((x) => x.kind === 'publish')?.detail).toMatch(/written today/);
  });
  it('the prospect line of the engine reads in words (fixPlurals)', async () => {
    const { fixPlurals } = await import('@seo/shared');
    expect(fixPlurals('cited for 2 question(s) on 1 engine(s); names hubspot.com')).toBe('cited for 2 questions on 1 engine; names hubspot.com');
  });
});
