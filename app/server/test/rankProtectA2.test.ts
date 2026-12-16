// RANK PROTECTION A2 (2026-12-15, n8n/seo-agent/docs/rank-protect-2026-12-15/CONTRACTS.md C7, C9, C10, C11): the app server's side.
// Roles on the four routes, the decision checked against the current episode (409), a choice the engine did not offer (409), a refresh that
// snapshots the live page BEFORE the run starts and stores the run's request id, a refresh refused for credits (402, nothing stored), the
// decision cards (3 a week, one per search per episode, one per incident) and their webhook sent once per episode, off / shadow identical,
// Look after's limits and its pause, the kill switch, and the 12-month snapshot purge. Synthetic data only (example.* domains).
import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const ORG = '11111111-1111-4111-8111-1111111111a1';
const SITE = '11111111-1111-4111-8111-1111111111a2';
const DOMAIN = 'nova-a.example';
const SID = 'site_nova-a-example';
const SITES: Record<string, { id: string; orgId: string; domain: string; verifiedAt: Date | null; country: string | null }> = {
  [SITE]: { id: SITE, orgId: ORG, domain: DOMAIN, verifiedAt: new Date(), country: 'United Arab Emirates' },
};

type Row = Record<string, unknown>;
const st = vi.hoisted(() => ({
  role: 'member' as string | null,
  platform: false,
  tables: {} as Record<string, Record<string, unknown>[]>,
  cache: [] as Record<string, unknown>[] | null,
  admin: [] as Record<string, unknown>[],
  audits: [] as Record<string, unknown>[],
  emitted: [] as { type: string; data: Record<string, unknown> }[],
  order: [] as string[],
  runs: [] as { input: Record<string, unknown>; opts: Record<string, unknown> }[],
  enough: true,
  pg: { page_versions: [] as Record<string, unknown>[], rank_fall_notices: [] as Record<string, unknown>[] },
}));

vi.mock('../src/auth/access', () => ({
  siteAccess: vi.fn(async (_req: unknown, orgId: string, siteId: string, need: string) => {
    const rank: Record<string, number> = { viewer: 0, member: 1, admin: 2, owner: 3 };
    const err = (code: number, m: string) => Object.assign(new Error(m), { statusCode: code });
    if (!st.role || orgId !== ORG) throw err(404, 'Company not found');
    const site = SITES[siteId];
    if (!site) throw err(404, 'Website not found');
    if ((rank[st.role] ?? 0) < (rank[need] ?? 0)) throw err(403, 'Not allowed');
    return { org: { id: orgId, name: 'Nova', creditLimits: null }, site, role: st.role, user: { id: 'u1', email: 'a@nova-a.example' } };
  }),
  requireVerified: vi.fn((s: { verifiedAt: Date | null; domain: string }) => {
    if (!s.verifiedAt) throw Object.assign(new Error(`Verify that you own ${s.domain}`), { statusCode: 403 });
  }),
  requireUser: vi.fn(() => ({ id: 'u1', email: 'a@nova-a.example' })),
  isUuid: (v: unknown) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v),
  isPlatformAdmin: vi.fn(() => st.platform),
}));

vi.mock('../src/n8n/client', () => ({
  siteRows: vi.fn(async (table: string, domain: string) => (st.tables[table] ?? []).filter((r) => !r.domain || r.domain === domain)),
  rows: vi.fn(async (table: string) => {
    if (table === 'cache') {
      if (st.cache === null) throw new Error('n8n down');
      return st.cache;
    }
    return st.tables[table] ?? [];
  }),
  siteAdmin: vi.fn(async (body: Record<string, unknown>) => {
    st.admin.push(body);
    const t = (st.tables.rankProtect ??= []);
    const key = `${body.site_id}|${body.ladder_id || '_site'}`;
    let row = t.find((r) => r.key === key);
    if (!row) t.push((row = { key, site_id: body.site_id, ladder_id: body.ladder_id ?? '', mode: '' }));
    if (body.mode !== undefined) row.mode = body.mode;
    if (body.look_after !== undefined) {
      if (body.look_after && !row.look_after) row.look_after_since = new Date().toISOString();
      row.look_after = body.look_after;
      row.updated_by = body.by;
    }
    if (body.look_after_cap !== undefined) row.look_after_cap = body.look_after_cap;
    return { ok: true, action: 'rank_protect', affected: 1, error: null };
  }),
  ensureTable: vi.fn(async () => undefined),
  upsertRow: vi.fn(async (table: string, filters: { value: string }[], data: Record<string, unknown>) => {
    const t = (st.tables[table] ??= []);
    const i = t.findIndex((r) => r.key === filters[0]!.value);
    if (i >= 0) t[i] = { ...t[i], ...data };
    else t.push({ ...data });
  }),
  invalidateSite: vi.fn(),
}));

