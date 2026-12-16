import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { decodeImportBytes, n8nSiteId } from '@seo/shared';

// Launch gaps B1 (2026-12-16): a backlink export from Ahrefs (UTF-16, tab separated), Semrush, Moz or Majestic is named by its tool, keeps
// the Domain rating and the link type, has its own slot per tool, and the answer says what it added to the link list: rows read, links
// saved, new and known linking websites (known ones by source), duplicates and every reason a row was set aside. Real Postgres (PGlite);
// the engine's Data Tables are an in-memory store.

const t = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, columns: null as Set<string> | null }));
vi.hoisted(() => {
  process.env.APP_URL = 'http://localhost:5173';
  process.env.LINK_BUILDER_JOBS = 'false';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.CREDIT_GUARD = 'false';
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_API_KEY = 'test-only';
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/lib/mailer', async (orig) => ({ ...(await orig<typeof import('../src/lib/mailer')>()), sendMail: vi.fn(async () => true) }));
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  type F = { columnName: string; condition: string; value: unknown };
  const match = (r: Record<string, unknown>, fs: F[] = []) => fs.every((f) => (f.condition === 'lt' ? String(r[f.columnName] ?? '') < String(f.value ?? '') : String(r[f.columnName] ?? '') === String(f.value ?? '')));
  const tbl = (n: string) => (t.tables[n] ??= []);
  return {
    ...real,
    rows: vi.fn(async (table: string, q: { filters?: F[] } = {}) => tbl(table).filter((r) => match(r, q.filters))),
    siteRows: vi.fn(async (table: string, domain: string, q: { extra?: F[] } = {}) => tbl(table).filter((r) => r.domain === domain && match(r, q.extra))),
    insertRows: vi.fn(async (table: string, rows: Record<string, unknown>[]) => (tbl(table).push(...rows), true)),
    deleteRows: vi.fn(async (table: string, fs: F[]) => ((t.tables[table] = tbl(table).filter((r) => !match(r, fs))), true)),
    ensureTable: vi.fn(async () => 'tbl'),
    ensureColumns: vi.fn(async () => t.columns),
    invalidateSite: vi.fn(),
    executions: vi.fn(async () => []),
  };
});

const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { signUp } = await import('./helpers/client');
const { recommend } = await import('../src/services/recommendations');
vi.setConfig({ testTimeout: 30_000, hookTimeout: 120_000 });

const DOMAIN = 'b1links.test';
let app: FastifyInstance;
let c: Awaited<ReturnType<typeof signUp>>['c'];
let orgId = '';
let siteId = '';
const url = () => `/api/orgs/${orgId}/sites/${siteId}/backlinks/import`;

const utf16le = (s: string) => {
  const out = new Uint8Array(2 + s.length * 2);
  out[0] = 0xff;
  out[1] = 0xfe;
  for (let i = 0; i < s.length; i++) (out[2 + i * 2] = s.charCodeAt(i) & 0xff), (out[3 + i * 2] = s.charCodeAt(i) >> 8);
  return out;
};
const AHREFS =
  [
    ['Referring page title', 'Referring page URL', 'Domain rating', 'UR', 'Target URL', 'Anchor', 'Nofollow', 'UGC', 'Sponsored', 'First seen', 'Last seen', 'Lost'],
    ['Members', 'https://peppol.org/members/', '72', '20', `https://${DOMAIN}/`, 'B1', 'false', 'false', 'false', '2026-08-01', '2026-12-01', ''],
    ['List', 'https://erplist.ae/uae', '31', '10', `https://${DOMAIN}/erp`, 'ERP partner', 'true', 'false', 'false', '2026-08-01', '2026-12-01', ''],
    ['List again', 'https://erplist.ae/uae', '31', '10', `https://${DOMAIN}/erp`, 'ERP partner', 'true', 'false', 'false', '2026-08-01', '2026-12-01', ''],
    ['Gone', 'https://old.example.org/a', '20', '5', `https://${DOMAIN}/`, 'old', 'false', 'false', 'false', '2026-01-01', '2026-10-01', '2026-11-01'],
    ['Report', 'https://www.hypestat.com/info/b1links.test', '70', '1', `https://${DOMAIN}/`, 'b1', 'false', 'false', 'false', '2026-08-01', '2026-12-01', ''],
    ['Own', `https://${DOMAIN}/blog`, '5', '1', `https://${DOMAIN}/`, 'home', 'false', 'false', 'false', '2026-08-01', '2026-12-01', ''],
  ]
    .map((r) => r.join('\t'))
    .join('\r\n') + '\r\n';

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
  const u = await signUp(app, 'b1@links.test');
  c = u.c;
  await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.email, 'b1@links.test'));
  orgId = (await c.post('/api/orgs', { name: 'B1 Links' })).body.id;
  const [s] = await db.insert(schema.sites).values({ orgId, domain: DOMAIN, country: 'United Arab Emirates', verificationToken: 't', verifiedAt: new Date(), trackingStatus: 'active' }).returning();
  siteId = s!.id;
  // the list the monitor already keeps: peppol.org (DataForSEO and Search Console)
  t.tables.backlinks = [{ domain: DOMAIN, site_id: n8nSiteId(DOMAIN), ref_domain: 'peppol.org', sources: 'dfs,gsc', status: 'live' }];
});
afterAll(async () => app?.close());

