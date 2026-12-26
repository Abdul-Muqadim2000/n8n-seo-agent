import { describe, expect, it } from 'vitest';
import {
  composeMonthlySummary,
  confirmedMoves,
  monthlySummaryFigures,
  monthlySummaryRequestId,
  monthlySummaryTitle,
  readMonthlySummary,
  summaryBounds,
  summaryDayRange,
  summaryMonthOf,
  summaryPreviousMonth,
  summarySamePage,
  type MonthlySummaryInput,
} from './monthly-summary';
import { deliveryDecision } from './report-delivery';

/** every day of a month as a Search Console daily row */
const days = (month: string, last: number, clicks: number, impressions: number) =>
  Array.from({ length: last }, (_, i) => ({ date: `${month}-${String(i + 1).padStart(2, '0')}`, clicks, impressions }));

// A month on a real-looking site (techand.ai, November 2026), with the traps the rules exist for: a failed run, a page started the month
// before, a full report next to the technical audits, a finding the engine did not count as fixed, a pitch sent twice to one website, a
// link only an index names, a farm, a single good weekly reading, a failed rank check, a page indexed and dropped again.
const FIXTURE: MonthlySummaryInput = {
  domain: 'techand.ai',
  month: '2026-11',
  now: '2026-12-01T02:05:00Z',
  final: true,
  content: [
    { keyword: 'erp software uae', status: 'published', startedAt: '2026-11-03T10:00:00Z', publishedAt: '2026-11-10T08:00:00Z', publishedUrl: 'https://techand.ai/erp-software-uae', existingPageUrl: '' },
    { keyword: 'ms 365 erp', status: 'published', startedAt: '2026-10-20T10:00:00Z', publishedAt: '2026-11-12T09:00:00Z', publishedUrl: 'https://www.techand.ai/ms-365-erp/', existingPageUrl: 'https://techand.ai/ms-365-erp' },
    { keyword: 'crm uae', status: 'written', startedAt: '2026-11-20T10:00:00Z', publishedAt: '', publishedUrl: '', existingPageUrl: '' },
    { keyword: 'failed one', status: 'failed', startedAt: '2026-11-05T10:00:00Z', publishedAt: '', publishedUrl: '', existingPageUrl: '' },
    { keyword: 'old page', status: 'published', startedAt: '2026-09-01T10:00:00Z', publishedAt: '2026-09-10T10:00:00Z', publishedUrl: 'https://techand.ai/old', existingPageUrl: '' },
  ],
  audits: [
    { id: 'a1', auditedAt: '2026-10-01T06:00:00Z', reportType: 'technical', findings: [{ key: 'k_a', title: 'Broken internal links' }, { key: 'k_b', title: 'Slow pages' }, { key: 'k_c', title: 'Missing H1' }], notFixed: [] },
    { id: 'f1', auditedAt: '2026-11-15T06:00:00Z', reportType: 'full', findings: [], notFixed: [] },
    { id: 'a2', auditedAt: '2026-11-01T06:00:00Z', reportType: 'technical', findings: [{ key: 'k_b', title: 'Slow pages' }, { key: 'k_d', title: 'Missing meta descriptions' }], notFixed: ['k_c'] },
  ],
  rechecksFixed: [{ key: 'k_d', title: 'Missing meta descriptions', at: '2026-11-20T09:00:00Z' }],
  siteTasks: [
    { title: 'Put the IndexNow key file on your website', doneAt: '2026-11-08T12:00:00Z' },
    { title: 'Let AI crawlers read your website', doneAt: '2026-10-08T12:00:00Z' },
  ],
  outreach: {
    pitches: [
      { site: 'peppol.org', at: '2026-11-04T09:00:00Z' },
      { site: 'peppol.org', at: '2026-11-11T09:00:00Z' },
      { site: 'azdan.com', at: '2026-10-30T09:00:00Z' },
    ],
    listings: [{ name: 'Clutch', at: '2026-11-09T09:00:00Z', url: 'https://clutch.co/profile/techand' }],
    won: [{ site: 'www.peppol.org', at: '2026-11-25T09:00:00Z' }],
  },
  ai: [
    { checkedAt: '2026-10-27T07:00:00Z', questions: 20, answers: 40, mentionRate: 2.5, lo: 0.4, hi: 12.9 },
    { checkedAt: '2026-11-03T07:00:00Z', questions: 20, answers: 40, mentionRate: 5, lo: 1.4, hi: 16.5 },
    { checkedAt: '2026-11-24T07:00:00Z', questions: 20, answers: 40, mentionRate: 10, lo: 3.9, hi: 23.1 },
  ],
  search: { connected: true, daily: [...days('2026-10', 31, 30, 1000), ...days('2026-11', 28, 36, 1100)] },
  ranks: [
    { keyword: 'erp software uae', checkedAt: '2026-10-20T08:00:00Z', position: 14 },
    { keyword: 'erp software uae', checkedAt: '2026-10-27T08:00:00Z', position: 13 },
    { keyword: 'erp software uae', checkedAt: '2026-11-03T08:00:00Z', position: 9 },
    { keyword: 'erp software uae', checkedAt: '2026-11-10T08:00:00Z', position: 8 },
    { keyword: 'erp software uae', checkedAt: '2026-11-17T08:00:00Z', position: 7 },
    { keyword: 'peppol uae', checkedAt: '2026-10-27T08:00:00Z', position: 5 },
    { keyword: 'peppol uae', checkedAt: '2026-11-03T08:00:00Z', position: 2 },
    { keyword: 'peppol uae', checkedAt: '2026-11-10T08:00:00Z', position: 3 },
    { keyword: 'e invoicing uae', checkedAt: '2026-11-03T08:00:00Z', position: 4 },
    { keyword: 'e invoicing uae', checkedAt: '2026-11-10T08:00:00Z', position: 12 },
    { keyword: 'e invoicing uae', checkedAt: '2026-11-17T08:00:00Z', position: 15 },
    { keyword: 'one good week', checkedAt: '2026-11-03T08:00:00Z', position: 20 },
    { keyword: 'one good week', checkedAt: '2026-11-10T08:00:00Z', position: 8 },
    { keyword: 'one good week', checkedAt: '2026-11-17T08:00:00Z', position: 22 },
    { keyword: 'crm uae', checkedAt: '2026-10-27T08:00:00Z', position: 0 },
    { keyword: 'crm uae', checkedAt: '2026-11-03T08:00:00Z', position: 9 },
    { keyword: 'crm uae', checkedAt: '2026-11-10T08:00:00Z', position: -1 },
    { keyword: 'crm uae', checkedAt: '2026-11-17T08:00:00Z', position: 6 },
  ],
  links: [
    { refDomain: 'peppol.org', fromUrl: 'https://peppol.org/members/uae', firstSeen: '2026-11-26', verified: true, live: true, counts: true },
    { refDomain: 'finline.ae', fromUrl: 'https://finline.ae/resources', firstSeen: '2026-11-05', verified: true, live: true, counts: true },
    { refDomain: 'bottraffic.site', fromUrl: '', firstSeen: '2026-11-07', verified: true, live: true, counts: false },
    { refDomain: 'news.ae', fromUrl: 'https://news.ae/a', firstSeen: '2026-11-07', verified: false, live: true, counts: true },
    { refDomain: 'gone.ae', fromUrl: 'https://gone.ae/a', firstSeen: '2026-11-07', verified: true, live: false, counts: true },
    { refDomain: 'blog.example.com', fromUrl: 'https://blog.example.com/x', firstSeen: '2026-10-01', verified: true, live: true, counts: true },
  ],
  indexed: [
    { url: 'https://techand.ai/erp-software-uae', indexedSince: '2026-11-14', indexedNow: true },
    { url: 'https://techand.ai/dropped', indexedSince: '2026-11-02', indexedNow: false },
  ],
};