// drizzle conditions as predicates over the rows the fake database keeps (keyed by the schema's TS names)
vi.mock('drizzle-orm', async (orig) => {
  const real = (await orig()) as Record<string, unknown>;
  const keyOf = (col: unknown, row: Row) => Object.keys(row).find((k) => (col as { name?: string })?.name === k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)) ?? '';
  return {
    ...real,
    eq: (col: unknown, v: unknown) => (row: Row) => row[keyOf(col, row)] === v,
    lt: (col: unknown, v: Date) => (row: Row) => (row[keyOf(col, row)] as Date).getTime() < v.getTime(),
    and: (...ps: ((r: Row) => boolean)[]) => (row: Row) => ps.every((p) => p(row)),
  };
});
vi.mock('../src/db', async () => {
  const schema = await vi.importActual<typeof import('../src/db/schema')>('../src/db/schema');
  const tableOf = (t: unknown) => (t === schema.pageVersions ? st.pg.page_versions : t === schema.rankFallNotices ? st.pg.rank_fall_notices : []);
  let n = 0;
  const pick = (rows: Row[], cols?: Record<string, unknown>) => (cols ? rows.map((r) => Object.fromEntries(Object.keys(cols).map((k) => [k, r[k]]))) : rows);
  return {
    schema,
    db: {
      query: { sites: { findFirst: vi.fn(async () => SITES[SITE]) } },
      insert: (t: unknown) => ({
        values: (v: Row | Row[]) => {
          const list: Row[] = (Array.isArray(v) ? v : [v]).map((x) => ({ id: `id-${++n}`, fetchedAt: new Date(), createdAt: new Date(), ...x }));
          const store = tableOf(t);
          let conflictFree = false;
          const run = () => {
            const added: Row[] = [];
            for (const x of list) {
              if (conflictFree && t === schema.rankFallNotices && store.some((y) => y.siteId === x.siteId && y.stateKey === x.stateKey && y.episode === x.episode)) continue;
              store.push(x);
              if (t === schema.pageVersions) st.order.push('snapshot');
              added.push(x);
            }
            return added;
          };
          const chain = {
            onConflictDoNothing: () => ((conflictFree = true), chain),
            returning: async (cols?: Record<string, unknown>) => pick(run(), cols),
          };
          return chain;
        },
      }),
      select: (cols?: Record<string, unknown>) => ({
        from: (t: unknown) => ({
          where: async (p: (r: Row) => boolean) => pick(tableOf(t).filter(p), cols),
        }),
      }),
      delete: (t: unknown) => ({
        where: (p: (r: Row) => boolean) => {
          const store = tableOf(t);
          const gone = store.filter(p);
          for (const g of gone) store.splice(store.indexOf(g), 1);
          const out = Promise.resolve(gone) as Promise<Row[]> & { returning: () => Promise<Row[]> };
          out.returning = async () => gone.map((g) => ({ id: g.id }));
          return out;
        },
      }),
      update: (t: unknown) => ({
        set: (v: Row) => ({
          where: async (p: (r: Row) => boolean) => {
            for (const r of tableOf(t).filter(p)) Object.assign(r, v);
          },
        }),
      }),
    },
  };
});
vi.mock('../src/services/audit', () => ({ audit: vi.fn(async (_r: unknown, _o: unknown, e: Record<string, unknown>) => void st.audits.push(e)) }));
vi.mock('../src/services/admin/settings', () => ({ settingsRow: vi.fn(async () => ({ creditValueUsd: 0.05, markup: 3 })) }));
vi.mock('../src/services/billing', () => ({
  quoteCredits: (usd: number) => Math.ceil((usd * 3) / 0.05),
  creditCheck: vi.fn(async () => (st.enough ? { enough: true, needed: 57, available: 500, reason: null } : { enough: false, needed: 57, available: 10, reason: 'balance' })),
  refusalMessage: () => 'This refresh needs 57 credits and the company has 10.',
  usageSince: vi.fn(async () => ({ autopilot: 0, onDemand: 0 })),
  monthStartUtc: () => new Date('2026-12-01T00:00:00Z'),
}));
vi.mock('../src/services/verify', () => ({
  fetchPublicText: vi.fn(async (url: string, max: number) => {
    st.order.push(`fetch:${max}`);
    return { status: 200, text: `<html><head><title>ERP in Dubai</title><meta name="description" content="Our ERP page"></head><body><h1>ERP</h1><main>Text of ${url}</main></body></html>` };
  }),
}));
vi.mock('../src/services/runs', () => ({
  estimateCost: vi.fn(async () => 0.95),
  createRunWithMeta: vi.fn(async (_a: unknown, input: Record<string, unknown>, opts: Record<string, unknown>) => {
    st.order.push('run');
    st.runs.push({ input, opts });
    return { run: { id: `run-${st.runs.length}`, status: 'accepted', requestId: `req-${st.runs.length}`, quotedCredits: 57, error: null }, replayed: false };
  }),
}));
vi.mock('../src/services/webhooks', () => ({ emit: vi.fn(async (_o: unknown, _s: unknown, ev: { type: string; data: Record<string, unknown> }[]) => (st.emitted.push(...ev), ev.length)) }));

