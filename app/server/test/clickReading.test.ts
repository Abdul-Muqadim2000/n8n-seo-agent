import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DOMAIN, fakeGoogle, html, readingDepsOf, SITE, u, type FakeGoogle } from './helpers/clicks';

// CLICKS TO WIN S3 / S4 / S8: the weekly reading, what it finds, what it refuses to say, and who sees it. Real Postgres (PGlite), a made-up
// Search Console, no network.

vi.hoisted(() => {
  process.env.APP_URL = 'http://localhost:5173';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.CREDIT_GUARD = 'false';
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_API_KEY = 'test-only';
  process.env.PLATFORM_ADMIN_EMAILS = 'boss@admin.example';
  process.env.SEO_GOOGLE_SA_EMAIL = 'reader@acme.example';
  process.env.SEO_GOOGLE_SA_PRIVATE_KEY = 'PRIVATE KEY (made up)';
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/n8n/client', async (orig) => ({ ...(await orig<typeof import('../src/n8n/client')>()), rows: vi.fn(async () => []), siteRows: vi.fn(async () => []) }));
const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { signUp } = await import('./helpers/client');
const R = await import('../src/services/clickReading');
const { GoogleRefused } = await import('../src/services/google');
vi.setConfig({ testTimeout: 30_000 });

const NOW = Date.parse('2026-12-27T12:00:00Z');
const WEEK = 7 * 864e5;
let app: FastifyInstance;
type C = Awaited<ReturnType<typeof signUp>>['c'];
let owner: C, member: C, boss: C, other: C;
let org = '', site = '';
let g: FakeGoogle;
const row = async () => (await db.query.sites.findFirst({ where: eq(schema.sites.id, site) }))!;
const mode = (m: string) => db.update(schema.sites).set({ clickRateMode: m }).where(eq(schema.sites.id, site));
const get = (c: C) => c.get(`/api/orgs/${org}/sites/${site}/data/clicks`);

beforeAll(async () => {
  app = await buildApp();
  const person = async (email: string) => {
    const x = await signUp(app, email);
    await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.email, email));
    return x.c;
  };
  [owner, member, boss, other] = [await person('owner@acme.example'), await person('member@acme.example'), await person('boss@admin.example'), await person('owner@other.example')];
  org = (await owner.post('/api/orgs', { name: 'Acme' })).body.id;
  await other.post('/api/orgs', { name: 'Other' });
  const m = await db.query.users.findFirst({ where: eq(schema.users.email, 'member@acme.example') });
  await db.insert(schema.memberships).values({ orgId: org, userId: m!.id, role: 'member' });
  site = (await db.insert(schema.sites).values({ orgId: org, domain: DOMAIN, country: 'United States', verificationToken: 't', verifiedAt: new Date(), trackingStatus: 'active' }).returning())[0]!.id;
});
afterAll(() => app.close());
beforeEach(async () => {
  g = { rows: () => SITE, asked: [] };
  await db.delete(schema.clickReadings);
  await db.delete(schema.clickPages);
  await db.update(schema.sites).set({ clickRateTry: null, gscReadable: null }).where(eq(schema.sites.id, site));
  await mode('on');
});

describe('off', () => {
  it('asks Google nothing, stores nothing and says only "off"', async () => {
    await mode('off');
    expect(await R.clickReadingTick(null, NOW, readingDepsOf(g))).toBe(0);
    expect(await R.readSite(await row(), NOW, readingDepsOf(g), null)).toBe(false);
    expect([g.asked.length, (await db.select().from(schema.clickReadings)).length, (await row()).clickRateTry]).toEqual([0, 0, null]);
    for (const c of [owner, boss]) expect((await get(c)).body).toEqual({ mode: 'off' });
  });
  it('shadow: read, and seen by our team only', async () => {
    await mode('shadow');
    expect(await R.clickReadingTick(null, NOW, readingDepsOf(g))).toBe(1);
    expect((await get(owner)).body).toEqual({ mode: 'off' });
    expect((await get(boss)).body).toMatchObject({ mode: 'shadow', empty: '', canApprove: false });
  });
  it('another company gets 404', async () => {
    expect((await get(other)).status).toBe(404);
    const o = (await other.get('/api/me')).body.orgs?.[0]?.id ?? (await db.query.organizations.findFirst({ where: eq(schema.organizations.name, 'Other') }))!.id;
    expect((await other.get(`/api/orgs/${o}/sites/${site}/data/clicks`)).status).toBe(404);
  });
});

