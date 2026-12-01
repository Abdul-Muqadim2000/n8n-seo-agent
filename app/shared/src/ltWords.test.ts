import { describe, expect, it } from 'vitest';
import { aiWindowLabel, parseAiCompareJson } from './ai-compare';
import { clientText, clientTextIssues } from './client-copy';
import { acknowledgedLabel, calendarDaysSince, fixPlurals, inputValueLabel, valueLabel } from './format';
import { indexingNoteText } from './indexing';

// LT (launch test 2026-12-01): raw codes, timestamps and "word(s)" plurals that reached a client, with the production strings.
describe('LT TR-H1: stored codes and timestamps in words', () => {
  it('a run input value is never a stored code', () => {
    expect(inputValueLabel('chosenBy', 'client_picked')).toBe('You, from our suggestions');
    expect(inputValueLabel('chosenBy', 'client_typed')).toBe('You');
    expect(inputValueLabel('ladderMode', 'auto')).toBe('Automatically');
    expect(inputValueLabel('ladderPrefs', { first: true })).toBe('First in your order');
    expect(inputValueLabel('ladderPrefs', { mode: 'auto' })).toBe('Pages written automatically');
    expect(inputValueLabel('monitors', { aiPulse: true, auditJs: false, aiGrowth: true })).toBe('AI pulse, AI growth');
    expect(acknowledgedLabel(['pileup:crm service provider in uae'])).toBe('Pages waiting to be published');
    expect(acknowledgedLabel(['something:new'])).toBe('1 warning');
    expect(valueLabel('site_audit')).toBe('Site audit');
    expect(valueLabel('https://example.com/a_b')).toBe('https://example.com/a_b');
  });
  it('the AI visibility window is two dates, not two timestamps', () => {
    const c = parseAiCompareJson({ comparable: true, window: { from: '2026-11-20T01:03:09.719Z', to: '2026-11-27T01:03:10.331Z', days: 7 }, metrics: {} });
    expect(aiWindowLabel(c)).toBe('20 Nov 2026 to 27 Nov 2026 (7 days)');
    expect(aiWindowLabel(c)).not.toMatch(/T\d{2}:\d{2}|Z\b/);
  });
});

describe('LT TR-H2: plurals and calendar days', () => {
  it('"word(s)" takes the count before it', () => {
    expect(fixPlurals('We told Bing and the other IndexNow search engines about 1 page(s) today')).toBe('We told Bing and the other IndexNow search engines about 1 page today');
    expect(fixPlurals('about 30 page(s) today')).toBe('about 30 pages today');
    expect(fixPlurals('cited for 1 question(s) on 3 engine(s)')).toBe('cited for 1 question on 3 engines');
    expect(fixPlurals('0 list(s) / table(s)')).toBe('0 lists / tables');
    expect(fixPlurals('0 question-style heading(s) of 14')).toBe('0 question-style headings of 14');
    expect(fixPlurals('2 internal link(s) in; 3860 impressions in 28 days')).toBe('2 internal links in; 3860 impressions in 28 days');
  });
  it('clientText and the indexing note apply it; the copy guard names a leftover "(s)"', () => {
    expect(clientText('cited for 2 question(s) on 1 engine(s)')).toBe('cited for 2 questions on 1 engine');
    expect(clientTextIssues('about 2 page(s)')).toContain('plural_s');
    expect(indexingNoteText('We told Bing and the other IndexNow search engines about 1 page(s) today (Google does not take part in IndexNow).')).toMatch(/about 1 page today/);
  });
  it('calendar days in a time zone, not 24-hour blocks', () => {
    const now = Date.parse('2026-11-29T03:00:00Z');
    expect(calendarDaysSince('2026-11-28T12:00:00Z', now, 'Asia/Karachi')).toBe(1);
    expect(calendarDaysSince('2026-11-29T01:00:00Z', now, 'Asia/Karachi')).toBe(0);
    expect(calendarDaysSince('2026-11-28T20:00:00Z', now, 'Asia/Karachi')).toBe(0);   // 29 Nov 01:00 in Karachi
    expect(calendarDaysSince('2026-11-28T18:00:00Z', now, 'Asia/Karachi')).toBe(1);   // 28 Nov 23:00 in Karachi
    expect(calendarDaysSince('2026-11-28T18:00:00Z', now, 'America/New_York')).toBe(0);   // 28 Nov 13:00 and 22:00 in New York
    expect(calendarDaysSince('2026-11-20T00:00:00Z', now, 'Not/AZone')).toBeGreaterThan(7);
    expect(calendarDaysSince('', now)).toBe(0);
  });
});
