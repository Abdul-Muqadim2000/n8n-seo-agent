import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { LinkBuildingData, Me, Org, Role, Site } from '@seo/shared';
import { TooltipProvider } from '@/components/ui/overlay';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { ThemeProvider } from '@/lib/theme';
import { DoItYourself } from '@/pages/site/_components/links/funnel';
import { text } from './renderReport';

// FX-A (independent review 2026-12-10, R-5): each "do it yourself" step has Done and Not for us, and the panel promises no weekly check
// that nothing does. Synthetic data.

const site = { id: 's1', orgId: 'o1', domain: 'queue.example', verifiedAt: '2026-10-01T00:00:00.000Z', trackingStatus: 'active' } as Site;
const org = { id: 'o1', name: 'Queue Co', role: 'owner', kind: 'standard' } as Org;
const me = { user: { id: 'u1', email: 'owner@queue.example', name: 'Owner' }, orgs: [], platformAdmin: false } as unknown as Me;
const d = { todo: [{ prospectDomain: 'list.example', type: 'gap', reasonCode: 'gap_listing', url: 'https://list.example/top-crm', title: 'Top CRM partners', why: '', steps: ['Open the page below.', 'Send it, then press Done here. Your link counts once our backlink check finds it.'], targetUrl: 'https://queue.example/' }] } as unknown as LinkBuildingData;

function render(role: Role) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  return text(renderToString(
    <ThemeProvider>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <MemoryRouter>
            <OrgContext.Provider value={{ me, org, role, sites: [site], can: makeCan(role) }}>
              <SiteContext.Provider value={{ site } as never}>
                <DoItYourself d={d} />
              </SiteContext.Provider>
            </OrgContext.Provider>
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  ));
}

describe('Do it yourself (R-5)', () => {
  it('a member can mark each step Done or Not for us', () => {
    const t = render('owner');
    expect(t).toMatch(/Done/);
    expect(t).toMatch(/Not for us/);
    expect(t).not.toMatch(/check every week/i);
  });
  it('a viewer sees the steps without the buttons', () => {
    const t = render('viewer');
    expect(t).toMatch(/Top CRM partners/);
    expect(t).not.toMatch(/Not for us/);
  });
});