describe('the reading', () => {
  it('two periods of 28 final days, the low page with its reasons, the ranking page, figures added over countries and #jumps', async () => {
    g.unnamed = [{ page: u('p0'), clicks: 45, impressions: 100 }];
    await R.clickReadingTick(null, NOW, readingDepsOf(g));
    const d = (await get(owner)).body;
    expect(d.period).toEqual({ start: '2026-11-27', end: '2026-12-24' });
    expect(d.previous).toEqual({ start: '2026-10-30', end: '2026-11-26' });
    expect(d.hiddenShare).toBe(0.1);   // 45 of 460 clicks
    expect(d.change).toMatchObject({ clicks: { prev: 460, cur: 460 }, main: 'steady' });
    const p = d.pages.find((x: any) => x.url === u('pricing'));
    expect(p).toMatchObject({ kind: 'snippet', state: 'low', clicks: 5, impressions: 1200, mainSearch: 'invoice software price', cause: 'weak_text', hold: null, change: null });
    expect(p.usualClicks).toBeGreaterThan(30);
    expect(p.evidence.join(' ')).toMatch(/does not say what the page is about/);
    expect(p.evidence.join(' ')).toMatch(/was not read in the last 35 days/);
    expect(d.pages.find((x: any) => x.kind === 'ranking')).toMatchObject({ url: u('archive'), position: 14, clicks: 0 });
    expect(d).toMatchObject({ stale: false, optionsCredits: 3, canApprove: true, notWinnable: { aiAnswers: 0 }, finished: [], together: null });
    expect((await get(member)).body.canApprove).toBe(false);
    expect(g.asked.every((q) => q.start >= '2026-04-28')).toBe(true);
  });
  it('AI answers refused: not known, never 0, and the page says so', async () => {
    g.ai = 'refused';
    await R.clickReadingTick(null, NOW, readingDepsOf(g));
    const d = (await get(owner)).body;
    expect(d.notWinnable.aiAnswers).toBeNull();
    expect(d.pages[0].evidence.join(' ')).toMatch(/did not tell us how often/);
  });
  it('mostly shown inside AI answers: no title problem', async () => {
    g.ai = [{ page: u('pricing'), impressions: 1000 }];
    await R.clickReadingTick(null, NOW, readingDepsOf(g));
    expect((await get(owner)).body.pages.some((p: any) => p.url === u('pricing'))).toBe(false);
  });
  it('gone, moved, hidden from Google, held or settling pages open nothing', async () => {
    const at = (r: object) => readingDepsOf(g, r);
    const found = async (deps: ReturnType<typeof at>) => (await R.makeReading(await row(), NOW, deps)).pages.map((p) => p.url);
    expect(await found(at({}))).toContain(u('pricing'));
    expect(await found(at({ unusable: async () => new Set([`${DOMAIN}/pricing`]) }))).not.toContain(u('pricing'));
    expect(await found(at({ holds: async () => (url: string) => (url === u('pricing') ? 'held' : null) }))).not.toContain(u('pricing'));
    expect(await found(at({ fetchPage: async (url: string) => ({ status: 404, text: 'x', finalUrl: url }) }))).not.toContain(u('pricing'));
    expect(await found(at({ fetchPage: async () => ({ status: 200, text: html({ title: 'New' }), finalUrl: u('plans') }) }))).not.toContain(u('pricing'));
    expect(await found(at({ fetchPage: async (url: string) => ({ status: 200, text: html({ title: 'P', head: '<meta name="robots" content="noindex">' }), finalUrl: url }) }))).not.toContain(u('pricing'));
  });
  it('a wall against robots or a server error is "not read", never "solved"', async () => {
    for (const status of [403, 429, 503]) {
      const r = await R.makeReading(await row(), NOW, readingDepsOf(g, { fetchPage: async (url: string) => ({ status, text: '<title>Just a moment</title>', finalUrl: url }) }));
      expect(r.pages.find((x) => x.url === u('pricing')), String(status)).toMatchObject({ cause: 'not_checked' });
    }
  });
  it('a page on hold keeps its row; when the holds cannot be read nothing is stored and we try again', async () => {
    await R.clickReadingTick(null, NOW, readingDepsOf(g));
    await R.clickReadingTick(null, NOW + WEEK, readingDepsOf(g, { holds: async () => (url: string) => (url === u('pricing') ? 'held' : null) }));
    expect((await db.select().from(schema.clickPages)).find((x) => x.url === u('pricing'))!.closedAt).toBeNull();
    const n = (await db.select().from(schema.clickReadings)).length;
    await R.clickReadingTick(null, NOW + 2 * WEEK, readingDepsOf(g, { holds: async () => Object.assign(() => null, { unread: true }) }));
    expect((await db.select().from(schema.clickReadings)).length).toBe(n);
    expect((await row()).clickRateTry?.error).toBe('failed');
  });
  it('a website Google knows for five weeks has no earlier period: no "clicks rose"', async () => {
    g.days = (q) => { const from = '2026-11-20'; const out: string[] = []; for (let d = q.start; d <= '2026-12-24'; d = R.dayPlus(d, 1)) if (d >= from) out.push(d); return out; };
    const { summary } = await R.makeReading(await row(), NOW, readingDepsOf(g));
    expect([summary.previous, summary.change, summary.start]).toEqual([null, null, '2026-11-27']);
  });
  it('the page row keeps every click of the page beside the ones a title can win; a cut list hides nothing it does not know', async () => {
    g.rows = () => [...SITE, { query: 'acme', page: u('pricing'), clicks: 210, impressions: 400, position: 1 }];
    const f = async (d = readingDepsOf(g)) => R.makeReading(await row(), NOW, d);
    expect((await f()).pages.find((x) => x.url === u('pricing'))!.figures).toMatchObject({ clicks: 5, allClicks: 215 });
    const cut = fakeGoogle(g);
    const r = await f(readingDepsOf(g, { google: async () => ({ ...cut, read: async (q) => ({ ...(await cut.read(q)), capped: q.dimensions.length === 4 }) }) }));
    expect(r.summary).toMatchObject({ capped: true, hiddenShare: null });
  });
  it('the same title, as Google shows titles', () => {
    const own = 'Invoice software price: plans from 20 a month | Acme';
    for (const s of [own, 'Invoice software price: plans from 20 a month', 'Acme: Invoice software price: plans from 20 a month', 'Invoice software price: plans...', 'Invoice software price: plans from 20 ... - Acme']) expect(R.sameTitle(s, own, ['Acme']), s).toBe(true);
    expect(R.sameTitle('Tax and customs help', 'Tax & customs help')).toBe(true);
    for (const s of ['Pricing', 'Invoice software', 'Acme', 'Acme...']) expect(R.sameTitle(s, own, ['Acme']), s).toBe(false);
    expect(R.sameTitle('Pricing', 'Pricing plans for small teams', ['Acme'])).toBe(false);
  });
  it('new title or earlier title: a title that fits both is told by the whole of it, else it is not known', () => {
    const now = 'CRM Software | Free Demo for UAE Firms';
    expect(R.showsNew('CRM Software', 'CRM Software', now, ['Acme'])).toBe(false);
    expect(R.showsNew('CRM Software | Acme', 'CRM Software', 'CRM Software: Prices, Setup and Support', ['Acme'])).toBe(false);
    expect(R.showsNew(`${now} - Acme`, 'CRM Software', now, ['Acme'])).toBe(true);
    expect(R.showsNew('Free Demo for UAE Firms', 'CRM Software', now, ['Acme'])).toBe(true);
    expect(R.showsNew('CRM Soft\u2026', 'CRM Software', now, ['Acme'])).toBeNull();
    expect(R.showsNew('Something else', 'CRM Software', now, ['Acme'])).toBe(false);
  });
  it('a rarely shown website with older figures keeps its earlier period', async () => {
    const shown = ['2026-10-10', '2026-11-08', '2026-11-20', '2026-12-05', '2026-12-20'];
    g.days = (q) => shown.filter((d) => d >= q.start && d <= q.end);
    expect((await R.makeReading(await row(), NOW, readingDepsOf(g))).summary.previous).not.toBeNull();
  });
  it('a page we could not open is "not checked", never "no problem"', async () => {
    const r = await R.makeReading(await row(), NOW, readingDepsOf(g, { fetchPage: async () => null }));
    const p = r.pages.find((x) => x.url === u('pricing'))!;
    expect(p.cause).toBe('not_checked');
    expect(p.evidence.join(' ')).toMatch(/could not open the page/);
  });
  it('a page that no longer applies is closed, not deleted; it comes back as the same row', async () => {
    await R.clickReadingTick(null, NOW, readingDepsOf(g));
    const before = await db.select().from(schema.clickPages);
    g.rows = () => SITE.map((r) => (r.page.startsWith(u('pricing')) ? { ...r, clicks: r.impressions / 20 } : r));
    await R.clickReadingTick(null, NOW + WEEK, readingDepsOf(g));
    const p = (await db.select().from(schema.clickPages)).find((x) => x.url === u('pricing'))!;
    expect(p.closedAt).not.toBeNull();
    expect((await get(owner)).body.pages.some((x: any) => x.url === u('pricing'))).toBe(false);
    g.rows = () => SITE;
    await R.clickReadingTick(null, NOW + 2 * WEEK, readingDepsOf(g));
    const again = (await db.select().from(schema.clickPages)).find((x) => x.url === u('pricing'))!;
    expect([again.id, again.closedAt]).toEqual([before.find((x) => x.url === u('pricing'))!.id, null]);
  });
});

