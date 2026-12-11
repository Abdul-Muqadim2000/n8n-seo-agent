import { describe, expect, it, vi } from 'vitest';

// R3-P4 (backlinks round 3, 2026-12-11): item 9 the impact row as the app reads it (impressions, clicks, position before / after, the rel),
// contract 11 the rel of a pitch's link from its checks, item 10 the anchor-mix limit in the link settings. Pure functions; no engine call.

vi.hoisted(() => {
  process.env.APP_URL = 'http://localhost:5173';
  process.env.LINK_BUILDER_JOBS = 'false';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.CREDIT_GUARD = 'false';
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_API_KEY = 'test-only';
  process.env.ENGINE_EMAILS = 'false';
  process.env.ACCOUNT_EMAILS = 'false';
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());

const { impactView, relOfChecks, linkSettingsOf } = await import('../src/services/linkBuilder');

describe('R3-P4 link builder reads', () => {
  it('impactView carries the Search Console before / after and the rel; blanks stay null', () => {
    const v = impactView({ ref_domain: 'a.example', from_url: 'https://a.example/p', target_url: 'https://site.example/x', t0: '2026-10-01', weeks: 9, base_position: 18.2, position: 11, page_change: 7.2, control_change: 0, effect: 0,
      verdict: 'likely_helped', note: 'n', keyword: '', base_impressions: 20, impressions: 80, base_clicks: 1, clicks: 4, window_days: 28, other_changes: 0, page_lift: 300, control_lift: 5, basis: 'search_console', rel: 'follow' } as never);
    expect(v).toMatchObject({ baseImpressions: 20, impressions: 80, baseClicks: 1, clicks: 4, windowDays: 28, basis: 'search_console', rel: 'follow', pageLift: 300, controlLift: 5 });
    const old = impactView({ ref_domain: 'b.example', target_url: 'https://site.example/y', weeks: 2, verdict: 'too_early', base_impressions: '', impressions: null } as never);
    expect(old).toMatchObject({ baseImpressions: null, impressions: null, basis: '', rel: '', windowDays: 0 });
  });
  it('relOfChecks: a won link, then a lost link, then the row; empty when no check read it', () => {
    expect(relOfChecks(JSON.stringify({ won: { state: 'won', rel: 'nofollow' }, rel: 'follow' }))).toBe('nofollow');
    expect(relOfChecks(JSON.stringify({ won: { state: 'not_won', rel: 'follow' } }))).toBe('');
    expect(relOfChecks(JSON.stringify({ lost: { rel: 'ugc' } }))).toBe('ugc');
    expect(relOfChecks('')).toBe('');
  });
  it('linkSettingsOf gives the anchor limit, default 10, capped at 50', () => {
    expect(linkSettingsOf({ linkSettings: {} } as never).anchorKeywordLimit).toBe(10);
    expect(linkSettingsOf({ linkSettings: { anchorKeywordLimit: 15 } } as never).anchorKeywordLimit).toBe(15);
    expect(linkSettingsOf({ linkSettings: { anchorKeywordLimit: 90 } } as never).anchorKeywordLimit).toBe(50);
  });
});
