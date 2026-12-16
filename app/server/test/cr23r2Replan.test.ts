import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LadderRow, LadderSettingsRow, RunInput } from '@seo/shared';

// CR23-R2 (client report 2026-11-23, PLAN D7, review REVIEW_APP M1 / M2 / M3 / L5): "Plan it again from your keyword research".
// Before: the route archived the old ladder BEFORE the run started; a run that died later left it archived for good, a refused plan put an
// archived ladder back as ACTIVE, and two clicks started two paid runs. Now the old ladder is left exactly as it is until the new plan is
// saved; one re-plan at a time per ladder, charged once. Production shape: techand.ai lad_mw0goinsniv1 "crm service provider" (UAE).

const OLD = 'lad_mw0goinsniv1';
const st = vi.hoisted(() => ({
  ladders: [] as LadderRow[],
  settings: [] as LadderSettingsRow[],
  upserts: [] as { table: string; filters: unknown[]; data: Record<string, unknown> }[],
  audits: [] as Record<string, unknown>[],
  cards: [] as Record<string, unknown>[],
  runs: [] as { id: string; key: string; input: Record<string, unknown>; status: string }[],
  starts: 0,
  charged: 0,
  calls: [] as { input: RunInput; opts: Record<string, unknown> }[],
  refuse: null as null | Error,
  open: null as null | { id: string },
  finished: 0,
}));

vi.mock('../src/auth/access', () => ({
  siteAccess: vi.fn(async () => ({ org: { id: 'org-1' }, site: { id: '7a1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8', domain: 'techand.ai', country: 'United Arab Emirates', verifiedAt: new Date() }, role: 'admin', user: { id: 'u-1' } })),
  requireVerified: vi.fn(),
}));
vi.mock('../src/n8n/client', () => ({
  siteRows: vi.fn(async (table: string) => (table === 'ladders' ? st.ladders : table === 'ladderSettings' ? st.settings : [])),
  upsertRow: vi.fn(async (table: string, filters: unknown[], data: Record<string, unknown>) => void st.upserts.push({ table, filters, data })),
  deleteRows: vi.fn(async () => true),
  ensureTable: vi.fn(async () => 'tbl'),
  insertRows: vi.fn(async () => true),
  rows: vi.fn(async () => []),
  invalidateSite: vi.fn(),
}));
vi.mock('../src/db', async () => ({ db: {}, schema: await vi.importActual('../src/db/schema') }));
vi.mock('../src/services/audit', () => ({ audit: vi.fn(async (_r: unknown, _o: unknown, e: Record<string, unknown>) => void st.audits.push(e)) }));
vi.mock('../src/services/billing', () => ({ invalidateForecast: vi.fn() }));
vi.mock('../src/services/ladderWays', () => ({ candidateKiOf: vi.fn(async () => null) }));
vi.mock('../src/services/pipeline', () => ({ ladderCards: vi.fn(async () => st.cards), pipelineData: vi.fn(async () => null) }));
// the run start, with the app's own G4 rule: a repeat of an Idempotency-Key answers its run and starts (and charges) nothing
vi.mock('../src/services/runs', () => ({
  createRunWithMeta: vi.fn(async (_a: unknown, input: RunInput, opts: { idempotency?: { key: string } | null; replacesLadder?: string }) => {
    st.calls.push({ input, opts: opts as Record<string, unknown> });
    await new Promise((r) => setTimeout(r, 5));   // two requests at the same moment overlap here
    const key = opts.idempotency?.key ?? '';
    const prior = key ? st.runs.find((r) => r.key === key) : undefined;
    if (prior) return { run: { id: prior.id, input: prior.input, status: prior.status }, replayed: true };
    if (st.refuse) throw st.refuse;
    const run = { id: `run-${st.runs.length + 1}`, key, input: { ...input, replacesLadder: opts.replacesLadder }, status: 'accepted' };
    st.runs.push(run);
    st.starts += 1;
    st.charged += 1;
    return { run: { id: run.id, input: run.input, status: run.status }, replayed: false };
  }),
}));
vi.mock('../src/services/ladderReplan', async () => {
  const real = await vi.importActual<typeof import('../src/services/ladderReplan')>('../src/services/ladderReplan');
  return { ...real, openReplanRun: vi.fn(async () => st.open), finishedReplans: vi.fn(async () => st.finished) };
});

const { ladderRoutes } = await import('../src/routes/ladders');
const { HttpError } = await import('../src/lib/errors');
const { replacedLadderWrites } = await import('../src/services/ladderSettings');
const { replanIdempotency } = await vi.importActual<typeof import('../src/services/ladderReplan')>('../src/services/ladderReplan');
const { pipelineForRun } = await import('../src/services/consistency');

