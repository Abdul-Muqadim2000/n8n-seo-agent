import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { inputRows } from '@/components/reports/run';
import { kiOverviewOf, kiPartialWhat, kiWhyParts } from '@/lib/ki';
import { COPY } from '@/lib/copy';

// LT (launch test 2026-12-01): failed production checks on the run page, Competitors and Keyword research. Production-shaped data,
// anonymised (example.com).
const RAW = /client_picked|client_typed|\bauto\b|_|\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

describe('LT TR-H1: the run page says what was asked in words', () => {
  // the input of "Ladder: software development in dubai" (devaicon, 27 Nov), the site id replaced
  const input = { cta: '', goal: 'leads', mode: 'ladder', tone: 'Professional and direct', siteId: '00000000-0000-0000-0000-000000000000', country: 'United Arab Emirates', keyword: 'software development in dubai', business: '', chosenBy: 'client_picked', pagesNow: 1, customers: '', emailCopy: false, ladderMode: 'auto', ladderPrefs: { first: true }, businessFacts: '', acknowledged: ['pileup:crm service provider in uae'], monitors: { aiPulse: true, auditJs: false }, reportType: 'site_audit', retryClaimed: '2026-11-04T10:10:25.391Z' };
  const rows = inputRows(input);
  const html = renderToStaticMarkup(<dl>{rows.map((r) => <div key={r.label}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl>);
  const text = html.replace(/<[^>]+>/g, ' ');
  it('no stored code, key or timestamp is printed', () => {
    for (const r of rows) expect(r.label).not.toMatch(RAW);
    expect(text).not.toMatch(RAW);
  });
  it('each value in the client\'s words', () => {
    const by = Object.fromEntries(rows.map((r) => [r.label, renderToStaticMarkup(<>{r.value}</>)]));
    expect(by['Keyword chosen by']).toBe('You, from our suggestions');
    expect(by['Pages are written']).toBe('Automatically');
    expect(by['Your choices']).toBe('First in your order');
    expect(by['Went ahead despite']).toBe('Pages waiting to be published');
    expect(by['Report']).toBe('Technical audit');
    expect(by['Monitors']).toBe('AI pulse');
  });
});

describe('LT UX-17: Competitors names what it could not read', () => {
  // seo_ki_runs of kind competitors, devaicon 10 Nov: the classification part partial
  const run = (sections: unknown[], status = 'partial') =>
    kiOverviewOf({ lastRuns: [{ runId: 'r', kind: 'competitors', status, reason: '', startedAt: '2026-11-10T06:33:13Z', finishedAt: '2026-11-10T06:40:00Z', sections }] }).lastRuns.competitors;
  it('a partial classification says how many competitor homepages', () => {
    const r = run([{ key: 'serp', state: 'ok', rows: 20 }, { key: 'labs_overlap', state: 'ok' }, { key: 'classification', state: 'partial', reason: '2 of 8 homepages could not be read: those businesses are placed by their results-page titles only', rows: 6 }, { key: 'profiles', state: 'skipped' }]);
    expect(kiPartialWhat(r)).toBe('2 of 8 competitor homepages');
    expect(COPY.ki.partialCompact(kiPartialWhat(r)!)).toBe('2 of 8 competitor homepages could not be read in the last run. Run it again to read the rest.');
  });
  it('with no part named, it says the competitor data, never "one part of the reading"', () => {
    expect(kiPartialWhat(run([]))).toBe('some of the competitor data');
    expect(kiPartialWhat(run([{ key: 'something_new', state: 'missing' }]))).toBe('some of the competitor data');
  });
});

describe('LT UX-16: a plan step shows its score, the range goes to the tip', () => {
  it('"score 21 (16-25)" becomes "score 21" and the range [16, 25]', () => {
    const w = kiWhyParts('From the provider volume (an estimate); verdict: Hard for your website now, score 21 (16-25).');
    expect(w.text).toBe('From the provider volume (an estimate); verdict: Hard for your website now, score 21.');
    expect(w.range).toEqual([16, 25]);
    expect(kiWhyParts('No score here.')).toEqual({ text: 'No score here.', range: null });
  });
});
