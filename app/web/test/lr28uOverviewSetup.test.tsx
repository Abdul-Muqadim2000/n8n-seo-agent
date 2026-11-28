import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { Me, Org, OverviewData, Site } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { TooltipProvider } from '@/components/ui/overlay';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { ThemeProvider } from '@/lib/theme';
import OverviewPage, { SetupChecklist } from '@/pages/site/OverviewPage';
import { qk } from '@/lib/queries';
import { text } from './renderReport';

// LR28-U (client report 2026-11-28, issue 3: "Alaventra shows all features in a same scenario instead of showing the main features"). The
// Overview opened with "Complete the picture": five equal cards, three of them saying "Your autopilot checks it on its own" with a "See
// when it runs" button, before the client's own numbers (CR26 review L4, left open). A step the autopilot does asks nothing of the client:
// it is one line, its card one click away; the steps the client can do stay open.
const NOW = '2026-11-27T01:20:00.000Z';
const NEXT_WEEK = '2026-12-04T01:00:00.000Z';
const ORG = 'c1';
const site: Site = { id: 's1', orgId: ORG, domain: 'devaicon.example.com', verifiedAt: '2026-10-01T00:00:00.000Z', trackingStatus: 'active', timezone: 'Asia/Karachi', autopilotLevel: 2, cycleWeekday: 5 } as Site;
const org = { id: ORG, name: 'Devaicon', slug: 'devaicon', role: 'owner', kind: 'standard' } as Org;
const me = { user: { id: 'u1', email: 'owner@devaicon.example.com', name: 'Owner' }, orgs: [], platformAdmin: false } as unknown as Me;

function render(node: ReactNode, seed: (qc: QueryClient) => void = () => undefined) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, enabled: false } } });
  seed(qc);
  return (
    renderToString(
      <ThemeProvider>
        <QueryClientProvider client={qc}>
          <TooltipProvider>
            <GuideProvider>
              <MemoryRouter initialEntries={['/o/c1/sites/s1/overview']}>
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


const base = {
  site: { domain: 'devaicon.example.com', trackingStatus: 'active', verified: true },
  autopilot: { audit: true, aiVisibility: true, backlinks: true },
  search: { latest: { clicks: 3 } },
  health: { latest: null, series: [] },
  ai: { latest: null, series: [] },
  backlinks: { latest: null, series: [] },
  rankings: { ladders: 2 },
} as unknown as OverviewData;
// closed content stays in the DOM but inert (DESIGN.md): what a person sees is what is outside the inert panels
const visible = (html: string) => text(html.replace(/<div[^>]*inert[^>]*>[\s\S]*?<\/ol>/g, ''));

describe('LR28-U: the setup checklist keeps open only what the client can do', () => {
  it('only autopilot steps left (devaicon-shaped): one line, the three cards folded, no "See when it runs" in view', () => {
    const html = render(<SetupChecklist d={base} />);
    const v = visible(html);
    expect(v).toContain('2 of 5 done. Your autopilot does these on its own: Technical audit, AI visibility baseline and Backlink baseline. The results land here.');
    expect(v).toContain('Show these 3 steps');
    expect(v).not.toContain('See when it runs');
    // still one click away
    expect(text(html)).toContain('See when it runs');
  });
  it('a new client without a keyword: the keyword step stays open with its button; the autopilot steps are one line', () => {
    const v = visible(render(<SetupChecklist d={{ ...base, rankings: { ladders: 0 } } as unknown as OverviewData} />));
    expect(v).toContain('A keyword to rank for');
    expect(v).toContain('Plan a keyword ladder');
    expect(v).toContain('Your autopilot does these on its own');
    expect(v).not.toContain('See when it runs');
  });
  it('tracking not started: nothing runs on its own yet, every step stays open as before', () => {
    const v = visible(render(<SetupChecklist d={{ ...base, site: { ...base.site, trackingStatus: 'not_started' }, search: { latest: null } } as unknown as OverviewData} />));
    expect(v).not.toContain('Your autopilot does');
    expect(v).toContain('Start weekly tracking');
  });
});

describe('LR28-U: the empty Technical health card agrees with the autopilot', () => {
  const page = { ...base, search: { latest: null, series: [], seriesKind: 'weekly', annotations: [], lineage: [] }, rankings: { ladders: 2, keywords: 0, top3: 0, top10: 0, top50: 0, movers: [] }, content: { started: 0, published: 0, pendingPublish: 0, needsFix: 0, pagesPerWeek: 2, caseStudies: 0 }, alerts: { open: 0, checkinDue: false }, recommendations: [], reports: [] } as unknown as OverviewData;
  it('the autopilot audits on its own: the card says so instead of asking the client to run an audit', () => {
    const t = text(render(<OverviewPage />, (qc) => qc.setQueryData(qk.siteData('s1', 'overview', ''), page)));
    expect(t).toContain('Your autopilot runs the first audit on its own');
    expect(t).not.toContain('Run a technical audit to score the site');
  });
  it('audit switched off: the card still offers the audit', () => {
    const off = { ...page, autopilot: { ...page.autopilot, audit: false } } as OverviewData;
    expect(text(render(<OverviewPage />, (qc) => qc.setQueryData(qk.siteData('s1', 'overview', ''), off)))).toContain('Run a technical audit to score the site');
  });
});
