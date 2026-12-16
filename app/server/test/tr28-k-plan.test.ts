// TR28-K M19 (tester report 2026-11-28, both sites): "Run the research to get your plan" under a finished research. Production: the searches
// shown are those of research runs 13297 / 13298 (12 Nov), our team's Trial runs; their reports (the only place the 10-step plan is kept)
// carry summary.trial = true, so a client's report list leaves them out and the page had no plan. The overview now carries the plan of the
// run whose searches it shows. Synthetic data (example.* domains); the engine and the database are fakes.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, selects: [] as unknown[], plan: [] as unknown[] | null, fail: false }));

vi.mock('../src/auth/access', () => ({ isPlatformAdmin: vi.fn(() => false) }));
vi.mock('../src/n8n/client', () => ({
  siteRows: vi.fn(async (table: string, domain: string) => (st.tables[table] ?? []).filter((r) => r.domain === domain)),
  rows: vi.fn(async () => []),
  siteAdmin: vi.fn(),
  invalidateSite: vi.fn(),
}));
vi.mock('../src/db', async () => {
  const chain = (where: unknown[]) => {
    const c = {
      from: () => c,
      where: (w: unknown) => (where.push(w), c),
      orderBy: () => c,
      limit: async () => {
        if (st.fail) throw new Error('db down');
        return st.plan ? [{ plan: st.plan }] : [];
      },
    };
    return c;
  };
  return { db: { select: vi.fn((cols: unknown) => (st.selects.push(cols), chain([]))) }, schema: await import('../src/db/schema') };
});
vi.mock('../src/services/admin/settings', () => ({ settingsRow: vi.fn(async () => ({ creditValueUsd: 0.05, markup: 3 })) }));
vi.mock('../src/services/billing', () => ({ quoteCredits: () => 54 }));
vi.mock('../src/services/runs', () => ({ estimateCost: vi.fn(async () => 0.94) }));
// A3: the refresh line and the "what changed" card read their own rows (services/kiRefresh.ts); this test counts the plan's read only
vi.mock('../src/services/kiRefresh', () => ({ kiRefreshView: vi.fn(async () => ({ auto: false, nextAt: null })), kiChangesFor: vi.fn(async () => ({ research: null, competitors: null })) }));

const { kiOverview } = await import('../src/services/kiData');
const { kiCache } = await import('../src/services/ki');

const D = 'client-a.example';
const site = { id: '00000000-0000-0000-0000-0000000000a2', domain: D, brandNames: [] } as never;
const PLAN = [{ action_id: 'a1', kind: 'refresh', title: 'Improve your page for "erp partner dubai"', why: 'You show up at 14', target: `https://${D}/erp`, credits: 40 }];
const kw = (i: number) => ({ domain: D, site_id: 'site_x', market: 'AE-en', keyword: `erp search ${i}`, kw_key: `k${i}`, gate: 'pass', verdict: 'hard', is_head: true, cluster_id: `c${i}`, run_id: '13297', fetched_at: '2026-11-12T13:50:00Z' });
const run = { domain: D, site_id: 'site_x', run_id: '13297', kind: 'keyword_research', market: 'AE-en', mode: 'trial', status: 'partial', reason: '', started_at: '2026-11-12T13:29:34Z', finished_at: '2026-11-12T13:50:25Z', sections_json: '[]', counts_json: '{"plan":10}' };

beforeEach(() => {
  kiCache.clear();
  st.tables = { kiKeywords: [kw(1), kw(2), kw(3)], kiRuns: [run], kiCompetitors: [], kiGaps: [] };
  st.selects = [];
  st.plan = PLAN;
  st.fail = false;
});
const stOn = { mode: 'on', visible: true, killed: false, admin: false, maxCompetitors: 5 } as never;

describe('TR28-K M19: the plan of the shown research reaches the client', () => {
  it('a client (not a platform admin) gets the plan of run 13297 with the overview, though its report is a Trial one', async () => {
    const o = await kiOverview(site, null, 'owner', stOn);
    expect(o.plan).toEqual(PLAN);
    expect(st.selects.length).toBe(1);
  });
  it('no rows shown, no plan read', async () => {
    st.tables.kiKeywords = [];
    const o = await kiOverview(site, null, 'owner', stOn);
    expect(o.plan).toBeUndefined();
    expect(st.selects.length).toBe(0);
  });
  it('a database error leaves the plan out (the page falls back to the report it may open), never a failed page', async () => {
    st.fail = true;
    const o = await kiOverview(site, null, 'owner', stOn);
    expect(o.plan).toBeUndefined();
    expect(o.summary?.keywords.total).toBe(3);
  });
  it('not visible: nothing is read', async () => {
    const o = await kiOverview(site, null, 'owner', { ...(stOn as object), visible: false } as never);
    expect(o.plan).toBeUndefined();
    expect(st.selects.length).toBe(0);
  });
});
