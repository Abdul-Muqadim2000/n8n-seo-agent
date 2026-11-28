import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { pageUpdateOf, payloadKeepsPageSearch, type ContentItem, type Me, type Org, type OverviewData, type PipelineData, type Recommendation, type Site, type SiteTask } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { OrgLayout } from '@/components/layout/OrgLayout';
import { UpdateBanner, UpdateNote } from '@/components/site/PageUpdate';
import { MetaPanel } from '@/components/reports/article';
import { SiteTasksPanel, siteTaskAnchor } from '@/components/site/SiteTasks';
import { TooltipProvider } from '@/components/ui/overlay';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { navSwitchesQuery, qk } from '@/lib/queries';
import { ThemeProvider } from '@/lib/theme';
import OverviewPage, { OVERVIEW_NEXT_STEPS } from '@/pages/site/OverviewPage';
import { backgroundSummary } from '@/pages/site/_components/pipeline/background';
import { waitingStepTitle } from '@/pages/site/_components/content-status';
import { PublishedForm, publishChoiceBlocked } from '@/pages/tools/_components/forms/site';
import { text } from './renderReport';

// CR26 web fix round (REVIEW_WEB.md 2026-11-27, M1-M6 and Lows). devaicon.com, client report 2026-11-26: the client's own I1 case is content
// log 73, a new version of /services/ai-app-development-companies that went live at the -2 copy.

const ORG = 'c1';
const D = 'https://devaicon.com';
const COMPANIES = `${D}/services/ai-app-development-companies`;
const COPY = `${COMPANIES}-2`;
const site: Site = { id: 's1', orgId: ORG, domain: 'devaicon.com', verifiedAt: '2026-10-01T00:00:00.000Z', trackingStatus: 'active', timezone: 'Asia/Karachi', autopilotLevel: 2 } as Site;
const site2: Site = { ...site, id: 's2', domain: 'techand.example.com' } as Site;
const org: Org = { id: ORG, name: 'Devaicon', slug: 'devaicon', industry: '', size: '', website: '', monthlyBudgetUsd: 0, disabled: false, onboardingStep: 'done', onboardedAt: '2026-10-01T00:00:00.000Z', createdAt: '2026-10-01T00:00:00.000Z', role: 'owner', kind: 'standard' } as Org;
const me = { user: { id: 'u1', email: 'owner@devaicon.com', name: 'Owner', mfaEnabled: false }, orgs: [{ id: ORG, name: 'Devaicon', slug: 'devaicon', role: 'owner', onboardingStep: 'done', onboardedAt: null, kind: 'standard' }], platformAdmin: false } as unknown as Me;