describe('a reading that fails', () => {
  it('keeps the last good one, says it is old, opens and closes nothing', async () => {
    await R.clickReadingTick(null, NOW, readingDepsOf(g));
    const before = (await get(owner)).body;
    g.fail = new Error('down');
    await R.clickReadingTick(null, NOW + WEEK, readingDepsOf(g));
    const after = (await get(owner)).body;
    expect(after).toEqual({ ...before, stale: true });
    // the next tries wait, then a good one clears it
    g.fail = undefined;
    expect(await R.clickReadingTick(null, NOW + WEEK + 3600_000, readingDepsOf(g))).toBe(0);
    expect(await R.clickReadingTick(null, NOW + WEEK + 7 * 3600_000, readingDepsOf(g))).toBe(1);
    expect((await get(owner)).body).toMatchObject({ stale: false, period: { end: '2026-12-31' } });
  });
  it('late Google data is no reading; a website with no showings is "no data"', async () => {
    g.days = (q) => Array.from({ length: 40 }, (_, i) => R.dayPlus(q.start, i));
    await R.clickReadingTick(null, NOW, readingDepsOf(g));
    expect((await get(owner)).body).toMatchObject({ empty: 'first_reading', period: null });
    expect((await row()).clickRateTry?.error).toBe('late');
    g.days = () => [];
    await R.clickReadingTick(null, NOW + 7 * 3600_000, readingDepsOf(g));
    expect((await get(owner)).body).toMatchObject({ empty: 'no_data', change: null, pages: [], notWinnable: { aiAnswers: null } });
  });
  it('no access: "not connected", or "expired" when the website had access', async () => {
    const none = { ...readingDepsOf(g), google: async () => null };
    await R.clickReadingTick(null, NOW, none);
    expect((await get(owner)).body.empty).toBe('not_connected');
    await db.update(schema.sites).set({ gscReadable: true }).where(eq(schema.sites.id, site));
    expect((await get(owner)).body.empty).toBe('expired');
    g.fail = new GoogleRefused(403, 'no');
    await R.clickReadingTick(null, NOW + 7 * 3600_000, readingDepsOf(g));
    expect((await row()).clickRateTry?.error).toBe('not_connected');
  });
});

