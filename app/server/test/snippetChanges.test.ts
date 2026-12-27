import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { live, NEW, OLD, PAGE, show, world } from './helpers/snippets';

// CLICKS TO WIN S6: a person approves a text, the page says whether it is there, and the earlier text can come back. Real Postgres (PGlite), a
// made-up page, no network.

vi.hoisted(() => {
  process.env.APP_URL = 'http://localhost:5173';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.CREDIT_GUARD = 'false';
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.PLATFORM_ADMIN_EMAILS = 'boss@admin.example';
});
const engine = vi.hoisted(() => ({ logs: [] as Record<string, unknown>[], down: false }));
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/n8n/client', async (orig) => ({ ...(await orig<typeof import('../src/n8n/client')>()), rows: vi.fn(async () => []), siteRows: vi.fn(async (t: string) => {
  if (engine.down) throw new Error('not reachable');
  return t === 'contentLog' ? engine.logs : [];
}), snippetCall: (await import('./helpers/snippets')).snippetCall }));
vi.mock('../src/services/verify', async (orig) => ({ ...(await orig<typeof import('../src/services/verify')>()), fetchPublicText: (await import('./helpers/snippets')).fetchPublicText }));
const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const S = await import('../src/services/snippetChanges');
vi.setConfig({ testTimeout: 30_000 });

let app: FastifyInstance;
let w: Awaited<ReturnType<typeof world>>;
const DAY = 864e5;
const context = { pageText: 'Invoice software for small teams. Plans start at 20 a month.', facts: '', brandNames: ['Acme'], mainSearch: 'invoice software price', clickedSearches: [], otherTitles: ['Contact Acme'] };
const option = { ...NEW, reason: 'r', recommended: true, issues: [] };
/** a proposal waiting for a decision */
const propose = async (over: object = {}) => (await db.insert(schema.snippetChanges).values({ orgId: w.org, siteId: w.site, urlKey: 'acme.example/pricing', url: PAGE, status: 'proposed', before: OLD, options: [option], context, ...over }).returning())[0]!.id;
const act = (id: string, step: string, body: object = {}, c = w.owner) => c.post(`${w.base}/clicks/changes/${id}/${step}`, body);
const data = async (c = w.owner) => (await c.get(`${w.base}/data/clicks`)).body;
/** approved, and seen on the page */
const goLive = async () => {
  const id = await propose();
  await act(id, 'approve', NEW);
  show(NEW);
  expect((await act(id, 'check')).body.status).toBe('live');
  return id;
};

beforeAll(async () => {
  app = await buildApp();
  w = await world(app, { db, schema });
});
afterAll(() => app.close());
beforeEach(async () => {
  await db.delete(schema.snippetChanges);
  await db.delete(schema.clickPages);
  await w.mode('on');
  await w.page();
  engine.logs = [];
  engine.down = false;
  live.pages.clear();
  show({});
});

describe('who and when', () => {
  it('a member may look at the page, never decide; other companies, shadow and off: 404', async () => {
    const id = await propose({ status: 'approved', chosen: NEW, approvedAt: new Date(), test: { days: 28, beforeTo: '2026-12-01' } });
    for (const s of ['approve', 'dismiss', 'restore']) expect((await act(id, s, NEW, w.member)).status, s).toBe(403);
    expect((await act(id, 'check', {}, w.member)).body).toMatchObject({ status: 'approved', lastCheck: { found: 'old_text' } });
    for (const s of ['approve', 'dismiss', 'restore', 'check']) {
      expect((await act(id, s, NEW, w.other)).status, s).toBe(404);
      expect((await w.other.post(`/api/orgs/${w.otherOrg}/sites/${w.otherSite}/clicks/changes/${id}/${s}`, NEW)).status, s).toBe(404);
      for (const m of ['shadow', 'off']) {
        await w.mode(m);
        expect((await act(id, s, NEW)).status, `${s} ${m}`).toBe(404);
      }
      await w.mode('on');
    }
    expect((await w.change(id)).status).toBe('approved');
  });
  it('what an edited text is checked against goes to those who approve, and only while it waits', async () => {
    const id = await propose();
    expect((await data()).pages[0].change.check).toEqual(context);
    expect((await data(w.member)).pages[0].change.check).toBeNull();
    await act(id, 'approve', NEW);
    expect((await data()).pages[0].change.check).toBeNull();
  });
});