const byId = (list: { id: string }[], id: string) => list.find((x) => x.id === id) as ReturnType<typeof composeMonthlySummary>['did'][number] | undefined;
const TELLS = /[–—‘’“”…]|!|\bcaused\b|\bbecause of (us|our)\b|delve|leverage|seamless|unlock|game.?changer/i;

describe('monthly summary: dates', () => {
  it('months, ranges and bounds', () => {
    expect(summaryPreviousMonth('2026-01')).toBe('2025-12');
    expect(summaryPreviousMonth('2026-11')).toBe('2026-10');
    expect(summaryMonthOf('2026-12-01T02:00:00Z')).toBe('2026-12');
    expect(summaryDayRange('2026-11-01', '2026-11-30')).toBe('1 to 30 November 2026');
    expect(summaryDayRange('2026-12-01', '2026-12-01')).toBe('1 December 2026');
    expect(summaryBounds('2026-02', '2026-03-01', true)).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(summaryBounds('2026-12', '2026-12-16T10:00:00Z', false)).toEqual({ start: '2026-12-01', end: '2026-12-16' });
    expect(monthlySummaryRequestId('s1', '2026-11', true)).toBe('msum:s1:2026-11');
    expect(monthlySummaryRequestId('s1', '2026-12', false, '2026-12-16T10:00:00Z')).toBe('msum:s1:2026-12:sofar:2026-12-16T10:00:00.000Z');
    expect(summarySamePage('https://www.techand.ai/ms-365-erp/', 'http://techand.ai/ms-365-erp?x=1')).toBe(true);
    expect(summarySamePage('https://techand.ai/a', 'https://techand.ai/b')).toBe(false);
  });
});

