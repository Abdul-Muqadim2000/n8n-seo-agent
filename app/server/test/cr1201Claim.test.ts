import { describe, expect, it, vi } from 'vitest';
import { AIC, aiClaimAlertNow, aiClaimSheetOf, deriveSiteTasks, type SiteTask } from '@seo/shared';
import type { SiteRow } from '../src/db/schema';
import { recommend, type SiteBundle } from '../src/services/recommendations';
import { aiClaimsReading, claimPayloadAfter, runSiteTaskCheck } from '../src/services/siteTasks';

// CR1201-CLAIM (client report 2026-12-01, devaicon.com issues 2 and 4), anonymised (ClientD, client-d.example). Production on 2026-12-01: the
// Recommendations page showed "Correct what AI says: Devaicon has 18+ years of expertise, 550+ projects" (the client had already changed its
// website) and "Correct what AI says: Devaicon offers Open edX services" (true: it is in its facts, services and navigation). The report
// actions below are the stored ones of run ai_20261127 (old format: words only).

const t = vi.hoisted(() => ({ web: {} as Record<string, { status: number; text: string } | null> }));
vi.hoisted(() => {
  process.env.LOG_LEVEL = 'silent';
  process.env.SITE_TASK_JOBS = 'false';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_API_KEY = 'test-only';
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/services/verify', async (orig) => {
  const real = await orig<typeof import('../src/services/verify')>();
  return {
    ...real,
    fetchPublicText: vi.fn(async (url: string) => {
      const r = url in t.web ? t.web[url] : { status: 404, text: 'not found' };
      return r ? { status: r.status, text: r.text, finalUrl: url, headers: {} } : null;
    }),
  };
});

const site = {
  id: 's1', domain: 'client-d.example', trackingStatus: 'active', keywords: [], brandNames: ['ClientD', 'client-d.example'], business: 'We help businesses grow with AI, automation, and enterprise software.',
  services: ['automation', 'software development', 'cloud and Microsoft enterprise systems', 'custom AI solutions', 'managed IT support', 'Open edX services', 'Open edX hosting'],
  businessFacts: 'Offices in Sharjah (UAE) and Multan (Pakistan)\nA journey of 5 years with 100+ projects and 20+ tech partnerships\nISO 27001 certified\nAWS partner\nClientD provides Open edX services: development and customization, hosting, and upgrades',
} as unknown as SiteRow;
const Q = 'What is ClientD (client-d.example) and what services does it offer?';
const WHY = (fact: string) => `Claude states this; the fact on file is "${fact}". State the right fact plainly on the About and service pages, in the Organization schema and on the profiles AI reads (Google Business Profile, LinkedIn, directories).`;
const actions = [
  { source: 'ai_visibility' as const, priority: 1, type: 'accuracy', action: 'Correct what AI says: ClientD has 18+ years of expertise, 550+ projects', why: WHY('A journey of 5 years with 100+ projects'), keyword: null, url: null, receivedAt: '2026-11-27T01:10:00.000Z', apiBody: null },
  { source: 'ai_visibility' as const, priority: 1, type: 'accuracy', action: 'Correct what AI says: ClientD offers Open edX services', why: WHY('Services listed do not include Open edX'), keyword: null, url: null, receivedAt: '2026-11-27T01:10:00.000Z', apiBody: null },
];

function bundle(): SiteBundle {
  return {
    search: { connection: { tracked: true, status: 'active', gscProperty: 'sc-domain:client-d.example', ga4PropertyId: '1', lastRunAt: null, lastStatus: null, keywords: [], reportsToThisApp: true }, snapshot: null, metrics: [], queries: [], periods: [], trends: [] },
    rankings: { ladders: [], keywords: [], lineage: [] },
    content: { items: [], cadence: { pagesPerWeek: 1, status: 'active' }, caseStudies: [], profile: null, readiness: { score: 100, missing: [] }, generated: [] },
    technical: { audits: [], findings: [], selectedAuditId: null },
    ai: { runs: [], latest: null, daily: [], promptsMax: null, prompts: [], segments: null, panel: null, answers: [], growth: null, report: { actions } },
    backlinks: { snapshots: [], latest: null, refs: [], imports: [], linkGraph: null, prospects: [], report: null },
    alerts: { alerts: [], checkins: [], checkinDue: false },
    settings: { tracking: { tracked: true, status: 'active', gscProperty: 'x', ga4PropertyId: '1', lastRunAt: null, lastStatus: null, keywords: [], reportsToThisApp: true }, monitors: null, cadence: null, profile: null, readiness: { score: 100, missing: [] } },
    rankNext: null,
    reportsElsewhere: false,
  } as unknown as SiteBundle;
}
const accuracy = (tasks?: SiteTask[]) => recommend(site, bundle(), tasks).filter((r) => r.id.startsWith('engine:ai_visibility:accuracy'));
// the stored AI visibility row of 27 Nov (perception_json), read with the facts on file now
const visRow = { checked_at: '2026-11-27T01:03:00.000Z', run_kind: 'full', perception_json: JSON.stringify({ fact_check: 'checked', issues: [
  { text: 'ClientD has 18+ years of expertise, 550+ projects → A journey of 5 years with 100+ projects', engines: ['Claude'], questions: [Q], new: true },
  { text: 'ClientD offers Open edX services → Services listed do not include Open edX', engines: ['Claude'], questions: [Q], new: true }] }) };
const page = (body: string) => ({ status: 200, text: `<html><body><nav><a href="/about-clientd">About us</a><a href="/whatwedo">What we do</a></nav><main>${body}</main><p>${'ClientD builds AI, automation, cloud and enterprise software for organisations across banking, retail, manufacturing and the public sector. '.repeat(3)}</p></body></html>` });