describe('approve', () => {
  it('stores the text and the person; nothing is live because somebody approved it', async () => {
    const id = await propose();
    const r = await act(id, 'approve', NEW);
    expect(r.body).toMatchObject({ status: 'approved', chosen: NEW, liveAt: null, lastCheck: { found: 'old_text', title: 'Pricing' }, resultFrom: null });
    const me = await db.query.users.findFirst({ where: eq(schema.users.email, 'owner@acme.example') });
    expect(r.body.approvedBy).toBe(me!.name.trim() || me!.email);
    expect((await data()).pages[0].change.status).toBe('approved');
  });
  it('an edited text passes the same check: a number and a claim nobody supports, HTML, nothing at all', async () => {
    const id = await propose();
    const bad = async (o: object) => (await act(id, 'approve', { ...NEW, ...o }));
    const n = await bad({ description: 'See what each plan costs. Over 900 customers.' });
    expect([n.status, n.body.fields]).toEqual([400, { description: expect.stringMatching(/"900 customers" is not on the page/) }]);
    expect((await bad({ title: 'The best invoice software price' })).body.fields.title).toMatch(/claim/);
    expect((await bad({ title: 'Contact Acme' })).status).toBe(400);
    expect((await bad({ title: '<b>Price</b>' })).status).toBe(400);
    expect((await bad({ title: ' ' })).status).toBe(400);
    expect((await w.change(id)).status).toBe('proposed');
  });
  it('the page changed since: refused, with both texts', async () => {
    const id = await propose();
    show({ title: 'Prices 2027' });
    const r = await act(id, 'approve', NEW);
    expect([r.status, r.body.before, r.body.now]).toEqual([409, OLD, { ...OLD, title: 'Prices 2027' }]);
    expect((await w.change(id)).status).toBe('proposed');
  });
  it('the page does not open: refused, never guessed', async () => {
    const id = await propose();
    live.pages.set(PAGE, 503);
    expect((await act(id, 'approve', NEW)).status).toBe(409);
    expect((await w.change(id)).status).toBe('proposed');
  });
  it('two people at once: one approval counts, the other one is told', async () => {
    const id = await propose();
    const edited = { ...NEW, title: 'Invoice software price for small teams' };
    const r = await Promise.all([act(id, 'approve', NEW), act(id, 'approve', edited)]);
    expect(r.map((x) => x.status).sort()).toEqual([200, 409]);
    expect((await w.change(id)).chosen!.title).toBe(r[0].status === 200 ? NEW.title : edited.title);
  });
  it('the customer already put it there: live at once, because we read it', async () => {
    const id = await propose();
    show(NEW);
    expect((await act(id, 'approve', NEW)).body).toMatchObject({ status: 'live', lastCheck: { found: 'new_text' }, liveAt: expect.any(String) });
  });
});

describe('the live page', () => {
  const approved = async (chosen: object = NEW) => {
    const id = await propose();
    expect((await act(id, 'approve', chosen)).status).toBe(200);
    return id;
  };
  const look = async (id: string) => (await act(id, 'check')).body;
  it('only the title changed: live, and it says what is missing', async () => {
    const id = await approved();
    show({ title: NEW.title });
    expect(await look(id)).toMatchObject({ status: 'live', lastCheck: { found: 'new_text', missing: ['description', 'h1'] } });
  });
  it('the website adds the company name to the title: still the approved title', async () => {
    const id = await approved();
    show({ ...NEW, title: `${NEW.title} | Acme` });
    expect(await look(id)).toMatchObject({ status: 'live', lastCheck: { found: 'new_text' } });
  });
  it('another title: not live; only part of the title: not live', async () => {
    const id = await approved();
    show({ title: 'Our prices' });
    expect(await look(id)).toMatchObject({ status: 'approved', liveAt: null, lastCheck: { found: 'other_text', title: 'Our prices' } });
    show({ title: 'Invoice software price' });
    expect((await look(id)).lastCheck.found).toBe('other_text');
  });
  it('only the description was to change: the title alone proves nothing', async () => {
    const id = await approved({ ...OLD, description: 'What each plan costs.' });
    expect(await look(id)).toMatchObject({ status: 'approved', lastCheck: { found: 'old_text' } });
    show({ description: 'What each plan costs.' });
    expect((await look(id)).status).toBe('live');
  });
  it('a page that does not open is "not read": nothing changes', async () => {
    const id = await approved();
    live.pages.set(PAGE, 500);
    expect(await look(id)).toMatchObject({ status: 'approved', lastCheck: { found: 'unread', title: '' } });
  });
  it('the daily look finds it by itself, once a day, and one broken page stops nothing', async () => {
    const id = await approved();
    const b = 'https://acme.example/b';
    await propose({ urlKey: 'acme.example/b', url: b, status: 'approved', chosen: NEW, checkAt: new Date(0), test: null });
    show(NEW, b);
    show(NEW);
    expect(await S.snippetTick(null, Date.now())).toBe(1);   // the broken one; ours is due tomorrow
    expect((await w.change(id)).status).toBe('approved');
    expect(await S.snippetTick(null, Date.now() + DAY + 1000)).toBe(2);
    expect((await w.change(id)).status).toBe('live');
    expect(await S.snippetTick(null, Date.now() + DAY + 2000)).toBe(0);
  });
  it('switched off or paused: the daily look opens no page', async () => {
    await approved();
    await w.mode('off');
    live.pages.clear();
    expect(await S.snippetTick(null, Date.now() + 5 * DAY)).toBe(0);
    await w.mode('shadow');
    expect(await S.snippetTick(null, Date.now() + 5 * DAY)).toBe(0);
  });
  it('gone again before Google read it: it waits to be published', async () => {
    const id = await goLive();
    show({});
    expect(await look(id)).toMatchObject({ status: 'approved', liveAt: null });
  });
});

