import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NeedsYouItem, Recommendation } from '@seo/shared';
import { u } from './helpers/clicks';
import { live, NEW, OLD, PAGE, show, world } from './helpers/snippets';

// CLICKS TO WIN S9: the tab, Recommendations, Needs you, the weekly digest and Page Watch say the same thing, and a website that is not on
// gets exactly what it got before. Real Postgres (PGlite), no network.

vi.hoisted(() => {
  process.env.APP_URL = 'http://localhost:5173';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.CREDIT_GUARD = 'false';
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.PLATFORM_ADMIN_EMAILS = 'boss@admin.example';
});
const engine = vi.hoisted(() => ({ alerts: [] as Record<string, unknown>[] }));
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/n8n/client', async (orig) => ({ ...(await orig<typeof import('../src/n8n/client')>()), rows: vi.fn(async () => []), siteRows: vi.fn(async (t: string) => (t === 'consoleAlerts' ? engine.alerts : [])) }));
vi.mock('../src/services/verify', async (orig) => ({ ...(await orig<typeof import('../src/services/verify')>()), fetchPublicText: (await import('./helpers/snippets')).fetchPublicText }));
const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { loadBundle, recommendQueue } = await import('../src/services/recommendations');
const cards = await import('../src/services/clickCards');
vi.setConfig({ testTimeout: 30_000 });

let app: FastifyInstance;
let w: Awaited<ReturnType<typeof world>>;
const DAY = 864e5;
const context = { pageText: 'Invoice software for small teams.', facts: '', brandNames: [], mainSearch: 'invoice software price', clickedSearches: [], otherTitles: [] };
const change = async (path: string, status: string, over: object = {}) =>
  (await db.insert(schema.snippetChanges).values({ orgId: w.org, siteId: w.site, urlKey: `acme.example/${path}`, url: u(path), status, before: OLD, options: [{ ...NEW, reason: 'r', recommended: true, issues: [] }], context, ...(status === 'proposed' ? {} : { chosen: NEW, approvedAt: new Date('2026-12-01T10:00:00Z') }), ...over }).returning())[0]!.id;
const siteRow = async () => (await db.query.sites.findFirst({ where: eq(schema.sites.id, w.site) }))!;
const orgRow = async () => (await db.query.organizations.findFirst({ where: eq(schema.organizations.id, w.org) }))!;
/** the older cards' own trigger: a search at place 2 with 900 impressions and 0.5% clicks, and the engine's action for it */
const bundle = async () => {
  const site = await siteRow();
  const x = await loadBundle(await orgRow(), site);
  x.search.queries = [{ query: 'invoice software price', page: PAGE, position: 2, impressions: 900, clicks: 4, ctr: 0.005 }] as never;
  x.search.snapshot = { ...(x.search.snapshot ?? {}), receivedAt: '2026-12-20T06:00:00Z', gsc: { connected: true }, ga4: { connected: true }, actions: [{ source: 'site_tracker', type: 'ctr', keyword: 'invoice software price', url: PAGE, title: 'Rewrite the title', action: 'Rewrite the title', detail: 'd', priority: 'high' }] } as never;
  return { site, x };
};
const queue = async () => { const { site, x } = await bundle(); return recommendQueue(site, x); };
const ctr = (rs: Recommendation[]) => rs.filter((r) => /:ctr:/.test(r.id));
const clicks = (rs: Recommendation[]) => rs.filter((r) => r.id.startsWith('click:'));

beforeAll(async () => {
  app = await buildApp();
  w = await world(app, { db, schema });
});
afterAll(() => app.close());
beforeEach(async () => {
  await db.delete(schema.snippetChanges);
  await db.delete(schema.clickPages);
  await db.delete(schema.recommendationStates);
  await w.mode('on');
  await w.page();
  engine.alerts = [];
  live.pages.clear();
  show({});
});

describe('not on: nothing changes', () => {
  it('off and shadow keep the older cards, have no new ones, and are the same list', async () => {
    await change('pricing', 'proposed');
    const lists: Recommendation[][] = [];
    for (const mode of ['off', 'shadow']) {
      await w.mode(mode);
      const list = await queue();
      expect(ctr(list).length, mode).toBeGreaterThan(0);
      expect(clicks(list), mode).toEqual([]);
      expect((await bundle()).x.clicks, mode).toBeNull();
      const needs: NeedsYouItem[] = (await w.owner.get(`${w.base}/data/pipeline`)).body.needsYou;
      expect(needs.filter((n) => n.kind.startsWith('click_')), mode).toEqual([]);
      expect(await cards.clickDecisionBlock(w.org), mode).toEqual([]);
      expect(await cards.clickTitlesForSummary(await siteRow()), mode).toBeUndefined();
      lists.push(list);
    }
    expect(lists[1]).toEqual(lists[0]);
  });
});

