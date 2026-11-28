import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { deriveSiteTasks, pageUpdateOf, type Me, type Org } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { TooltipProvider } from '@/components/ui/overlay';
import { RungTip, UpdateBanner, UpdateNote } from '@/components/site/PageUpdate';
import { MetaPanel } from '@/components/reports/article';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { ThemeProvider } from '@/lib/theme';
import { renderReport, report, text } from './renderReport';

// CR26 (client report 2026-11-26, devaicon.com issue I1, PLAN O3): production content log 73 was an update of
// /services/ai-app-development-companies, published by the client as a new CMS page at .../ai-app-development-companies-2. The card in the
// client's screenshot (image1) showed only the -2 address and "Not verified: marked published on your word, sent at another address than the
// page it updates"; the report showed "URL slug ai-app-development" beside "Suggested URL .../ai-app-development-companies". Every screen now
// says "New version of <path>" and "Replace that page's text; keep its address".
//
// Why image1 lacked CR23's "Meant to improve" line: the client published on 23 Nov 08:42 UTC and the screenshot shows that day's checks; the
// web with that line (PR #75) went live on 24 Nov, and production's merge step only listed the -2 pair after the CR23 deploy (so the
// "Two pages for one search" note was absent too). Today's code renders both for the same rows (first test below).

const D = 'https://devaicon.com';
const COMPANIES = `${D}/services/ai-app-development-companies`;
const COPY = `${COMPANIES}-2`;
const org = { id: 'org-1', name: 'Devaicon', slug: 'devaicon', role: 'owner' } as unknown as Org;
const site = { id: 'site-1', domain: 'devaicon.com', verifiedAt: '2026-11-01T00:00:00Z' };
const me = { user: { id: 'u1', email: 'o@devaicon.com', name: 'Owner' }, orgs: [], platformAdmin: false } as unknown as Me;
const AI_TELLS = /[—–‘’“”…]/;

const wrap = (node: ReactNode, pairs: { from: string; to: string; at: string; why: 'copy'; keyword: string; improved?: boolean }[] = []) => {
  const qc = new QueryClient();
  qc.setQueryData(['site', site.id, 'tasks'], deriveSiteTasks({ domain: 'devaicon.com', indexnow: null, access: null, reclaim: null, merges: { pairs } }, []));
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

const row73 = { improvesUrl: COMPANIES, existingPageUrl: COMPANIES, publishedUrl: COPY, moved: null };

describe('the Content card of a new version (content log 73)', () => {
  it('names the page it replaces and where it went live; the step only when no merge step lists the address', () => {
    const t = wrap(<UpdateNote item={row73} live />);
    expect(t).toContain('New version of /services/ai-app-development-companies');
    expect(t).toContain('It went live at /services/ai-app-development-companies-2, a copy of /services/ai-app-development-companies');
    expect(t).toContain('then redirect /services/ai-app-development-companies-2 to /services/ai-app-development-companies');
    expect(t).not.toMatch(AI_TELLS);
    // the open merge step lists -2: its note (beside it on the card) says the step, with its check
    const listed = wrap(<UpdateNote item={row73} live />, [{ from: COPY, to: COMPANIES, at: '2026-11-23T08:42:54Z', why: 'copy', keyword: 'ai app development companies', improved: true }]);
    expect(listed).toContain('New version of /services/ai-app-development-companies');
    expect(listed).not.toContain('then redirect');
  });

  it('written, not live: the step', () => {
    const t = wrap(<UpdateNote item={{ ...row73, publishedUrl: '' }} live={false} />);
    expect(t).toContain("New version of /services/ai-app-development-companies");
    expect(t).toContain("Replace that page's text; keep its address.");
  });

  it('a rung number carries its plain explanation', () => {
    expect(renderToString(<ThemeProvider><TooltipProvider><RungTip /></TooltipProvider></ThemeProvider>)).toContain('What a rung is');
  });
});

describe('the report of a new version (execution 16374)', () => {
  const payload = {
    keyword: 'ai app development',
    domain: 'devaicon.com',
    html: `<article><h1>AI App Development in the UAE</h1>${'<p>Text.</p>'.repeat(10)}</article>`,
    existing_page: { url: COMPANIES, match: 'ladder', source: 'ladder target' },
    meta: { title: 'AI App Development UAE: Arabic & PDPL-Ready | Devaicon', h1: 'AI App Development in the UAE', slug: 'ai-app-development', suggested_url: COMPANIES },
  };

  it('the callout above the article says it is a new version and what to do (the article preview itself needs a browser)', () => {
    const u = pageUpdateOf(payload)!;
    const t = wrap(<UpdateBanner update={u} />);
    expect(t).toContain('New version of /services/ai-app-development-companies');
    expect(t).toContain("Replace that page's text; keep its address. Do not create a new page for it");
    expect(t).not.toMatch(AI_TELLS);
    const c2 = wrap(<UpdateBanner update={pageUpdateOf({ ...payload, update: { url: COMPANIES, previous_title: 'AI App Development Companies in the UAE', owner_search: 'ai app development companies' } })!} />);
    expect(c2).toContain('Its title until now: "AI App Development Companies in the UAE"');
    // CR26 fix round (review L9): reworded ("The search it is your page for, which ..." read badly)
    expect(c2).toContain('Your page for the search "ai app development companies": the new title and main heading keep it.');
  });

  it('a report without a written page keeps its old reading (no banner)', () => {
    const t = text(renderReport(report('content', { ...payload, html: '', verdict: 'GO', score: 60 }, { siteDomain: 'devaicon.com' })));
    expect(t).not.toContain('Do not create a new page for it');
  });

  it('the meta panel shows the address to keep, not the keyword slug beside another suggested address', () => {
    const t = wrap(<MetaPanel meta={payload.meta} update={pageUpdateOf(payload)} />);
    expect(t).toContain('Keep /services/ai-app-development-companies');
    expect(t).not.toContain('URL slug');
    // a new page keeps its slug row
    expect(wrap(<MetaPanel meta={payload.meta} />)).toContain('URL slug');
  });
});
