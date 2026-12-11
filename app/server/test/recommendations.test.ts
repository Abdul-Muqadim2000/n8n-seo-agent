import { describe, expect, it } from 'vitest';
import { orderBandOf, queueOrder, type SiteTask } from '@seo/shared';
import type { SiteRow } from '../src/db/schema';
import { actionFromApiBody, recommend, type SiteBundle } from '../src/services/recommendations';

const site = { id: 's1', domain: 'northwind-erp.com', trackingStatus: 'active', keywords: [] } as unknown as SiteRow;

function bundle(over: Partial<SiteBundle> = {}): SiteBundle {
  return {
    search: { connection: { tracked: true, status: 'active', gscProperty: 'sc-domain:northwind-erp.com', ga4PropertyId: '1', lastRunAt: null, lastStatus: null, keywords: [], reportsToThisApp: true }, snapshot: null, metrics: [], queries: [], periods: [], trends: [], annotations: [], dataBreaks: [], changeTests: [], lineage: [] },
    rankings: { ladders: [], keywords: [], lineage: [] },
    content: { items: [], cadence: { pagesPerWeek: 1, status: 'active' }, caseStudies: [], profile: null, readiness: { score: 100, missing: [] }, generated: [] },
    technical: { audits: [{ auditId: 'a1', auditedAt: new Date().toISOString(), reportType: 'site_audit', healthScore: 90, grade: 'Good', pagesCrawled: 10, findings: 0, critical: 0, high: 0, medium: 0, low: 0, scheduled: false }], selectedAuditId: 'a1', previousAuditId: null, findings: [], byCategory: [], reports: [], watch: null, indexCoverage: null },
    ai: { runs: [{ runId: 'r', checkedAt: '', prompts: 5, answers: 20, mentionRate: 50, citationRate: 10, shareOfVoice: 30, avgRank: 2, aioPresence: 0, aioCitationRate: 0, credits: 0, alerts: [], alertItems: [], compare: null, runKind: 'weekly', samples: 20, visibilityScore: 40, mentionLo: 30, mentionHi: 70, sentimentScore: null, accuracyIssues: 0, aiSessions: null, aiConversions: null, aiRevenue: null, indexSov: null, aiImpressions: null }], latest: null, daily: [], promptsMax: null, prompts: [], segments: null, panel: null, answers: [], growth: null, report: null },
    backlinks: { snapshots: [{ checkedAt: '', mode: 'full', rank: 1, backlinks: 1, referringDomains: 1, referringDomainsNofollow: 0, spamScore: 0, brokenBacklinks: 0, newLinks: 0, lostLinks: 0, importantLost: 0, spammyNew: 0, credits: 0, unionDomains: null, bestLinks: null, verifiedLive: null, atRisk: null, confirmedLost: null, referralVisits: null }], latest: null, refs: [], imports: [], linkGraph: null, prospects: [], report: null },
    alerts: { alerts: [], checkins: [], checkinDue: false },
    settings: { tracking: { tracked: true, status: 'active', gscProperty: 'x', ga4PropertyId: '1', lastRunAt: null, lastStatus: null, keywords: [], reportsToThisApp: true }, monitors: null, cadence: null, profile: null, readiness: { score: 100, missing: [] } },
    rankNext: null,
    reportsElsewhere: false,
    ...over,
  };
}

