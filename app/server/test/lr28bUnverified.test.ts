import { beforeEach, describe, expect, it, vi } from 'vitest';

// LR28-B (L1): the engine's rows are keyed by domain. A company that added a domain before its real owner verified it must not read
// the owner's weekly cycle or Coming up through its own unverified copy of the website.
const st = vi.hoisted(() => ({ reads: [] as string[] }));
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  const rec = (name: string) => async (t: string) => (st.reads.push(`${name}:${t}`), []);
  return { ...real, rows: vi.fn(rec('rows')), siteRows: vi.fn(rec('siteRows')) };
});
vi.mock('../src/db', async () => ({ db: { query: { cyclePreviews: { findFirst: async () => undefined } } }, schema: await import('../src/db/schema'), sqlClient: {} }));

const { loadSiteCycle } = await import('../src/services/cycles');
const { loadComingUp } = await import('../src/services/comingUp');

const site = (verifiedAt: Date | null) =>
  ({ id: '6f1c2b3a-1d2e-4f5a-9b8c-0123456789a1', orgId: 'org-a', domain: 'victim.example', verifiedAt, timezone: '', trackingStartedAt: null, cycleWeekday: null, country: 'United Arab Emirates' }) as never;

beforeEach(() => {
  st.reads = [];
});

describe('LR28-B L1: an unverified website reads no engine row', () => {
  it('the cycle', async () => {
    await loadSiteCycle(site(null), 'viewer', Date.parse('2026-11-28T00:00:00Z'));
    expect(st.reads).toEqual([]);
    await loadSiteCycle(site(new Date()), 'viewer', Date.parse('2026-11-28T00:00:00Z'));
    expect(st.reads.length).toBeGreaterThan(0);
  });
  it('Coming up', async () => {
    const v = await loadComingUp(site(null), 'viewer', Date.parse('2026-11-28T00:00:00Z'));
    expect(st.reads).toEqual([]);
    expect(v).toBeTruthy();
  });
});
