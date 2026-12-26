import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { vi } from 'vitest';
import type * as Db from '../../src/db';
import type { SnippetChangeRow } from '../../src/db/schema';
import { DOMAIN, html, u } from './clicks';
import { signUp } from './client';

/** CLICKS TO WIN tests: what the live pages say now (the only "website" these tests read), and what the options engine answers. */
export const live = { pages: new Map<string, string | number>(), engine: null as null | ((body: any) => unknown), calls: [] as any[] };
export const fetchPublicText = vi.fn(async (url: string) => {
  const p = live.pages.get(url);
  if (p === undefined) throw new Error('not reachable');
  return typeof p === 'number' ? { status: p, text: '', finalUrl: url } : { status: 200, text: p, finalUrl: url };
});
export const snippetCall = vi.fn(async (body: any) => {
  live.calls.push(body);
  const json = live.engine ? await live.engine(body) : answer();
  return json && typeof json === 'object' && 'kind' in json ? json : { kind: 'answered', status: 200, json, error: null };
});
export const ledger = { ai_usd: 0.03, dataforseo_usd: 0, ai_cost_estimated: false };
export const NEW = { title: 'Invoice software price: plans from 20 a month', description: 'See what each invoice software plan costs and what it includes, for small teams.', h1: 'Invoice software price and plans' };
export const answer = (over: object = {}) => ({
  ok: true,
  options: [
    { ...NEW, reason: 'Says what the page answers.', based_on: ['page'], recommended: true },
    { ...NEW, title: 'The best invoice software price', reason: 'r', recommended: false },
    { ...NEW, title: 'Invoice software price for small teams', reason: 'r', recommended: true },
  ],
  intent_match: 'match', intent_note: '', notes: [], run_ledger: ledger, ...over,
});
export const PAGE = u('pricing');
export const OLD = { title: 'Pricing', description: 'Our plans.', h1: 'Pricing' };
export const show = (o: { title?: string; description?: string; h1?: string }, url = PAGE) => live.pages.set(url, html({ ...OLD, ...o }));

/** An owner, a member and another company; acme.example is on, with one page that asks for a new title. */
export async function world(app: FastifyInstance, { db, schema }: Pick<typeof Db, 'db' | 'schema'>) {
  const person = async (email: string) => {
    const x = await signUp(app, email);
    await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.email, email));
    return x.c;
  };
  const [owner, member, boss, other] = [await person('owner@acme.example'), await person('member@acme.example'), await person('boss@admin.example'), await person('owner@other.example')];
  const org = (await owner.post('/api/orgs', { name: 'Acme' })).body.id as string;
  const otherOrg = (await other.post('/api/orgs', { name: 'Other' })).body.id as string;
  await db.insert(schema.creditLedger).values({ orgId: org, kind: 'grant', credits: 1000 });
  const m = await db.query.users.findFirst({ where: eq(schema.users.email, 'member@acme.example') });
  await db.insert(schema.memberships).values({ orgId: org, userId: m!.id, role: 'member' });
  const add = async (orgId: string, domain: string) => (await db.insert(schema.sites).values({ orgId, domain, country: 'United States', verificationToken: 't', verifiedAt: new Date(), trackingStatus: 'active', clickRateMode: 'on' }).returning())[0]!.id;
  const [site, otherSite] = [await add(org, DOMAIN), await add(otherOrg, 'other.example')];
  const figures = { title: 'Pricing', mainSearch: 'invoice software price', position: 1, impressions: 1200, clicks: 5, usualClicks: 50, clicksToWin: 45, searches: [{ query: 'invoice software price', clicks: 5, impressions: 1200, position: 1 }] };
  const page = async (url = PAGE, over: object = {}, siteId = site, orgId = org) =>
    (await db.insert(schema.clickPages).values({ orgId, siteId, urlKey: url.replace('https://', ''), url, kind: 'snippet', state: 'low', cause: 'weak_text', evidence: ['The title is vague.'], figures, firstSeenAt: new Date(), lastSeenAt: new Date(), ...over }).returning())[0]!.id;
  const base = `/api/orgs/${org}/sites/${site}`;
  const change = async (id: string): Promise<SnippetChangeRow> => (await db.query.snippetChanges.findFirst({ where: eq(schema.snippetChanges.id, id) }))!;
  return { owner, member, boss, other, org, otherOrg, site, otherSite, base, page, change, mode: (mode: string) => db.update(schema.sites).set({ clickRateMode: mode }).where(eq(schema.sites.id, site)) };
}
