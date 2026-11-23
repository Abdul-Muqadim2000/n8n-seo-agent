import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { deriveSiteTasks, searchDuplicatesOf, type Me, type Org } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { TooltipProvider } from '@/components/ui/overlay';
import { TwoPagesNote } from '@/components/site/TwoPages';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { ThemeProvider } from '@/lib/theme';
import { text } from './renderReport';

// CR23 (client report 2026-11-23, techand.ai): the ladder climb panel and the Content page say "two pages for one search" beside the page,
// with the step's guide and its check, from the same open step the Pipeline lists.

const H = 'https://www.techand.ai';
const org = { id: 'org-1', name: 'Tech&', slug: 'techand', role: 'owner' } as unknown as Org;
const site = { id: 'site-1', domain: 'techand.ai', verifiedAt: '2026-11-01T00:00:00Z' };
const me = { user: { id: 'u1', email: 'o@techand.ai', name: 'Owner' }, orgs: [], platformAdmin: false } as unknown as Me;
const pairs = searchDuplicatesOf({
  logs: [
    { keyword: 'crm service provider in uae', status: 'published', published_url: `${H}/insights/dynamics-365-crm-uae`, published_at: '2026-11-12T13:25:57Z', existing_page_url: '' },
    { keyword: 'crm service provider', status: 'published', published_url: `${H}/crm-service-provider-uae`, published_at: '2026-11-18T10:29:59Z', existing_page_url: '', planned_slug: 'dynamics-365-crm-uae' },
  ],
  ladders: [{ keyword: 'crm service provider', status: 'published', target_url: `${H}/crm-service-provider-uae`, page_exists: true, target_why: 'your page /dynamics-365-crm-uae already answers this search, so it is improved, not its copy -2', updatedAt: '2026-11-18T10:30:05Z' }],
  pages: [
    { url: `${H}/dynamics-365-crm-uae`, title: 'Dynamics 365 CRM in Dubai & UAE: Sales and Service | Tech&', http_status: 200, impressions: 707 },
    { url: `${H}/crm-service-provider-uae`, title: 'CRM Service Provider in the UAE: How to Choose | Tech', http_status: 200, impressions: 0 },
    { url: `${H}/insights/dynamics-365-crm-uae`, title: 'CRM Service Provider in UAE: How to Choose | Tech', http_status: 0, impressions: 484 },
  ],
  market: 'AE',
});
const tasks = deriveSiteTasks({ domain: 'techand.ai', indexnow: null, access: null, reclaim: null, merges: { pairs } }, []);

const wrap = (node: ReactNode) => {
  const qc = new QueryClient();
  qc.setQueryData(['site', site.id, 'tasks'], tasks);
  return text(
    renderToString(
      <ThemeProvider>
        <QueryClientProvider client={qc}>
          <TooltipProvider>
            <GuideProvider>
              <MemoryRouter>
                <OrgContext.Provider value={{ me, org, role: 'owner', sites: [], can: makeCan('owner') }}>
                  <SiteContext.Provider value={{ site } as never}>{node}</SiteContext.Provider>
                </OrgContext.Provider>
              </MemoryRouter>
            </GuideProvider>
          </TooltipProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    ),
  );
};

describe('two pages for one search, beside the page', () => {
  it('the ladder main page: which page also answers its search, the step and its check', () => {
    const t = wrap(<TwoPagesNote url={`${H}/crm-service-provider-uae`} />);
    expect(t).toContain('Two pages for one search');
    expect(t).toContain('/insights/dynamics-365-crm-uae also answers "crm service provider". Redirect this page to /insights/dynamics-365-crm-uae with a permanent (301) redirect');
    expect(t).toContain("I've done it, check now");
    expect(t).toContain('Open the step');
    expect(t).not.toMatch(/[—–‘’“”…]/);
  });
  it('the guide kept says the other page is redirected into it; a page no step lists shows nothing', () => {
    expect(wrap(<TwoPagesNote url={`${H}/insights/dynamics-365-crm-uae`} compact />)).toContain('/crm-service-provider-uae also answers "crm service provider". Redirect it here');
    expect(wrap(<TwoPagesNote url={`${H}/insights/crm-for-customers`} />)).toBe('');
  });
});
