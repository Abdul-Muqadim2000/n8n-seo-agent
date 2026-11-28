import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { Report } from '@seo/shared';
import { CountUp } from '@/components/insight';
import { ReportSummaryLine } from '@/components/reports/ReportSummaryLine';
import { inputRows } from '@/components/reports/run';
import { CompanyUnavailable } from '@/components/layout/CompanyUnavailable';
import { ThemeProvider } from '@/lib/theme';
import { fmtAgo } from '@/lib/utils';
import { checkinExport } from '@/pages/site/AlertsPage';
import { GeneratedTable, NO_DOWNLOADS } from '@/pages/site/ContentPage';
import { jobStateOf } from '@/pages/site/_components/pipeline/your-week';
import { historyLegend, PositionHistoryCard } from '@/pages/site/_components/history';
import { TooltipProvider } from '@/components/ui/overlay';
import { renderReport, report, text } from './renderReport';

// TR28-H (tester report 2026-11-28): UI polish items M1, M3, L2, L3, L8, L12, L26, reproduced on the production rows of 2026-11-28
// (anonymised). Each test failed on the code before TR28-H.

afterEach(() => vi.useRealTimers());

// production report 65fdfeee (techand, 2026-11-24): the "Coming up" plan, which no dedicated view renders
const comingUp = report(
  'cycle_preview',
  {
    cycle_date: '2026-11-26',
    cycle_key: 'cyc:site_example-com:2026-11-26',
    level: 2,
    est_page_usd: 1.9,
    scheduled_for: '2026-11-26T01:00:00.000Z',
    items: [{ key: 'ai_target:t_19', keyword: 'how much does an erp cost', auto: false }],
  },
  { title: 'Coming up plan', summary: { cycle: '2026-11-26', level: 2, needsOk: 3, automatic: 1 } },
);

describe('TR28-H M1: raw keys, ids and ISO times never reach a client', () => {
  it('the Coming up plan report shows its figures in words and no stored data (it showed "needs ok", "est_page_usd", "ai_target:t_19")', () => {
    const t = text(renderReport(comingUp));
    expect(t).toContain('Waiting for your OK');
    expect(t).toContain('Autopilot level');
    expect(t).toContain('26 Nov 2026');
    expect(t).not.toMatch(/needs ?ok|est_page_usd|ai_target:|cyc:site_|2026-11-26T01/i);
    expect(t).not.toContain('Raw data');
    expect(t).toContain('Open the Pipeline');
  });

  it('the reports list line says what the plan holds (it read "cycle: 2026-11-26 · level: 2 · needsOk: 3")', () => {
    const r = { ...comingUp, files: [] } as unknown as Report;
    const t = text(renderToString(<ReportSummaryLine report={r} />));
    expect(t).not.toMatch(/needsOk|level:|cycle:/);
    expect(t).toContain('3 items waiting for your OK');
    expect(t).toContain('1 page written automatically');
  });

  it('any other stage\'s list line names its figures in words, never a key, an id or an ISO time', () => {
    const r = { ...report('some_new_stage', {}), summary: { requestId: 'abc', checkedAt: '2026-11-24T01:03:12.216Z', pagesRead: 4 }, files: [] } as unknown as Report;
    const t = text(renderToString(<ReportSummaryLine report={r} />));
    expect(t).toContain('Checked at: 24 Nov 2026');
    expect(t).toContain('Pages read: 4');
    expect(t).not.toMatch(/requestId|abc|T01:03/);
  });

  it('a run\'s inputs: no contentRequestId row, "confirmMismatch" named in words (production run inputs of "I published a page")', () => {
    const rows = inputRows({ mode: 'published', siteId: 's1', keyword: 'crm service provider', publishedUrl: 'https://example.com/crm', contentRequestId: '17d02455:ai_target:t_19', confirmMismatch: true, retriedAs: 'run-2' });
    const labels = rows.map((r) => r.label);
    expect(labels).not.toContain('contentRequestId');
    expect(labels).not.toContain('confirmMismatch');
    expect(labels).not.toContain('retriedAs');
    expect(labels).toContain('Confirmed the address');
    expect(labels).toContain('Keyword');
  });

  it('a monthly check-in without a Pages export is not "none export"', () => {
    expect(checkinExport('none')).toBe('');
    expect(checkinExport('')).toBe('');
    expect(checkinExport('chart')).toBe('chart export');
  });
});

