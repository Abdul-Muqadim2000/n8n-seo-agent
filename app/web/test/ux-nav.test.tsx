import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { Me, Org, Site } from '@seo/shared';
import type { UxFlags } from '@/lib/flags';

// UX-5 (UX review 2026-11-28): the per-person Advanced switch behind the `advancedNav` flag. Flag off = the sidebar of today, item for
// item; flag on with the switch off = Indexing, Crawlers, Runs and Reports move into a folded "Advanced" group, same links, one click away.

const flagState = vi.hoisted(() => ({ value: { simplify: true, advancedNav: false, advancedDefault: 'new-off', advancedSince: '2026-11-29' } as UxFlags }));
vi.mock('@/lib/flags', async (orig) => {
  const real = await orig<typeof import('@/lib/flags')>();
  return { ...real, uxFlags: () => flagState.value, simplifyOn: () => flagState.value.simplify };
});

import { GuideProvider } from '@/components/guide';
import { OrgLayout } from '@/components/layout/OrgLayout';
import { TooltipProvider } from '@/components/ui/overlay';
import { qk } from '@/lib/queries';
import { ThemeProvider } from '@/lib/theme';
import { ADVANCED_COMPANY_PAGES, ADVANCED_SITE_PAGES, resolveAdvanced } from '@/lib/nav-advanced';
import { MenuSection } from '@/pages/settings/AccountPage';
import { text } from './renderReport';

const ORG = 'c1';
const site: Site = { id: 's1', orgId: ORG, domain: 'devaicon.example.com', verifiedAt: '2026-10-01T00:00:00.000Z', trackingStatus: 'active', timezone: 'Asia/Karachi', autopilotLevel: 2 } as Site;
const org: Org = { id: ORG, name: 'Devaicon', slug: 'devaicon', industry: '', size: '', website: '', monthlyBudgetUsd: 0, disabled: false, onboardingStep: 'done', onboardedAt: '2026-10-01T00:00:00.000Z', createdAt: '2026-10-01T00:00:00.000Z', role: 'owner', kind: 'standard' } as Org;
const me = { user: { id: 'u1', email: 'owner@devaicon.example.com', name: 'Owner', mfaEnabled: false, createdAt: '2026-10-01T00:00:00.000Z' }, orgs: [{ id: ORG, name: 'Devaicon', slug: 'devaicon', role: 'owner', onboardingStep: 'done', onboardedAt: null, kind: 'standard' }], platformAdmin: false } as unknown as Me;