describe('POST .../backlinks/import (launch gaps B1)', () => {
  it('an Ahrefs export saved as UTF-16 and tab separated: named Ahrefs, DR and link type kept, every count in the answer', async () => {
    t.columns = new Set(['dr', 'rel']);
    const csv = decodeImportBytes(utf16le(AHREFS));
    const r = await c.post(url(), { csv, fileName: 'ahrefs-backlinks.csv' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      source: 'ahrefs',
      tool: 'Ahrefs',
      label: 'Ahrefs backlinks export',
      total: 6,
      rows: 2,
      domains: 2,
      duplicates: 1,
      setAside: { badUrl: 0, ownSite: 1, spam: 1, lost: 1, overLimit: 0 },
      newDomains: 1,
      knownDomains: 1,
      knownBySource: { dfs: 1, gsc: 1 },
      withDr: 2,
      withRel: 2,
      detailsSaved: true,
    });
    const stored = t.tables.linkImports!.filter((x) => x.source === 'ahrefs');
    expect(stored.map((x) => [x.ref_domain, x.dr, x.rel]).sort()).toEqual([['erplist.ae', 31, 'nofollow'], ['peppol.org', 72, 'follow']]);
  });

  it('a Semrush upload has its own slot (the Ahrefs rows stay); without the new columns the links are still saved, without DR and type', async () => {
    t.columns = null;
    const csv = `Page ascore,Source title,Source url,Target url,Anchor,Nofollow,Sponsored,Ugc,First seen,Last seen,Lost link\n40,Guide,https://blog.example.com/guide,https://${DOMAIN}/erp,erp guide,false,false,false,2026-05-01,2026-12-01,false\n`;
    const r = await c.post(url(), { csv });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ source: 'semrush', tool: 'Semrush', rows: 1, newDomains: 1, detailsSaved: false });
    expect(t.tables.linkImports!.filter((x) => x.source === 'ahrefs')).toHaveLength(2);
    const sem = t.tables.linkImports!.find((x) => x.source === 'semrush')!;
    expect('dr' in sem || 'rel' in sem).toBe(false);
  });

  it('a new Ahrefs upload replaces the old Ahrefs one only', async () => {
    t.columns = new Set(['dr', 'rel']);
    const csv = `Referring page URL\tDomain rating\tUR\tTarget URL\tAnchor\nhttps://news.example.net/p\t60\t9\thttps://${DOMAIN}/\tB1\n`;
    const r = await c.post(url(), { csv });
    expect(r.status).toBe(200);
    expect(t.tables.linkImports!.filter((x) => x.source === 'ahrefs').map((x) => x.ref_domain)).toEqual(['news.example.net']);
    expect(t.tables.linkImports!.filter((x) => x.source === 'semrush')).toHaveLength(1);
  });
});

