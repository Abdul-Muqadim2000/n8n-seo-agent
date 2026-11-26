import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { Me, Org, OverviewData, PipelineData, Recommendation, RecommendationBoard, Site, SiteTask } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { navItemOff, OrgLayout, SITE_NAV, SITE_NAV_GROUPS, siteNavFor, siteNavSections, sitePageOf } from '@/components/layout/OrgLayout';
import { SiteTasksPanel, siteTaskAnchor } from '@/components/site/SiteTasks';
import { TooltipProvider } from '@/components/ui/overlay';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { hashId } from '@/lib/use-hash-open';
import { qk } from '@/lib/queries';
import { ThemeProvider } from '@/lib/theme';
import OverviewPage, { autopilotChecksLine } from '@/pages/site/OverviewPage';
import RecommendationsPage, { layRows, RECS_SHOWN } from '@/pages/site/RecommendationsPage';
import { BackgroundChecks, backgroundSummary } from '@/pages/site/_components/pipeline/background';
import { text } from './renderReport';

// CR26-W (client report 2026-11-26, I3): "Alaventra shows all features in a same scenario instead of showing the main features to the
// user, and some look so messy, like all the features are running in the pipeline". devaicon on 26 Nov: 16 website links at one level,
// an Overview of about ten equal blocks, a Pipeline where each check showed up to four times, and seven "Get featured on <site>" items at
// full size on Recommendations. These pin the main path and that every feature is still one click away.

const ORG = 'c1';
const site: Site = { id: 's1', orgId: ORG, domain: 'devaicon.example.com', verifiedAt: '2026-10-01T00:00:00.000Z', trackingStatus: 'active', timezone: 'Asia/Karachi', autopilotLevel: 2 } as Site;
const org: Org = { id: ORG, name: 'Devaicon', slug: 'devaicon', industry: '', size: '', website: '', monthlyBudgetUsd: 0, disabled: false, onboardingStep: 'done', onboardedAt: '2026-10-01T00:00:00.000Z', createdAt: '2026-10-01T00:00:00.000Z', role: 'owner', kind: 'standard' } as Org;
const me = { user: { id: 'u1', email: 'owner@devaicon.example.com', name: 'Owner', mfaEnabled: false }, orgs: [{ id: ORG, name: 'Devaicon', slug: 'devaicon', role: 'owner', onboardingStep: 'done', onboardedAt: null, kind: 'standard' }], platformAdmin: false } as unknown as Me;

