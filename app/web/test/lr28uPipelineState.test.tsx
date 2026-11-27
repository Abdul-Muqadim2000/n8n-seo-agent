import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { AutomationId, AutomationStatus, Me, Org, PipelineData, Site } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { TooltipProvider } from '@/components/ui/overlay';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { ThemeProvider } from '@/lib/theme';
import { PipelineHero } from '@/pages/site/_components/pipeline/home';
import { Monitoring } from '@/pages/site/_components/pipeline/always-on';
import { text } from './renderReport';

// LR28-U (client report 2026-11-28, issue 3: "like all the features are running in the pipeline"). devaicon's weekly run, Friday
// 27 Nov 06:20 in Karachi (01:20 UTC): the weekly site report has been running since 06:18, every other check runs next Friday, the AI
// pulse is switched off. The Pipeline must say what runs now, what comes next and what is off, each once and true. Before this fix the hero
// read "Next automatic run: Weekly site report, Fri, Nov 27, 06:18 · 8 runs this week" (the running check, at its past start time, as the
// next run) and the check's card said "On" while it ran.

const NOW = '2026-11-27T01:20:00.000Z';
const NEXT_WEEK = '2026-12-04T01:00:00.000Z';
const ORG = 'c1';
const site: Site = { id: 's1', orgId: ORG, domain: 'devaicon.example.com', verifiedAt: '2026-10-01T00:00:00.000Z', trackingStatus: 'active', timezone: 'Asia/Karachi', autopilotLevel: 2, cycleWeekday: 5 } as Site;
const org = { id: ORG, name: 'Devaicon', slug: 'devaicon', role: 'owner', kind: 'standard' } as Org;
const me = { user: { id: 'u1', email: 'owner@devaicon.example.com', name: 'Owner' }, orgs: [], platformAdmin: false } as unknown as Me;

const TITLES: Record<AutomationId, string> = { ai_visibility: 'AI visibility check', ai_pulse: 'AI pulse', ai_growth: 'AI growth', backlinks: 'Backlink monitor', link_builder: 'Link builder', rank_tracker: 'Rank tracker', site_tracker: 'Weekly site report', content_cadence: 'Pages for your keywords', audit: 'Technical audit' };
const ids = Object.keys(TITLES) as AutomationId[];
const auto = (id: AutomationId): AutomationStatus => ({ id, state: id === 'ai_pulse' ? 'off' : 'on', reason: id === 'ai_pulse' ? 'The daily pulse is switched off in the monitor settings' : null, nextRunAt: id === 'ai_pulse' ? null : NEXT_WEEK, lastRunAt: '2026-11-20T01:10:00.000Z', lastResult: null, lastReportId: null, monthlyCredits: 40, detail: null });
const weekly = ids.filter((id) => id !== 'ai_pulse' && id !== 'audit');
const cycleDay = {
  timezone: 'Asia/Karachi',
  tracking: { status: 'active', verified: true, reportsToThisApp: true, engineEmails: false },
  automations: ids.map(auto),
  running: [{ automation: 'site_tracker', startedAt: '2026-11-27T01:18:05.041Z' }],
  activeRuns: [],
  calendar: weekly.map((a) => ({ at: NEXT_WEEK, automation: a })),
  // the server lists the running check at the time it started (pipeline.ts thisWeekItems), then next week's cycle
  thisWeek: [
    { at: '2026-11-27T01:18:05.041Z', automation: 'site_tracker', title: TITLES.site_tracker, detail: '', running: true },
    ...[...weekly].sort().map((a) => ({ at: NEXT_WEEK, automation: a, title: TITLES[a], detail: '', running: false })),
  ],
  summary: { publishedThisMonth: 3, top10: 1, clicks28d: 3, creditsUsedThisMonth: 0 },
} as unknown as PipelineData;

function render(node: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, enabled: false } } });
  return text(
    renderToString(
      <ThemeProvider>
        <QueryClientProvider client={qc}>
          <TooltipProvider>
            <GuideProvider>
              <MemoryRouter initialEntries={['/o/c1/sites/s1/pipeline']}>
                <OrgContext.Provider value={{ me, org, role: 'owner', sites: [site], can: makeCan('owner') }}>
                  <SiteContext.Provider value={{ site } as never}>{node}</SiteContext.Provider>
                </OrgContext.Provider>
              </MemoryRouter>
            </GuideProvider>
          </TooltipProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    ),
  );
}

describe('LR28-U: the Pipeline says what runs now and what comes next, each once and true', () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW));
  });
  afterAll(() => vi.useRealTimers());

  it('the hero never calls a running check the next run, and counts only the runs still to come', () => {
    const t = render(<PipelineHero data={cycleDay} needs={[]} cards={[]} />);
    expect(t).not.toMatch(/Next automatic run: Weekly site report/);
    expect(t).not.toMatch(/Next up: Weekly site report/);
    expect(t).toContain('Running now: Weekly site report');
    expect(t).toMatch(/Next automatic run: [A-Z][^,]+, Fri, (Dec 4|4 Dec), 06:00/);
    expect(t).not.toMatch(/8 runs this week/);
    expect(t).toContain('7 runs still to come this week');
  });

  it('with nothing running the hero is as before: the next run, all on track', () => {
    const quiet = { ...cycleDay, running: [], thisWeek: cycleDay.thisWeek.filter((w) => !w.running) } as PipelineData;
    const t = render(<PipelineHero data={quiet} needs={[]} cards={[]} />);
    expect(t).not.toContain('Running now');
    expect(t).toMatch(/All on track\. Next up: /);
  });

  it('the running check\'s card says Running now; the others say On, the switched-off pulse says Off', () => {
    const t = render(<Monitoring data={cycleDay} />);
    const card = (title: string) => t.slice(t.indexOf(title), t.indexOf(title) + title.length + 40);
    expect(card('Weekly site report')).toContain('Running now');
    expect(card('Rank tracker')).toContain('On');
    expect(card('Rank tracker')).not.toContain('Running now');
    expect(card('AI pulse')).toContain('Off');
    expect((t.match(/Running now/g) ?? []).length).toBe(1);
  });
});