describe('set aside and bring back', () => {
  it('a proposal or an approved text can be set aside; a live one must be brought back', async () => {
    const id = await propose();
    expect((await act(id, 'dismiss')).body.status).toBe('dismissed');
    expect((await act(id, 'dismiss')).status).toBe(409);
    expect((await data()).pages[0]).toMatchObject({ change: null, hold: null });
    const b = await goLive();
    expect((await act(b, 'dismiss')).body).toMatchObject({ error: expect.anything() });
    expect((await w.change(b)).status).toBe('live');
  });
  it('we cannot tell whether the page is held: nothing is approved', async () => {
    const id = await propose();
    engine.down = true;
    const r = await act(id, 'approve', NEW);
    expect([r.status, r.body.code ?? r.body.error?.code]).toEqual([503, 'holds_unread']);
    expect((await w.change(id)).status).toBe('proposed');
  });
  it('the way back is open on a page we look after', async () => {
    const id = await goLive();
    engine.logs = [{ published_url: PAGE, published_at: new Date(Date.now() - DAY).toISOString(), status: 'published' }];
    expect((await act(id, 'restore')).body).toMatchObject({ status: 'proposed', restoresId: id });
  });
  it('a hold stops new work, not a look at the page or a setting aside', async () => {
    const [a, b] = [await propose(), await propose({ urlKey: 'acme.example/b', url: 'https://acme.example/b', status: 'approved', chosen: NEW, test: { days: 28, beforeTo: '2026-12-01' } })];
    engine.logs = [PAGE, 'https://acme.example/b'].map((url) => ({ published_url: url, published_at: new Date(Date.now() - DAY).toISOString(), status: 'published' }));
    expect((await data()).pages[0].hold).toMatch(/Google is still reading/);
    expect((await act(a, 'approve', NEW)).status).toBe(409);
    expect((await act(b, 'check')).status).toBe(200);
    expect((await act(a, 'dismiss')).status).toBe(200);
  });
  it('the earlier text comes back as a proposal that needs an approval, also when our check would not like it', async () => {
    const claim = { title: 'The best price, 99% cheaper', description: 'Number one since 1912.', h1: 'Pricing' };
    show(claim);
    const id = await propose({ before: claim });
    await act(id, 'approve', NEW);
    show(NEW);
    await act(id, 'check');
    const r = await act(id, 'restore');
    expect(r.body).toMatchObject({ status: 'proposed', before: NEW, restoresId: id, options: [{ ...claim, recommended: true }] });
    expect(await w.change(id)).toMatchObject({ status: 'dismissed' });
    expect((await act(r.body.id, 'approve', { ...claim, description: 'Number one since 1913.' })).status).toBe(400);
    expect((await act(r.body.id, 'approve', claim)).body.status).toBe('approved');
    show(claim);
    expect((await act(r.body.id, 'check')).body.status).toBe('live');
    expect(await db.select().from(schema.runs)).toHaveLength(0);
  });
  it('shown on a page the last reading closed, and not while another change is under way', async () => {
    const id = await goLive();
    await db.update(schema.snippetChanges).set({ status: 'done' }).where(eq(schema.snippetChanges.id, id));
    const next = await propose();
    expect((await act(id, 'restore')).body).toMatchObject({ error: expect.anything() });
    await act(next, 'dismiss');
    expect((await act(id, 'restore')).status).toBe(200);
    await db.update(schema.clickPages).set({ closedAt: new Date(), kind: 'ranking' });
    expect((await data()).pages).toMatchObject([{ kind: 'snippet', change: { status: 'proposed', restoresId: id } }]);
  });
  it('never seen on the page, or already back: nothing to bring back', async () => {
    expect((await act(await propose(), 'restore')).status).toBe(409);
    await db.delete(schema.snippetChanges);
    const id = await goLive();
    show({});
    expect((await act(id, 'restore')).status).toBe(409);
  });
  it('a title that changed lately is left alone, whoever ended the change', async () => {
    const id = await goLive();
    const back = (await act(id, 'restore')).body.id;
    await act(back, 'dismiss');
    expect((await data()).pages[0]).toMatchObject({ change: null, hold: expect.stringMatching(/changed lately/) });
  });
});
