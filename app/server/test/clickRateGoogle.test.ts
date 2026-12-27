import { generateKeyPairSync } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// CLICKS TO WIN S2: the Search Analytics client. The property comes only from the website's own domain; paging, the row cap and the retries.

vi.hoisted(() => {
  process.env.LOG_LEVEL = 'silent';
  process.env.SEO_GOOGLE_SA_EMAIL = 'reader@acme.example';
});
const key = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } }).privateKey;
process.env.SEO_GOOGLE_SA_PRIVATE_KEY = key;
const { gscReader, GoogleRefused } = await import('../src/services/google');

let entries: { siteUrl: string; permissionLevel: string }[];
let answers: { status: number; body: unknown }[];
let asked: { url: string; body: any }[];
const pause = vi.fn(async () => undefined);
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const row = (i: number) => ({ keys: [`q${i}`], clicks: 1, impressions: 10, position: 3 });

beforeEach(() => {
  entries = [{ siteUrl: 'sc-domain:other.example', permissionLevel: 'siteFullUser' }, { siteUrl: 'sc-domain:acme.example', permissionLevel: 'siteFullUser' }];
  answers = [];
  asked = [];
  pause.mockClear();
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('oauth2')) return json(200, { access_token: 't', expires_in: 3600 });
    if (url.endsWith('/webmasters/v3/sites')) return json(200, { siteEntry: entries });
    asked.push({ url, body: JSON.parse(String(init?.body)) });
    const a = answers.shift() ?? { status: 200, body: {} };
    return json(a.status, a.body);
  }));
});
const Q = { start: '2026-11-01', end: '2026-11-28', dimensions: ['query'] as const };

describe('Search Analytics', () => {
  it('asks only about the property of the website itself', async () => {
    const r = await gscReader('acme.example', pause);
    await r!.read(Q);
    expect(asked[0]!.url).toContain(encodeURIComponent('sc-domain:acme.example'));
    expect(asked[0]!.body).toMatchObject({ startDate: '2026-11-01', endDate: '2026-11-28', type: 'web', dataState: 'final', rowLimit: 25_000, startRow: 0 });
    expect(asked[0]!.body).not.toHaveProperty('scope');
  });
  it('no property of this domain (other customers have one, a look-alike has one): no reader, nothing asked', async () => {
    entries = [{ siteUrl: 'sc-domain:other.example', permissionLevel: 'siteOwner' }, { siteUrl: 'sc-domain:notacme.example', permissionLevel: 'siteOwner' }, { siteUrl: 'sc-domain:acme.example', permissionLevel: 'siteUnverifiedUser' }];
    expect(await gscReader('acme.example', pause)).toBeNull();
    expect(asked).toHaveLength(0);
  });
  it('one folder of the website is not the website, and https comes before an old http property', async () => {
    const own = (siteUrl: string) => ({ siteUrl, permissionLevel: 'siteFullUser' });
    entries = [own('https://acme.example/blog/')];
    expect(await gscReader('acme.example', pause)).toBeNull();
    entries = [own('https://acme.example/blog/'), own('http://acme.example/'), own('https://www.acme.example/')];
    expect((await gscReader('acme.example', pause))!.property).toBe('https://www.acme.example/');
  });
  it('reads page after page until a short one, and stops at the cap', async () => {
    const full = { status: 200, body: { rows: Array.from({ length: 25_000 }, (_, i) => row(i)) } };
    answers = [full, { status: 200, body: { rows: [row(1)] } }];
    const r = (await gscReader('acme.example', pause))!;
    const a = await r.read(Q);
    expect([a.rows.length, a.capped, asked.map((x) => x.body.startRow)]).toEqual([25_001, false, [0, 25_000]]);
    answers = [full, full];
    const b = await r.read({ ...Q, maxRows: 50_000 });
    expect([b.rows.length, b.capped]).toEqual([50_000, true]);
  });
  it('tries again on 429 and 5xx, not on a refusal; the AI scope is asked for by name', async () => {
    const r = (await gscReader('acme.example', pause))!;
    answers = [{ status: 429, body: {} }, { status: 503, body: {} }, { status: 200, body: { rows: [row(1)] } }];
    expect((await r.read(Q)).rows).toHaveLength(1);
    expect(pause).toHaveBeenCalledTimes(2);
    answers = [{ status: 400, body: { error: { message: 'Invalid scope' } } }];
    await expect(r.read({ ...Q, ai: true })).rejects.toMatchObject({ status: 400, message: 'Invalid scope' });
    expect(asked.at(-1)!.body.scope).toBe('generativeAi');
    answers = Array.from({ length: 3 }, () => ({ status: 500, body: {} }));
    await expect(r.read(Q)).rejects.toBeInstanceOf(GoogleRefused);
  });
});