describe('CR1201-CLAIM: the accuracy cards on production data (issue 4 then issue 2)', () => {
  it('the true Open edX claim has no card; the 18+ claim keeps one (fails before the fix: both cards were shown)', () => {
    const recs = accuracy();
    expect(recs.map((r) => r.title)).toEqual(['Correct what AI says: ClientD has 18+ years of expertise, 550+ projects']);
    expect(recs[0].detail).toContain('Your facts say "A journey of 5 years with 100+ projects"');
    expect(recs[0].detail).not.toMatch(/weekly/i);
  });

  it('the AI visibility reading keeps only the 18+ claim, with its words to look for', () => {
    const r = aiClaimsReading(site, visRow as never, [])!;
    expect(r.listed).toHaveLength(2);   // both claims are listed: the Open edX one our judge drops ends as 'facts' if a step was ever stored for it
    expect(r.claims.map((c) => [c.claim, c.markers.map((m) => m.text), c.cadence])).toEqual([['ClientD has 18+ years of expertise, 550+ projects', ['18+ years', '550+ projects'], 'monthly']]);
    expect(aiClaimsReading(site, visRow as never, null)).toBeNull();   // the facts could not be read: no claim is judged, a stored step keeps its state
  });

  it('our check of the client\'s pages: the corrected website (production 2026-12-01) is clean; an old about page is named', async () => {
    const r = aiClaimsReading(site, visRow as never, [])!;
    const payload = { markers: r.claims[0].markers, pages: ['https://client-d.example/whatwedo'] };
    t.web = { 'https://client-d.example/': page('<h1>ClientD</h1><p>A journey of 5 years with 100+ projects.</p>'), 'https://client-d.example/about-clientd': page('<h2>About</h2><p>5 years, 100+ projects.</p>'), 'https://client-d.example/whatwedo': page('<p>Services</p>') };
    const clean = await runSiteTaskCheck('client-d.example', 'ai_claim', payload);
    expect(clean).toMatchObject({ ok: true, reached: true });
    expect(clean.message).toBe('None of the 3 pages we read says it any more.');
    t.web['https://client-d.example/about-clientd'] = page('<h2>18+ <b>Years</b> of Expertise</h2><p>550+ Successful Projects</p>');
    const still = await runSiteTaskCheck('client-d.example', 'ai_claim', payload);
    expect(still).toMatchObject({ ok: false, reached: true });
    expect(still.message).toContain('Your website still says "18+ years" on /about-clientd. AI assistants read it there. Change it on that page.');
    t.web = {};
    expect(await runSiteTaskCheck('client-d.example', 'ai_claim', payload)).toMatchObject({ ok: false, reached: false });
  });

  it('the card after a clean check: waiting for the AI, with the date Claude asks again; still on the website: where', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T10:00:00Z'));
    try {
      const inputs = { domain: site.domain, indexnow: null, access: null, reclaim: null, aiClaims: aiClaimsReading(site, visRow as never, []) };
      const key = AIC.key('ClientD has 18+ years of expertise, 550+ projects');
      const stored = (ok: boolean, message: string) => [{ key, kind: 'ai_claim' as const, payload: ok ? { cleanSince: '2026-12-02T09:00:00.000Z' } : {}, lastCheck: { at: '2026-12-02T09:00:00.000Z', ok, by: 'daily' as const, message }, doneAt: ok ? '2026-12-02T09:00:00.000Z' : null, skippedAt: null, skippedBy: null, createdAt: '2026-12-02T08:00:00.000Z' }];
      const waiting = accuracy(deriveSiteTasks(inputs, stored(true, 'None of the 3 pages we read says it any more.')));
      expect(waiting[0].taskKey).toBe(key);
      expect(waiting[0].detail).toContain('Your website no longer says it (checked 2 Dec). AI answers change after the assistants read your site again. Claude is asked this question once a month, next on 4 Dec.');
      const onSite = accuracy(deriveSiteTasks(inputs, stored(false, 'Your website still says "18+ years" on /about-clientd. AI assistants read it there. Change it on that page.')));
      expect(onSite[0].detail).toContain('Your website still says "18+ years" on /about-clientd.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('the AI visibility page turns the run alert of the true claim into an info line that says why, and keeps the 18+ one (production alerts of 27 Nov)', () => {
    const sheet = aiClaimSheetOf(site, null, null);
    expect(aiClaimAlertNow('AI states something wrong about you (Claude): ClientD offers Open edX services → Services listed do not include Open edX', sheet)?.text).toBe('No longer counted as wrong: AI said "ClientD offers Open edX services". Nothing in your facts on file says otherwise.');
    expect(aiClaimAlertNow('AI states something wrong about you (Claude): ClientD has 18+ years of expertise, 550+ projects → A journey of 5 years with 100+ projects', sheet)).toBeNull();
    expect(aiClaimAlertNow('1 of 59 AI answers is missing this time.', sheet)).toBeNull();
  });

  it('the step remembers when our check first found the pages clean, and forgets it when the words come back', () => {
    const now = new Date('2026-12-02T09:00:00.000Z');
    expect(claimPayloadAfter({ claim: 'x' }, true, now)).toEqual({ claim: 'x', cleanSince: '2026-12-02T09:00:00.000Z' });
    expect(claimPayloadAfter({ claim: 'x', cleanSince: '2026-11-30T09:00:00.000Z' }, true, now)).toBeNull();
    expect(claimPayloadAfter({ claim: 'x', cleanSince: '2026-11-30T09:00:00.000Z' }, false, now)).toEqual({ claim: 'x' });
  });
});
