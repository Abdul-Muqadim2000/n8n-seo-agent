import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { AlertsData, Me, Org, Recommendation, Role } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { TooltipProvider } from '@/components/ui/overlay';
import { RecommendationItem } from '@/pages/site/_components/recommendations';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { qk } from '@/lib/queries';
import { ThemeProvider } from '@/lib/theme';
import { text } from './renderReport';

// Launch gaps 2026-12-16 (A2): a written page goes to the website's CMS as a draft from its "Publish the page" recommendation card.

const org = { id: 'org-1', name: 'Devaicon', slug: 'devaicon', role: 'owner' } as unknown as Org;
const site = { id: 'site-1', domain: 'devaicon.com', country: 'United Arab Emirates', verifiedAt: '2026-11-01T00:00:00Z' };
const me = { user: { id: 'u1', email: 'o@devaicon.com', name: 'Owner' }, orgs: [], platformAdmin: false } as unknown as Me;

function render(node: ReactNode, role: Role = 'owner', alerts?: AlertsData): string {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (alerts) qc.setQueryData(qk.siteData('site-1', 'alerts', ''), alerts);
  return text(
    renderToString(
      <ThemeProvider>
        <QueryClientProvider client={qc}>
          <TooltipProvider>
            <GuideProvider>
              <MemoryRouter>
                <OrgContext.Provider value={{ me, org, role, sites: [site] as never, can: makeCan(role) }}>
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

describe('"Publish the page" on the Recommendations page', () => {
  const rec: Recommendation = {
    id: 'content:publish:erp uae',
    category: 'content',
    priority: 'high',
    title: 'Publish the page for "erp uae"',
    detail: 'It is written but not live.',
    action: { label: 'I published it', mode: 'published', prefill: { keyword: 'erp uae' } },
    cmsSend: { reportId: 'rep-1', connectionId: '00000000-0000-4000-8000-000000000001', connectionLabel: 'WordPress', label: 'Send to WordPress as a draft', draftHeld: false },
  };
  it('a member sends it to the CMS as a draft, beside "I published it"', () => {
    const t = render(<RecommendationItem rec={rec} siteId="site-1" />, 'member');
    expect(t).toContain('Send to WordPress as a draft');
    expect(t).toContain('I published it');
  });
  it('a draft already in the CMS is updated; a viewer cannot send', () => {
    expect(render(<RecommendationItem rec={{ ...rec, cmsSend: { ...rec.cmsSend!, draftHeld: true } }} siteId="site-1" />, 'member')).toContain('Update the draft in WordPress');
    expect(render(<RecommendationItem rec={rec} siteId="site-1" />, 'viewer')).not.toContain('Send to WordPress');
  });
});
