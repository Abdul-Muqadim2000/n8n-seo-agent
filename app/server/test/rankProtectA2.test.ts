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
  warnings: [] as { id: string; code: string; title: string }[],
  cards: [{ id: 'lad_erp', status: 'fell', archived: false }] as { id: string; status: string; archived?: boolean }[],
  deleted: [] as { table: string; filters: unknown }[],
  txQueries: 0 as number,
  pg: { page_versions: [] as Record<string, unknown>[], rank_fall_notices: [] as Record<string, unknown>[], rank_refreshes: [] as Record<string, unknown>[], runs: [] as Record<string, unknown>[] },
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
  deleteRows: vi.fn(async (table: string, filters: { columnName: string; value: string }[]) => {
    st.deleted.push({ table, filters });
    const t = st.tables[table] ?? [];
    st.tables[table] = t.filter((r) => !filters.every((f) => String(r[f.columnName]) === f.value));
    return true;
  }),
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
    inArray: (col: unknown, vs: unknown[]) => (row: Row) => vs.includes(row[keyOf(col, row)]),
    desc: (col: unknown) => col,
  };
});
vi.mock('../src/db', async () => {
  const schema = await vi.importActual<typeof import('../src/db/schema')>('../src/db/schema');
  const tableOf = (t: unknown) =>
    t === schema.pageVersions ? st.pg.page_versions : t === schema.rankFallNotices ? st.pg.rank_fall_notices : t === schema.rankRefreshes ? st.pg.rank_refreshes : t === schema.runs ? st.pg.runs : [];
  let n = 0;
  const pick = (rows: Row[], cols?: Record<string, unknown>) =>
    cols ? rows.map((r) => Object.fromEntries(Object.keys(cols).map((k) => [k, k === 'size' ? String(r.html ?? '').length : r[k]]))) : rows;
  const LIVE = ['planned', 'starting', 'started'];
  // chainable select: .where(p) is awaitable and has orderBy / limit (no-ops here; the rows are kept in insertion order)
  const chain = (rows: () => Row[]) => {
    const c = {
      orderBy: () => c,
      limit: () => c,
      then: (ok: (v: Row[]) => unknown, no?: (e: unknown) => unknown) => Promise.resolve().then(rows).then(ok, no),
      catch: (no: (e: unknown) => unknown) => Promise.resolve().then(rows).catch(no),
    };
    return c;
  };
  const db = {
      query: {
        sites: { findFirst: vi.fn(async () => SITES[SITE]) },
        organizations: { findFirst: vi.fn(async () => ({ id: ORG, name: 'Nova', creditLimits: null })) },
      },
      // the lock's own connection (REVIEW_VERIFY L-6): its queries are counted, so a test sees they ran on `tx`, not on the pool
      transaction: async <T,>(fn: (tx: unknown) => Promise<T>) =>
        fn({
          execute: async () => undefined,
          select: (...a: unknown[]) => ((st.txQueries = (st.txQueries ?? 0) + 1), (db.select as (...x: unknown[]) => unknown)(...a)),
          insert: (...a: unknown[]) => ((st.txQueries = (st.txQueries ?? 0) + 1), (db.insert as (...x: unknown[]) => unknown)(...a)),
          update: (...a: unknown[]) => ((st.txQueries = (st.txQueries ?? 0) + 1), (db.update as (...x: unknown[]) => unknown)(...a)),
        }),
      insert: (t: unknown) => ({
        values: (v: Row | Row[]) => {
          const list: Row[] = (Array.isArray(v) ? v : [v]).map((x) => ({ id: `id-${++n}`, fetchedAt: new Date(), createdAt: new Date(), updatedAt: new Date(), reason: '', requestId: '', runId: null, credits: null, dueAt: null, ...x }));
          const store = tableOf(t);
          let conflictFree = false;
          const run = () => {
            const added: Row[] = [];
            for (const x of list) {
              if (conflictFree && t === schema.rankFallNotices && store.some((y) => y.siteId === x.siteId && y.stateKey === x.stateKey && y.episode === x.episode)) continue;
              // the partial unique index rank_refreshes_live_idx
              if (t === schema.rankRefreshes && LIVE.includes(String(x.status)) && store.some((y) => y.siteId === x.siteId && y.stateKey === x.stateKey && y.episode === x.episode && LIVE.includes(String(y.status)))) {
                if (conflictFree) continue;
                throw new Error('duplicate key value violates unique constraint "rank_refreshes_live_idx"');
              }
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
          where: (p: (r: Row) => boolean) => chain(() => pick(tableOf(t).filter(p), cols)),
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
          where: (p: (r: Row) => boolean) => {
            const hit = tableOf(t).filter(p);
            for (const r of hit) Object.assign(r, v);
            const out = Promise.resolve(undefined) as Promise<unknown> & { returning: () => Promise<Row[]> };
            out.returning = async () => hit.map((r) => ({ id: r.id }));
            return out;
          },
        }),
      }),
  };
  return { schema, db };
});
vi.mock('../src/services/pipeline', () => ({ ladderCards: vi.fn(async () => st.cards) }));
vi.mock('../src/services/consistency', async (orig) => ({
  ...(await orig<typeof import('../src/services/consistency')>()),
  runWarnings: vi.fn(async () => st.warnings),
  assertConsistent: (w: { id: string }[], ack: readonly string[] = []) => {
    const open = w.filter((x) => !ack.includes(x.id));
    if (open.length) throw Object.assign(new Error('Check this first'), { statusCode: 409, code: 'confirm_needed' });
    return { ids: [], codes: [] };
  },
}));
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
    const run = { id: `run-${st.runs.length}`, status: 'accepted', requestId: `req-${st.runs.length}`, quotedCredits: 57, error: null };
    st.pg.runs.push({ ...run });
    return { run, replayed: false };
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
  st.pg.rank_refreshes = [];
  st.pg.runs = [];
  st.warnings = [];
  st.deleted = [];
  st.cards = [{ id: 'lad_erp', status: 'fell', archived: false }];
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
    // review M3: no card is open before the job opened it (the one gate); the choices are still served
    expect(on.states[0]).toMatchObject({ keyword: 'erp service 0 dubai', choices: ['leave', 'refresh', 'replan', 'stop', 'snooze'], suggested: 'refresh', needsDecision: false });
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
  let clock = Date.now();
  const deps = (pages: { logs: Row[] | null; watch: Row[] | null } = { logs: [], watch: [] }) => ({
    owner: async () => ({ id: 'owner-1', email: 'o@nova-a.example' }) as never,
    start: rp.startRefresh,
    pause: vi.fn(async () => undefined),
    pages: async () => pages,
    now: () => clock,
  });
  const lookAfterOn = (over: Row = {}) => st.tables.rankProtect!.push({ key: `${SID}|lad_erp`, site_id: SID, ladder_id: 'lad_erp', look_after: true, look_after_cap: 1, look_after_since: iso(200), ...over });
  beforeEach(() => {
    clock = Date.now();
  });

  it('plans a refresh of a large lasting fall (D7, sure) 48 hours ahead; it starts when due with autopilot billing and a decision by look_after; at most once a month', async () => {
    lookAfterOn();
    const site = SITES[SITE] as never;
    const d = deps();
    const r = await rp.lookAfterTick(org, site, await rp.rankProtectState(site), log, d);
    expect(log.warn.mock.calls).toEqual([]);
    expect(r.planned).toEqual(['lad_erp']);
    // C7.3: nothing is fetched or started yet; the plan is visible (and skippable) on the screens
    expect(st.order).toEqual([]);
    expect(st.pg.rank_refreshes).toEqual([expect.objectContaining({ status: 'planned', by: 'look_after', ladderId: 'lad_erp' })]);
    const data = (await app.inject({ method: 'GET', url: `${base}/data/rank-states` })).json();
    expect(data.lookAfter[0].planned).toMatchObject({ keyword: 'erp service 0 dubai' });
    expect(data.states[0]).toMatchObject({ needsDecision: false, planned: expect.objectContaining({ id: st.pg.rank_refreshes[0]!.id }) });
    // not due yet: nothing starts
    expect((await rp.lookAfterDue(log, d)).started).toEqual([]);
    clock += 49 * 3600_000;
    expect((await rp.lookAfterDue(log, d)).started).toHaveLength(1);
    expect(st.order).toEqual(['fetch:1048576', 'snapshot', 'run']);
    expect(st.runs[0]!.opts).toMatchObject({ startedBy: 'auto' });
    expect(st.tables.rankDecisions![0]).toMatchObject({ choice: 'refresh', by: 'look_after', request_id: 'req-1', note: `look_after ladder=lad_erp page=https://${DOMAIN}/erp-0` });
    expect(st.pg.rank_refreshes[0]).toMatchObject({ status: 'started', requestId: 'req-1' });
    // a new fall of the same search in the same month: the month's cap is used
    st.tables.keywordState = [state(0, { episode: 'ep-0b' })];
    expect((await rp.lookAfterTick(org, site, await rp.rankProtectState(site), log, d)).planned).toEqual([]);
  });

  it('a planned refresh can be skipped before it starts (member); the card opens instead and nothing is started', async () => {
    lookAfterOn();
    const site = SITES[SITE] as never;
    const d = deps();
    await rp.lookAfterTick(org, site, await rp.rankProtectState(site), log, d);
    const id = String(st.pg.rank_refreshes[0]!.id);
    st.role = 'viewer';
    expect((await app.inject({ method: 'POST', url: `${base}/rank/planned/${'1'.repeat(8)}-1111-4111-8111-111111111111/skip` })).statusCode).toBe(403);
    st.role = 'member';
    st.pg.rank_refreshes[0]!.id = '22222222-2222-4222-8222-222222222222';
    const r = await app.inject({ method: 'POST', url: `${base}/rank/planned/22222222-2222-4222-8222-222222222222/skip` });
    expect(r.statusCode).toBe(200);
    void id;
    expect(st.pg.rank_refreshes[0]).toMatchObject({ status: 'skipped', reason: 'client_skipped' });
    expect(st.emitted).toHaveLength(1);
    clock += 49 * 3600_000;
    expect((await rp.lookAfterDue(log, d)).started).toEqual([]);
    expect(st.runs).toEqual([]);
    expect(st.audits).toEqual([expect.objectContaining({ action: 'site.rank_look_after_skip' })]);
  });

  it('a planned refresh whose fall was answered, or that can no longer act, is dropped with its reason when due', async () => {
    lookAfterOn();
    const site = SITES[SITE] as never;
    const d = deps();
    await rp.lookAfterTick(org, site, await rp.rankProtectState(site), log, d);
    // an announced Google update since the plan: the engine blocks the refresh
    st.tables.keywordState = [state(0, { choices_json: JSON.stringify([{ choice: 'leave' }, { choice: 'refresh', blocked: 'update', until: '2026-12-30' }]) })];
    clock += 49 * 3600_000;
    expect((await rp.lookAfterDue(log, d)).dropped).toHaveLength(1);
    expect(st.pg.rank_refreshes[0]).toMatchObject({ status: 'dropped', reason: 'update' });
    expect(st.runs).toEqual([]);
  });

  it('H4 / M7: never during an update or settle period (the engine blocks the refresh, or its Look-after flag says why)', async () => {
    lookAfterOn();
    const site = SITES[SITE] as never;
    const cases: [Row, string][] = [
      [{ choices_json: JSON.stringify([{ choice: 'leave' }, { choice: 'refresh', blocked: 'settle', until: '2026-12-30' }]) }, 'settle'],
      [{ choices_json: JSON.stringify([{ choice: 'leave' }, { choice: 'refresh', look_after: false, look_after_why: 'update' }]) }, 'update'],
      [{ choices_json: JSON.stringify([{ choice: 'leave' }, { choice: 'refresh', look_after: false, look_after_why: 'incident' }]) }, 'incident'],
    ];
    for (const [over, code] of cases) {
      st.tables.keywordState = [state(0, over)];
      expect((await rp.lookAfterTick(org, site, await rp.rankProtectState(site), log, deps())).planned).toEqual([]);
      const data = (await app.inject({ method: 'GET', url: `${base}/data/rank-states` })).json();
      expect(data.lookAfter[0].now).toBe(code);
    }
    expect(st.pg.rank_refreshes).toEqual([]);
  });

  it('never overwrites the client\'s own edit (Page Watch saw the page change after our last publish) and waits 60 days after our own publish', async () => {
    lookAfterOn();
    const site = SITES[SITE] as never;
    const page = `https://${DOMAIN}/erp-0`;
    const edited = deps({ logs: [{ published_url: page, published_at: iso(120) }], watch: [{ url: page, last_change_at: iso(30) }] });
    expect((await rp.lookAfterTick(org, site, await rp.rankProtectState(site), log, edited)).planned).toEqual([]);
    const ours = deps({ logs: [{ published_url: page, published_at: iso(20) }], watch: [] });
    expect((await rp.lookAfterTick(org, site, await rp.rankProtectState(site), log, ours)).planned).toEqual([]);
    const unread = deps({ logs: null, watch: [] });
    expect((await rp.lookAfterTick(org, site, await rp.rankProtectState(site), log, unread)).planned).toEqual([]);
    // the card opens for the client instead (the job after the weekly report)
    expect(await rp.openRankFalls(org, site, await rp.rankProtectState(site))).toBe(1);
  });

  it('M6: fails closed when the decisions cannot be read (no plan, no card, the decision route answers 503)', async () => {
    lookAfterOn();
    const site = SITES[SITE] as never;
    const n8n = await import('../src/n8n/client');
    const real = vi.mocked(n8n.siteRows).getMockImplementation()!;
    vi.mocked(n8n.siteRows).mockImplementation(async (table: string, domain: string) => {
      if (table === 'rankDecisions') throw new Error('n8n down');
      return (await real(table as never, domain, {} as never)) as never;
    });
    try {
      const s = await rp.rankProtectState(site);
      expect(s.decisionsUnread).toBe(true);
      expect((await rp.lookAfterTick(org, site, s, log, deps())).planned).toEqual([]);
      expect(await rp.openRankFalls(org, site, s)).toBe(0);
      expect((await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'leave' })).json()).toMatchObject({ code: 'decisions_unread' });
    } finally {
      vi.mocked(n8n.siteRows).mockImplementation(real);
    }
  });

  it('never acts on a cause that is not sure, a small fall, or Google figures too thin', async () => {
    lookAfterOn();
    const site = SITES[SITE] as never;
    for (const over of [{ diagnosis_sure: 'likely' }, { diagnosis: 'D4' }, { state: 'slipping', site_position: 14, g_position: 14 }, { basis_json: JSON.stringify({ g_thin: true }) }]) {
      st.tables.keywordState = [state(0, over)];
      expect((await rp.lookAfterTick(org, site, await rp.rankProtectState(site), log, deps())).planned).toEqual([]);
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
    expect(r).toEqual({ planned: [], paused: ['lad_erp'] });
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

// ---------------- the review's fix round (REVIEW_APP M1-M9, L1-L11; REVIEW_SEO H4, M5) ----------------
describe('rank protection fix round: decisions', () => {
  const site = SITES[SITE] as never;
  const org = { id: ORG, name: 'Nova' } as never;

  it('M2: a refresh whose run failed does not lock the fall: its row is marked failed, the decision row removed, the card and a new refresh are open again', async () => {
    await rp.openRankFalls(org, site, await rp.rankProtectState(site));
    expect((await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh' })).statusCode).toBe(200);
    expect((await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh' })).json()).toMatchObject({ code: 'already_refreshed' });
    // the engine fails the run later (credits refunded by the cost sync)
    st.pg.runs[0]!.status = 'failed';
    const data = (await app.inject({ method: 'GET', url: `${base}/data/rank-states` })).json();
    expect(st.pg.rank_refreshes[0]).toMatchObject({ status: 'failed', reason: 'run_failed' });
    expect(st.deleted).toEqual([expect.objectContaining({ table: 'rankDecisions' })]);
    expect(st.tables.rankDecisions).toEqual([]);
    expect(data.states[0]).toMatchObject({ needsDecision: true, decision: null, refreshFailed: expect.objectContaining({ requestId: 'req-1' }) });
    // a new attempt is a new run (never the failed one replayed)
    const again = await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh' });
    expect(again.statusCode).toBe(200);
    expect(st.runs).toHaveLength(2);
    expect(st.runs[1]!.opts.idempotency).not.toEqual(st.runs[0]!.opts.idempotency);
  });

  it('M2: an engine that refuses at start (a failed run) frees the fall at once: the next try starts a new run', async () => {
    const runs = await import('../src/services/runs');
    vi.mocked(runs.createRunWithMeta).mockImplementationOnce(async () => ({ run: { id: 'run-x', status: 'failed', requestId: 'req-x', quotedCredits: 57, error: null } as never, replayed: false }));
    const r = await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh' });
    expect(r.json()).toMatchObject({ code: 'engine_refused' });
    expect(st.pg.page_versions).toEqual([]);
    expect((await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh' })).statusCode).toBe(200);
  });

  it('M9: two people deciding at once: the refresh that started is never overwritten by another choice', async () => {
    const [a, b] = await Promise.all([decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh' }), decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'leave' })]);
    const codes = [a.statusCode, b.statusCode];
    expect(codes).toContain(200);
    if (a.statusCode === 200) {
      // the refresh won: the leave was refused and the decision row is still the refresh
      expect(b.json()).toMatchObject({ code: 'already_refreshed' });
      expect(st.tables.rankDecisions).toEqual([expect.objectContaining({ choice: 'refresh', request_id: 'req-1' })]);
    }
    // whatever the order, a started refresh is never replaced by a later non-refresh choice
    expect((await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'stop' })).json()).toMatchObject({ code: 'already_refreshed' });
    expect(st.tables.rankDecisions!.find((d) => d.choice === 'refresh')).toMatchObject({ request_id: 'req-1' });
  });

  it('M4: "Plan it again" stores nothing until its re-plan run starts', async () => {
    const r = await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'replan' });
    expect(r.statusCode).toBe(200);
    expect(r.json().decision).toBeNull();
    expect(st.tables.rankDecisions).toEqual([]);
    expect(await rp.recordReplan(SITES[SITE] as never, 'u1', { state_key: String(state(0).key), episode: 'ep-0' }, 'req-replan')).toBe(true);
    expect(st.tables.rankDecisions).toEqual([expect.objectContaining({ choice: 'replan', request_id: 'req-replan', by: 'u1' })]);
    // a stale card stores nothing
    expect(await rp.recordReplan(SITES[SITE] as never, 'u1', { state_key: String(state(0).key), episode: 'ep-old' }, 'req-2')).toBe(false);
  });

  it('M4: a ladder that cannot be planned again (won: its main keyword holds) is not offered as a re-plan: a new ladder for this search instead', async () => {
    st.cards = [{ id: 'lad_erp', status: 'won' }];
    const r = await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'replan' });
    expect(r.json()).toEqual({ decision: null, replan: null });
    expect(st.tables.rankDecisions).toEqual([]);
  });

  it('M5: an empty engine list offers nothing (no fallback refresh); a watch row with no fall cannot be decided', async () => {
    st.tables.keywordState = [state(0, { state: 'watch', diagnosis: 'D7', choices_json: '[]', tier: 1 })];
    expect((await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh' })).json()).toMatchObject({ code: 'choice_not_offered' });
    expect((await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'leave' })).json()).toMatchObject({ code: 'choice_not_offered' });
    st.tables.keywordState = [state(0, { diagnosis: '', choices_json: '' })];
    expect((await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'stop' })).json()).toMatchObject({ code: 'choice_not_offered' });
    expect(st.runs).toEqual([]);
  });

  it('L2: "Remind me on" the last day the picker offers works at any hour (a bare date is that day at 09:00 UTC)', () => {
    const now = Date.parse('2026-12-16T07:30:00Z');
    const last = new Date(now + 60 * 864e5).toISOString().slice(0, 10);
    expect(rp.remindUntilOf(last, now)).toEqual({ until: `${last}T09:00:00.000Z` });
    expect(rp.remindUntilOf(`${last}T09:00:00.000Z`, now)).toEqual({ until: `${last}T09:00:00.000Z` });
    expect(rp.remindUntilOf(new Date(now + 61 * 864e5).toISOString().slice(0, 10), now)).toEqual({ bad: true });
    expect(rp.remindUntilOf('2026-12-01', now)).toEqual({ bad: true });
  });

  it('L3: "Remind me after the update" waits for the update\'s own end on the remind choice, not 2 weeks', async () => {
    st.tables.keywordState = [state(0, { diagnosis: 'D5', diagnosis_json: JSON.stringify({ reason_args: { end: '' } }), choices_json: JSON.stringify([{ choice: 'remind', suggested: true, until: '2027-01-20' }, { choice: 'leave' }, { choice: 'snooze' }]) })];
    expect((await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'remind' })).statusCode).toBe(200);
    expect(st.tables.rankDecisions![0]).toMatchObject({ choice: 'remind', until: '2027-01-20T00:00:00.000Z' });
  });

  it('L4: the answer says whether a copy of the page was kept (a page we could not read keeps none)', async () => {
    const v = await import('../src/services/verify');
    vi.mocked(v.fetchPublicText).mockResolvedValueOnce(null as never);
    const r = await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh' });
    expect(r.json()).toMatchObject({ run: { snapshotStored: false } });
  });

  it('L5: a refresh that started but whose decision row could not be written still answers its run; the next read writes the row', async () => {
    const n8n = await import('../src/n8n/client');
    vi.mocked(n8n.upsertRow).mockRejectedValueOnce(new Error('n8n write failed'));
    const r = await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh' });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ run: { id: 'run-1', decisionSaved: false } });
    expect(st.tables.rankDecisions).toEqual([]);
    await rp.rankProtectState(site, { fresh: true });
    expect(st.tables.rankDecisions).toEqual([expect.objectContaining({ choice: 'refresh', request_id: 'req-1' })]);
  });

  it('L11: a start that needs a "Check this first" answer fetches and stores nothing; the answered retry fetches once', async () => {
    st.warnings = [{ id: 'w1', code: 'page.x', title: 'Check this first' }];
    expect((await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh' })).json()).toMatchObject({ code: 'confirm_needed' });
    expect(st.order).toEqual([]);
    expect(st.pg.rank_refreshes[0]).toMatchObject({ status: 'not_started', reason: 'confirm_needed' });
    expect((await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh', acknowledge: ['w1'] })).statusCode).toBe(200);
    expect(st.order).toEqual(['fetch:1048576', 'snapshot', 'run']);
    expect(st.pg.page_versions).toHaveLength(1);
  });
});

describe('rank protection fix round: one card gate, suppression, the copy of the page', () => {
  const site = SITES[SITE] as never;
  const org = { id: ORG, name: 'Nova' } as never;
  const get = () => app.inject({ method: 'GET', url: `${base}/data/rank-states` });

  it('M3: Rankings and the ladder page show only the cards the job opened (at most 3), none under the kill switch', async () => {
    st.tables.keywordState = [0, 1, 2, 3, 4].map((i) => state(i));
    // before the job: no card anywhere
    expect((await get()).json().states.filter((v: Row) => v.needsDecision)).toEqual([]);
    await rp.openRankFalls(org, site, await rp.rankProtectState(site));
    const open = (await get()).json().states.filter((v: Row) => v.needsDecision).map((v: Row) => v.keyword);
    expect(open).toEqual(expect.arrayContaining(['erp service 4 dubai', 'erp service 3 dubai', 'erp service 2 dubai']));
    expect(open).toHaveLength(3);
    st.cache = [{ key: 'rp:kill', value: 'true' }];
    expect((await get()).json().states.filter((v: Row) => v.needsDecision)).toEqual([]);
    expect(await rp.rankFallNeedsYou(site)).toEqual([]);
  });

  it('L8: a client reads no kill switch, no tier, no basis, and events without person ids; our team reads them', async () => {
    st.cache = [{ key: 'rp:kill', value: 'true' }];
    st.tables.keywordState = [state(0, { incident: `${SID}:2026-11-05`, events_json: JSON.stringify([{ at: '2026-12-01', kind: 'decision', choice: 'leave', by: 'user-uuid-123', secret: 'x' }]) })];
    const c = (await get()).json();
    expect(c.killed).toBe(false);
    expect(c.states[0]).toMatchObject({ tier: null, basis: {}, incident: '2026-11-05', events: [{ at: '2026-12-01', kind: 'decision', choice: 'leave', by: 'client' }] });
    st.platform = true;
    const a = (await get()).json();
    expect(a.killed).toBe(true);
    expect(a.states[0]).toMatchObject({ tier: 2, incident: `${SID}:2026-11-05` });
  });

  it('L9: a held search is matched in its own market, not the website\'s', async () => {
    st.tables.keywordState = [state(0, { location_code: 2682, keyword: 'erp software riyadh' })];
    const held = (await rp.rankHeldFor(SITES[SITE] as never))!;
    expect(held.searches[0]).toMatchObject({ keyword: 'erp software riyadh', market: 'Saudi Arabia' });
  });

  it('M1: a snoozed fall keeps its ladder held for the suppression (as the cadence holds it)', async () => {
    await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'snooze' });
    expect((await rp.rankHeldFor(site))!.ladders.has('lad_erp')).toBe(true);
    const v = (await get()).json().states[0];
    expect(v).toMatchObject({ needsDecision: false, waitUntil: expect.any(String) });
    await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'leave' });
    expect((await rp.rankHeldFor(site))!.ladders.has('lad_erp')).toBe(false);
  });

  it('C11: a member downloads the stored copy of the page (attachment, sandboxed); a viewer cannot; another website\'s copy is 404', async () => {
    await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'refresh' });
    const copy = st.pg.page_versions[0]!;
    copy.id = '33333333-3333-4333-8333-333333333333';
    const list = (await app.inject({ method: 'GET', url: `${base}/rank/page-versions` })).json();
    expect(list.versions).toEqual([expect.objectContaining({ id: copy.id, url: `https://${DOMAIN}/erp-0`, stored: true, requestId: 'req-1' })]);
    const view = (await get()).json().states[0];
    expect(view.snapshot).toMatchObject({ id: copy.id });
    const f = await app.inject({ method: 'GET', url: `${base}/rank/page-versions/${copy.id}` });
    expect(f.statusCode).toBe(200);
    expect(f.headers['content-disposition']).toMatch(/^attachment; filename="nova-a\.example-erp-0-\d{4}-\d{2}-\d{2}\.html"$/);
    expect(f.headers['content-security-policy']).toContain('sandbox');
    expect(f.body).toContain('<title>ERP in Dubai</title>');
    st.role = 'viewer';
    expect((await app.inject({ method: 'GET', url: `${base}/rank/page-versions/${copy.id}` })).statusCode).toBe(403);
    st.role = 'member';
    copy.siteId = 'another-site';
    expect((await app.inject({ method: 'GET', url: `${base}/rank/page-versions/${copy.id}` })).statusCode).toBe(404);
  });

  it('L1: a card opened 6 days and some minutes ago no longer counts for this week\'s cap', async () => {
    st.tables.keywordState = [0, 1, 2, 3].map((i) => state(i));
    st.pg.rank_fall_notices.push(
      ...[5, 6, 7].map((i) => ({ id: `n${i}`, orgId: ORG, siteId: SITE, stateKey: `old ${i}`, episode: 'e', keyword: '', createdAt: new Date(Date.now() - (6 * 864e5 + 10 * 60_000)) })),
    );
    expect(await rp.openRankFalls(org, site, await rp.rankProtectState(site))).toBe(3);
  });
});