describe('recommend', () => {
  // G26 (2026-10-12, FIX_PLAN): the audit ranks its findings by likely impact and says why; the recommendation quotes that reason and keeps
  // the audit's order, so the app never tells the owner to start somewhere else than the report does.
  it('a technical recommendation keeps the audit order and quotes why the finding ranks there', () => {
    const finding = (over: Record<string, unknown>) => ({ key: 'k', category: 'Crawlability & Indexing', severity: 'High', title: 't', affectedCount: 2, previousCount: null, status: 'open' as const, impact: null as number | null, impactBasis: '', recheck: null, ...over });
    const recs = recommend(
      site,
      bundle({
        technical: {
          ...bundle().technical,
          findings: [
            finding({ key: 'noindex', title: 'Key pages are noindex', impact: 50.7, impactBasis: 'Google cannot index or follow these pages · 2 of 14 crawled pages · about 720 clicks and 15,400 impressions in the last 28 days · High severity' }),
            finding({ key: 'title', category: 'On-Page', severity: 'Critical', title: 'Missing title tag', affectedCount: 1, impact: 12.3, impactBasis: '1 of 14 crawled pages · about 1 click and 40 impressions in the last 28 days · Critical severity' }),
          ],
        },
      }),
    ).filter((r) => r.id.startsWith('tech:'));
    expect(recs.map((r) => r.id)).toEqual(['tech:noindex', 'tech:title']);
    expect(recs[0].evidence).toContain('Google cannot index or follow these pages');
    expect(recs[0].evidence).toContain('720 clicks');
  });

  it('a finding from an audit written before the impact weight existed still gets its page count as evidence', () => {
    const recs = recommend(
      site,
      bundle({
        technical: {
          ...bundle().technical,
          findings: [{ key: 'old', category: 'On-Page', severity: 'High', title: 'Missing meta description', affectedCount: 4, previousCount: null, status: 'open', impact: null, impactBasis: '', recheck: null }],
        },
      }),
    ).filter((r) => r.id.startsWith('tech:'));
    expect(recs[0].evidence).toBe('4 pages affected')   // TR28-H L2: one plural rule;
  });

  it('a healthy, fully set-up site gets no setup nagging', () => {
    expect(recommend(site, bundle()).filter((r) => r.category === 'setup')).toEqual([]);
  });

  // 2026-10-22 (techand.ai on production): connected on Verification & Google, still asked to "Connect Google Search Console" here
  describe('Connect Google Search Console', () => {
    const tracking = (over: Partial<SiteBundle['settings']['tracking']>) => ({ ...bundle().settings, tracking: { ...bundle().settings.tracking, ...over } });
    const report = (receivedAt: string, connected: boolean) => ({ ...bundle().search, snapshot: { receivedAt, gsc: { connected, property: connected ? 'sc-domain:northwind-erp.com' : null, error: connected ? null : 'no access' }, ga4: { connected: true } } as unknown as SiteBundle['search']['snapshot'] });
    const asksGsc = (b: SiteBundle) => recommend(site, b).some((r) => r.id === 'setup:gsc');

    it('not asked when no report exists yet and the live check found access', () => {
      expect(asksGsc(bundle({ settings: tracking({ gscProperty: null, gscLiveCheck: { at: '2026-10-22T17:00:00Z', connected: true, property: 'sc-domain:northwind-erp.com' } }) }))).toBe(false);
    });
    it('not asked when the service account was added after a report that said "no access"', () => {
      expect(asksGsc(bundle({ search: report('2026-10-22T16:50:00Z', false), settings: tracking({ gscLiveCheck: { at: '2026-10-22T17:00:00Z', connected: true, property: 'sc-domain:northwind-erp.com' } }) }))).toBe(false);
    });
    it('still asked when nothing says connected', () => {
      expect(asksGsc(bundle({ settings: tracking({ gscProperty: null }) }))).toBe(true);
      expect(asksGsc(bundle({ search: report('2026-10-22T16:50:00Z', false), settings: tracking({ gscLiveCheck: { at: '2026-10-21T10:00:00Z', connected: true, property: 'sc-domain:northwind-erp.com' } }) }))).toBe(true);
    });
    it('asked again when the live check finds the access removed after the last report', () => {
      expect(asksGsc(bundle({ search: report('2026-10-20T06:00:00Z', true), settings: tracking({ gscLiveCheck: { at: '2026-10-22T17:00:00Z', connected: false, property: null } }) }))).toBe(true);
    });
  });

  it('finds striking-distance queries with an "improve the page" run', () => {
    const recs = recommend(
      site,
      bundle({
        search: {
          ...bundle().search,
          periods: ['2026-09-29'],
          queries: [
            { query: 'erp dubai', periodEnd: '2026-09-29', clicks: 4, impressions: 340, ctr: 0.01, position: 8.2, prevClicks: 3, prevImpressions: 300, prevPosition: 9, page: 'https://northwind-erp.com/erp/', tracked: false, serpPosition: -1 },
            { query: 'tiny', periodEnd: '2026-09-29', clicks: 0, impressions: 3, ctr: 0, position: 9, prevClicks: 0, prevImpressions: 0, prevPosition: 0, page: '', tracked: false, serpPosition: -1 },
          ],
        },
      }),
    );
    const r = recs.find((x) => x.id === 'search:striking:erp dubai');
    expect(r?.priority).toBe('high');
    expect(r?.action).toMatchObject({ mode: 'keyword', prefill: { keyword: 'erp dubai', existingPageUrl: 'https://northwind-erp.com/erp/' } });
    expect(recs.some((x) => x.id === 'search:striking:tiny')).toBe(false);
  });

  // F-10 (prod review 2026-11-12): another company's address search and the client's own brand were advised as striking-distance wins
  it('never advises another website by its address, the own brand or a competitor, in any search list', () => {
    const q = (query: string, over: Record<string, unknown> = {}) => ({ query, periodEnd: '2026-11-09', clicks: 2, impressions: 264, ctr: 0.008, position: 7.2, prevClicks: 0, prevImpressions: 0, prevPosition: 0, page: '', tracked: false, serpPosition: -1, ...over });
    const branded = { ...site, brandNames: ['Northwind Trading'], competitors: ['rivalsoft.example'], services: ['ERP implementation'] } as unknown as SiteRow;
    const recs = recommend(
      branded,
      bundle({
        search: {
          ...bundle().search,
          periods: ['2026-11-09'],
          queries: [
            q('zylokey com'),
            q('northwind', { position: 4.7 }),
            q('northwind trading reviews'),
            q('rivalsoft erp'),
            q('erp implementation dubai'),
            q('zylo com pk', { position: 2, impressions: 500, ctr: 0.01 }),
            q('www zylo', { prevClicks: 20, clicks: 2 }),
          ],
          trends: [{ keyword: 'zylo.com', direction: 'rising', changePct: 120, rising: [] } as unknown as SiteBundle['search']['trends'][number]],
        },
      }),
    );
    const ids = recs.map((r) => r.id).filter((id) => id.startsWith('search:') || id.startsWith('content:trend'));
    expect(ids).toEqual(['search:striking:erp implementation dubai']);
  });

  it('drops an engine action that would write a page for another website, keeps its publish step', () => {
    const act = (type: string, keyword: string) => ({ source: 'site_tracker' as const, priority: 1, type, action: `Do it for ${keyword}`, why: 'w', keyword, url: null, receivedAt: '', apiBody: { mode: 'keyword', keyword } });
    const recs = recommend(site, bundle({ search: { ...bundle().search, snapshot: { receivedAt: '2026-11-10T06:00:00Z', gsc: { connected: true, property: 'sc-domain:northwind-erp.com', error: null }, ga4: { connected: true }, actions: [act('new_page', 'zylokey com'), act('publish', 'zylokey com'), act('new_page', 'erp for distributors')] } as unknown as SiteBundle['search']['snapshot'] } }));
    const ids = recs.map((r) => r.id).filter((id) => id.startsWith('engine:'));
    expect(ids).toEqual(expect.arrayContaining(['engine:site_tracker:publish:zylokey com', 'engine:site_tracker:new_page:erp for distributors']));
    expect(ids).not.toContain('engine:site_tracker:new_page:zylokey com');
  });

  // review S3 (2026-11-12): only runs that write or improve a page are gated; asking Google to index a page or two pages competing pass
  it('keeps engine actions that write nothing, whatever their keyword', () => {
    const act = (type: string, keyword: string) => ({ source: 'site_tracker' as const, priority: 1, type, action: `Check ${keyword}`, why: 'w', keyword, url: 'https://northwind-erp.com/x/', receivedAt: '', apiBody: null });
    const snapshot = { receivedAt: '2026-11-10T06:00:00Z', gsc: { connected: true, property: 'sc-domain:northwind-erp.com', error: null }, ga4: { connected: true }, actions: [act('index', 'zylokey com'), act('cannibalisation', 'zylokey com')] } as unknown as SiteBundle['search']['snapshot'];
    const ids = recommend(site, bundle({ search: { ...bundle().search, snapshot } })).map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(['engine:site_tracker:index:zylokey com', 'engine:site_tracker:cannibalisation:zylokey com']));
  });

  // F-06 (prod review 2026-11-12): engine actions and search lists offered a new paid page for searches the website already had a page for
  describe('a search the website already has a page for', () => {
    // CR26 (section 207): the live pages here are 90 days old, past the settle period (a page published 10 days ago now gets a wait card: cr26Settle.test.ts)
    const item = (keyword: string, status: string, over: Record<string, unknown> = {}) => ({ keyword, source: 'cadence', pageType: 'Service Page', rung: 0, ladderId: '', requestId: '', startedAt: new Date(Date.now() - 90 * 864e5).toISOString(), status, publishedUrl: '', publishedAt: '', week: '', existingPageUrl: '', ...over });
    const act = (keyword: string) => ({ source: 'ai_visibility' as const, priority: 1, type: 'answer_page', action: `Write the answer page for ${keyword}`, why: 'AI names others.', keyword, url: null, receivedAt: '', apiBody: { mode: 'keyword', keyword } });
    const withItems = (items: ReturnType<typeof item>[], actions: ReturnType<typeof act>[], extra: Partial<SiteBundle> = {}) =>
      bundle({ content: { ...bundle().content, items }, ai: { ...bundle().ai, report: { actions } as unknown as SiteBundle['ai']['report'] }, ...extra });

    it('a published page turns "write" into "Improve the existing page" with its address (same search, other word form)', () => {
      const recs = recommend(site, withItems([item('erp software uae', 'published', { publishedUrl: 'https://northwind-erp.com/erp-software-uae/' })], [act('ERP softwares UAE')]));
      const r = recs.find((x) => x.id.startsWith('engine:ai_visibility:answer_page:'))!;
      expect(r.title).toBe('Improve your page for "ERP softwares UAE"');
      expect(r.detail).toContain('You already have a page for this search');
      expect(r.action).toMatchObject({ label: 'Improve the existing page', mode: 'keyword', prefill: { existingPageUrl: 'https://northwind-erp.com/erp-software-uae/' } });
    });

    it('a draft to finish, a written page or one being written: no new page is offered', () => {
      for (const it of [item('erp pricing', 'not_ready'), item('erp pricing', 'written'), item('erp pricing', 'started', { startedAt: new Date(Date.now() - 2 * 36e5).toISOString() })]) {
        const recs = recommend(site, withItems([it], [act('erp pricing')]));
        expect(recs.some((x) => x.id.startsWith('engine:ai_visibility:'))).toBe(false);
      }
    });

    it('a failed or held run, or an old run that never finished, is not a page: the action stays', () => {
      for (const it of [item('erp pricing', 'failed'), item('erp pricing', 'held'), item('erp pricing', 'started')]) {
        const recs = recommend(site, withItems([it], [act('erp pricing')]));
        expect(recs.find((x) => x.id === 'engine:ai_visibility:answer_page:erp pricing')?.action).toMatchObject({ label: 'Write the answer page', mode: 'keyword' });
      }
    });

    it('a different search keeps its own new page', () => {
      const recs = recommend(site, withItems([item('erp software uae', 'published', { publishedUrl: 'https://northwind-erp.com/erp/' })], [act('crm software uae')]));
      expect(recs.find((x) => x.id === 'engine:ai_visibility:answer_page:crm software uae')?.action).toMatchObject({ label: 'Write the answer page' });
    });

    it('striking distance and rising searches with no ranking page improve the live page, and skip a page not yet live', () => {
      const q = (query: string) => ({ query, periodEnd: '2026-11-09', clicks: 2, impressions: 300, ctr: 0.01, position: 8, prevClicks: 0, prevImpressions: 0, prevPosition: 0, page: '', tracked: false, serpPosition: -1 });
      const recs = recommend(
        site,
        withItems([item('erp implementation dubai', 'published', { publishedUrl: 'https://northwind-erp.com/erp-implementation/' }), item('erp support dubai', 'written')], [], {
          search: {
            ...bundle().search,
            periods: ['2026-11-09'],
            queries: [q('erp implementation dubai'), q('erp support dubai')],
            trends: [
              { keyword: 'erp implementation dubai', direction: 'rising', changePct: 80, rising: [] },
              { keyword: 'erp support dubai', direction: 'rising', changePct: 80, rising: [] },
            ] as unknown as SiteBundle['search']['trends'],
          },
        }),
      );
      expect(recs.find((x) => x.id === 'search:striking:erp implementation dubai')?.action).toMatchObject({ label: 'Improve the existing page', prefill: { existingPageUrl: 'https://northwind-erp.com/erp-implementation/' } });
      // CR17-H (Q4): the rising-search item is the same issue as the striking one (one search, one page): one card, "also reported by" the trend
      expect(recs.find((x) => x.id === 'content:trend:erp implementation dubai')).toBeUndefined();
      expect(recs.find((x) => x.id === 'search:striking:erp implementation dubai')?.alsoFrom).toEqual(['Google Trends']);
      expect(recs.some((x) => x.id === 'search:striking:erp support dubai' || x.id === 'content:trend:erp support dubai')).toBe(false);
    });
  });

  it('asks to publish written pages and to route reports here', () => {
    const recs = recommend(
      site,
      bundle({
        reportsElsewhere: true,
        content: {
          ...bundle().content,
          items: [
            { keyword: 'erp pricing', source: 'cadence', pageType: 'Blog Post', rung: 0, ladderId: '', requestId: '', startedAt: new Date(Date.now() - 6 * 864e5).toISOString(), status: 'written', publishedUrl: '', publishedAt: '', week: '', existingPageUrl: '' },
            // S1-05: a cadence page run cancelled at its time limit left its row at `started`: there is no page to publish
            { keyword: 'dynamics ax dubai', source: 'cadence', pageType: 'Blog Post', rung: 0, ladderId: '', requestId: 'cad_x_1', startedAt: new Date(Date.now() - 6 * 864e5).toISOString(), status: 'started', publishedUrl: '', publishedAt: '', week: '', existingPageUrl: '' },
          ],
        },
      }),
    );
    expect(recs[0].priority).toBe('high');
    expect(recs.find((r) => r.id === 'setup:delivery')).toBeTruthy();
    expect(recs.find((r) => r.id === 'content:publish:erp pricing')?.action).toMatchObject({ mode: 'published', prefill: { keyword: 'erp pricing' } });
    expect(recs.find((r) => r.id === 'content:publish:dynamics ax dubai')).toBeUndefined();
  });

  it('the next ladder rung opens the ladder on the Pipeline page', () => {
    const rung = (keyword: string, status: string, pageNo: number) => ({ rung: 1, pageNo, keyword, supporting: [], pageType: 'Guide', targetUrl: '', pageExists: false, status, months: '1-2', latestPosition: null, previousPosition: null, bestPosition: null, lastChecked: null, history: [] });
    const recs = recommend(site, bundle({ rankings: { keywords: [], lineage: [], ladders: [{ ladderId: 'lad_1', headKeyword: 'erp dubai', country: 'United Arab Emirates', startDate: '', pages: 2, published: 0, rungs: [rung('erp cost dubai', 'writing', 1), rung('erp vendors dubai', 'planned', 2)] }] } }));
    expect(recs.find((r) => r.id === 'rank:next:lad_1')?.action).toEqual({ label: 'Open the ladder', page: 'pipeline/ladders/lad_1' });
  });

  // REP 3.3 (benchmark pass 2026-10-14): the list is no longer sorted by the hand-set priority, it is the one queue, ordered by
  // impact x confidence / effort (`@seo/shared/queue`). The guarantee these two tests keep is the new one.
  it('returns the one queue in its own order: blocking setup first, then by value, then whatever nothing measured', () => {
    const recs = recommend(site, bundle({ settings: { ...bundle().settings, readiness: { score: 20, missing: ['Author name'] } }, alerts: { alerts: [], checkins: [], checkinDue: true } }));
    expect(recs).toEqual(queueOrder(recs));
    // TR28-A (H3): a High item with no score sits in the ranked band, and inside a band every High comes before Medium / Low, then by value
    const band = (r: (typeof recs)[number]) => (r.score?.blocking ? 0 : orderBandOf(r) === 'ranked' ? 1 : 2);
    expect(recs.map(band)).toEqual([...recs.map(band)].sort());
    const ranked = recs.filter((r) => band(r) === 1);
    const hi = ranked.map((r) => (r.priority === 'high' ? 0 : 1));
    expect(hi).toEqual([...hi].sort());
    const values = ranked.filter((r) => r.priority !== 'high').map((r) => (r.score && r.score.ranked ? r.score.value : -1));
    expect(values).toEqual([...values].sort((a, b) => b - a));
  });

  it('gives every recommendation a score, and never a number without a basis', () => {
    const recs = recommend(site, bundle({ settings: { ...bundle().settings, readiness: { score: 20, missing: ['Author name'] } }, alerts: { alerts: [], checkins: [], checkinDue: true } }));
    expect(recs.length).toBeGreaterThan(0);
    for (const r of recs) {
      expect(r.score, r.id).toBeDefined();
      if (r.score && r.score.ranked) expect(r.score.basis.length, r.id).toBeGreaterThan(0);
      else if (r.score) expect(r.score.reason.length, r.id).toBeGreaterThan(0);
    }
  });
});