describe('the job', () => {
  it('one failing website does not stop the next; one website is read by one server at a time', async () => {
    const [b] = await db.insert(schema.sites).values({ orgId: org, domain: 'second.acme.example', country: 'United States', verificationToken: 'b', verifiedAt: new Date(), trackingStatus: 'active', clickRateMode: 'on' }).returning();
    const deps = readingDepsOf(g, { google: async (d) => { if (d === DOMAIN) throw new Error('boom'); return fakeGoogle(g); } });
    expect(await R.clickReadingTick(null, NOW, deps)).toBe(2);
    expect((await db.select().from(schema.clickReadings)).map((r) => r.siteId)).toEqual([b!.id]);
    await db.delete(schema.sites).where(eq(schema.sites.id, b!.id));
    await db.update(schema.sites).set({ clickRateTry: null }).where(eq(schema.sites.id, site));
    const s = await row();
    const both = await Promise.all([R.readSite(s, NOW, readingDepsOf(g), null), R.readSite(s, NOW, readingDepsOf(g), null)]);
    expect(both.filter(Boolean)).toHaveLength(1);
  });
  it('is due once a week at the website\'s own moment, and again after a restart that lost it', () => {
    const slot = R.lastSlot('abc', NOW);
    expect(slot).toBeLessThanOrEqual(NOW);
    expect(NOW - slot).toBeLessThan(WEEK);
    expect(R.lastSlot('abd', NOW)).not.toBe(slot);
    const due = (last: number | null, tried: object | null) => R.readingDue({ siteId: 'abc', last: last == null ? null : new Date(last), tried: tried as never, now: NOW });
    expect([due(null, null), due(slot + 1, null), due(slot - 1, null)]).toEqual([true, false, true]);
    const ago = (h: number) => new Date(NOW - h * 3600_000).toISOString();
    expect([due(null, { at: ago(0.5) }), due(null, { at: ago(2) }), due(null, { at: ago(2), error: 'failed' }), due(null, { at: ago(7), error: 'failed' })]).toEqual([false, true, false, true]);
  });
});