describe('monthly summary: confirmed rank moves', () => {
  const b = { start: '2026-11-01', end: '2026-11-30' };
  it('two readings in a row on the new side, confirmed inside the month', () => {
    const r = [
      { day: '2026-10-27', position: 13 },
      { day: '2026-11-03', position: 9 },
      { day: '2026-11-10', position: 8 },
    ];
    expect(confirmedMoves(r, 'k', 10, b, true)).toEqual({ keyword: 'k', from: 13, to: 8, confirmedOn: '2026-11-10' });
  });
  it('one reading is never a move', () => {
    expect(confirmedMoves([{ day: '2026-11-03', position: 20 }, { day: '2026-11-10', position: 8 }], 'k', 10, b, true)).toBeNull();
  });
  it('a move confirmed the month before is not this month', () => {
    const r = [
      { day: '2026-10-13', position: 20 },
      { day: '2026-10-20', position: 8 },
      { day: '2026-10-27', position: 7 },
      { day: '2026-11-03', position: 6 },
    ];
    expect(confirmedMoves(r, 'k', 10, b, true)).toBeNull();
  });
  it('no earlier reading: nothing moved', () => {
    expect(confirmedMoves([{ day: '2026-11-03', position: 4 }, { day: '2026-11-10', position: 3 }], 'k', 10, b, true)).toBeNull();
  });
  it('a move undone before the month ended is not listed', () => {
    const r = [
      { day: '2026-10-27', position: 15 },
      { day: '2026-11-03', position: 9 },
      { day: '2026-11-10', position: 8 },
      { day: '2026-11-17', position: 14 },
      { day: '2026-11-24', position: 16 },
    ];
    expect(confirmedMoves(r, 'k', 10, b, true)).toBeNull();
    expect(confirmedMoves(r, 'k', 10, b, false)).toEqual({ keyword: 'k', from: 8, to: 16, confirmedOn: '2026-11-24' });
  });
});

