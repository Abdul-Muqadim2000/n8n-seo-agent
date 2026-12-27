import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readingDepsOf, u, type FakeGoogle, type FakeRow } from './helpers/clicks';
import { live, NEW, OLD, PAGE, show, world } from './helpers/snippets';

// CLICKS TO WIN S7: the proof of a title change. Real Postgres (PGlite), a made-up Search Console, no network.

vi.hoisted(() => {
  process.env.APP_URL = 'http://localhost:5173';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.CREDIT_GUARD = 'false';
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.PLATFORM_ADMIN_EMAILS = 'boss@admin.example';
});
const engine = vi.hoisted(() => ({ rows: {} as Record<string, Record<string, unknown>[]>, fail: '' }));
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/n8n/client', async (orig) => {
  const read = async (t: string) => {
    if (engine.fail === t) throw new Error('not reachable');
    return engine.rows[t] ?? [];
  };
  return { ...(await orig<typeof import('../src/n8n/client')>()), rows: vi.fn(read), siteRows: vi.fn(read) };
});
vi.mock('../src/services/verify', async (orig) => ({ ...(await orig<typeof import('../src/services/verify')>()), fetchPublicText: (await import('./helpers/snippets')).fetchPublicText }));
const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const S = await import('../src/services/snippetChanges');
vi.setConfig({ testTimeout: 30_000 });

let app: FastifyInstance;
let w: Awaited<ReturnType<typeof world>>;
let g: FakeGoogle;
let id = '';
const DAY = 864e5;
const at = (day: string) => new Date(`${day}T18:00:00Z`);
// the text was last seen the old way on 1 Oct, live 2 Oct, read by Google 5 Oct: before = 3-30 Sep, after = 6 Oct - 2 Nov
const LIVE = '2026-10-02';
const CRAWL = '2026-10-05';
const context = { pageText: 'x', facts: '', brandNames: [], mainSearch: 'invoice software price', clickedSearches: [], otherTitles: [] };
const change = async (over: object = {}) =>
  (await db.insert(schema.snippetChanges).values({ orgId: w.org, siteId: w.site, urlKey: 'acme.example/pricing', url: PAGE, status: 'live', before: OLD, chosen: NEW, context, approvedAt: at('2026-10-01'), liveAt: at(LIVE), checkAt: new Date(0), test: { days: 28, beforeTo: '2026-09-30' }, ...over }).returning())[0]!.id;
const testing = (over: object = {}) => change({ status: 'testing', crawledAt: at(CRAWL), testFrom: at(CRAWL), ...over });
const controls = (n: number, clicks: number): FakeRow[] => Array.from({ length: n }, (_, i) => ({ query: `topic ${i}`, page: u(`p${i}`), clicks, impressions: 2000, position: 2 }));
/** the page's clicks before and after; the other pages do not move */
const site = (before: number, after: number, others = controls(6, 60)): FakeGoogle => ({
  asked: [],
  rows: (q) => [...others, { query: 'invoice software price', page: PAGE, clicks: q.start < '2026-10-03' ? before : after, impressions: 6000, position: 1 }],
});
const tick = async (day: string, over: object = {}) => {
  await db.update(schema.snippetChanges).set({ checkAt: new Date(0) }).where(eq(schema.snippetChanges.id, id));
  await S.snippetTick(null, at(day).getTime(), readingDepsOf(g, over));
  return w.change(id);
};
const finished = async () => (await w.owner.get(`${w.base}/data/clicks`)).body.finished[0];

beforeAll(async () => {
  app = await buildApp();
  w = await world(app, { db, schema });
});
afterAll(() => app.close());
beforeEach(async () => {
  await db.delete(schema.snippetChanges);
  await db.delete(schema.clickReadings);
  engine.rows = {};
  engine.fail = '';
  g = site(200, 420);
  show(NEW);
});

describe('the start', () => {
  it('the day Google read the page after the text was there, not an earlier read', async () => {
    id = await change();
    engine.rows.indexPages = [{ url: PAGE, domain: 'acme.example', last_crawl: at('2026-10-01').toISOString() }];
    expect((await tick('2026-10-04')).status).toBe('live');
    engine.rows.indexPages = [{ url: PAGE, domain: 'acme.example', last_crawl: at(CRAWL).toISOString() }];
    expect(await tick('2026-10-06')).toMatchObject({ status: 'testing', crawledAt: at(CRAWL), testFrom: at(CRAWL) });
    const p = await w.owner.get(`${w.base}/data/clicks`);
    expect(p.body.pages).toEqual([]);   // no page row was made in this test, and nothing is invented for it
  });
  it('the day Google read it could not be read: not "unknown", asked again tomorrow', async () => {
    id = await change();
    engine.fail = 'indexPages';
    expect((await tick('2026-10-20')).status).toBe('live');
  });
  it('nobody told us when Google read it: a week later, and "not known" stays "not known"', async () => {
    id = await change();
    expect((await tick('2026-10-08')).status).toBe('live');
    expect(await tick('2026-10-10')).toMatchObject({ status: 'testing', crawledAt: null, testFrom: at('2026-10-09') });
  });
});

