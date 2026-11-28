import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { measuredForecast, typicalPageCredits, type UsageEntry } from '@seo/shared';

// TR28-C M11 (tester report 2026-11-28): "credit estimates do not add up" (techand 467 vs 507, devaicon 1,404 vs about 685; a page 114 vs
// 146). The Pipeline priced its month from the price list (every page at the 114-credit quote) while the Credits page forecasts from what
// the work really used. Fixture: production's two websites on 2026-11-28 (monitor switches, keyword ladders and their settings, 90 days
// of usage entries), anonymised (domains, keywords and ids replaced; amounts, modes, origins and dates kept), shifted to today.

const st = vi.hoisted(() => {
  process.env.APP_URL = 'http://localhost:5173';
  process.env.LINK_BUILDER_JOBS = 'false';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.CREDIT_GUARD = 'false';
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_API_KEY = 'test-only';
  return { tables: {} as Record<string, Record<string, unknown[]>> };
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  return {
    ...real,
    rows: vi.fn(async () => []),
    siteRows: vi.fn(async (table: string, domain: string) => st.tables[domain]?.[table] ?? []),
    insertRows: vi.fn(async () => true),
    updateRows: vi.fn(async () => true),
    deleteRows: vi.fn(async () => true),
    invalidateSite: vi.fn(),
    executions: vi.fn(async () => []),
  };
});

const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { signUp } = await import('./helpers/client');
const { pipelineData } = await import('../src/services/pipeline');
const { siteAutopilotRows } = await import('../src/services/billing');
const { chosenLadderPagesLeft } = await import('../src/services/cadence');
vi.setConfig({ testTimeout: 120_000 });

type FxSite = { domain: string; autopilotLevel: 1 | 2 | 3; blogsPerWeek: number; since: string; monitors: Record<string, unknown>; ladders: Record<string, unknown>[]; settings: Record<string, unknown>[]; entries: UsageEntry[] };
const here = dirname(fileURLToPath(import.meta.url));
const FX = JSON.parse(readFileSync(join(here, 'fixtures/tr28c_forecast.json'), 'utf8')) as { now: string; rate: number; sites: FxSite[] };
const shift = Date.now() - Date.parse(FX.now);
const moved = (iso: string) => new Date(Date.parse(iso) + shift).toISOString();
const r2 = (n: number) => Math.round(n * 100) / 100;

let app: FastifyInstance;
beforeAll(async () => {
  app = await buildApp();
  await db.update(schema.platformSettings).set({ creditsSince: new Date(0), creditValueUsd: 0.05, markup: 3 });
});
afterAll(async () => {
  await app.close();
});

/** the figures as production computed them: the Pipeline's price list and the Credits page's measured forecast */
function figures(s: FxSite) {
  const rows = siteAutopilotRows({ autopilotLevel: s.autopilotLevel, blogsPerWeek: s.blogsPerWeek }, s.monitors as never, s.ladders as never, s.settings as never);
  const priceList = r2(rows.reduce((t, r) => t + r.usd, 0) * FX.rate);
  const entries = s.entries.map((e) => ({ ...e, at: moved(e.at) }));
  const m = measuredForecast({ sites: [{ domain: s.domain, rows, pagesPerWeek: s.blogsPerWeek, pagesLeft: chosenLadderPagesLeft(s.ladders as never, s.settings as never, s.autopilotLevel), since: moved(s.since) }], entries, rate: FX.rate, now: new Date() });
  return { priceList, measured: m.sites[0]!.monthly, page: typicalPageCredits(entries, s.domain, new Date()) };
}

describe('M11: the Pipeline says the Credits page figures', () => {
  it('production 2026-11-28: the price list and the measured forecast are far apart (the tester read both)', () => {
    const [d, t] = FX.sites.map(figures);
    // devaicon: the price list said about 1,400 a month, the Credits page about 700; techand: about 500 against about 470
    expect(d!.priceList).toBeGreaterThan(1.5 * d!.measured);
    expect(Math.abs(t!.priceList - t!.measured)).toBeGreaterThan(20);
    // a written page: the quote is 114 credits, the pages were charged about 55 to 60
    expect(d!.page!.credits).toBeGreaterThan(45);
    expect(d!.page!.credits).toBeLessThan(70);
    expect(t!.page!.credits).toBeLessThan(70);
  });

  for (const which of [0, 1]) {
    it(`the Pipeline header and its automations read the measured figures (site ${which ? 't' : 'd'})`, async () => {
      const s = FX.sites[which]!;
      const u = await signUp(app, `m11-${which}@tr28c.test`);
      const orgId = (await u.c.post('/api/orgs', { name: `Forecast ${which}` })).body.id as string;
      await db.update(schema.organizations).set({ createdAt: new Date(Date.now() - 120 * 864e5) }).where(eq(schema.organizations.id, orgId));
      const [site] = await db.insert(schema.sites).values({
        orgId, domain: s.domain, country: 'United Arab Emirates', verificationToken: 't', verifiedAt: new Date(moved(s.since)), trackingStatus: 'active',
        trackingStartedAt: new Date(moved(s.since)), autopilotLevel: s.autopilotLevel, blogsPerWeek: s.blogsPerWeek,
      }).returning();
      st.tables[s.domain] = { monitors: [s.monitors], ladders: s.ladders, ladderSettings: s.settings };
      let i = 0;
      for (const e of s.entries)
        await db.insert(schema.creditLedger).values({
          orgId, kind: 'usage', credits: e.credits, note: 'fixture', createdAt: new Date(moved(e.at)), refKey: `fx:${which}:${i++}`,
          ref: { mode: e.mode, domain: e.domain, origin: e.origin, runId: e.runId, engineRunId: e.engineRunId },
        });
      const org = (await db.query.organizations.findFirst({ where: eq(schema.organizations.id, orgId) }))!;
      const d = await pipelineData(org, site!);
      const f = figures(s);
      expect(d.monthlyCredits).toBeCloseTo(f.measured, 1);   // was the price list (devaicon about 1,404)
      expect(Math.abs(d.monthlyCredits - f.priceList)).toBeGreaterThan(10);
      // each automation's month is its row of the same forecast: the rows on the page add up to (at most) the header
      const sum = d.automations.reduce((t, a) => t + (a.state === 'on' ? a.monthlyCredits : 0), 0);
      expect(sum).toBeLessThanOrEqual(d.monthlyCredits + 0.05);
    });
  }
});