describe('AI growth owner steps (v4.12)', () => {
  const growth = (o: Record<string, unknown> = {}) => ({
    checkedAt: '', pagesChecked: 0, avgScore: null, pages: [], targets: [], entity: null, actions: [], alerts: [], pagesPerMonth: 2, writtenThisMonth: 0,
    submitted: { bing: { enabled: true, inAccount: true, submitted: 0, quota: null, error: '' }, indexnow: { keyUrl: 'https://northwind-erp.com/0123456789abcdef0123456789abcdef.txt', key: '0123456789abcdef0123456789abcdef', verified: false, submitted: 0, error: '' } },
    earned: [
      { url: 'https://gulfnews.com/x', title: 'Best providers', host: 'gulfnews.com', kind: 'list', citations: 3, engines: ['chatgpt'], questions: ['q'], mentionsUs: false, competitorsNamed: [], action: 'Ask', status: 'new', drafted: true, contactEmail: '', draft: { subject: 's', body: 'b' } },
      { url: 'https://cleartax.com/x', title: '', host: 'cleartax.com', kind: 'competitor', citations: 2, engines: [], questions: [], mentionsUs: false, competitorsNamed: [], action: '', status: 'new', drafted: true, contactEmail: '', draft: null },
      { url: 'https://reddit.com/x', title: '', host: 'reddit.com', kind: 'forum', citations: 1, engines: [], questions: [], mentionsUs: false, competitorsNamed: [], action: '', status: 'contacted', drafted: true, contactEmail: '', draft: null },
    ],
    ...o,
  });
  const withGrowth = (g: unknown) => { const b = bundle(); return bundle({ ai: { ...b.ai, growth: g as SiteBundle['ai']['growth'] } }); };
  it('asks for the IndexNow key file and to send the drafts that wait (not competitors, not the ones sent)', () => {
    const r = recommend(site, withGrowth(growth()));
    const inx = r.find((x) => x.id === 'ai:indexnow')!, out = r.find((x) => x.id === 'ai:outreach')!;
    expect(inx.detail).toContain('0123456789abcdef0123456789abcdef.txt');
    expect(inx.action?.page).toBe('ai');
    expect(out.title).toBe('1 outreach draft ready for pages AI cites');
    expect(out.evidence).toBe('gulfnews.com');
  });
  it('says nothing once the file is in place and every draft is sent', () => {
    const g = growth({ submitted: { bing: { enabled: true, inAccount: true, submitted: 0, quota: null, error: '' }, indexnow: { keyUrl: '', key: 'k', verified: true, submitted: 3, error: '' } } });
    (g.earned as { status: string }[])[0].status = 'contacted';
    const r = recommend(site, withGrowth(g));
    expect(r.some((x) => x.id === 'ai:indexnow' || x.id === 'ai:outreach')).toBe(false);
  });
  // site tasks (2026-10-28, app/docs/SITE_TASKS.md): a step done on the website (by our own check, before the weekly run saw it) or skipped is
  // not recommended again; an open one carries its key for the "I've done it, check now" button; a blocked AI search crawler is recommended
  const task = (key: string, state: 'todo' | 'done' | 'skipped', o: Partial<SiteTask> = {}): SiteTask => ({ key, kind: key === 'indexnow' ? 'indexnow' : key === 'ai_crawlers' ? 'ai_crawlers' : 'redirect', state, reopened: false, doneAt: null, lastCheck: null, severity: 'info', title: 't', detail: 'd', values: [], guide: 'g', guideVars: {}, skipped: null, ...o });
  it('site tasks: done or skipped steps are not recommended, open ones carry their key', () => {
    expect(recommend(site, withGrowth(growth()), [task('indexnow', 'done')]).some((x) => x.id === 'ai:indexnow')).toBe(false);
    expect(recommend(site, withGrowth(growth()), [task('indexnow', 'skipped')]).some((x) => x.id === 'ai:indexnow')).toBe(false);
    expect(recommend(site, withGrowth(growth()), [task('indexnow', 'todo')]).find((x) => x.id === 'ai:indexnow')?.taskKey).toBe('indexnow');
    // old callers (no tasks given) keep today's behaviour
    expect(recommend(site, withGrowth(growth())).find((x) => x.id === 'ai:indexnow')?.taskKey).toBe('indexnow');
  });
  it('site tasks: a blocked AI search crawler is a recommendation; Googlebot makes it high priority', () => {
    const crawl = task('ai_crawlers', 'todo', { title: 'Let AI search crawlers read your website', severity: 'warning', values: [{ label: 'The file to edit', value: 'x' }, { label: 'Rule that blocks Googlebot', value: 'Disallow: /' }] });
    const r = recommend(site, bundle(), [crawl]).find((x) => x.id === 'ai:crawlers')!;
    expect(r).toMatchObject({ taskKey: 'ai_crawlers', priority: 'high', evidence: 'Googlebot: Disallow: /' });
    expect(recommend(site, bundle(), [{ ...crawl, state: 'done' }]).some((x) => x.id === 'ai:crawlers')).toBe(false);
  });
  it('site tasks: a redirect done on the website leaves the backlink recommendations', () => {
    const b = bundle();
    const report = { receivedAt: '', alerts: [], gap: [], spammy: [], disavowFileId: null, prospectsCsvFileId: null, mentions: [], atRisk: [], drEnabled: false, reclaim: [{ brokenUrl: 'https://northwind-erp.com/old', status: 404, links: 3, domains: ['a.com'], redirectTo: 'https://northwind-erp.com/new' }] };
    const x = bundle({ backlinks: { ...b.backlinks, report } });
    expect(recommend(site, x, [task('redirect:northwind-erp.com/old', 'todo')]).find((r) => r.id.startsWith('bl:reclaim:'))?.taskKey).toBe('redirect:northwind-erp.com/old');
    expect(recommend(site, x, [task('redirect:northwind-erp.com/old', 'done')]).some((r) => r.id.startsWith('bl:reclaim:'))).toBe(false);
  });
  // R3-P3 (backlinks spec item 1): links from a page other websites link to, to the pages that sell: one card per page, resolved by its step
  it('R3-P3: bl:internal card per backlinked page while its step is to do', () => {
    const b = bundle();
    const internal = {
      at: '2026-12-08T07:30:00.000Z',
      pages: [
        { url: 'https://northwind-erp.com/blog/erp-guide', path: '/blog/erp-guide', title: 'ERP guide', domains: 4, dofollow: 3, links: [{ target: 'https://northwind-erp.com/services/erp', targetTitle: 'ERP services', anchor: 'ERP services', sentence: 'If you need help with this, see our page on ERP services.' }] },
        { url: 'https://northwind-erp.com/blog/empty', path: '/blog/empty', title: 'Empty', domains: 2, dofollow: 0, links: [] },
      ],
    };
    const x = bundle({ backlinks: { ...b.backlinks, latest: { lost: [], new: [], competitors: [], timeseries: [], coverage: null, anchors: null, pages: [], wins: [], relChanged: [], compNew: [], lists: [], internal } } });
    const open = recommend(site, x, [task('bl_internal:/blog/erp-guide', 'todo')]).filter((r) => r.id.startsWith('bl:internal:'));
    expect(open.map((r) => r.id)).toEqual(['bl:internal:/blog/erp-guide']);
    expect(open[0]!.taskKey).toBe('bl_internal:/blog/erp-guide');
    expect(open[0]!.category).toBe('backlinks');
    expect(open[0]!.title).toBe('Add links from /blog/erp-guide to the pages that sell');
    expect(open[0]!.detail).toContain('4 websites link here (3 dofollow)');
    expect(`${open[0]!.title} ${open[0]!.detail}`).not.toMatch(/[—–“”‘’…]|\.\.\./);
    expect(recommend(site, x, [task('bl_internal:/blog/erp-guide', 'done')]).some((r) => r.id.startsWith('bl:internal:'))).toBe(false);
  });
});