const { rankProtectRoutes } = await import('../src/routes/rankProtect');
const rp = await import('../src/services/rankProtect');

let app: FastifyInstance;
beforeAll(async () => {
  app = Fastify();
  app.setErrorHandler((err: Error & { statusCode?: number; code?: string }, _req, reply) => reply.status(err.statusCode ?? 500).send({ error: err.message, code: err.code }));
  await app.register(rankProtectRoutes);
});
afterAll(() => app.close());

// ---------------- fixtures ----------------
const NOW = Date.now();
const iso = (daysAgo: number) => new Date(NOW - daysAgo * 864e5).toISOString();
function state(i: number, over: Row = {}): Row {
  return {
    key: `${SID}|kw ${i}|2784`, site_id: SID, domain: DOMAIN, keyword: `erp service ${i} dubai`, location_code: 2784, ladder_id: i === 0 ? 'lad_erp' : '', rung: i === 0 ? 4 : null,
    target_url: `https://${DOMAIN}/erp-${i}`, holder_url: '', site_url: `https://${DOMAIN}/erp-${i}`, displaced: false, earned: true,
    state: 'lost', state_since: iso(40), prev_state: 'holding', hold_reason: '', episode: `ep-${i}`, episode_at: iso(40), band: 'top10', baseline: 4, baseline_src: 'gsc',
    site_position: 0, target_position: 0, g_position: 31, g_impressions: 100, g_days: 14, g_prev_position: 4, g_prev_impressions: 500 + i * 100,
    share: null, share_prev: null, diagnosis: 'D7', diagnosis_sure: 'sure', diagnosis_json: '{}',
    choices_json: JSON.stringify([{ choice: 'leave', suggested: false }, { choice: 'refresh', suggested: true }, { choice: 'replan', suggested: false }, { choice: 'stop', suggested: false }, { choice: 'snooze', suggested: false }]),
    incident: '', tier: 2, action: '', action_at: '', action_ref: '', outcome: '', outcome_at: '', attempts: 0, events_json: '[]',
    basis_json: JSON.stringify({ clean_n: 3, g_thin: false, first_bad_at: iso(40).slice(0, 10) }), mode: 'on', updated_at: iso(1), ...over,
  };
}
const switchOn = (mode = 'on') => (st.tables.rankProtect = [{ key: `${SID}|_site`, site_id: SID, ladder_id: '', mode }]);
const base = `/api/orgs/${ORG}/sites/${SITE}`;
const decideReq = (body: Row) => app.inject({ method: 'POST', url: `${base}/rank/decision`, payload: body });
const log = { warn: vi.fn() };