let app: FastifyInstance;
beforeAll(async () => {
  app = Fastify();
  app.setErrorHandler((err, _req, reply) => (err instanceof HttpError ? reply.status(err.statusCode).send({ error: err.message, code: err.code }) : reply.status(500).send({ error: String(err) })));
  await app.register(ladderRoutes);
});
afterAll(() => app.close());

const row = (o: Partial<LadderRow>) => ({ ladder_id: OLD, domain: 'techand.ai', head_keyword: 'crm service provider', start_date: '2026-11-03', country: 'United Arab Emirates', ...o }) as LadderRow;
const card = (o: Record<string, unknown> = {}) => ({ id: OLD, head: 'crm service provider', country: 'United Arab Emirates', mode: 'auto', status: 'no_pages_left', priority: 1, ...o });
beforeEach(() => {
  st.ladders = [
    row({ keyword: 'crm service provider', rung: 4, page_no: 5, status: 'published', target_url: 'https://www.techand.ai/crm-service-provider-uae' }),
    row({ keyword: 'crm for customers', rung: 2, page_no: 1, status: 'published' }),
    row({ keyword: 'crm service module', rung: 2, page_no: 4, status: 'set_aside' }),
  ];
  st.settings = [{ ladder_id: OLD, domain: 'techand.ai', mode: 'auto', status: 'active', priority: 1 } as unknown as LadderSettingsRow];
  st.cards = [card()];
  st.upserts = [];
  st.audits = [];
  st.runs = [];
  st.calls = [];
  st.starts = 0;
  st.charged = 0;
  st.refuse = null;
  st.open = null;
  st.finished = 0;
});

const base = '/api/orgs/00000000-0000-0000-0000-000000000001/sites/00000000-0000-0000-0000-000000000002';
const replan = (body: object = {}) => app.inject({ method: 'POST', url: `${base}/ladders/${OLD}/replan`, payload: body });

describe('CR23-R2 (M1): the old ladder is archived only when the new plan is saved', () => {
  it('start: one ladder run for the same main keyword that names the ladder it replaces, before the start; the old ladder is not touched', async () => {
    const r = await replan();
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ runId: 'run-1' });
    expect(st.upserts).toEqual([]);   // nothing written to the old ladder's settings (it was archived here before)
    expect(st.calls).toHaveLength(1);
    expect(st.calls[0].input).toMatchObject({ mode: 'ladder', keyword: 'crm service provider', country: 'United Arab Emirates', ladderPrefs: { mode: 'auto' } });
    expect(st.calls[0].opts).toMatchObject({ replacesLadder: OLD, idempotency: replanIdempotency(OLD, 0) });
    expect(st.audits).toEqual([expect.objectContaining({ action: 'site.ladder_replanned', details: { ladderId: OLD, status: 'no_pages_left', runId: 'run-1' } })]);
  });

  it('a refused start (a warning to answer, no credits) leaves the old ladder exactly as it was: nothing written, nothing to restore', async () => {
    st.refuse = new HttpError(409, 'Check this first', 'confirm_needed');
    const r = await replan();
    expect(r.statusCode).toBe(409);
    expect(st.upserts).toEqual([]);
    expect(st.audits).toEqual([]);
  });

  it('the plan arrives: the old ladder is archived only when the new ladder\'s rows are stored; a refused plan or a run that died writes nothing', () => {
    const settings = st.settings;
    const stored = [...st.ladders, row({ ladder_id: 'lad_new', keyword: 'crm service provider', rung: 4 })];
    const w = replacedLadderWrites({ site: { domain: 'techand.ai' }, ladders: stored, settings, oldId: OLD, newId: 'lad_new', now: 'x' });
    // owner decision: the new ladder takes the replaced ladder's place (priority 1); the archived one leaves the order
    expect(w).toEqual([
      { ladderId: OLD, insert: false, data: { status: 'archived', priority: null, updated_at: 'x' } },
      expect.objectContaining({ ladderId: 'lad_new', data: expect.objectContaining({ priority: 1 }) }),
    ]);
    // the run died or the plan stored no rows: the new ladder has no rows, so the old ladder stays as it was
    expect(replacedLadderWrites({ site: { domain: 'techand.ai' }, ladders: st.ladders, settings, oldId: OLD, newId: 'lad_new', now: 'x' })).toBe('new_not_stored');
    // the engine archived it already in the same run (build section 206): nothing more to write
    expect(replacedLadderWrites({ site: { domain: 'techand.ai' }, ladders: stored, settings: [{ ...settings[0], status: 'archived' } as LadderSettingsRow], oldId: OLD, newId: 'lad_new', now: 'x' })).toBe('already_archived');
    // the engine already gave the new ladder its place (section 206): only the archive write; the other ladders are never written
    const twoLadders = [...settings, { ladder_id: 'lad_erp', domain: 'techand.ai', status: 'active', priority: 2 } as unknown as LadderSettingsRow, { ladder_id: 'lad_new', domain: 'techand.ai', status: 'active', priority: 1 } as unknown as LadderSettingsRow];
    const w2 = replacedLadderWrites({ site: { domain: 'techand.ai' }, ladders: stored, settings: twoLadders, oldId: OLD, newId: 'lad_new', now: 'x' });
    expect(Array.isArray(w2) && w2.map((x) => x.ladderId)).toEqual([OLD]);
    // a ladder that is not one of this website's is never archived
    expect(replacedLadderWrites({ site: { domain: 'techand.ai' }, ladders: stored, settings, oldId: 'lad_other', newId: 'lad_new', now: 'x' })).toBe('not_of_site');
  });
});