describe('actionFromApiBody', () => {
  it('maps the engine body to a pre-filled tool', () => {
    expect(actionFromApiBody({ mode: 'keyword', keyword: 'peppol uae', page_type: 'Guide-style Service Page', existing_page_url: 'https://x.com/p', receive: ['Keyword Report', 'Page Content'] }, 'Run')).toEqual({
      label: 'Run',
      mode: 'keyword',
      prefill: { keyword: 'peppol uae', pageType: 'Guide', existingPageUrl: 'https://x.com/p', receiveReport: true, receiveContent: true },
    });
    expect(actionFromApiBody({ mode: 'explode' }, 'x')).toBeUndefined();
    expect(actionFromApiBody(null, 'x')).toBeUndefined();
  });
});

// A16 (2026-10-23, AI visibility app audit): "AI names you in X%" is a finding only on enough answers, and it quotes its range
describe('A16: the low-visibility recommendation has a floor', () => {
  const ai = (samples: number) => ({ ...bundle().ai, runs: [{ ...bundle().ai.runs[0], mentionRate: 5, samples, answers: samples, mentionLo: null, mentionHi: null }] });
  // CR17-H (client report 2026-11-17, Q4): "AI names you in 0%" is a measure, not a step anyone can finish: it is the AI visibility page's KPI
  // and never a to-do (owner decision noted in HANDOFF_H.md). The A16 floor still decides what the AI page calls a finding.
  it('is never a to-do, on 9 answers or on 40', () => {
    expect(recommend(site, bundle({ ai: ai(9) })).some((r) => r.id === 'ai:low')).toBe(false);
    expect(recommend(site, bundle({ ai: ai(40) })).some((r) => r.id === 'ai:low')).toBe(false);
  });
});