describe('monthly summary: a full month of real-looking data', () => {
  const s = composeMonthlySummary(FIXTURE);

  it('says what month and days it covers', () => {
    expect(s.kind).toBe('monthly_summary');
    expect(s.monthLabel).toBe('November 2026');
    expect(s.period).toEqual({ start: '2026-11-01', end: '2026-11-30', label: '1 to 30 November 2026' });
    expect(s.final).toBe(true);
    expect(monthlySummaryTitle(s)).toBe('Monthly summary: November 2026');
  });

  it('what we did: pages written, live, improved (one page per keyword, failed runs and earlier months left out)', () => {
    expect(byId(s.did, 'pages_written')?.value).toBe(2);
    expect(byId(s.did, 'pages_written')?.items?.map((i) => i.label)).toEqual(['erp software uae', 'crm uae']);
    expect(byId(s.did, 'pages_published')?.value).toBe(1);
    expect(byId(s.did, 'pages_published')?.items?.[0]).toMatchObject({ label: 'erp software uae', url: 'https://techand.ai/erp-software-uae' });
    expect(byId(s.did, 'pages_improved')?.value).toBe(1);
    expect(byId(s.did, 'pages_improved')?.items?.[0]?.url).toBe('https://www.techand.ai/ms-365-erp/');
  });

  it('technical checks: technical audits only, issues gone that the engine counted as fixed, rechecks confirmed', () => {
    const t = byId(s.did, 'technical')!;
    expect(t.value).toBe(1);
    expect(t.items?.map((i) => i.label).sort()).toEqual(['Broken internal links', 'Missing meta descriptions']);
    expect(t.text).toBe('We ran 1 technical check of your website. 2 issues found earlier are no longer found.');
  });

  it('links pursued, AI questions, client steps', () => {
    expect(byId(s.did, 'links_pursued')).toMatchObject({ value: 2 });
    expect(byId(s.did, 'links_pursued')?.items?.map((i) => i.label)).toEqual(['peppol.org', 'Clutch']);
    expect(byId(s.did, 'ai_tracked')).toMatchObject({ value: 20 });
    expect(byId(s.did, 'ai_tracked')?.text).toContain('in 2 checks this month');
    expect(byId(s.did, 'client_steps')?.items?.map((i) => i.label)).toEqual(['Put the IndexNow key file on your website']);
  });

  it('search: same day count, Google delay said, up 20%', () => {
    const it0 = byId(s.won, 'search')!;
    expect(it0.value).toBe(28 * 36);
    expect(it0.tone).toBe('good');
    expect(it0.period).toBe('1 to 28 November 2026, compared with 1 to 28 October 2026');
    expect(it0.text).toContain('1,008 clicks from Google search, up 20% from 840 on the same days of October 2026.');
    expect(it0.source).toBe('Google Search Console');
    // M5: the note names our weekly reading and the days covered in both months, not "Google's delay"
    expect(s.notes.some((n) => n.includes('our weekly Google Search Console reading') && n.includes('28 November') && n.includes('cover 1 to 28 November') && n.includes('compared with 1 to 28 October'))).toBe(true);
    expect(s.notes.join(' ')).not.toMatch(/delay/);
  });

  it('ranks: confirmed moves only; a single good week and failed checks never count; a confirmed fall is said', () => {
    expect(byId(s.won, 'rank_top3')?.items).toEqual([{ label: 'peppol uae', note: 'from position 5 to position 3' }]);
    expect(byId(s.won, 'rank_top10')?.items?.map((i) => i.label)).toEqual(['crm uae', 'erp software uae']);
    expect(byId(s.won, 'rank_top10')?.items?.[0]?.note).toBe('from not in the top 50 to position 6');
    expect(JSON.stringify(s.won)).not.toContain('one good week');
    expect(byId(s.watch, 'rank_fell')?.items?.map((i) => i.label)).toEqual(['e invoicing uae']);
  });

  it('new linking websites: live, found by our own check, links that count, first seen this month; the one we asked for is marked', () => {
    const l = byId(s.won, 'new_links')!;
    expect(l.value).toBe(2);
    expect(l.items?.map((i) => i.label)).toEqual(['finline.ae', 'peppol.org']);
    expect(l.items?.find((i) => i.label === 'peppol.org')?.note).toBe('after our pitch');
    expect(l.text).toContain('1 of them came after we asked.');
  });

  it('AI answers that name you: the count, the rate, the range, last month on the same panel', () => {
    const a = byId(s.won, 'ai_named')!;
    expect(a.value).toBe(4);
    expect(a.text).toBe(
      'In our latest check, AI assistants named your business in 4 of 40 answers (10%; with this many answers the true share is likely between 3.9% and 23.1%). In the last check of October 2026: 1 of 40.',
    );
  });

  it('pages Google indexed: only pages still indexed', () => {
    expect(byId(s.won, 'indexed')?.items?.map((i) => i.url)).toEqual(['https://techand.ai/erp-software-uae']);
  });

  it('a headline made only of what is on the page, and copy without AI tells', () => {
    expect(s.headline).toBe(
      'November 2026: 2 pages written, 1 new page live, 1 page improved, 1 technical check and 2 links pursued. Results: more visits from Google, 3 searches onto page one, 2 new linking websites and 1 page newly in Google.',
    );
    expect(JSON.stringify(s)).not.toMatch(TELLS);
    expect(JSON.stringify(s)).not.toMatch(/dataforseo|n8n|seo_|claude|anthropic|jina|alaventra/i);
  });

  it('figures for lists and deliveries', () => {
    expect(monthlySummaryFigures(s)).toEqual({ month: 'November 2026', pagesWritten: 2, pagesLive: 2, searchClicks: 1008, searchesIntoTop10: 3, newLinkingWebsites: 2, pagesIndexed: 1 });
  });

  it('reads back from a stored payload, nothing more', () => {
    const back = readMonthlySummary({ ...JSON.parse(JSON.stringify(s)), secret: 'x', did: [...s.did, { id: 'bad' }] });
    expect(back).toEqual(s);
    expect(readMonthlySummary({ kind: 'other' })).toBeNull();
    expect(readMonthlySummary(null)).toBeNull();
  });
});