beforeEach(() => {
  st.role = 'member';
  st.platform = false;
  st.tables = { keywordState: [state(0)], rankDecisions: [], ladders: [{ domain: DOMAIN, ladder_id: 'lad_erp', rung: 4, keyword: 'erp service 0 dubai', country: 'United Arab Emirates' }] };
  switchOn();
  st.cache = [];
  st.admin = [];
  st.audits = [];
  st.emitted = [];
  st.order = [];
  st.runs = [];
  st.enough = true;
  log.warn.mockClear();
  st.pg.page_versions = [];
  st.pg.rank_fall_notices = [];
});

// ---------------- routes and roles ----------------
describe('rank protection A2: routes and roles', () => {
  it('the switch is for platform admins only, read back and audited', async () => {
    const no = await app.inject({ method: 'PATCH', url: `${base}/rank/mode`, payload: { mode: 'shadow' } });
    expect(no.statusCode).toBe(403);
    st.platform = true;
    const r = await app.inject({ method: 'PATCH', url: `${base}/rank/mode`, payload: { mode: 'shadow', readCap: 20 } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ ok: true, mode: 'shadow' });
    expect(st.admin[0]).toMatchObject({ action: 'rank_protect', site_id: SID, mode: 'shadow', read_cap: 20 });
    expect(st.audits).toEqual([expect.objectContaining({ action: 'site.rank_mode', details: { mode: 'shadow', readCap: 20 } })]);
    expect((await app.inject({ method: 'PATCH', url: `${base}/rank/mode`, payload: { mode: 'loud' } })).statusCode).toBe(400);
  });

  it('a viewer cannot decide; a member can', async () => {
    st.role = 'viewer';
    expect((await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'leave' })).statusCode).toBe(403);
    st.role = 'member';
    const r = await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'leave' });
    expect(r.statusCode).toBe(200);
    expect(st.tables.rankDecisions).toEqual([expect.objectContaining({ key: `${state(0).key}|ep-0`, choice: 'leave', by: 'u1', request_id: '' })]);
    expect(st.audits).toEqual([expect.objectContaining({ action: 'site.rank_decision' })]);
  });

  it('Look after: owner / admin only, only while on, only once the main keyword earned the top 10', async () => {
    const url = `${base}/ladders/lad_erp/look-after`;
    expect((await app.inject({ method: 'PATCH', url, payload: { on: true } })).statusCode).toBe(403);
    st.role = 'admin';
    const r = await app.inject({ method: 'PATCH', url, payload: { on: true, cap: 2 } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ ladderId: 'lad_erp', on: true, cap: 2 });
    expect(st.audits).toEqual([expect.objectContaining({ action: 'site.rank_look_after' })]);
    st.tables.keywordState = [state(0, { baseline: 18 })];
    expect((await app.inject({ method: 'PATCH', url, payload: { on: true } })).json()).toMatchObject({ code: 'not_earned' });
    switchOn('shadow');
    expect((await app.inject({ method: 'PATCH', url, payload: { on: true } })).json()).toMatchObject({ code: 'rank_protect_off' });
  });

  it('keyword states: a client reads them only when on; shadow is our trial (platform admins only), off reads nothing', async () => {
    const get = () => app.inject({ method: 'GET', url: `${base}/data/rank-states` });
    const on = (await get()).json();
    expect(on.mode).toBe('on');
    expect(on.states).toHaveLength(1);
    expect(on.states[0]).toMatchObject({ keyword: 'erp service 0 dubai', choices: ['leave', 'refresh', 'replan', 'stop', 'snooze'], suggested: 'refresh', needsDecision: true });
    switchOn('shadow');
    expect((await get()).json()).toMatchObject({ mode: 'off', states: [] });
    st.platform = true;
    expect((await get()).json()).toMatchObject({ mode: 'shadow', states: [expect.objectContaining({ keyword: 'erp service 0 dubai' })] });
    st.platform = false;
    switchOn('off');
    expect((await get()).json()).toMatchObject({ mode: 'off', states: [] });
  });
});

