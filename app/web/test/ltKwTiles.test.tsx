import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { Me, Org, OverviewData, QueryPoint, Site } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { TooltipProvider } from '@/components/ui/overlay';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { ThemeProvider } from '@/lib/theme';
import OverviewPage from '@/pages/site/OverviewPage';
import { QueryExplorer } from '@/pages/site/_components/QueryExplorer';
import { COPY } from '@/lib/copy';
import { qk } from '@/lib/queries';
import { text } from './renderReport';

// Launch test 2026-12-01: UX-1 (the Overview's search tiles said "+1752.8%" and "-14.3" where Search and traffic says "Up 1752.8%" and
// "Moved down 14.3 places") and TR-A2 (the query table's "Tracked" read 11 beside the Overview's 9 tracked keywords).
const ORG = 'c1';
const site: Site = { id: 's1', orgId: ORG, domain: 'aiservices.example', verifiedAt: '2026-10-01T00:00:00.000Z', trackingStatus: 'active', timezone: 'Asia/Karachi', autopilotLevel: 2, cycleWeekday: 5 } as Site;
const org = { id: ORG, name: 'AI services', slug: 'ai', role: 'owner', kind: 'standard' } as Org;
const me = { user: { id: 'u1', email: 'owner@aiservices.example', name: 'Owner' }, orgs: [], platformAdmin: false } as unknown as Me;

function render(node: ReactNode, seed: (qc: QueryClient) => void = () => undefined) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, enabled: false } } });
  seed(qc);
  return renderToString(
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
  );
}

const latest = { periodStart: '2026-10-28', periodEnd: '2026-11-24', clicks: 12, prevClicks: 12, impressions: 4632, prevImpressions: 250, ctr: 0.003, prevCtr: 0, position: 30.5, prevPosition: 16.2, sessions: 40, prevSessions: 40, ga4Connected: true, organicShare: 0.2, keyEvents: 0, queries: 113, striking: 0 };
const page = {
  site: { domain: 'aiservices.example', trackingStatus: 'active', verified: true },
  autopilot: { audit: true, aiVisibility: true, backlinks: true },
  search: { latest, series: [], seriesKind: 'weekly', annotations: [], lineage: [] },
  health: { latest: null, series: [] },
  ai: { latest: null, series: [] },
  backlinks: { latest: null, series: [] },
  rankings: { ladders: 3, keywords: 9, top3: 0, top10: 0, top50: 0, movers: [] },
  content: { started: 0, published: 0, pendingPublish: 0, needsFix: 0, pagesPerWeek: 2, caseStudies: 0 },
  alerts: { open: 0, checkinDue: false },
  recommendations: [],
  reports: [],
} as unknown as OverviewData;

describe('LT UX-1: the Overview\'s search tiles say the change in words, as Search and traffic does', () => {
  const t = text(render(<OverviewPage />, (qc) => qc.setQueryData(qk.siteData('s1', 'overview', ''), page)));
  it('impressions "Up 1752.8%", position "Moved down 14.3 places", same values and digits', () => {
    expect(t).toContain('Up 1752.8%');
    expect(t).toContain('Moved down 14.3 places');
    expect(t).not.toContain('+1752.8%');
    expect(t).not.toMatch(/-14\.3(?! places)/);
  });
});

describe('LT-A2: the query table says how many of the tracked keywords Search Console showed', () => {
  const Q = (query: string, impressions: number, tracked: boolean): QueryPoint => ({ query, periodEnd: '2026-11-24', clicks: 0, impressions, ctr: 0, position: 20, prevClicks: 0, prevImpressions: 0, prevPosition: 0, page: '', tracked, serpPosition: -1 });
  const rows = [Q('ai development companies', 1, true), Q('ai development company', 57, false), Q('ai in industrial automation', 29, true), Q('agentic ai development in uae', 0, true)];
  it('"3 of your 9 tracked keywords", the Overview\'s 9', () => {
    const t = text(render(<QueryExplorer queries={rows} periods={['2026-11-24']} trackedTotal={9} />));
    expect(t).toContain('Tracked: 3 of your 9 tracked keywords showed up in Search Console in these 28 days.');
  });
  it('the report count sentence is the shared one', () => {
    expect(COPY.reports.strikingCount(13)).toBe('13 keywords are close to page 1 of Google');
  });
});
