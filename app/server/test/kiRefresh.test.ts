import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { KiRefreshRun, MonitorsRow } from '@seo/shared';
import { config } from '../src/config';
import type { OrgRow, RunRow, SiteRow, UserRow } from '../src/db/schema';
import { HttpError } from '../src/lib/errors';
import { kiAutoRefreshOn } from '../src/services/ki';
import { clearKiRefreshHolds, kiRefreshView, refreshForSite, refreshInput, type KiRefreshDeps } from '../src/services/kiRefresh';

// A3 (launch gaps 2026-12-16): keyword intelligence's monthly refresh, one website at a time. The decision is the shared kiRefreshStep
// (shared/src/ki-refresh.test.ts); here: the platform switch, the website's engine row, the start through the run path on the owner's
// behalf as automatic work, and the hold after a start the run path refused.

const NOW = Date.parse('2026-12-16T10:00:00Z');
const org = { id: 'org-1', disabled: false } as unknown as OrgRow;
const site = { id: '11111111-1111-4111-8111-111111111111', orgId: 'org-1', domain: 'techand.ai', country: 'United Arab Emirates', competitors: ['a.com', 'b.com'], verifiedAt: new Date(NOW - 90 * 864e5), trackingStatus: 'active', creditsPausedAt: null } as unknown as SiteRow;
const owner = { id: 'user-1', email: 'owner@example.com' } as unknown as UserRow;
const mon = (o: Partial<MonitorsRow> = {}) => ({ domain: 'techand.ai', ki_mode: 'on', ki_refresh: true, ...o }) as MonitorsRow;

function deps(o: { mon?: MonitorsRow | null; runs?: KiRefreshRun[]; start?: KiRefreshDeps['start'] } = {}) {
  const started: { input: Record<string, unknown>; opts: unknown; role: string }[] = [];
  const d: KiRefreshDeps = {
    monitors: async () => (o.mon === undefined ? mon() : o.mon),
    runs: async () => o.runs ?? [],
    owner: async () => owner,
    start:
      o.start ??
      (async (a, input, opts) => {
        started.push({ input: input as unknown as Record<string, unknown>, opts, role: a.role });
        return { id: 'run-1', status: 'accepted' } as unknown as RunRow;
      }),
  };
  return { d, started };
}