describe('the shared slot of before the per-tool slots (launch-gaps review L2)', () => {
  it('an upload of a named tool also removes the `csv` rows stored before the per-tool slots; a later generic file stays', async () => {
    t.columns = new Set(['dr', 'rel']);
    const sid = n8nSiteId(DOMAIN);
    t.tables.linkImports = (t.tables.linkImports ?? []).filter((x) => x.source !== 'csv');
    t.tables.linkImports.push({ site_id: sid, domain: DOMAIN, source: 'csv', ref_domain: 'legacy.example.org', imported_at: '2026-11-01T10:00:00.000Z' },
      { site_id: sid, domain: DOMAIN, source: 'csv', ref_domain: 'generic.example.org', imported_at: '2026-12-16T09:00:00.000Z' });
    const csv = `Referring page URL\tDomain rating\tUR\tTarget URL\tAnchor\nhttps://fresh.example.net/p\t50\t9\thttps://${DOMAIN}/\tL2\n`;
    expect((await c.post(url(), { csv })).status).toBe(200);
    expect(t.tables.linkImports!.filter((x) => x.source === 'csv').map((x) => x.ref_domain)).toEqual(['generic.example.org']);
  });
});

describe('the "Upload a fresh export" reminder (launch gaps B1)', () => {
  const site = { id: 's1', domain: DOMAIN, trackingStatus: 'active', keywords: [], verifiedAt: new Date() } as never;
  const bundle = (imports: { source: string; rows: number; importedAt: string }[]) =>
    ({
      search: { connection: { tracked: true, status: 'active', gscProperty: 'x', ga4PropertyId: '1', lastRunAt: null, lastStatus: null, keywords: [], reportsToThisApp: true }, snapshot: null, metrics: [], queries: [], periods: [], trends: [], annotations: [], dataBreaks: [], changeTests: [], lineage: [] },
      rankings: { ladders: [], keywords: [], lineage: [] },
      content: { items: [], cadence: { pagesPerWeek: 1, status: 'active' }, caseStudies: [], profile: null, readiness: { score: 100, missing: [] }, generated: [] },
      technical: { audits: [], selectedAuditId: null, previousAuditId: null, findings: [], byCategory: [], reports: [], watch: null, indexCoverage: null },
      ai: { runs: [], latest: null, daily: [], promptsMax: null, prompts: [], segments: null, panel: null, answers: [], growth: null, report: null },
      backlinks: { snapshots: [], latest: null, refs: [], imports, linkGraph: null, prospects: [], report: null },
      alerts: { alerts: [], checkins: [], checkinDue: false },
      settings: { tracking: { tracked: true, status: 'active', gscProperty: 'x', ga4PropertyId: '1', lastRunAt: null, lastStatus: null, keywords: [], reportsToThisApp: true }, monitors: null, cadence: null, profile: null, readiness: { score: 100, missing: [] } },
      rankNext: null,
      reportsElsewhere: false,
    }) as never;
  const ago = (days: number) => new Date(Date.now() - days * 864e5).toISOString();

  it('only for a tool uploaded more than 30 days ago; nothing for a site that never uploaded or uploaded lately', () => {
    const stale = recommend(site, bundle([{ source: 'ahrefs', rows: 10, importedAt: ago(45) }, { source: 'gsc_latest', rows: 5, importedAt: ago(3) }])).find((r) => r.id === 'bl:fresh-export');
    expect(stale).toMatchObject({ category: 'backlinks', priority: 'low', title: 'Upload a fresh export from Ahrefs', action: { page: 'backlinks' } });
    expect(stale!.detail).toContain('45 days old');
    expect(recommend(site, bundle([])).some((r) => r.id === 'bl:fresh-export')).toBe(false);
    expect(recommend(site, bundle([{ source: 'ahrefs', rows: 10, importedAt: ago(10) }])).some((r) => r.id === 'bl:fresh-export')).toBe(false);
  });
});