// RP fix-app3 (2026-12-16, REVIEW_VERIFY L-3 / L-6): switching Look after or rank protection off cancels a planned refresh at once (it leaves
// every screen, is recorded as cancelled, never starts), and the decision lock's queries run on the lock's own connection.
describe('rank protection fix-app3: cancel on switch-off, one connection under the lock', () => {
  const org = { id: ORG, name: 'Nova' } as never;
  let clock = Date.now();
  const deps = () => ({
    owner: async () => ({ id: 'owner-1', email: 'o@nova-a.example' }) as never,
    start: rp.startRefresh,
    pause: vi.fn(async () => undefined),
    pages: async () => ({ logs: [] as Row[], watch: [] as Row[] }),
    now: () => clock,
  });
  const lookAfterOn = () => st.tables.rankProtect!.push({ key: `${SID}|lad_erp`, site_id: SID, ladder_id: 'lad_erp', look_after: true, look_after_cap: 1, look_after_since: iso(200) });
  const plan = async () => {
    lookAfterOn();
    const site = SITES[SITE] as never;
    const d = deps();
    expect((await rp.lookAfterTick(org, site, await rp.rankProtectState(site), log, d)).planned).toEqual(['lad_erp']);
    return d;
  };
  const getStates = async () => (await app.inject({ method: 'GET', url: `${base}/data/rank-states` })).json();
  beforeEach(() => {
    clock = Date.now();
    st.txQueries = 0;
  });

  it('Look after off: the planned refresh is cancelled at once, leaves the screens, never starts, and the card opens', async () => {
    const d = await plan();
    expect((await getStates()).lookAfter[0].planned).toMatchObject({ keyword: 'erp service 0 dubai' });
    st.role = 'admin';
    const r = await app.inject({ method: 'PATCH', url: `${base}/ladders/lad_erp/look-after`, payload: { on: false } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ on: false, cancelled: 1 });
    expect(st.pg.rank_refreshes[0]).toMatchObject({ status: 'cancelled', reason: 'look_after_off' });
    const data = await getStates();
    expect(data.lookAfter[0]).toMatchObject({ planned: null, last: { status: 'cancelled', reason: 'look_after_off' } });
    expect(data.states[0].planned).toBeNull();
    expect(st.emitted).toHaveLength(1);
    clock += 49 * 3600_000;
    expect(await rp.lookAfterDue(log, d)).toEqual({ started: [], dropped: [] });
    expect(st.runs).toEqual([]);
  });

  it('0 refreshes a month cancels it too (Look after only asks then)', async () => {
    await plan();
    st.role = 'admin';
    const r = await app.inject({ method: 'PATCH', url: `${base}/ladders/lad_erp/look-after`, payload: { on: true, cap: 0 } });
    expect(r.json()).toMatchObject({ on: true, cap: 0, cancelled: 1 });
    expect(st.pg.rank_refreshes[0]).toMatchObject({ status: 'cancelled', reason: 'look_after_cap' });
  });

  it('rank protection off (or back to the trial) cancels every planned refresh of the website', async () => {
    await plan();
    st.platform = true;
    const r = await app.inject({ method: 'PATCH', url: `${base}/rank/mode`, payload: { mode: 'off' } });
    expect(r.json()).toEqual({ ok: true, mode: 'off', cancelled: 1 });
    expect(st.pg.rank_refreshes[0]).toMatchObject({ status: 'cancelled', reason: 'rank_protect_off' });
    // switching it on again cancels nothing
    expect((await app.inject({ method: 'PATCH', url: `${base}/rank/mode`, payload: { mode: 'on' } })).json()).toEqual({ ok: true, mode: 'on' });
  });

  it('cancels only planned refreshes, and only the ladder asked for', async () => {
    st.pg.rank_refreshes.push(
      { id: 'c1', siteId: SITE, ladderId: 'lad_a', stateKey: 'a', episode: 'e', status: 'planned' },
      { id: 'c2', siteId: SITE, ladderId: 'lad_b', stateKey: 'b', episode: 'e', status: 'planned' },
      { id: 'c3', siteId: SITE, ladderId: 'lad_a', stateKey: 'c', episode: 'e', status: 'started' },
    );
    expect(await rp.cancelPlannedRefreshes(SITE, { ladderId: 'lad_a', reason: 'look_after_paused' })).toEqual(['c1']);
    expect(st.pg.rank_refreshes.map((r) => r.status)).toEqual(['cancelled', 'planned', 'started']);
  });

  it('L-6: the claim check and the claim update under the decision lock run on the lock\'s own connection', async () => {
    await plan();
    st.txQueries = 0;
    const r = await decideReq({ state_key: state(0).key, episode: 'ep-0', choice: 'leave' });
    expect(r.statusCode).toBe(200);
    expect(st.pg.rank_refreshes[0]).toMatchObject({ status: 'skipped', reason: 'client_decided' });
    expect(st.txQueries).toBeGreaterThanOrEqual(2);
  });
});