// ---------------- decisions ----------------
describe('rank protection A2: the decision', () => {
  it('409 when the episode is no longer the current one, or the choice was not offered', async () => {
    expect((await decideReq({ state_key: state(0).key, episode: 'ep-old', choice: 'leave' })).json()).toMatchObject({ code: 'episode_changed' });
    expect((await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'remind' })).json()).toMatchObject({ code: 'choice_not_offered' });
    st.tables.keywordState = [state(0, { choices_json: JSON.stringify([{ choice: 'fix', task: 'page_fix', suggested: true }, { choice: 'snooze', suggested: false }]), diagnosis: 'D1' })];
    expect((await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh' })).json()).toMatchObject({ code: 'choice_not_offered' });
    expect(st.tables.rankDecisions).toEqual([]);
  });

  it('refresh: the live page is snapshotted (1 MB cap) BEFORE the run starts; the decision keeps the run\'s request id and credits', async () => {
    const r = await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh', acknowledge: ['w1'] });
    expect(r.json()).toMatchObject({ decision: { choice: 'refresh' } });
    expect(r.statusCode).toBe(200);
    expect(st.order).toEqual(['fetch:1048576', 'snapshot', 'run']);
    expect(st.runs[0]!.input).toMatchObject({ mode: 'keyword', keyword: 'erp service 0 dubai', existingPageUrl: `https://${DOMAIN}/erp-0` });
    expect(st.runs[0]!.opts).toMatchObject({ startedBy: 'person', acknowledge: ['w1'] });
    expect(st.pg.page_versions[0]).toMatchObject({ url: `https://${DOMAIN}/erp-0`, title: 'ERP in Dubai', h1: 'ERP', metaDescription: 'Our ERP page', requestId: 'req-1', gscJson: expect.objectContaining({ g_position: 31, baseline: 4 }) });
    expect(st.tables.rankDecisions![0]).toMatchObject({ choice: 'refresh', request_id: 'req-1', credits: 57 });
    expect(r.json()).toMatchObject({ run: { id: 'run-1', quotedCredits: 57 } });
    // the same fall is not refreshed twice
    expect((await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh' })).json()).toMatchObject({ code: 'already_refreshed' });
  });

  it('refresh without enough credits: 402 before anything is read, stored or started', async () => {
    st.enough = false;
    const r = await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh' });
    expect(r.statusCode).toBe(402);
    expect(st.order).toEqual([]);
    expect(st.pg.page_versions).toEqual([]);
    expect(st.tables.rankDecisions).toEqual([]);
  });

  it('a refresh the engine says must wait (a page settling, an update rolling out) is refused with its date', async () => {
    st.tables.keywordState = [state(0, { choices_json: JSON.stringify([{ choice: 'leave' }, { choice: 'refresh', blocked: 'update', until: '2026-12-30' }]) })];
    const r = await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh' });
    expect(r.json()).toMatchObject({ code: 'refresh_waits' });
    expect(r.json().error).toContain('2026-12-30');
    expect(st.order).toEqual([]);
  });

  it('snooze is 2 weeks; replan answers with where the ladder is planned again', async () => {
    await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'snooze' });
    const until = Date.parse(String(st.tables.rankDecisions![0]!.until));
    expect(Math.round((until - Date.now()) / 864e5)).toBe(14);
    const r = await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'replan' });
    expect(r.json()).toMatchObject({ replan: { ladderId: 'lad_erp', page: 'pipeline/ladders/lad_erp' } });
  });
});