// 2026-10-28 (devaicon.com on production): Recommendations told the client to "Run the first technical audit" while the autopilot was about to
// run it (they ran it by hand three hours before the autopilot's own), and to connect GA4 they had connected on Verification & Google.
describe('recommendations follow the autopilot and the GA4 rule', () => {
  const active = { ...site, verifiedAt: new Date(), trackingStatus: 'active' } as unknown as SiteRow;
  const fresh = (over: Partial<SiteBundle> = {}) => {
    const b = bundle();
    return bundle({ technical: { ...b.technical, audits: [] }, ai: { ...b.ai, runs: [] }, backlinks: { ...b.backlinks, snapshots: [] }, ...over });
  };
  const ids = (s: SiteRow, b: SiteBundle) => recommend(s, b).map((r) => r.id);
  it('a first audit, AI baseline or backlink check the autopilot runs is listed as scheduled (bottom, low), never as a manual step', () => {
    const r = recommend(active, fresh());
    expect(r.filter((x) => ['setup:audit', 'setup:ai', 'setup:backlinks'].includes(x.id))).toEqual([]);
    const audit = r.find((x) => x.id === 'auto:audit')!;
    expect(audit).toMatchObject({ priority: 'low', title: 'Your first technical audit is scheduled', action: { label: 'See when it runs', page: 'pipeline' }, secondary: { label: 'Run it now', mode: 'audit' } });
    expect(r.map((x) => x.id)).toEqual(expect.arrayContaining(['auto:audit', 'auto:ai', 'auto:backlinks']));
    // after every item that asks the client for something
    const lastTask = r.map((x) => x.id.startsWith('auto:')).lastIndexOf(false);
    expect(r.findIndex((x) => x.id.startsWith('auto:'))).toBeGreaterThan(lastTask);
  });
  it('a monitor switched off, or the pipeline paused: the manual step is offered', () => {
    const b = fresh();
    const off = bundle({ ...b, settings: { ...b.settings, monitors: { auditMonthly: false, aiVisibility: false, backlinks: false } as never } });
    expect(ids(active, off)).toEqual(expect.arrayContaining(['setup:audit', 'setup:ai', 'setup:backlinks']));
    expect(ids({ ...active, trackingStatus: 'paused' } as SiteRow, fresh())).toEqual(expect.arrayContaining(['setup:audit', 'setup:ai', 'setup:backlinks']));
  });
  it('re-audit: with the monthly audit on, only past the monthly cycle\'s own reach (about 90 days)', () => {
    const audit = (days: number) => [{ ...bundle().technical.audits[0], auditedAt: new Date(Date.now() - days * 864e5).toISOString() }];
    const at = (days: number, s: SiteRow) => ids(s, bundle({ technical: { ...bundle().technical, audits: audit(days) } })).includes('tech:stale');
    expect(at(90, active)).toBe(false);
    expect(at(96, active)).toBe(true);
    expect(at(50, site)).toBe(true);
  });
  it('GA4: a property confirmed after the report that said "off" is connected, not a step; a newer "off" report still asks', () => {
    const b = bundle();
    const snap = { receivedAt: '2026-10-25T19:59:03Z', gsc: { connected: true, property: 'sc-domain:northwind-erp.com' }, ga4: { connected: false, propertyId: null } } as never;
    const withCheck = (at: string) => bundle({ search: { ...b.search, snapshot: snap }, settings: { ...b.settings, tracking: { ...b.settings.tracking, ga4LiveCheck: { at, connected: true, propertyId: '560460806' } } } });
    expect(ids(active, withCheck('2026-10-26T15:29:43Z'))).not.toContain('setup:ga4');
    expect(ids(active, withCheck('2026-10-24T00:00:00Z'))).toContain('setup:ga4');
  });
});