function render(node: ReactNode, url: string, seed: (qc: QueryClient) => void = () => undefined, withSite = true) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, enabled: false } } });
  seed(qc);
  const inner = withSite ? (
    <OrgContext.Provider value={{ me, org, role: 'owner', sites: [site], can: makeCan('owner') }}>
      <SiteContext.Provider value={{ site } as never}>{node}</SiteContext.Provider>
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

/** The sidebar of the staff app at one website page, with the website's monitor settings as the settings read returns them. */
function sidebarAt(page: string, monitors: Record<string, unknown> | null = null) {
  return render(
    <Routes>
      <Route path="/o/:orgId" element={<OrgLayout />}>
        <Route path="sites/:siteId/*" element={<p>the page</p>} />
      </Route>
    </Routes>,
    `/o/${ORG}/sites/s1/${page}`,
    (qc) => {
      qc.setQueryData(qk.me, me);
      qc.setQueryData(qk.org(ORG), org);
      qc.setQueryData(qk.sites(ORG), [site]);
      // CR26 fix round (review M6): the sidebar reads the four switches only (GET .../data/switches), not the whole settings
      if (monitors) qc.setQueryData(qk.siteData('s1', 'switches'), { monitors });
    },
    false,
  );
}
/** The <li> of one nav group in the rendered HTML. */
const groupHtml = (html: string, id: string) => {
  const i = html.indexOf(`data-nav-group="${id}"`);
  const next = html.slice(i + 1).search(/data-nav-group="|href="\/o\/c1\/sites\/s1\/settings"/);
  return html.slice(i, next < 0 ? undefined : i + 1 + next);
};

describe('the sidebar: the main path first, the rest in groups one click away', () => {
  it('every page has a group; the main path is Overview, Pipeline, Recommendations, Content; Website settings is last', () => {
    for (const n of SITE_NAV) expect(['core', 'search', 'health', 'growth', 'settings'], n.to).toContain(n.group);
    expect(SITE_NAV.filter((n) => n.group === 'core').map((n) => n.label)).toEqual(['Overview', 'Pipeline', 'Recommendations', 'Content']);
    expect(SITE_NAV[SITE_NAV.length - 1].to).toBe('settings');
    expect(SITE_NAV_GROUPS.map((g) => g.label)).toEqual(['Search', 'Site health', 'AI and links']);
    // nothing was lost: the 16 pages of 26 Nov are all still there
    expect(SITE_NAV.map((n) => n.to).sort()).toEqual(['ai', 'alerts', 'backlinks', 'competitors', 'content', 'crawlers', 'indexing', 'keywords', 'links', 'overview', 'pipeline', 'recommendations', 'rankings', 'search', 'settings', 'technical'].sort());
  });
  it('the group of the current page is the open one', () => {
    expect(sitePageOf('/o/c1/sites/s1/pipeline/ladders/l1')).toBe('pipeline');
    expect(sitePageOf('/o/c1/sites/new')).toBe('');
    const s = siteNavSections(siteNavFor(true), 'backlinks');
    expect(s.groups.map((g) => [g.id, g.active])).toEqual([
      ['search', false],
      ['health', false],
      ['growth', true],
    ]);
    // a website without KI: the Search group keeps its two pages
    expect(siteNavSections(siteNavFor(false), 'overview').groups[0].items.map((n) => n.to)).toEqual(['search', 'rankings']);
  });
  it('a page whose work is off is muted with "Off", never hidden; no settings read mutes nothing', () => {
    const ai = SITE_NAV.find((n) => n.to === 'ai')!;
    expect(navItemOff(ai, { aiVisibility: false })).toBe(true);
    expect(navItemOff(ai, { aiVisibility: true })).toBe(false);
    expect(navItemOff(ai, null)).toBe(false);
    expect(navItemOff(SITE_NAV.find((n) => n.to === 'indexing')!, { indexWatch: undefined })).toBe(false);
    expect(navItemOff(SITE_NAV.find((n) => n.to === 'overview')!, { aiVisibility: false })).toBe(false);
  });
  it('rendered on Backlinks with the Link Builder off: AI and links is open, the other groups closed, Link building says Off', () => {
    const html = sidebarAt('backlinks', { aiVisibility: true, backlinks: true, linkBuilder: false });
    expect(html).toContain('data-nav-group="growth" data-open="true"');
    expect(html).toContain('data-nav-group="search" data-open="false"');
    expect(html).toContain('data-nav-group="health" data-open="false"');
    const growth = text(groupHtml(html, 'growth'));
    expect(growth).toMatch(/Link building\s+Off/);
    expect(growth).not.toMatch(/Backlinks\s+Off/);
    // closed groups keep their pages in the page (one click away), and the company links are still in view
    const t = text(html);
    for (const label of ['Overview', 'Pipeline', 'Recommendations', 'Content', 'Search & traffic', 'Rankings', 'Technical health', 'Indexing', 'Crawlers', 'Alerts & check-ins', 'AI visibility', 'Website settings', 'Run an analysis', 'Company settings'])
      expect(t, label).toContain(label);
  });
  it('rendered on the Overview: no group is open, the main path and the settings are', () => {
    const html = sidebarAt('overview');
    for (const g of SITE_NAV_GROUPS) expect(html).toContain(`data-nav-group="${g.id}" data-open="false"`);
    expect(text(html)).not.toContain(' Off ');
  });
});

// ---------- Pipeline ----------
const automations = (['ai_visibility', 'ai_pulse', 'ai_growth', 'backlinks', 'link_builder', 'rank_tracker', 'site_report', 'audit', 'content_cadence'] as const).map((id, i) => ({
  id,
  state: id === 'ai_pulse' || id === 'link_builder' ? 'off' : 'on',
  reason: null,
  nextRunAt: `2026-11-${String(27 + (i % 2)).padStart(2, '0')}T0${1 + i}:00:00.000Z`,
  lastRunAt: null,
  lastResult: null,
  lastReportId: null,
  monthlyCredits: 0,
  detail: null,
}));
const pipeline = {
  timezone: 'Asia/Karachi',
  tracking: { status: 'active', verified: true, reportsToThisApp: true, engineEmails: false },
  stages: [],
  automations,
  queue: { pagesPerWeek: 2, next: [], later: [], waiting: [], engineUpcoming: [], engineUpcomingAt: null },
  calendar: [],
  activity: [],
  monthlyCredits: 0,
  running: [{ automation: 'rank_tracker', startedAt: '2026-11-27T01:00:00.000Z' }],
  activeRuns: [],
  thisWeek: [
    { at: '2026-11-27T01:00:00.000Z', automation: 'ai_visibility', title: 'AI visibility check', detail: '', running: false },
    { at: '2026-11-27T03:00:00.000Z', automation: 'content_cadence', title: 'Weekly pages', detail: '', running: false },
  ],
} as unknown as PipelineData;

describe('the Pipeline: your work first, the background checks closed', () => {
  it('the closed part says what runs and when in one line (pages are not counted as a check)', () => {
    const s = backgroundSummary(pipeline, 'UTC', Date.parse('2026-11-26T20:00:00.000Z'));
    expect([s.on, s.off]).toEqual([6, 2]);
    expect(s.next?.title).toBe('AI visibility check');
    expect(s.running).toEqual(['Rank tracker']);
    // CR26 fix round (review L10): one or two checks off are named
    expect(s.line).toMatch(/^6 checks on, 2 off \(AI pulse, Link builder\) · next: AI visibility check, .+ · running now: Rank tracker$/);
    expect(backgroundSummary({ automations: [], running: [] }).line).toBe('No checks set up yet');
  });
  it('closed by default, its one line in view; a link into it (#monitoring) opens it', () => {
    const closed = render(<BackgroundChecks data={pipeline} />, '/o/c1/sites/s1/pipeline');
    expect(closed).toMatch(/aria-expanded="false"[^>]*>.*Background checks/s);
    expect(text(closed)).toContain('6 checks on, 2 off');
    // the checks are still in the page, one click away
    expect(text(closed)).toContain('Monitoring');
    for (const hash of ['#monitoring', '#this-week', '#calendar', '#background-checks']) {
      const open = render(<BackgroundChecks data={pipeline} />, `/o/c1/sites/s1/pipeline${hash}`);
      expect(open, hash).toMatch(/aria-expanded="true"[^>]*>.*Background checks/s);
    }
    expect(hashId('#site-task-indexing%3Asitemap')).toBe('site-task-indexing:sitemap');
  });

  const task = (key: string, state: SiteTask['state']): SiteTask => ({ key, kind: 'indexnow', state, reopened: false, doneAt: state === 'done' ? '2026-11-20T00:00:00.000Z' : null, lastCheck: null, severity: 'info', title: `Step ${key}`, detail: 'do it', values: [], guide: 'indexnow-key-file', guideVars: {}, skipped: state === 'skipped' ? { at: '2026-11-20T00:00:00.000Z', who: 'Owner' } : null }) as SiteTask;
  const tasks = [task('ai_rank:a', 'todo'), task('index_merge', 'done'), task('indexing:sitemap', 'done'), task('ai_export', 'skipped')];
  it('steps on your website: the ones to do open, the done and skipped ones folded under one line', () => {
    const html = render(<SiteTasksPanel tasks={tasks} />, '/o/c1/sites/s1/pipeline#site-tasks');
    expect(text(html)).toContain('Show 3 steps done or skipped');
    expect(html).toMatch(/aria-expanded="false"[^>]*>.*Show 3 steps done or skipped/s);
    // the to-do row is outside the fold and keeps its anchor (Needs you scrolls to it)
    expect(html).toContain(`id="${siteTaskAnchor('ai_rank:a')}"`);
  });
  it('a link to a done step (the Content page\'s "Steps on your website") opens the fold', () => {
    const html = render(<SiteTasksPanel tasks={tasks} />, `/o/c1/sites/s1/pipeline#${siteTaskAnchor('index_merge')}`);
    expect(html).toMatch(/aria-expanded="true"[^>]*>.*Hide 3 steps done or skipped/s);
  });
});

// ---------- Recommendations ----------
const rec = (id: string, title: string, priority: Recommendation['priority'] = 'low', category: Recommendation['category'] = 'ai'): Recommendation => ({ id, category, priority, title, detail: `${title}.`, state: 'open' }) as Recommendation;
const featured = ['brainboxautomations.com', 'lumay.ai', 'rixdigi.com', 'rulebook.centralbank.ae', 'one.example', 'two.example', 'three.example'].map((h) => rec(`engine:ai_visibility:pr:get featured on ${h}`, `Get featured on ${h}`));
const others = [
  rec('links:mailbox', 'Connect a mailbox, or send the link pitches yourself', 'medium', 'backlinks'),
  rec('engine:rank_tracker:write_rung_2:ai development companies', 'Improve your page for "ai development companies"', 'medium', 'rankings'),
  rec('ix:merge', 'Redirect the old page to its improved version', 'high', 'technical'),
  ...Array.from({ length: 10 }, (_, i) => rec(`tech:finding-${i}`, `Fix finding ${i}`, 'low', 'technical')),
];
const todo = [...others.slice(0, 3), ...featured, ...others.slice(3)];
const board: RecommendationBoard = { todo, waiting: [], resolved: [], expired: [], dismissed: [] } as unknown as RecommendationBoard;

describe('Recommendations: the first ten rows, one row per family, the filters folded', () => {
  it('devaicon: the seven "Get featured" items are one row; ten rows show, the rest wait behind "Show all"', () => {
    const groups = [{ key: 'all', items: todo }];
    const first = layRows(groups, RECS_SHOWN)[0];
    expect(first.visible).toHaveLength(RECS_SHOWN);
    const fam = first.visible.find((r) => r.key === 'engine:ai_visibility:pr')!;
    expect(fam.lead.title).toBe('Get featured on brainboxautomations.com');
    expect(fam.more).toHaveLength(6);
    // 3 + 1 family row + 6 findings in view, 4 findings held back
    expect(first.rest).toHaveLength(4);
    expect(layRows(groups, Infinity)[0].rest).toHaveLength(0);
  });
  it('rendered: one family line, "Show all 20", the filter closed until used', () => {
    const html = render(<RecommendationsPage />, '/o/c1/sites/s1/recommendations', (qc) => qc.setQueryData(qk.siteData('s1', 'recommendations-board'), board));
    const t = text(html);
    expect(t).toContain('6 more like this: lumay.ai, rixdigi.com, rulebook.centralbank.ae, one.example, two.example, three.example');
    expect(t).toContain('Show all 20');
    // no queue scores here: by priority, then area (the technical findings come before the AI items), so the family row is held back too
    expect(t).toMatch(/Showing 10 of 20 recommendations, most important first/);
    expect(html).toMatch(/aria-expanded="false"[^>]*>.*?Filter</s);
    // every item is still in the page (folded rows and held-back rows are closed, not removed)
    for (const r of todo) expect(t, r.title).toContain(r.title);
  });
});

// ---------- Overview ----------
const overview = {
  site: { domain: site.domain, trackingStatus: 'active', verified: true },
  autopilot: { audit: true, aiVisibility: true, backlinks: true },
  search: { latest: null, series: [], seriesKind: 'weekly', annotations: [], lineage: [] },
  health: { latest: null, series: [] },
  ai: { latest: null, series: [] },
  backlinks: { latest: null, series: [] },
  rankings: { ladders: 2, keywords: 0, top3: 0, top10: 0, top50: 0, movers: [] },
  content: { started: 14, published: 14, pendingPublish: 0, needsFix: 0, pagesPerWeek: 2, caseStudies: 0 },
  alerts: { open: 2, checkinDue: false },
  recommendations: [...featured.slice(0, 4), others[0], others[1]],
  reports: [],
} as unknown as OverviewData;

describe('the Overview: one story first', () => {
  it('"What we are doing for you" and the most important next steps come before the metric cards; trends, alerts and reports are one click away', () => {
    const t = text(render(<OverviewPage />, '/o/c1/sites/s1/overview', (qc) => qc.setQueryData(qk.siteData('s1', 'overview', ''), overview)));
    const doing = t.indexOf('What we are doing for you');
    // CR26 fix round (review M2): "Needs you" is the Pipeline's list only; the Overview's is the top of Recommendations
    const needs = t.indexOf('Most important next steps');
    const cards = t.indexOf('Named in AI answers');
    expect(doing).toBeGreaterThan(-1);
    expect(needs).toBeGreaterThan(doing);
    expect(cards).toBeGreaterThan(needs);
    expect(t).toContain('14 of 14 written pages are live');
    // the four "Get featured" items are one row on the Overview too, so the three rows are three different steps
    // the overview carries the server's top 6 (its cap): it cannot count a family, so it says "and more like this" (review L3)
    expect(t).toContain('and more like this');
    expect(t).toContain('Connect a mailbox');
    expect(t).toContain('Improve your page for');
    // the fold's own line carries what must not be missed while it is closed
    expect(t).toMatch(/Trends, alerts and reports .*2 open alerts/);
  });
  it('the autopilot line names what it checks, and nothing while tracking is not running', () => {
    expect(autopilotChecksLine(overview)).toBe('We check Google search and rankings, AI answers and the sites that link to you, with a technical audit every month.');
    expect(autopilotChecksLine({ ...overview, autopilot: { audit: false, aiVisibility: false, backlinks: true } })).toBe('We check Google search and rankings and the sites that link to you.');
    expect(autopilotChecksLine({ ...overview, site: { ...overview.site, trackingStatus: 'paused' } })).toBe('');
  });
});