// ---------------- cards, webhook, off / shadow ----------------
describe('rank protection A2: decision cards and the webhook', () => {
  it('at most 3 cards a week, most impressions lost first; the webhook is sent once per card and episode', async () => {
    st.tables.keywordState = [0, 1, 2, 3, 4].map((i) => state(i));
    const site = SITES[SITE] as never;
    const org = { id: ORG, name: 'Nova' } as never;
    let s = await rp.rankProtectState(site, { fresh: true });
    expect(await rp.openRankFalls(org, site, s)).toBe(3);
    expect(st.emitted.map((e) => (e.data.fall as Row).keyword)).toEqual(['erp service 4 dubai', 'erp service 3 dubai', 'erp service 2 dubai']);
    expect(st.emitted[0]).toMatchObject({ type: 'rank.decision_needed', data: { url: expect.stringContaining(`/o/${ORG}/sites/${SITE}/`) } });
    // a second weekly report: nothing new opens, nothing is sent again
    s = await rp.rankProtectState(site, { fresh: true });
    expect(await rp.openRankFalls(org, site, s)).toBe(0);
    expect(st.emitted).toHaveLength(3);
    const items = await rp.rankFallNeedsYou(site);
    expect(items).toHaveLength(3);
    expect(items[2]!.detail).toContain('2 more searches need a decision');
    for (const i of items) expect(`${i.title} ${i.detail}`).not.toMatch(/[—‘’“”]|\.\.\./);
  });

  it('searches that fell together are one card (an incident)', async () => {
    st.tables.keywordState = [1, 2, 3].map((i) => state(i, { incident: `${SID}:2026-11-05` }));
    const site = SITES[SITE] as never;
    expect(await rp.openRankFalls({ id: ORG, name: 'Nova' } as never, site, await rp.rankProtectState(site))).toBe(1);
    const items = await rp.rankFallNeedsYou(site);
    expect(items).toEqual([expect.objectContaining({ kind: 'rank_fall', title: '3 searches fell in the same 2 weeks' })]);
  });

  it('a decided fall has no card; off and shadow show nothing and hold nothing (identical)', async () => {
    const site = SITES[SITE] as never;
    await rp.openRankFalls({ id: ORG, name: 'Nova' } as never, site, await rp.rankProtectState(site));
    expect(await rp.rankFallNeedsYou(site)).toHaveLength(1);
    expect(await rp.rankHeldFor(site)).toMatchObject({ ladders: new Set(['lad_erp']) });
    await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'leave' });
    expect(await rp.rankFallNeedsYou(site)).toEqual([]);
    for (const mode of ['off', 'shadow']) {
      switchOn(mode);
      expect(await rp.rankFallNeedsYou(site)).toEqual([]);
      expect(await rp.rankHeldFor(site)).toBeNull();
      expect(await rp.openRankFalls({ id: ORG, name: 'Nova' } as never, site, await rp.rankProtectState(site))).toBe(0);
    }
  });

  it('the kill switch (or an unreadable one) opens nothing and refreshes nothing', async () => {
    const site = SITES[SITE] as never;
    st.cache = [{ key: 'rp:kill', value: 'true' }];
    await rp.afterSiteTracker({ id: ORG, name: 'Nova' } as never, site, log);
    expect(st.emitted).toEqual([]);
    st.cache = null;
    await rp.afterSiteTracker({ id: ORG, name: 'Nova' } as never, site, log);
    expect(st.emitted).toEqual([]);
    expect(st.runs).toEqual([]);
  });
});