describe('monthly summary: no data', () => {
  it('leaves every section out and says there is nothing yet', () => {
    const s = composeMonthlySummary({ domain: 'new-site.com', month: '2026-11', now: '2026-12-01T02:00:00Z', final: true });
    expect(s.did).toEqual([]);
    expect(s.won).toEqual([]);
    expect(s.watch).toEqual([]);
    expect(s.notes).toEqual([]);
    expect(s.headline).toBe('Nothing to report for November 2026 yet.');
  });
  it('a source that could not be read and a Search Console that is not connected are said', () => {
    const s = composeMonthlySummary({ domain: 'x.com', month: '2026-11', now: '2026-12-01T02:00:00Z', final: true, search: { connected: false, daily: [] }, unread: ['The link data'] });
    expect(s.notes).toEqual([
      'Google Search Console is not connected for this website, so there are no search figures.',
      'The link data could not be read when this summary was made, so that part is not shown.',
    ]);
  });
  it('fixes confirmed by our recheck in a month with no technical check are counted as issues, not checks', () => {
    const s = composeMonthlySummary({ domain: 'x.com', month: '2026-11', now: '2026-12-01T02:00:00Z', final: true, rechecksFixed: [{ key: 'k', title: 'Missing H1', at: '2026-11-04T10:00:00Z' }] });
    expect(s.did).toEqual([
      { id: 'issues_fixed', title: 'Issues no longer found', value: 1, text: '1 issue found earlier is no longer found.', source: 'Our technical checks of your website', period: '1 to 30 November 2026', items: [{ label: 'Missing H1' }] },
    ]);
    expect(s.headline).toBe('November 2026: 1 issue no longer found.');
  });
  it('rejects a month that is not one', () => {
    expect(() => composeMonthlySummary({ domain: 'x.com', month: '2026-13', now: new Date(), final: true })).toThrow();
  });
});

describe('monthly summary: one month of data only', () => {
  const s = composeMonthlySummary({
    domain: 'new-site.com',
    month: '2026-11',
    now: '2026-12-01T02:00:00Z',
    final: true,
    search: { connected: true, daily: days('2026-11', 30, 5, 200) },
    ranks: [
      { keyword: 'first search', checkedAt: '2026-11-24T08:00:00Z', position: 4 },
      { keyword: 'second search', checkedAt: '2026-11-17T08:00:00Z', position: 7 },
      { keyword: 'second search', checkedAt: '2026-11-24T08:00:00Z', position: 6 },
    ],
    ai: [{ checkedAt: '2026-11-24T07:00:00Z', questions: 10, answers: 20, mentionRate: 0, lo: 0, hi: 16.1 }],
  });
  it('search: the month as a plain figure, no comparison and the reason', () => {
    const it0 = byId(s.won, 'search')!;
    expect(it0.tone).toBe('neutral');
    expect(it0.text).toBe('150 clicks from Google search. Your pages were shown 6,000 times in search results.');
    expect(it0.period).toBe('1 to 30 November 2026');
    expect(s.notes).toEqual(['We do not have Search Console figures for every day of 1 to 30 October 2026, so this month is not compared with it.']);
  });
  it('ranks: no earlier reading, no move; AI named in none is not a result', () => {
    expect(byId(s.won, 'rank_top10')).toBeUndefined();
    expect(byId(s.won, 'rank_top3')).toBeUndefined();
    expect(byId(s.won, 'ai_named')).toBeUndefined();
    expect(byId(s.did, 'ai_tracked')?.value).toBe(10);
  });
});