describe('the evidence', () => {
  const results = (over: object = {}) => ({ at: '2026-12-20T00:00:00Z', results: [{ position: 1, host: DOMAIN, url: u('pricing'), title: 'Plans and Costs', description: '' }], aiOverview: null, ads: null, ...over });
  const of = async (r: object | null, page: object = {}, rows = SITE) => {
    g.rows = () => rows;
    const out = await R.makeReading(await row(), NOW, readingDepsOf(g, { results: async () => r as never, fetchPage: async (url) => ({ status: 200, text: html({ title: 'Invoice software price', description: 'What it costs.', h1: 'Pricing', ...page }), finalUrl: url }) }));
    return out.pages.find((p) => p.url === u('pricing'))!;
  };
  it('names the first reason that applies, each with its date', async () => {
    expect((await of(results({ results: [{ position: 1, host: DOMAIN, url: u('pricing'), title: 'Invoice software price - Acme', description: '' }] }))).cause).toBe('none');
    expect(await of(results())).toMatchObject({ cause: 'google_other_title', evidence: [expect.stringContaining('(read 20 Dec 2026)')] });
    expect((await of(results({ aiOverview: true }))).cause).toBe('crowded');
    const two = await of(results({ aiOverview: true }), {}, [...SITE, { query: 'invoice software price', page: u('blog-price'), clicks: 1, impressions: 700, position: 6 }]);
    expect(two.cause).toBe('two_pages');
    expect(two.evidence[0]).toContain('/blog-price 700 times');
  });
  it('a stored results page: the newest clean one of this market; Google redirect links and old readings are no reading', async () => {
    const cache = (at: string, url: string, title: string, key = 'serp:invoice software price|2840|en|desktop') => ({ key, value: JSON.stringify({ at, ai_overview_seen: true, item_types: ['organic', 'paid'], items: [{ type: 'organic', rank_group: 1, url, title, description: 'd' }] }) });
    const s = { domain: DOMAIN, country: 'United States' };
    const read = (rows: object[], ranks: object[] = []) => R.storedResults(s, 'Invoice  software price', NOW, { cache: (async () => rows) as never, ranks: (async () => ranks) as never });
    expect(await read([cache('2026-12-20T00:00:00Z', u('pricing'), 'A &amp; B <b>')])).toMatchObject({ at: '2026-12-20T00:00:00Z', aiOverview: true, ads: true, results: [{ host: DOMAIN, title: 'A & B b' }] });
    expect(await read([cache('2026-10-20T00:00:00Z', u('pricing'), 'Old')])).toBeNull();
    expect(await read([cache('2026-12-20T00:00:00Z', 'https://www.google.com/goto?url=x', 'Hidden')])).toBeNull();
    expect(await read([cache('2026-12-20T00:00:00Z', u('pricing'), 'Other market', 'serp:invoice software price|2586|en|desktop')])).toBeNull();
    const rank = { device: '', checked_at: '2026-12-22T00:00:00Z', features_json: JSON.stringify({ ai_overview: { shown: false } }), snapshot_json: JSON.stringify({ top: [{ p: 1, u: u('pricing'), t: 'Newer' }] }) };
    expect(await read([cache('2026-12-20T00:00:00Z', u('pricing'), 'A')], [rank])).toMatchObject({ aiOverview: false, ads: null, results: [{ title: 'Newer' }] });
  });
  it('a hostile page is read as plain text, in linear time', async () => {
    const { readPage } = await import('../src/lib/htmlScan');
    const t0 = Date.now();
    readPage('<script'.repeat(140_000), (s) => s);
    readPage('<h1><nav>'.repeat(110_000), (s) => s);
    readPage('<meta name="description" '.repeat(40_000), (s) => s);
    readPage(`${'<script></script>'.repeat(58_000)}<!-- the only comment -->`, (s) => s);
    expect(Date.now() - t0).toBeLessThan(3000);
    const p = readPage('<html lang="en"><head><title>A &lt;b&gt; C</title></head><body><script>alert(1)</script><nav>Menu</nav><h2>Plans</h2>Text<footer>f</footer></body></html>', (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
    expect(p).toMatchObject({ title: 'A b C', headings: ['Plans'], text: 'Plans Text', language: 'en', noindex: false });
  });
});