describe('KI monthly refresh: one website', () => {
  const was = config.kiAutoRefresh;
  beforeEach(() => {
    config.kiAutoRefresh = true;
    clearKiRefreshHolds();
  });
  afterEach(() => {
    config.kiAutoRefresh = was;
  });

  it('the platform switch off (the default): nothing is read or started', async () => {
    config.kiAutoRefresh = false;
    const { d, started } = deps();
    expect((await refreshForSite(org, site, d, NOW)).reason).toMatch(/KI_AUTO_REFRESH/);
    expect(started).toHaveLength(0);
  });

  it('Off, Trial or the website refresh off: nothing starts', async () => {
    for (const m of [mon({ ki_mode: '' }), mon({ ki_mode: 'trial' }), mon({ ki_refresh: false }), null]) {
      const { d, started } = deps({ mon: m });
      expect((await refreshForSite(org, site, d, NOW)).reason).toMatch(/does not apply/);
      expect(started).toHaveLength(0);
    }
  });

  it('due: Competitors starts as automatic work for the owner, with the market and the declared competitors', async () => {
    const { d, started } = deps();
    const r = await refreshForSite(org, site, d, NOW);
    expect(r).toMatchObject({ runId: 'run-1', mode: 'competitors' });
    expect(started).toEqual([{ input: { mode: 'competitors', siteId: site.id, country: 'United Arab Emirates', competitors: ['a.com', 'b.com'], seeds: [], kiForce: false, emailCopy: false }, opts: { startedBy: 'auto' }, role: 'owner' }]);
  });

  it('a KI run going: waits, nothing starts', async () => {
    const { d, started } = deps({ runs: [{ mode: 'keyword_research', status: 'running', createdAt: new Date(NOW - 600_000).toISOString() }] });
    expect((await refreshForSite(org, site, d, NOW)).reason).toMatch(/going/);
    expect(started).toHaveLength(0);
  });

  it('a start refused before any run existed (no credits) holds the website for a day', async () => {
    let calls = 0;
    const { d } = deps({
      start: async () => {
        calls++;
        throw new HttpError(402, 'Not enough credits', 'credits');
      },
    });
    expect((await refreshForSite(org, site, d, NOW)).reason).toMatch(/no credits left/);
    expect((await refreshForSite(org, site, d, NOW + 3600_000)).reason).toMatch(/held/);
    expect(calls).toBe(1);
    await refreshForSite(org, site, d, NOW + 25 * 3600_000);
    expect(calls).toBe(2);
  });

  // REVIEW_APP M4 / L6 (2026-12-16): a refusal for credits is told to the owner once a month, and the hold lives on the website's row
  it('M4: refused for credits, the owner is told once a month (not on every daily retry), and the hold is saved on the row', async () => {
    const told: string[] = [];
    const saved: unknown[] = [];
    let calls = 0;
    const { d } = deps({
      start: async () => {
        calls++;
        throw new HttpError(402, 'This run needs about 40 credits, but 12 credits are available.', 'credits');
      },
    });
    d.notify = async (_o, s, message) => void told.push(`${s.domain}: ${message}`);
    d.saveHold = async (_id, h) => void saved.push(h);
    expect((await refreshForSite(org, site, d, NOW)).reason).toMatch(/owner was told/);
    expect(told).toEqual(['techand.ai: This run needs about 40 credits, but 12 credits are available.']);
    expect(saved[0]).toMatchObject({ until: new Date(NOW + 24 * 3600_000).toISOString(), noticeMonth: '2026-12' });
    // the next day's try is refused again: no second e-mail this month
    await refreshForSite(org, site, d, NOW + 25 * 3600_000);
    expect(calls).toBe(2);
    expect(told).toHaveLength(1);
  });

  it('L6: after a restart (memory empty) the hold and the month already told come from the website row', async () => {
    const told: string[] = [];
    let calls = 0;
    const { d } = deps({
      start: async () => {
        calls++;
        throw new HttpError(402, 'No credits', 'credits');
      },
    });
    d.notify = async () => void told.push('x');
    const stored = { ...site, kiRefreshHold: { until: new Date(NOW + 3600_000).toISOString(), noticeMonth: '2026-12' } } as unknown as SiteRow;
    expect((await refreshForSite(org, stored, d, NOW)).reason).toMatch(/held/);
    expect(calls).toBe(0);
    // once the hold has passed it tries again, and the owner, already told this month, hears nothing more
    await refreshForSite(org, stored, d, NOW + 2 * 3600_000);
    expect(calls).toBe(1);
    expect(told).toEqual([]);
  });

  it('a website without a country cannot be refreshed: held, nothing started', async () => {
    const { d, started } = deps();
    expect((await refreshForSite(org, { ...site, country: '' } as SiteRow, d, NOW)).reason).toMatch(/incomplete/);
    expect(started).toHaveLength(0);
  });

  it('the run body follows the run schema (at most 5 competitors)', () => {
    const p = refreshInput({ ...site, competitors: ['a.com', 'b.com', 'c.com', 'd.com', 'e.com', 'f.com'] } as SiteRow, 'keyword_research');
    expect(p.success && p.data).toMatchObject({ mode: 'keyword_research', competitors: ['a.com', 'b.com', 'c.com', 'd.com', 'e.com'] });
  });

  it('the pages: automatic with its next date, or manual', async () => {
    const runs = async () => [{ mode: 'competitors', status: 'completed', createdAt: new Date(NOW - 10 * 864e5).toISOString(), completedAt: new Date(NOW - 10 * 864e5).toISOString() }, { mode: 'keyword_research', status: 'completed', createdAt: new Date(NOW - 5 * 864e5).toISOString(), completedAt: new Date(NOW - 5 * 864e5).toISOString() }];
    expect(await kiRefreshView(site, mon(), NOW, runs)).toEqual({ auto: true, nextAt: new Date(NOW + 20 * 864e5).toISOString() });
    expect(await kiRefreshView(site, mon({ ki_mode: 'trial' }), NOW, runs)).toEqual({ auto: false, nextAt: null });
    config.kiAutoRefresh = false;
    expect(await kiRefreshView(site, mon(), NOW, runs)).toEqual({ auto: false, nextAt: null });
  });

  it('kiAutoRefreshOn: the switch, On and the website setting (empty = yes)', () => {
    expect(kiAutoRefreshOn(mon({ ki_refresh: '' as unknown as boolean }), true)).toBe(true);
    expect(kiAutoRefreshOn(mon({ ki_refresh: 'false' as unknown as boolean }), true)).toBe(false);
    expect(kiAutoRefreshOn(mon(), false)).toBe(false);
    expect(kiAutoRefreshOn(null, true)).toBe(false);
  });
});
