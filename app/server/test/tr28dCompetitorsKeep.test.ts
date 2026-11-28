// TR28-D H8 (tester report 2026-11-28): "Settings show 0 competitors and 0 brand names, but the app uses competitors you set. Saving may wipe
// them." Production (read 2026-11-28): devaicon chose 5 competitors on the Competitors page (seo_ki_competitors status chosen, by the user),
// techand 3; the website's own typed list (seo_monitors.competitors, sites.competitors) is empty on both. The Growth monitors card shows THE one
// list (typed + chosen) and saves it with syncSettingsCompetitors, which sets every chosen domain missing from the saved list to `watch`.
// When the settings read of the chosen ones failed (kiCompetitorRows answers [] on any error) the card showed the typed part only (0), and
// one save of an unrelated monitor setting demoted all five. The rule now: only a domain the person SAW in the list and took off it is
// demoted (removed = shown minus kept); a save that does not say what was shown demotes nothing. Synthetic domains; the engine is a fake.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, admin: [] as Record<string, unknown>[] }));

vi.mock('../src/n8n/client', () => ({
  siteRows: vi.fn(async (table: string) => st.tables[table] ?? []),
  rows: vi.fn(async () => []),
  siteAdmin: vi.fn(async (body: Record<string, unknown>) => {
    st.admin.push(body);
    return { ok: true, affected: 1, error: null };
  }),
  invalidateSite: vi.fn(), deleteRows: vi.fn(), insertRows: vi.fn(), ensureTable: vi.fn(), upsertRow: vi.fn(), updateRows: vi.fn(),
}));
vi.mock('../src/services/admin/settings', () => ({ settingsRow: vi.fn(async () => ({ creditValueUsd: 0.05, markup: 3 })) }));

const { syncSettingsCompetitors, settingsDeclaredPart } = await import('../src/services/kiData');

const DOMAIN = 'client-d.example';
const site = { id: 'site-d', domain: DOMAIN } as never;
const CHOSEN = ['rival-1.example', 'rival-2.example', 'rival-3.example', 'rival-4.example', 'rival-5.example'];
const kiRow = (d: string, status = 'chosen', by = 'user') => ({ domain: DOMAIN, comp_domain: d, status, status_by: by, market: 'AE', updated_at: '2026-11-16T15:03:28.310Z' });

beforeEach(() => {
  // the production shape of devaicon: nothing typed in Site settings, five chosen on the Competitors page, 82 candidates found by research
  st.tables = { monitors: [{ domain: DOMAIN, competitors: '', not_competitors: null, brand_names: '' }], kiCompetitors: [...CHOSEN.map((d) => kiRow(d)), kiRow('candidate.example', 'candidate', 'auto')] };
  st.admin = [];
});

describe('TR28-D H8: a Growth monitors save never demotes a competitor the person did not take off the list', () => {
  it('a save sent with the typed part only (the chosen ones were not read) keeps all five chosen', async () => {
    // fail-before: the old rule demoted all five to watch (five ki_competitor calls)
    const r = await syncSettingsCompetitors(site, [], []);
    expect(r.watched).toEqual([]);
    expect(st.admin).toEqual([]);
  });
  it('an older web page (no list of what was shown) demotes nothing', async () => {
    const r = await syncSettingsCompetitors(site, []);
    expect(r.watched).toEqual([]);
    expect(st.admin).toEqual([]);
  });
  it('a domain the person saw and removed goes to watch; the others stay chosen', async () => {
    const r = await syncSettingsCompetitors(site, CHOSEN.slice(1), CHOSEN);
    expect(r.watched).toEqual(['rival-1.example']);
    expect(st.admin.map((b) => [b.comp_domain, b.status])).toEqual([['rival-1.example', 'watch']]);
  });
  it('the declared part of a save of the shown list stays empty (the chosen ones stay Competitors page choices)', async () => {
    expect(await settingsDeclaredPart(site, CHOSEN)).toEqual([]);
  });
});