describe('monthly summary: the month so far, and a fall', () => {
  it('ends on the day it was made and says so; a fall in clicks is listed under worth knowing', () => {
    const s = composeMonthlySummary({
      domain: 'techand.ai',
      month: '2026-12',
      now: '2026-12-16T10:00:00Z',
      final: false,
      search: { connected: true, daily: [...days('2026-11', 30, 40, 1000), ...days('2026-12', 14, 20, 900)] },
    });
    expect(s.period.label).toBe('1 to 16 December 2026');
    expect(monthlySummaryTitle(s)).toBe('Monthly summary so far: 1 to 16 December 2026');
    expect(s.won).toEqual([]);
    const down = byId(s.watch, 'search_down')!;
    expect(down.tone).toBe('down');
    expect(down.text).toContain('280 clicks from Google search, down 50% from 560 on the same days of November 2026.');
    expect(s.notes[0]).toBe('The month is not over yet. Search Console figures run to 14 December and are compared with the same days of November 2026.');
    expect(s.notes[s.notes.length - 1]).toContain('the month so far');
    expect(monthlySummaryFigures(s)).toEqual({ month: 'December 2026', soFar: true });
  });
});

describe('monthly summary: scheduled delivery', () => {
  it('the whole month is sent; a summary of the month so far is held with its reason', () => {
    const whole = composeMonthlySummary(FIXTURE);
    expect(deliveryDecision({ stage: 'monthly_summary', status: 'completed', payload: whole as unknown as Record<string, unknown> }).deliver).toBe(true);
    const soFar = composeMonthlySummary({ ...FIXTURE, month: '2026-12', now: '2026-12-16T09:00:00Z', final: false });
    const d = deliveryDecision({ stage: 'monthly_summary', status: 'completed', payload: soFar as unknown as Record<string, unknown> });
    expect(d.deliver).toBe(false);
    expect(d.code).toBe('month_so_far');
  });
});

// CLICKS TO WIN (2026-12-27): only what our check saw live, only clean results, and no change for a website that has none
describe('new titles', () => {
  const t = (over: object) => ({ url: 'https://acme.example/pricing', title: 'Invoice software price', liveAt: '2026-11-05T10:00:00Z', doneAt: '', verdict: '', clean: false, ...over });
  const ids = (list: { id: string }[]) => list.map((i) => i.id).filter((id) => id.startsWith('titles_'));
  it('says what went live and what came after, never an unclean or unclear result', () => {
    const s = composeMonthlySummary({ ...FIXTURE, titles: [t({}), t({ liveAt: '2026-10-01T10:00:00Z', doneAt: '2026-11-07T10:00:00Z', verdict: 'up', clean: true }), t({ liveAt: '2026-10-01T10:00:00Z', doneAt: '2026-11-07T10:00:00Z', verdict: 'up' }), t({ liveAt: '2026-10-01T10:00:00Z', doneAt: '2026-11-08T10:00:00Z', verdict: 'down', clean: true })] });
    expect([ids(s.did), ids(s.won), ids(s.watch)]).toEqual([['titles_live'], ['titles_up'], ['titles_down']]);
    expect(s.did.find((i) => i.id === 'titles_live')!.value).toBe(1);
    expect(s.won.find((i) => i.id === 'titles_up')!.value).toBe(1);
  });
  it('is the same summary without any', () => {
    expect(composeMonthlySummary({ ...FIXTURE, titles: [] })).toEqual(composeMonthlySummary(FIXTURE));
  });
});