describe('the answer', () => {
  it('waits for 28 final days, then compares the same number of days, against the pages nobody touched', async () => {
    id = await testing();
    expect((await tick('2026-11-04')).status).toBe('testing');
    const c = await tick('2026-11-06');
    expect(c).toMatchObject({ status: 'done', verdict: 'up', clean: true, checkAt: null });
    expect((c.test as any).windows).toEqual({ before: { start: '2026-09-03', end: '2026-09-30' }, after: { start: '2026-10-06', end: '2026-11-02' } });
    expect((c.test as any).input.controlBefore).toMatchObject({ pages: 6, clicks: 360 });
    expect(await finished()).toMatchObject({ status: 'done', resultFrom: '2026-11-05', result: { verdict: 'up', clean: true, days: 28, before: { clicks: 200 }, after: { clicks: 420 } } });
    // written once: later figures change nothing
    g = site(200, 0);
    await db.update(schema.snippetChanges).set({ checkAt: new Date(0) });
    await S.snippetTick(null, at('2026-12-20').getTime(), readingDepsOf(g));
    expect(g.asked).toHaveLength(0);
    expect((await w.change(id)).verdict).toBe('up');
  });
  it('a page with few clicks gets 56 days, once, decided from the days before and never from the result', async () => {
    g = site(30, 400);
    id = await testing();
    const c = await tick('2026-11-06');
    expect(c).toMatchObject({ status: 'testing', test: { days: 56, extended: true } });
    expect((c.test as any).result).toBeUndefined();
    expect(g.asked.some((q) => q.start >= '2026-10-03' && q.dimensions[0] !== 'date')).toBe(false);
    expect((await tick('2026-11-20')).status).toBe('testing');
    expect(await tick('2026-12-05')).toMatchObject({ status: 'done', test: { days: 56, windows: { before: { start: '2026-08-06' }, after: { end: '2026-11-30' } } } });
  });
  it('too few pages to compare with: not enough data, never a guess', async () => {
    g = site(200, 420, controls(2, 60));
    id = await testing();
    expect(await tick('2026-11-06')).toMatchObject({ status: 'done', verdict: 'not_enough_data' });
  });
  it('pages that changed in the same weeks are not compared with', async () => {
    engine.rows.contentLog = [{ published_url: u('p0'), published_at: at('2026-09-20').toISOString(), status: 'published' }];
    engine.rows.pageWatch = [{ url: u('p1/'), changes: 'title_changed', last_change_at: at('2026-10-20').toISOString() }];
    await change({ urlKey: 'acme.example/p2', url: u('p2'), status: 'dismissed', checkAt: null });
    id = await testing();
    const c = await tick('2026-11-06', { unusable: async () => new Set(['acme.example/p3']) });
    expect((c.test as any).input.controlBefore.pages).toBe(2);
    expect(c.verdict).toBe('not_enough_data');
  });
  it.each([
    ['its text was rewritten', () => (engine.rows.contentLog = [{ published_url: PAGE, published_at: at('2026-10-20').toISOString(), status: 'published' }]), /text of the page was changed/],
    ['its address in Google changed', () => (engine.rows.pageWatch = [{ url: PAGE, changes: 'title_changed,canonical_moved', last_change_at: at('2026-10-20').toISOString() }]), /Something else than the title/],
    ['it was closed to Google', () => (engine.rows.indexPages = [{ url: PAGE, domain: 'acme.example', noindex: 'yes' }]), /closed to Google/],
  ])('not clean when %s: said, and left out of the joint answer', async (_n, set, text) => {
    set();
    id = await testing();
    const c = await tick('2026-11-06');
    expect(c).toMatchObject({ status: 'done', clean: false });
    expect((await finished()).result.reasons.join(' ')).toMatch(text);
  });
  it('a second new title in the same weeks: not clean', async () => {
    await change({ status: 'done', liveAt: at('2026-09-10'), checkAt: null });
    id = await testing();
    expect(await tick('2026-11-06')).toMatchObject({ status: 'done', clean: false });
    expect((await finished()).result.reasons.join(' ')).toMatch(/changed more than once/);
  });
  it('a Google update hit the compared pages too: a note, still clean; one only announced is not mentioned', async () => {
    engine.rows.googleEvents = [
      { kind: 'core', title: 'October 2026 core update', started_at: '2026-10-10', ended_at: '2026-10-24', status: 'complete' },
      { kind: 'spam', title: 'November 2026 spam update', started_at: '2026-11-20', status: 'announced' },
    ];
    engine.rows.pageWatch = [{ url: PAGE, changes: 'title_changed', last_change_at: at('2026-10-02').toISOString() }];
    id = await testing();
    expect(await tick('2026-11-06')).toMatchObject({ status: 'done', verdict: 'up', clean: true });
    const r = (await finished()).result;
    expect([r.reasons, r.notes.length, r.notes[0]]).toEqual([[], 1, expect.stringMatching(/October 2026 core update.*went through it too/)]);
  });
  it('the title was gone from the page for a while: not clean', async () => {
    id = await testing();
    show({});
    expect((await tick('2026-10-15')).status).toBe('testing');
    show(NEW);
    expect(await tick('2026-11-06')).toMatchObject({ status: 'done', clean: false });
    expect((await finished()).result.reasons.join(' ')).toMatch(/not on the page on 15 October 2026|not on the page on 15 Oct 2026/);
  });
  it('Google kept showing another title: nothing was tried. Never read, or read before Google saw the page: not known', async () => {
    const seen = (title: string, day: string) => ({ results: async () => ({ at: at(day).toISOString(), results: [{ position: 1, host: 'acme.example', url: PAGE, title, description: '' }], aiOverview: null, ads: null }) });
    for (const [title, day, shown] of [['Pricing', '2026-10-30', false], [`${NEW.title} | Acme`, '2026-10-30', true], ['Pricing', '2026-10-03', null], ['Pricing', '2026-10-12', null], ['Acme: Invoice software price: plans\u2026', '2026-10-12', true]] as const) {
      await db.delete(schema.snippetChanges);
      id = await testing();
      const c = await tick('2026-11-06', seen(title, day));
      expect([(c.test as any).input.shown, c.verdict]).toEqual([shown, shown === false ? 'not_tested' : 'up']);
      if (shown === false) expect((await finished()).result.notes[0]).toMatch(/^On 30 Oct(ober)? 2026 Google showed "Pricing"/);
    }
  });
  it('Google shows the earlier title, which is the start of the new one: not tried', async () => {
    id = await testing();
    await db.update(schema.snippetChanges).set({ chosen: { ...NEW, title: 'Pricing | Plans for small teams' } }).where(eq(schema.snippetChanges.id, id));
    show({ ...NEW, title: 'Pricing | Plans for small teams' });
    const c = await tick('2026-11-06', { results: async () => ({ at: at('2026-10-30').toISOString(), results: [{ position: 1, host: 'acme.example', url: PAGE, title: 'Pricing', description: '' }], aiOverview: null, ads: null }) });
    expect([(c.test as any).input.shown, c.verdict]).toEqual([false, 'not_tested']);
  });
  it('anything that cannot be read: no answer today, tomorrow again', async () => {
    id = await testing();
    for (const t of ['contentLog', 'googleEvents', 'indexPages']) {
      engine.fail = t;
      expect((await tick('2026-11-06')).status, t).toBe('testing');
    }
    engine.fail = '';
    g.fail = new Error('quota');
    expect((await tick('2026-11-06')).status).toBe('testing');
    expect((await tick('2026-11-06', { google: async () => null })).status).toBe('testing');
    g.fail = undefined;
    live.pages.set(PAGE, 500);   // the page itself need not open for the answer
    expect((await tick('2026-11-06')).status).toBe('done');
  });
  it('two finished changes: one joint answer', async () => {
    g = { asked: [], rows: (q) => [...site(200, 420).rows(q), { query: 'invoice api price', page: u('api'), clicks: q.start < '2026-10-03' ? 200 : 420, impressions: 6000, position: 1 }] };
    for (const x of [{}, { urlKey: 'acme.example/api', url: u('api') }]) {
      id = await testing(x);
      if ('url' in x) show(NEW, x.url as string);
      expect((await tick('2026-11-06')).status).toBe('done');
    }
    expect((await w.owner.get(`${w.base}/data/clicks`)).body.together).toMatchObject({ pages: 2, verdict: 'up' });
  });
  it('a page counts once in the joint answer, and putting the earlier text back never', async () => {
    id = await testing();
    await tick('2026-11-06');
    const { test } = await w.change(id);
    await change({ status: 'done', checkAt: null, test, createdAt: at('2026-01-01') });
    await change({ urlKey: 'acme.example/api', url: u('api'), status: 'done', checkAt: null, test, restoresId: id });
    expect((await w.owner.get(`${w.base}/data/clicks`)).body.together).toBeNull();
  });
  it('a list of pages we must not compare with that cannot be read: tomorrow again', async () => {
    id = await testing();
    const unusable = vi.fn(async (_s: unknown, strict?: boolean) => {
      if (strict) throw new Error('not reachable');
      return new Set<string>();
    });
    expect((await tick('2026-11-06', { unusable })).status).toBe('testing');
    expect(unusable).toHaveBeenCalledWith(expect.anything(), true);
  });
  it('two servers at once: one looks', async () => {
    id = await testing();
    await S.snippetTick(null, at('2026-11-06').getTime(), readingDepsOf(g));
    const n = g.asked.length;
    await S.snippetTick(null, at('2026-11-06').getTime() + DAY / 2, readingDepsOf(g));
    expect(g.asked).toHaveLength(n);
  });
});