describe('on', () => {
  it('one card per page, the two older click-rate cards are gone, also when the list could not be read', async () => {
    const list = await queue();
    expect(clicks(list).map((r) => r.id)).toEqual(['click:acme.example/pricing']);
    expect(ctr(list)).toEqual([]);
    // the card leads to its own page in the list
    const row = (await w.owner.get(`${w.base}/data/clicks`)).body.pages[0];
    expect(clicks(list)[0]!.action?.page).toBe(`search?tab=clicks&page=${row.id}`);
    const { site, x } = await bundle();
    const unread = recommendQueue(site, { ...x, clicks: null });
    expect([...clicks(unread), ...ctr(unread)]).toEqual([]);
  });

  it('the tab, Recommendations and Needs you count the same pages', async () => {
    for (const p of ['a', 'b', 'c', 'd', 'e']) await w.page(u(p));
    await change('a', 'proposed');
    await change('b', 'approved');
    await change('c', 'testing', { liveAt: new Date(Date.now() - 5 * DAY) });
    await change('d', 'writing');
    const tab = (await w.owner.get(`${w.base}/data/clicks`)).body;
    expect(tab.pages).toHaveLength(6);
    const { x } = await bundle();
    const stages = x.clicks!.actions.map((a) => `${a.stage} ${a.page.url.split('/').pop()}`).sort();
    expect(stages).toEqual(['approve a', 'options e', 'options pricing', 'publish b']);
    const { clickStage } = await import('@seo/shared');
    expect(tab.pages.filter((p: never) => clickStage(p)).length).toBe(4);
    expect(clicks(await queue()).length).toBe(4);
    const needs: NeedsYouItem[] = (await w.owner.get(`${w.base}/data/pipeline`)).body.needsYou;
    const mine = needs.filter((n) => n.kind.startsWith('click_'));
    expect(mine.map((n) => `${n.kind} ${n.id}`).sort()).toEqual(['click_approve click:acme.example/a', 'click_publish click:acme.example/b']);
    expect(mine.find((n) => n.kind === 'click_publish')!.guideVars).toEqual({ pageUrl: u('b'), newTitle: NEW.title, newDescription: NEW.description });
    expect(clicks((await w.owner.get(`${w.base}/recommendations/board`)).body.todo).length).toBe(4);
  });

  it('a page whose title just changed is waiting, not asked for again', async () => {
    await change('pricing', 'done', { liveAt: new Date(Date.now() - 10 * DAY), verdict: 'not_tested', clean: false });
    expect(clicks(await queue())).toEqual([]);
    expect((await bundle()).x.clicks!.pages[0]!.hold).toBeTruthy();
  });

  it('what waits for the person stands first in the list, whatever it could win', async () => {
    for (const p of ['a', 'b', 'c']) await w.page(u(p));
    await change('c', 'approved');
    await change('b', 'testing', { liveAt: new Date(Date.now() - 5 * DAY) });
    expect((await w.owner.get(`${w.base}/data/clicks`)).body.pages[0].url).toBe(u('c'));
  });

  it('a new title that is live without its new description still asks for it', async () => {
    await change('pricing', 'live', { liveAt: new Date(), lastCheck: { at: new Date().toISOString(), found: 'new_text', title: NEW.title, missing: ['description'] } });
    const needs: NeedsYouItem[] = (await w.owner.get(`${w.base}/data/pipeline`)).body.needsYou;
    expect(needs.find((n) => n.kind === 'click_publish')!.title).toBe('Add the approved description to acme.example/pricing');
  });

  it('after a title that went down the card offers the earlier one; not when the test was unclean, or it is back already', async () => {
    const test = (clean: boolean) => ({ days: 28, beforeTo: '2026-10-01', input: { before: { clicks: 60 }, after: { clicks: 30 } }, result: { verdict: 'down', change: -0.4, range: [-0.6, -0.1], clean, reasons: [] } });
    const titled = async (title: string) => { const [p] = await db.select().from(schema.clickPages); await db.update(schema.clickPages).set({ figures: { ...(p!.figures as object), title } as never }); };
    await titled(NEW.title);
    const old = { liveAt: new Date(Date.now() - 60 * DAY), createdAt: new Date(Date.now() - 62 * DAY) };
    const id = await change('pricing', 'done', { ...old, test: test(true) });
    const title = async () => clicks(await queue()).map((r) => r.title);
    expect(await title()).toEqual(['Put the earlier title of acme.example/pricing back']);
    expect((await w.owner.get(`${w.base}/data/clicks`)).body.pages[0].wentDown).toBe(id);
    await db.update(schema.snippetChanges).set({ test: test(false) as never }).where(eq(schema.snippetChanges.id, id));
    expect(await title()).toEqual(['Get a new title for acme.example/pricing']);
    await db.update(schema.snippetChanges).set({ test: test(true) as never }).where(eq(schema.snippetChanges.id, id));
    const back = await change('pricing', 'done', { restoresId: id, liveAt: new Date(Date.now() - 40 * DAY) });
    expect(await title()).toEqual(['Get a new title for acme.example/pricing']);
    // the person looked at the earlier text and kept the text of today
    await db.update(schema.snippetChanges).set({ status: 'dismissed', liveAt: null }).where(eq(schema.snippetChanges.id, back));
    expect(await title()).toEqual(['Get a new title for acme.example/pricing']);
    await db.delete(schema.snippetChanges).where(eq(schema.snippetChanges.id, back));
    expect(await title()).toEqual(['Put the earlier title of acme.example/pricing back']);
    // or put it back by hand: the page has it again
    await titled(OLD.title);
    expect(await title()).toEqual(['Get a new title for acme.example/pricing']);
  });

  it('the card follows the page: to do, then waiting while Google and the proof need time, never "resolved" because someone clicked', async () => {
    const board = async () => (await w.owner.get(`${w.base}/recommendations/board`)).body;
    expect(clicks((await board()).todo)).toHaveLength(1);
    const id = await change('pricing', 'approved');
    expect(clicks((await board()).todo)[0]!.title).toBe('Put the new title on acme.example/pricing');
    await db.update(schema.snippetChanges).set({ status: 'testing', liveAt: new Date() }).where(eq(schema.snippetChanges.id, id));
    const after = await board();
    expect([clicks(after.todo), clicks(after.resolved)]).toEqual([[], []]);
    expect(clicks(after.waiting)).toHaveLength(1);
    await db.delete(schema.snippetChanges);
    await db.delete(schema.clickPages);
    expect(clicks((await board()).resolved)).toHaveLength(1);
  });

  it('the weekly digest names the pages waiting for a choice, for this company only', async () => {
    await change('pricing', 'proposed');
    const [line, ...rest] = await cards.clickDecisionBlock(w.org);
    expect(rest).toEqual([]);
    expect(line).toEqual({ site: 'acme.example', title: 'New title waits for you', detail: 'acme.example/pricing. Nothing changes until you choose.', url: `http://localhost:5173/o/${w.org}/sites/${w.site}/search?tab=clicks` });
    expect(await cards.clickDecisionBlock(w.otherOrg)).toEqual([]);
  });

  it('Page Watch calls a title we approved expected, and leaves every other alert alone', async () => {
    await change('pricing', 'live', { liveAt: new Date() });
    const alert = (id: string, summary: string, subject = 'Title changed: acme.example/pricing') => ({ message_id: id, subject, summary, kind: 'page_watch', severity: 'medium', received_at: '2026-12-02T06:00:00Z', status: 'open' });
    engine.alerts = [
      alert('watch:acme.example:title_changed:1', `The title changed to "${NEW.title}" (it was "Pricing").`),
      alert('watch:acme.example:title_changed:2', 'The title changed to "Home" (it was "Pricing").'),
      alert('watch:acme.example:title_changed:3', `The title changed to "${NEW.title}" (it was "Blog").`, 'Title changed: acme.example/blog'),
      alert('m4', `The page says "${NEW.title}".`, 'Noindex added: acme.example/pricing'),
    ];
    const texts = async () => ((await w.owner.get(`${w.base}/data/alerts`)).body.alerts as { summary: string }[]).map((a) => a.summary);
    const plain = engine.alerts.map((a) => a.summary);
    const on = await texts();
    expect(on[0]).toMatch(/^Expected: you approved this title on .*2026\. The title changed to/);
    expect(on.slice(1)).toEqual(plain.slice(1));
    expect(((await w.owner.get(`${w.base}/data/alerts`)).body.alerts as { expected?: boolean }[]).map((a) => !!a.expected)).toEqual([true, false, false, false]);
    await w.mode('off');
    expect(await texts()).toEqual(plain);
  });

  it('the monthly summary gets the titles seen live', async () => {
    await change('pricing', 'done', { liveAt: new Date('2026-11-02T00:00:00Z'), verdict: 'up', clean: true });
    await change('a', 'approved');
    expect(await cards.clickTitlesForSummary(await siteRow())).toEqual([expect.objectContaining({ url: PAGE, title: NEW.title, verdict: 'up', clean: true, liveAt: '2026-11-02T00:00:00.000Z' })]);
  });
});
