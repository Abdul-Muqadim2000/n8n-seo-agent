import { describe, expect, it } from 'vitest';
import { aiTargetView } from './ai-target-status';
import { pageRunOf } from './page-review';
import { SP } from './site-pages';

// CR26 engine fix round (2026-11-27, REVIEW_ENGINE H1 / M2 / L11, REVIEW_APP M1): the app's copies of the engine rules.

describe('CR26 fix round: SP.settle (generated copy)', () => {
  const CRM = 'https://www.techand.ai/dynamics-365-crm-uae';
  it('a draft that failed its quality check never holds a page (REVIEW_APP M1)', () => {
    const st = SP.settle(CRM, { logs: [{ keyword: 'dynamics crm partner in uae', status: 'not_ready', existing_page_url: CRM, started_at: '2026-11-26T01:20:00.000Z' }], now: '2026-11-27T06:00:00.000Z' });
    expect(st.settling).toBe(false);
    expect(st.changed_by).not.toBe('refresh_written');
  });
  it('a written new version holds the page at most 56 days after it was written, with that date and the version', () => {
    const logs = [{ keyword: 'q', status: 'written', existing_page_url: CRM, started_at: '2026-11-20T00:00:00.000Z' }];
    const on = SP.settle(CRM, { logs, now: '2026-11-27T00:00:00.000Z' });
    expect(on.settling).toBe(true);
    expect(on.until).toBe('2027-01-15');
    expect(on.waiting).toEqual({ keyword: 'q', status: 'written', started_at: '2026-11-20', url: CRM });
    expect(SP.settle(CRM, { logs, now: '2027-01-16T00:00:00.000Z' }).settling).toBe(false);
  });
  it('a page Google cannot use (404 after the change) needs a fix, never a wait', () => {
    const u = 'https://devaicon.com/x';
    const st = SP.settle(u, { logs: [{ keyword: 'x', status: 'published', published_url: u, published_at: '2026-11-10T00:00:00.000Z' }], index_rows: [{ url: u, http_status: 404, fetch_at: '2026-11-20T00:00:00.000Z' }], now: '2026-11-27T00:00:00.000Z' });
    expect(st.settling).toBe(false);
    expect(st.needs_fix).toBe('broken');
  });
});

describe('CR26 fix round: the final version keeps the page it updates (M2, C2)', () => {
  const update = { url: 'https://devaicon.com/services/ai-app-development-companies', path: '/services/ai-app-development-companies', slug: 'ai-app-development-companies', owner_search: 'ai app development companies' };
  it('pageRunOf forwards the callback\'s update (top level, else meta.update, else page_run.update)', () => {
    expect(pageRunOf({ update, meta: {} }).update).toEqual(update);
    expect(pageRunOf({ meta: { update } }).update).toEqual(update);
    expect(pageRunOf({ page_run: { update } }).update).toEqual(update);
    expect('update' in pageRunOf({ meta: {} })).toBe(false);
  });
});

describe('CR26 fix round: a question whose page settles says until when (L11)', () => {
  it('reason code settling reads as a plain sentence with the date', () => {
    const v = aiTargetView({ status: 'skipped', kind: 'refresh', reasonCode: 'settling', reasonArgs: { page_url: 'https://devaicon.com/services/ai-development-companies', date: '2026-12-03' }, pageUrl: 'https://devaicon.com/services/ai-development-companies' });
    expect(v.sentence).toMatch(/changed recently, so Google gets time to read it until .*2026/);
    expect(v.sentence).not.toMatch(/[—–“”…]/);
  });
});
