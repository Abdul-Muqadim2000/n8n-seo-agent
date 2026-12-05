import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { buildIndexingData, indexPagesLink, indexPageVerdicts, type IndexPageRow, type IndexRunRow } from '@seo/shared';
import rowsJson from '../../shared/src/__fixtures__/cr1201-ix-pages.json';
import { GuideProvider } from '@/components/guide';
import { TooltipProvider } from '@/components/ui/overlay';
import { ThemeProvider } from '@/lib/theme';
import { paths } from '@/lib/paths';
import { Indexing, RecommendedPages } from '@/pages/site/IndexingPage';
import { RecommendationButton } from '@/pages/site/_components/recommendations';
import { text } from './renderReport';

// CR1201-IX (client report 2026-12-01, devaicon.com issue 1): "when we click on the see pages option then it shows that pages are redirects
// instead of telling the actual reasons". Client D's 67 production rows of 2026-12-01, anonymised (shared/src/__fixtures__).

vi.mock('@/pages/site/_components/kit', async (orig) => ({
  ...(await orig<typeof import('@/pages/site/_components/kit')>()),
  useSitePage: () => ({ org: { id: 'org-1' }, site: { id: 'site-1', domain: 'client-d.example' }, can: () => true, role: 'owner', tool: () => '/tool', page: (p: string) => paths.site('org-1', 'site-1', p) }),
}));

const wrap = (node: ReactNode) =>
  renderToString(
    <ThemeProvider>
      <QueryClientProvider client={new QueryClient()}>
        <TooltipProvider>
          <GuideProvider>
            <MemoryRouter>{node}</MemoryRouter>
          </GuideProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );

const D = 'https://client-d.example';
const rows = rowsJson as Partial<IndexPageRow>[];
const NOW = Date.parse('2026-12-01T18:00:00.000Z');
const run: Partial<IndexRunRow> = { run_at: '2026-12-01T10:16:00.000Z', known: 67, indexed: 30, inspected: 20 };
const data = buildIndexingData({ rows, runs: [run], events: [], impacts: [], settings: { on: true, dailyCap: 300 }, now: NOW });
const props = { orgId: 'org-1', siteId: 'site-1', domain: 'client-d.example', member: true };
const CARD = ['/services/ai-automation-services-pakistan', '/services/industries-hospitality'];

describe('"Why Google left pages out": the pages of each reason, and the redirects apart', () => {
  it('old addresses that redirect and pages left out on purpose are one calm "Nothing to do" line, never a reason among the problems', () => {
    const t = text(wrap(<Indexing d={data} {...props} />));
    expect(t).toContain('Nothing to do: 14 old addresses that now redirect, 2 pages left out on purpose.');
    expect(t).not.toContain('Old addresses that now redirect');
    // each reason names its pages, with Google's reason for each
    expect(t).toContain('/services/industries-hospitality · Google has not found it yet');
    expect(t).toContain('/insights/value-driven-innovation-automation · Google read it and left it out');
  });
  it('the new pages Google has not got to yet are listed in their group (the client acts on them), not hidden behind a button', () => {
    // the New pages tab (client D's 7 new pages Google has not got to yet): the group lists its first pages
    const fresh = buildIndexingData({ rows: rows.filter((r) => r.lane === 'new' && r.state !== 'indexed'), runs: [run], events: [], impacts: [], settings: { on: true, dailyCap: 300 }, now: NOW });
    const t = text(wrap(<Indexing d={fresh} {...props} />));
    expect(t).toContain('New, Google has not got to it yet');
    // once in the reasons panel's first pages, once in its group
    expect((t.match(/\/services\/industries-education/g) ?? []).length).toBe(2);
    // and a page past the reasons panel's first five is still named, in its group
    expect(t).toContain('/services/open-edx-development');
    expect(t).toContain('Show all 7 pages');
  });
});

describe('"See the pages" opens the Indexing page at the card\'s pages', () => {
  it('the card\'s button links to the Indexing page with its pages and the panel anchor', () => {
    const html = wrap(<RecommendationButton action={{ label: 'See the pages', page: indexPagesLink(CARD.map((p) => `${D}${p}`)) }} />);
    expect(html).toContain('href="/o/org-1/sites/site-1/indexing?pages=%2Fservices%2Fai-automation-services-pakistan,%2Fservices%2Findustries-hospitality#your-pages"');
  });
  it('with ?pages= the page opens on "The pages from your recommendation" (anchor your-pages), above the figures', () => {
    const html = wrap(<Indexing d={data} {...props} focus={CARD} />);
    expect(html).toContain('id="your-pages"');
    const t = text(html);
    expect(t).toContain('The pages from your recommendation');
    expect(t.indexOf('The pages from your recommendation')).toBeLessThan(t.indexOf('Why Google left pages out'));
    // without the parameter there is no such panel
    expect(text(wrap(<Indexing d={data} {...props} />))).not.toContain('The pages from your recommendation');
  });
  it('each page: its state, Google\'s reason, what Google last did and the one next step; a page in Google or redirected says so', () => {
    const items = indexPageVerdicts(rows, ['/services/ai-app-development-companies', '/services/ai-app-development-companies-2', ...CARD].map((p) => `${D}${p}`), { complete: true, now: NOW });
    const html = wrap(<RecommendedPages items={items} count={items.length} orgId="org-1" siteId="site-1" domain="client-d.example" member freeze={false} />);
    const t = text(html);
    expect(t).toContain('2 of these 4 pages are not in Google today.');
    expect(t).toContain('In Google since 28 Nov. Nothing to do.');
    expect(t).toContain('Redirects to /services/ai-app-development-companies');
    expect(t).toContain('This old address now redirects to /services/ai-app-development-companies. Nothing to do');
    expect(t).toContain('Google has not found it yet');
    expect(t).toContain('Google has not read it yet');
    expect(t).toContain('Google has not visited this page yet. It is linked from your home page and is in your sitemap. Ask Google to read it in Search Console, then press I asked Google on this page.');
    expect(t).toContain('I asked Google');
    expect(t).toContain('Not in Google');
  });
  it('while reading, and when the read fails, the panel says so', () => {
    expect(text(wrap(<RecommendedPages items={null} count={2} orgId="o" siteId="s" domain="d" member freeze={false} />))).toContain('Reading 2 pages');
    expect(text(wrap(<RecommendedPages items={null} failed count={2} orgId="o" siteId="s" domain="d" member freeze={false} />))).toContain('We could not read these pages just now.');
  });
});
