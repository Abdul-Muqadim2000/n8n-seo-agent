import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { ContentItem, Me, Org, Site } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { TooltipProvider } from '@/components/ui/overlay';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { qk } from '@/lib/queries';
import { ThemeProvider } from '@/lib/theme';
import { publishPrefill } from '@/pages/site/_components/content-status';
import { PublishedForm, publishChoiceBlocked } from '@/pages/tools/_components/forms/site';
import { text } from './renderReport';

// CR26 final round (REVIEW_VERIFY N2): "Re-check page" of a page moved with a 301 (devaicon.com's four moves of 2026-11-10 to /services/), or
// of the address the page is already recorded published at, runs from the web form with no two-choice block: the form asks the server's rule
// (publishAddressWarningFor) with what it knows. Before: "Choose one of the two buttons above" blocked "Check the page".

const ORG = 'c1';
const D = 'https://devaicon.com';
const OLD = `${D}/ai-consulting`;
const NEW = `${D}/services/ai-consulting`;
const site: Site = { id: 's1', orgId: ORG, domain: 'devaicon.com', verifiedAt: '2026-10-01T00:00:00.000Z', trackingStatus: 'active', timezone: 'Asia/Karachi', autopilotLevel: 2 } as Site;
const org: Org = { id: ORG, name: 'Devaicon', slug: 'devaicon', industry: '', size: '', website: '', monthlyBudgetUsd: 0, disabled: false, onboardingStep: 'done', onboardedAt: '2026-10-01T00:00:00.000Z', createdAt: '2026-10-01T00:00:00.000Z', role: 'owner', kind: 'standard' } as Org;
const me = { user: { id: 'u1', email: 'owner@devaicon.com', name: 'Owner', mfaEnabled: false }, orgs: [{ id: ORG, name: 'Devaicon', slug: 'devaicon', role: 'owner', onboardingStep: 'done', onboardedAt: null, kind: 'standard' }], platformAdmin: false } as unknown as Me;

function render(node: ReactNode, seed: (qc: QueryClient) => void) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, enabled: false } } });
  seed(qc);
  return renderToString(
    <ThemeProvider>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <GuideProvider>
            <MemoryRouter initialEntries={['/o/c1/tools/published']}>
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
const item = (o: Partial<ContentItem>): ContentItem =>
  ({ keyword: 'ai consulting', source: 'app', pageType: 'Service Page', rung: 0, ladderId: '', requestId: 'req-22', startedAt: '2026-11-09T08:00:00.000Z', status: 'published', publishedUrl: NEW, publishedAt: '2026-11-10T10:00:00.000Z', week: '', existingPageUrl: OLD, improvesUrl: OLD, moved: { from: OLD, at: '2026-11-12T05:15:00.000Z' }, ...o }) as ContentItem;
const formFor = (it: ContentItem, prefill: Record<string, unknown>) =>
  render(<PublishedForm initialSiteId="s1" prefill={{ siteId: 's1', ...prefill }} />, (qc) => qc.setQueryData(qk.siteData('s1', 'content', ''), { items: [it], caseStudies: [], cms: [] }));
const submitOf = (html: string) => html.match(/<button[^>]*type="submit"[^>]*>/)?.[0] ?? '';

describe('N2: Re-check of a moved page, or of the address it is recorded at, is never blocked by the two choices', () => {
  it('the Content page\'s "Re-check page" of a page that went live at /services/ai-consulting (moved with a 301): no block, "Check the page" enabled', () => {
    const it0 = item({});
    const html = formFor(it0, publishPrefill(it0));
    const t = text(html);
    expect(t).not.toContain(publishChoiceBlocked);
    expect(t).not.toContain('This page is a new version of /ai-consulting');
    expect(submitOf(html)).not.toMatch(/\sdisabled(="")?[\s>]/);
  });

  it('the address the page is recorded published at, with no move known: no block either (the server runs it the same way)', () => {
    const it0 = item({ moved: null });
    const html = formFor(it0, publishPrefill(it0));
    expect(text(html)).not.toContain(publishChoiceBlocked);
    expect(submitOf(html)).not.toMatch(/\sdisabled(="")?[\s>]/);
  });

  it('control: a written version reported at another address still gets the two choices', () => {
    const it0 = item({ status: 'written', publishedUrl: '', publishedAt: '', moved: null });
    const html = formFor(it0, { keyword: it0.keyword, contentRequestId: it0.requestId, publishedUrl: `${D}/services/ai-consulting-uae` });
    expect(text(html)).toContain(publishChoiceBlocked);
    expect(submitOf(html)).toMatch(/\sdisabled(="")?[\s>]/);
  });
});