function render(node: ReactNode, url: string, seed: (qc: QueryClient) => void = () => undefined, withSite: Site | null = site, sites: Site[] = [site]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, enabled: false } } });
  seed(qc);
  const inner = withSite ? (
    <OrgContext.Provider value={{ me, org, role: 'owner', sites, can: makeCan('owner') }}>
      <SiteContext.Provider value={{ site: withSite } as never}>{node}</SiteContext.Provider>
    </OrgContext.Provider>
  ) : (
    node
  );
  return renderToString(
    <ThemeProvider>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <GuideProvider>
            <MemoryRouter initialEntries={[url]}>{inner}</MemoryRouter>
          </GuideProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

// ---------------------------------------------------------------- M1 / M5 / M4: the "I published it" form
const item = (o: Partial<ContentItem>): ContentItem =>
  ({ keyword: 'ai app development', source: 'cadence', pageType: '', rung: 2, ladderId: 'lad_1', requestId: 'req-73', startedAt: '2026-11-20T08:00:00.000Z', status: 'written', publishedUrl: '', publishedAt: '', week: '', existingPageUrl: COMPANIES, improvesUrl: COMPANIES, ...o }) as ContentItem;
const publishForm = (typed: string, it: ContentItem) =>
  render(<PublishedForm initialSiteId="s1" prefill={{ siteId: 's1', keyword: it.keyword, contentRequestId: it.requestId, publishedUrl: typed }} />, '/o/c1/tools/published', (qc) =>
    qc.setQueryData(qk.siteData('s1', 'content', ''), { items: [it], caseStudies: [], cms: [] }),
  );
/** the form's own submit button (ToolShell): type="submit" */
const submitOf = (html: string) => html.match(/<button[^>]*type="submit"[^>]*>/)?.[0] ?? '';
const buttonWith = (html: string, label: string) => {
  const i = html.indexOf(label);
  const start = html.lastIndexOf('<button', i);
  return html.slice(start, html.indexOf('>', start) + 1);
};

describe('the publish form at another address (M5, PLAN O4: exactly two choices)', () => {
  it('"Check the page" is blocked while another address is entered; "Keep it as a separate page" is a secondary button that asks first', () => {
    const html = publishForm(`${D}/services/ai-apps`, item({}));
    const t = text(html);
    expect(t).toContain('This page is a new version of /services/ai-app-development-companies');
    expect(t).toContain(publishChoiceBlocked);
    expect(submitOf(html)).toMatch(/disabled/);
    // the separate-page button opens the confirmation (a dialog trigger), it never starts the run by itself
    const keep = buttonWith(html, 'Keep it as a separate page');
    expect(keep).toContain('aria-haspopup="dialog"');
    expect(keep).toContain('border-line-strong');   // secondary, not a ghost link
    expect(buttonWith(html, 'Put it on /services/ai-app-development-companies')).toContain('bg-accent');
  });

  it('M1: at a copy address the long "Put it on <path>" label wraps inside its button (the page scrolled 44 px sideways at 375)', () => {
    const html = publishForm(COPY, item({ plannedSlug: 'ai-app-development-companies' }));
    const put = buttonWith(html, 'Put it on /services/ai-app-development-companies');
    expect(put).toContain('whitespace-normal');
    expect(put).toContain('[overflow-wrap:anywhere]');
    expect(put).toContain('h-auto');
    // L8: the refusal is a short text and two steps
    expect(html).toContain('data-testid="publish-address-steps"');
    expect(text(html)).toContain('Open /services/ai-app-development-companies in your CMS, replace its text with this version and keep its address.');
  });

  it('M4: the form\'s own line follows the same rule as the card (content log 73 keeps the cautious step)', () => {
    expect(text(publishForm('', item({ plannedSlug: 'ai-app-development-companies' })))).toMatch(/New version of \/services\/ai-app-development-companies\s*\.\s*Replace that page's text; keep its address\./);
    const t73 = text(publishForm(COPY, item({ plannedSlug: 'ai-app-development' })));
    expect(t73).toContain("Keep that page's own title and main heading; move into it only the sections that fit its search.");
    expect(t73).toContain('Keep its own title and main heading, and move into it only the sections of this version that fit its search');
    expect(t73).not.toContain('replace its text with this version');
  });
});

// ---------------------------------------------------------------- M4: the Content card and the report
describe('M4: the written card, the form and the live card say one thing per run', () => {
  it('a CR26 run live at the -2 copy: put this version on the page, then redirect the copy (it said "keep its own title, move only sections")', () => {
    const t = text(render(<UpdateNote item={{ improvesUrl: COMPANIES, existingPageUrl: COMPANIES, publishedUrl: COPY, plannedSlug: 'ai-app-development-companies', moved: null }} live />, '/'));
    expect(t).toContain('Put this version on /services/ai-app-development-companies (replace its text, keep its address), then redirect /services/ai-app-development-companies-2');
    expect(t).not.toContain('only the sections');
  });
  it('the report of exec 16374 (before the engine kept the page\'s search) gives the cautious step, as its card does', () => {
    const payload = {
      keyword: 'ai app development',
      domain: 'devaicon.com',
      html: `<article><h1>AI App Development in the UAE</h1>${'<p>Text.</p>'.repeat(10)}</article>`,
      existing_page: { url: COMPANIES, match: 'ladder', source: 'ladder target' },
      meta: { title: 'AI App Development UAE', h1: 'AI App Development in the UAE', slug: 'ai-app-development', suggested_url: COMPANIES },
    };
    // the report view passes payloadKeepsPageSearch(payload) to these two (the article preview itself needs a browser)
    const banner = (p: Record<string, unknown>) => text(render(<UpdateBanner update={pageUpdateOf(p)!} keeps={payloadKeepsPageSearch(p)} />, '/'));
    const meta = (p: Record<string, unknown>) => text(render(<MetaPanel meta={p.meta as Record<string, unknown>} update={pageUpdateOf(p)} keepsSearch={payloadKeepsPageSearch(p)} />, '/'));
    expect(banner(payload)).toContain("Keep that page's own title and main heading; move into it only the sections that fit its search.");
    expect(meta(payload)).toContain("Keep that page's own title and main heading");
    const c2p = { ...payload, update: { url: COMPANIES, owner_search: 'ai app development companies' }, meta: { ...payload.meta, slug: 'ai-app-development-companies' } };
    expect(banner(c2p)).toContain("Replace that page's text; keep its address.");
    expect(banner(c2p)).toContain('Your page for the search "ai app development companies": the new title and main heading keep it.');
    expect(meta(c2p)).toContain("Replace that page's text; keep its address.");
  });
  it('the banner keeps its default (a run with the engine\'s update block)', () => {
    expect(text(render(<UpdateBanner update={{ url: COMPANIES, path: '/services/ai-app-development-companies', slug: 'ai-app-development-companies', previousTitle: '', previousH1: '', ownerSearch: '' }} />, '/'))).toContain("Replace that page's text");
  });
});

// ---------------------------------------------------------------- M3 / L10: Background checks
const automations = (['ai_visibility', 'ai_pulse', 'ai_growth', 'backlinks', 'link_builder', 'rank_tracker', 'site_report', 'audit', 'content_cadence'] as const).map((id) => ({
  id,
  state: id === 'ai_pulse' ? 'off' : 'on',
  reason: null,
  nextRunAt: id === 'rank_tracker' ? '2026-11-27T06:00:00.000Z' : '2026-12-01T09:00:00.000Z',
  lastRunAt: null,
  lastResult: null,
  lastReportId: null,
  monthlyCredits: 0,
  detail: null,
}));

describe('M3: "next" in the Background checks line is a check still to come', () => {
  // devaicon on a cycle day: the rank checks started at 06:00 and are running at 09:00; the server lists them in thisWeek at their start
  const now = Date.parse('2026-11-27T09:00:00.000Z');
  const data = {
    automations,
    running: [{ automation: 'rank_tracker', startedAt: '2026-11-27T06:00:00.000Z' }],
    thisWeek: [
      { at: '2026-11-27T06:00:00.000Z', automation: 'rank_tracker', title: 'Rank checks', detail: '', running: true },
      { at: '2026-11-27T07:00:00.000Z', automation: 'site_report', title: 'Weekly site report', detail: '', running: false },
      { at: '2026-11-28T07:00:00.000Z', automation: 'backlinks', title: 'Backlink watch', detail: '', running: false },
    ],
  } as unknown as PipelineData;
  it('skips the running row and the past one (it said "next: Rank checks, today 06:00 · running now: Rank checks")', () => {
    const s = backgroundSummary(data, 'UTC', now);
    expect(s.next).toEqual({ title: 'Backlink watch', at: '2026-11-28T07:00:00.000Z' });
    expect(s.line).not.toMatch(/next: Rank checks/);
    expect(s.line).toContain('running now: Rank tracker');
  });
  it('L10: one check off is named', () => {
    expect(backgroundSummary(data, 'UTC', now).line).toMatch(/^7 checks on, 1 off \(AI pulse\) · /);
    const many = { ...data, automations: automations.map((a) => ({ ...a, state: a.id === 'audit' || a.id === 'ai_pulse' || a.id === 'backlinks' ? 'off' : 'on' })) } as unknown as PipelineData;
    expect(backgroundSummary(many, 'UTC', now).line).toMatch(/^5 checks on, 3 off · /);
  });
});

// ---------------------------------------------------------------- M2 / L2 / L3: the Overview
const rec = (id: string, title: string, priority: Recommendation['priority'] = 'medium'): Recommendation =>
  ({ id, category: 'content', priority, title, detail: 'why', evidence: '', action: null, source: 'engine' }) as unknown as Recommendation;
const overview = {
  site: { domain: site.domain, trackingStatus: 'active', verified: true },
  autopilot: { audit: true, aiVisibility: true, backlinks: true },
  search: { latest: null, series: [], seriesKind: 'weekly', annotations: [], lineage: [] },
  health: { latest: null, series: [] },
  ai: { latest: null, series: [] },
  backlinks: { latest: null, series: [] },
  rankings: { ladders: 2, keywords: 0, top3: 0, top10: 0, top50: 0, movers: [] },
  content: { started: 14, published: 14, pendingPublish: 0, needsFix: 0, pagesPerWeek: 2, caseStudies: 0 },
  alerts: { open: 0, checkinDue: false },
  recommendations: [rec('site:redirect:x', 'Redirect the old page to its improved version', 'high'), rec('content:a:1', 'Improve your page for "crm"'), rec('content:b:1', 'Add a page for "erp"')],
  reports: [],
} as unknown as OverviewData;

describe('M2: one meaning of "Needs you"', () => {
  const t = text(render(<OverviewPage />, '/o/c1/sites/s1/overview', (qc) => qc.setQueryData(qk.siteData('s1', 'overview', ''), overview)));
  it('the Overview list of top recommendations has its own name; "Needs you" is the Pipeline\'s list only', () => {
    expect(OVERVIEW_NEXT_STEPS).toBe('Most important next steps');
    expect(t).toContain('Most important next steps');
    expect(t).not.toContain('Needs you');
  });
  it('L2: the first step is said once (the hero repeated the list\'s first row)', () => {
    expect(t.split('Redirect the old page to its improved version').length - 1).toBe(1);
  });
});

// ---------------------------------------------------------------- M6 / L1: the sidebar
function sidebarAt(siteNow: Site, seed: (qc: QueryClient) => void) {
  return render(
    <Routes>
      <Route path="/o/:orgId" element={<OrgLayout />}>
        <Route path="sites/:siteId/*" element={<p>the page</p>} />
      </Route>
    </Routes>,
    `/o/${ORG}/sites/${siteNow.id}/backlinks`,
    (qc) => {
      qc.setQueryData(qk.me, me);
      qc.setQueryData(qk.org(ORG), org);
      qc.setQueryData(qk.sites(ORG), [site, site2]);
      seed(qc);
    },
    null,
  );
}

describe('M6: the sidebar\'s "Off" marks read four switches, cached per website', () => {
  it('reads the small switches answer (not the whole settings) and marks Link building Off', () => {
    const t = text(sidebarAt(site, (qc) => qc.setQueryData(qk.siteData('s1', 'switches'), { monitors: { aiVisibility: true, backlinks: true, linkBuilder: false } })));
    expect(t).toMatch(/Link building\s+Off/);
    // the whole settings answer is not what it reads any more
    const viaSettings = text(sidebarAt(site, (qc) => qc.setQueryData(qk.siteData('s1', 'settings', ''), { monitors: { aiVisibility: true, backlinks: true, linkBuilder: false } })));
    expect(viaSettings).not.toMatch(/Link building\s+Off/);
  });
  it('another website never shows the previous website\'s marks', () => {
    const t = text(sidebarAt(site2, (qc) => qc.setQueryData(qk.siteData('s1', 'switches'), { monitors: { aiVisibility: false, backlinks: false, linkBuilder: false } })));
    expect(t).not.toMatch(/\bOff\b/);
  });
  it('kept 10 minutes, not re-read on window focus, no placeholder from another website', () => {
    const q = navSwitchesQuery(ORG, 's1', true) as Record<string, unknown>;
    expect(q.queryKey).toEqual(qk.siteData('s1', 'switches'));
    expect(q.staleTime).toBe(600_000);
    expect(q.refetchOnWindowFocus).toBe(false);
    expect('placeholderData' in q).toBe(false);
  });
  it('L1: a closed group shows no number (a client read "Site health 4" as four problems)', () => {
    const html = sidebarAt(site, () => undefined);
    const i = html.indexOf('data-nav-group="health"');
    const head = html.slice(html.indexOf('<button', i), html.indexOf('</button>', i));
    expect(text(head + '</button>').trim()).toBe('Site health');
    expect(head).toContain('title="Technical health, Indexing, Crawlers, Alerts &amp; check-ins"');
  });
});

// ---------------------------------------------------------------- L7 / L9
describe('the Lows', () => {
  it('L7: the Content hero step fits its two lines (it was cut before its verb)', () => {
    expect(waitingStepTitle({ keyword: 'ai app development', existingPageUrl: COMPANIES, improvesUrl: COMPANIES })).toBe('Put the new version on /services/ai-app-development-companies');
    expect(waitingStepTitle({ keyword: 'erp', existingPageUrl: '' })).toBe('Publish "erp", then report its address');
  });
  it('L9: the folded steps say "steps" when open too', () => {
    const task = (key: string, state: SiteTask['state']): SiteTask => ({ key, kind: 'indexnow', state, reopened: false, doneAt: state === 'done' ? '2026-11-20T00:00:00.000Z' : null, lastCheck: null, severity: 'info', title: `Step ${key}`, detail: 'do it', values: [], guide: 'indexnow-key-file', guideVars: {}, skipped: null }) as SiteTask;
    const html = render(<SiteTasksPanel tasks={[task('a', 'todo'), task('index_merge', 'done'), task('b', 'done'), task('c', 'done')]} />, `/o/c1/sites/s1/pipeline#${siteTaskAnchor('index_merge')}`);
    expect(text(html)).toContain('Hide 3 steps done or skipped');
  });
});