// ---------------- Look after ----------------
describe('rank protection A2: Look after this ladder', () => {
  const org = { id: ORG, name: 'Nova' } as never;
  const deps = () => ({
    owner: async () => ({ id: 'owner-1', email: 'o@nova-a.example' }) as never,
    start: rp.startRefresh,
    write: async (site: unknown, d: Row) => {
      const key = `${d.stateKey}|${d.episode}`;
      (st.tables.rankDecisions ??= []).push({ key, state_key: d.stateKey, episode: d.episode, choice: d.choice, by: d.by, at: new Date().toISOString(), request_id: d.requestId, note: d.note });
      void site;
      return {} as never;
    },
    pause: vi.fn(async () => undefined),
  });
  const lookAfterOn = (over: Row = {}) => st.tables.rankProtect!.push({ key: `${SID}|lad_erp`, site_id: SID, ladder_id: 'lad_erp', look_after: true, look_after_cap: 1, look_after_since: iso(200), ...over });

  it('refreshes a large lasting fall (D7, sure) with autopilot billing and a decision by look_after; at most once a month', async () => {
    lookAfterOn();
    const site = SITES[SITE] as never;
    const d = deps();
    const r = await rp.lookAfterTick(org, site, await rp.rankProtectState(site), log, d);
    expect(log.warn.mock.calls).toEqual([]);
    expect(r.acted).toEqual(['lad_erp']);
    expect(st.order).toEqual(['fetch:1048576', 'snapshot', 'run']);
    expect(st.runs[0]!.opts).toMatchObject({ startedBy: 'auto' });
    expect(st.tables.rankDecisions![0]).toMatchObject({ choice: 'refresh', by: 'look_after', request_id: 'req-1', note: `look_after ladder=lad_erp page=https://${DOMAIN}/erp-0` });
    // a new fall of the same search in the same month: the month's cap is used
    st.tables.keywordState = [state(0, { episode: 'ep-0b' })];
    expect((await rp.lookAfterTick(org, site, await rp.rankProtectState(site), log, d)).acted).toEqual([]);
  });

  it('never acts on a cause that is not sure, a small fall, or Google figures too thin', async () => {
    lookAfterOn();
    const site = SITES[SITE] as never;
    for (const over of [{ diagnosis_sure: 'likely' }, { diagnosis: 'D4' }, { state: 'slipping', site_position: 14, g_position: 14 }, { basis_json: JSON.stringify({ g_thin: true }) }]) {
      st.tables.keywordState = [state(0, over)];
      expect((await rp.lookAfterTick(org, site, await rp.rankProtectState(site), log, deps())).acted).toEqual([]);
    }
    expect(st.runs).toEqual([]);
  });

  it('pauses itself (and asks) after 2 refreshes that did not bring the page back', async () => {
    lookAfterOn({ look_after_cap: 4 });
    st.tables.rankDecisions = [
      { key: 'a', state_key: 'k', episode: 'e1', choice: 'refresh', by: 'look_after', at: iso(120), request_id: 'r-a', note: 'look_after ladder=lad_erp page=https://nova-a.example/x' },
      { key: 'b', state_key: 'k', episode: 'e2', choice: 'refresh', by: 'look_after', at: iso(60), request_id: 'r-b', note: 'look_after ladder=lad_erp page=https://nova-a.example/y' },
    ];
    st.tables.keywordState = [state(0), state(9, { action_ref: 'r-a', outcome: 'not_back' }), state(8, { action_ref: 'r-b', outcome: 'cant_tell' })];
    const site = SITES[SITE] as never;
    const d = deps();
    const r = await rp.lookAfterTick(org, site, await rp.rankProtectState(site), log, d);
    expect(r).toEqual({ acted: [], paused: ['lad_erp'] });
    expect(d.pause).toHaveBeenCalled();
    // the paused row asks the client (Needs you)
    expect(rp.lookAfterPausedItems({ switchRows: [{ ladder_id: 'lad_erp', look_after: false, updated_by: rp.LOOK_AFTER_PAUSED_BY }] })).toEqual([expect.objectContaining({ kind: 'rank_fall', ladderId: 'lad_erp' })]);
  });
});

// ---------------- snapshots ----------------
describe('rank protection A2: page snapshots (C11)', () => {
  it('a snapshot older than 12 months is removed by the daily job; a newer one stays', async () => {
    st.pg.page_versions.push({ id: 'old', fetchedAt: new Date(NOW - 400 * 864e5) }, { id: 'new', fetchedAt: new Date(NOW - 30 * 864e5) });
    expect(await rp.purgeOldPageVersions(new Date(NOW))).toBe(1);
    expect(st.pg.page_versions.map((r) => r.id)).toEqual(['new']);
  });

  it('a refused run start removes its snapshot', async () => {
    const runs = await import('../src/services/runs');
    vi.mocked(runs.createRunWithMeta).mockRejectedValueOnce(Object.assign(new Error('Check this first'), { statusCode: 409 }));
    const r = await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh' });
    expect(r.statusCode).toBe(409);
    expect(st.pg.page_versions).toEqual([]);
    expect(st.tables.rankDecisions).toEqual([]);
  });
});
