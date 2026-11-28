import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { TooltipProvider } from '@/components/ui/overlay';
import { COPY } from '@/lib/copy';
import { TERMS, term } from '@/lib/terms';
import { kiPartialDisplay, kiScoreRange, kiScoreText, type KiRunInfo } from '@/lib/ki';
import { KiScore } from '@/pages/site/_components/ki/common';

const flat = (o: unknown): string[] => (typeof o === 'string' ? [o] : typeof o === 'function' ? [String((o as (...a: number[]) => string)(1, 2))] : o && typeof o === 'object' ? Object.values(o).flatMap(flat) : []);
const run = (finishedAt: string | null): KiRunInfo => ({ kind: 'keyword_research', status: 'partial', reason: '', startedAt: null, finishedAt, sections: [], market: 'AE-en', counts: {} });
const NOW = Date.parse('2026-11-28T12:00:00Z');

describe('UX copy', () => {
  it('central strings have no em dash, curly quote or ellipsis character', () => {
    for (const s of flat(COPY)) expect(s).not.toMatch(/[—–‘’“”…]/);
  });
  it('the compact missing-data line names what is missing and says to run it again', () => {
    expect(COPY.ki.partialCompact('search volumes')).toBe('Search volumes could not be read in the last run. Run it again to read the rest.');
  });
  it('the keyword count line', () => {
    expect(COPY.reports.strikingCount(4)).toBe('4 keywords are close to page 1 of Google');
    expect(COPY.reports.strikingCount(1)).toBe('1 keyword is close to page 1 of Google');
  });
  it('term() reads the map and switches in one line', () => {
    expect(term('ladder')).toBe('keyword ladder');
    expect(term('ladder', { plural: true, capital: true })).toBe('Keyword ladders');
    expect(TERMS.rung.proposed.singular).toBe('step');
    const t = { ...TERMS.recommendation, active: 'proposed' as const };
    expect((t.active === 'proposed' ? t.proposed : t).plural).toBe('tasks');
  });
  it('partial reading: full while fresh, compact after 24 hours, full with no timestamp', () => {
    expect(kiPartialDisplay(run('2026-11-28T06:00:00Z'), NOW)).toBe('full');
    expect(kiPartialDisplay(run('2026-11-26T06:00:00Z'), NOW)).toBe('compact');
    expect(kiPartialDisplay(run(null), NOW)).toBe('full');
  });
  it('the score shows the main number and keeps the range in a tip', () => {
    expect(kiScoreRange(27.2, 37.8)).toEqual([27, 38]);
    expect(kiScoreRange(30, 30)).toBeNull();
    expect(kiScoreText(34, 27, 38)).toBe('34, likely 27 to 38');
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <TooltipProvider>
          <KiScore r={{ score: 34, scoreLow: 27, scoreHigh: 38, factors: {}, lowConfidence: false, verdict: 'go' } as never} />
        </TooltipProvider>
      </MemoryRouter>,
    );
    expect(html).toContain('>34<');
    expect(html).not.toContain('likely 27');
    expect(html).toContain('Likely range');
  });
});