describe('CR23-R2 (M2): an archived ladder stays archived; one re-plan at a time, charged once', () => {
  it('an archived ladder is not planned again (409, plain words); nothing is started or written, and it can never come back active', async () => {
    st.cards = [card({ status: 'paused', archived: true })];
    st.settings = [{ ...st.settings[0], status: 'archived' } as LadderSettingsRow];
    const r = await replan();
    expect(r.statusCode).toBe(409);
    expect(r.json()).toMatchObject({ code: 'ladder_archived', error: expect.stringMatching(/archived/) });
    expect(r.json().error).not.toMatch(/[—–“”…]/);
    expect([st.calls, st.upserts]).toEqual([[], []]);
  });

  it('a double submit (two clicks at the same moment) starts ONE run and charges once; both answers name it', async () => {
    const [a, b] = await Promise.all([replan(), replan()]);
    expect([a.statusCode, b.statusCode]).toEqual([200, 200]);
    expect([st.starts, st.charged]).toEqual([1, 1]);
    expect(a.json().runId).toBe('run-1');
    expect(b.json().runId).toBe('run-1');
    expect([a.json().replayed, b.json().replayed].filter(Boolean)).toHaveLength(1);
    expect(st.calls.map((c) => c.opts.idempotency)).toEqual([replanIdempotency(OLD, 0), replanIdempotency(OLD, 0)]);
    expect(st.audits).toHaveLength(1);
  });

  it('a second click while the first re-plan is still going answers with that run and starts nothing', async () => {
    st.open = { id: 'run-open' };
    const r = await replan();
    expect(r.json()).toEqual({ runId: 'run-open', replayed: true });
    expect([st.calls, st.upserts, st.audits]).toEqual([[], [], []]);
  });

  it('a retry after the earlier re-plan finished (refused or failed) starts a new run: the key moves on only then', async () => {
    await replan();
    st.finished = 1;   // run-1 ended (its plan refused, or the run failed)
    const r = await replan();
    expect(r.json()).toEqual({ runId: 'run-2' });
    expect(st.calls.map((c) => (c.opts.idempotency as { key: string }).key)).toEqual([`app-replan:${OLD}:0`, `app-replan:${OLD}:1`]);
    expect(replanIdempotency(OLD, 0).hash).toBe(replanIdempotency(OLD, 7).hash);   // the same request whatever ticks a double submit carried
  });

  it('a won ladder is not planned again either', async () => {
    st.cards = [card({ status: 'won' })];
    expect((await replan()).json()).toMatchObject({ code: 'ladder_won' });
    expect(st.calls).toEqual([]);
  });

  it('rank protection A2 (C10.2): a won ladder whose main keyword fell shows `fell`, and that ladder can be planned again', async () => {
    st.cards = [card({ status: 'fell' })];
    const r = await replan();
    expect(r.statusCode).toBe(200);
    expect(st.calls).toHaveLength(1);
    expect(st.calls[0].input).toMatchObject({ mode: 'ladder', keyword: 'crm service provider' });
  });
});

describe('CR23-R2 (M3): a re-plan is no second ladder of the ladder it replaces', () => {
  it('the run\'s warnings read the pipeline without the replaced ladder; any other run reads it whole', () => {
    const pipe = { ladders: [{ id: OLD }, { id: 'lad_erp' }] };
    const input = { mode: 'ladder', siteId: 's', keyword: 'crm service provider', replacesLadder: OLD } as unknown as RunInput;
    expect(pipelineForRun(pipe, input)?.ladders.map((l) => l.id)).toEqual(['lad_erp']);
    expect(pipelineForRun(pipe, { ...input, replacesLadder: undefined } as RunInput)).toBe(pipe);
    expect(pipelineForRun(null, input)).toBeNull();
  });
});