describe('TR28-H M3: "Yesterday" in the list and "yesterday" on the row', () => {
  it('36 hours ago on the calendar day before reads "yesterday" (date-fns rounded it up to "2 days ago")', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-28T13:00:00Z'));
    expect(fmtAgo('2026-11-27T00:30:00Z')).toBe('yesterday');
    expect(fmtAgo('2026-11-28T11:10:00Z')).toBe('1 hour ago');
  });
});

describe('TR28-H L3: a stat is one text node once it has landed (screen readers and copied text read "56 56")', () => {
  it('CountUp without animation renders its number once', () => {
    const html = renderToString(<CountUp value={56} animate={false} />);
    expect(text(html).trim()).toBe('56');
    expect(html).not.toContain('sr-only');
  });
});

describe('TR28-H L8: the monthly audit is shown as started, never done, when the engine hands it to the crawler', () => {
  it('audit done = Started; other jobs keep their state', () => {
    expect(jobStateOf({ job: 'audit', status: 'done' }).label).toBe('Started');
    expect(jobStateOf({ job: 'backlinks', status: 'done' }).label).toBe('Done');
    expect(jobStateOf({ job: 'audit', status: 'skipped' }).label).toBe('Skipped');
  });
});

describe('TR28-H L12: the ranking history chart names its "Not in top 50" line', () => {
  const lines = [{ key: 'k', label: 'crm service provider', history: [{ checkedAt: '2026-11-20T08:00:00Z', position: 0 }, { checkedAt: '2026-11-27T08:00:00Z', position: 14 }] as never }];
  it('the legend names the bottom line when a point sits on it (the legend named only the keywords)', () => {
    expect(historyLegend(lines).map((s) => s.label)).toEqual(['crm service provider', 'Not in top 50 (bottom line)']);
    const html = renderToString(
      <ThemeProvider>
        <TooltipProvider>
          <PositionHistoryCard title="Position history" lines={lines} />
        </TooltipProvider>
      </ThemeProvider>,
    );
    expect(text(html)).toContain('Not in top 50 (bottom line)');
  });
  it('no bottom-line entry when every point is in the top 50', () => {
    expect(historyLegend([{ key: 'k', label: 'x', history: [{ checkedAt: '2026-11-27T08:00:00Z', position: 14 }] as never }]).map((s) => s.label)).toEqual(['x']);
  });
});

describe('TR28-H L26: "Company not available" has a way out', () => {
  it('the full-page screen with the home link, Go back and Try again', () => {
    const html = renderToString(
      <ThemeProvider>
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter>
            <CompanyUnavailable error={new Error('You are not a member of this company.')} onRetry={() => undefined} />
          </MemoryRouter>
        </QueryClientProvider>
      </ThemeProvider>,
    );
    const t = text(html);
    expect(t).toContain('Company not available');
    expect(t).toContain('Go to your companies');
    expect(t).toContain('Go back');
    expect(t).toContain('Try again');
    expect(html).toContain('href="/"');
  });
});

describe('TR28-H L15: a page version stored without files says so, and the table uses one date format', () => {
  it('production report ce1e3553 (a final version of 28 Oct 2026 with no files): the Downloads cell is not empty', () => {
    const r = { ...report('content', {}), title: 'Final version: "ms 365 erp"', summary: { keyword: 'ms 365 erp', hasPage: true }, receivedAt: '2026-10-28T11:05:21.000Z', files: [] } as unknown as Report;
    const t = text(
      renderToString(
        <ThemeProvider>
          <TooltipProvider>
            <MemoryRouter>
              <GeneratedTable reports={[r]} orgId="org-test" />
            </MemoryRouter>
          </TooltipProvider>
        </ThemeProvider>,
      ),
    );
    expect(t).toContain(NO_DOWNLOADS);
    expect(t).toContain('28 Oct 2026');
    expect(t).not.toMatch(/ ago\b/);
  });
});