function wrap(node: ReactNode, url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, enabled: false } } });
  qc.setQueryData(qk.me, me);
  qc.setQueryData(qk.org(ORG), org);
  qc.setQueryData(qk.sites(ORG), [site]);
  return renderToString(
    <ThemeProvider>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <GuideProvider>
            <MemoryRouter initialEntries={[url]}>{node}</MemoryRouter>
          </GuideProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

const sidebarAt = (path: string) =>
  wrap(
    <Routes>
      <Route path="/o/:orgId" element={<OrgLayout />}>
        <Route path="*" element={<p>the page</p>} />
      </Route>
    </Routes>,
    `/o/${ORG}/${path}`,
  );

/** The links of the main nav, in order. */
const navHrefs = (html: string) => {
  const nav = html.slice(html.indexOf('aria-label="Main"'));
  return [...nav.slice(0, nav.indexOf('</nav>')).matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
};
/** The <li> of one nav group in the rendered HTML (up to the next group or the end of its list). */
const groupHtml = (html: string, id: string) => {
  const i = html.indexOf(`data-nav-group="${id}"`);
  const rest = html.slice(i);
  const end = rest.search(/<\/ul><\/div><\/div><\/li>/);
  return rest.slice(0, end < 0 ? undefined : end);
};

const S = (p: string) => `/o/${ORG}/sites/s1/${p}`;
// the sidebar of today (flag off) for a website without KI, in order
const TODAY = [
  ...['overview', 'pipeline', 'recommendations', 'content', 'search', 'rankings', 'technical', 'indexing', 'crawlers', 'alerts', 'ai', 'backlinks', 'links', 'settings'].map(S),
  `/o/${ORG}/tools`,
  `/o/${ORG}/runs`,
  `/o/${ORG}/reports`,
  `/o/${ORG}/settings/company`,
  `/o/${ORG}/tools/keyword?site=s1`,
];

const setFlags = (f: Partial<UxFlags>) => {
  flagState.value = { simplify: true, advancedNav: false, advancedDefault: 'new-off', advancedSince: '2026-11-29', ...f };
};
beforeEach(() => setFlags({}));

describe('resolveAdvanced: what a person sees before touching the switch', () => {
  const f = (advancedDefault: UxFlags['advancedDefault']) => ({ advancedDefault, advancedSince: '2026-11-29' });
  it('the person\'s own choice always wins', () => {
    expect(resolveAdvanced(true, f('off'), '2026-12-01T00:00:00Z')).toBe(true);
    expect(resolveAdvanced(false, f('on'), '2020-01-01T00:00:00Z')).toBe(false);
  });
  it("'on' = every page, 'off' = simple", () => {
    expect(resolveAdvanced(undefined, f('on'), '2026-12-01T00:00:00Z')).toBe(true);
    expect(resolveAdvanced(undefined, f('off'), '2020-01-01T00:00:00Z')).toBe(false);
  });
  it("'new-off': simple for accounts created on or after the date, every page for older ones and unknown dates", () => {
    expect(resolveAdvanced(undefined, f('new-off'), '2026-11-28T23:59:59.000Z')).toBe(true);
    expect(resolveAdvanced(undefined, f('new-off'), '2026-11-29T00:00:00.000Z')).toBe(false);
    expect(resolveAdvanced(undefined, f('new-off'), '2026-12-03T10:00:00.000Z')).toBe(false);
    expect(resolveAdvanced(null, f('new-off'), undefined)).toBe(true);
    expect(resolveAdvanced(undefined, f('new-off'), 'not a date')).toBe(true);
  });
  it('the expert pages are the four of the review (Technical health stays: it is the health summary)', () => {
    expect([...ADVANCED_SITE_PAGES]).toEqual(['indexing', 'crawlers']);
    expect([...ADVANCED_COMPANY_PAGES]).toEqual(['runs', 'reports']);
  });
});

describe('the sidebar with the Advanced flag', () => {
  it('flag off: exactly the sidebar of today, no Advanced group', () => {
    const html = sidebarAt('sites/s1/overview');
    expect(navHrefs(html)).toEqual(TODAY);
    expect(html).not.toContain('data-nav-group="advanced');
  });
  it('flag on, an older account (default new-off): every page as today', () => {
    setFlags({ advancedNav: true });
    const html = sidebarAt('sites/s1/overview');
    expect(navHrefs(html)).toEqual(TODAY);
    expect(html).not.toContain('data-nav-group="advanced');
  });
  // enable with ux-review-deferred/nav.patch
  it.skip('flag on, simple: the four pages move to folded Advanced groups with the same links; nothing else moves', () => {
    setFlags({ advancedNav: true, advancedDefault: 'off' });
    const html = sidebarAt('sites/s1/overview');
    const hrefs = navHrefs(html);
    // every link of today is still in the nav
    expect([...hrefs].sort()).toEqual([...TODAY].sort());
    const site = groupHtml(html, 'advanced');
    const company = groupHtml(html, 'advanced-company');
    expect(html).toContain('data-nav-group="advanced" data-open="false"');
    expect(html).toContain('data-nav-group="advanced-company" data-open="false"');
    expect(site).toContain(`href="${S('indexing')}"`);
    expect(site).toContain(`href="${S('crawlers')}"`);
    expect(company).toContain(`href="/o/${ORG}/runs"`);
    expect(company).toContain(`href="/o/${ORG}/reports"`);
    expect(text(site)).toContain('Show these in the main menu');
    // Site health keeps Technical health and Alerts only
    const health = groupHtml(html, 'health');
    expect(health).toContain(`href="${S('technical')}"`);
    expect(health).toContain(`href="${S('alerts')}"`);
    expect(health).not.toContain(`href="${S('indexing')}"`);
    // the Advanced group sits at the bottom of the website section, after Website settings
    expect(hrefs.indexOf(S('crawlers'))).toBeGreaterThan(hrefs.indexOf(S('settings')));
    // and the company's after Company settings
    expect(hrefs.indexOf(`/o/${ORG}/runs`)).toBeGreaterThan(hrefs.indexOf(`/o/${ORG}/settings/company`));
  });
  // enable with ux-review-deferred/nav.patch
  it.skip('flag on, simple, on a deep link to Indexing / Runs: that Advanced group is open and the page is the active one', () => {
    setFlags({ advancedNav: true, advancedDefault: 'off' });
    const ix = sidebarAt('sites/s1/indexing');
    expect(ix).toContain('data-nav-group="advanced" data-open="true"');
    expect(ix).toContain('data-nav-group="health" data-open="false"');
    expect(groupHtml(ix, 'advanced')).toMatch(new RegExp(`href="${S('indexing')}"[^>]*aria-current="page"|aria-current="page"[^>]*href="${S('indexing')}"`));
    const runs = sidebarAt('runs/r1');
    expect(runs).toContain('data-nav-group="advanced-company" data-open="true"');
  });
});

// enable with ux-review-deferred/nav.patch
describe.skip('the "Show advanced pages" switch in Your account', () => {
  const render = () => wrap(<MenuSection />, '/account');
  it('is not there with the flag off', () => {
    expect(text(render())).not.toContain('Show advanced pages');
  });
  it('is there with the flag on, reflecting the person\'s current state', () => {
    setFlags({ advancedNav: true, advancedDefault: 'off' });
    const html = render();
    expect(text(html)).toContain('Show advanced pages');
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="false"');
    setFlags({ advancedNav: true, advancedDefault: 'on' });
    expect(render()).toContain('aria-checked="true"');
  });
});
