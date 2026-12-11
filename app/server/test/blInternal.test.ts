import { describe, expect, it, vi } from 'vitest';
import { siteTaskPayload, backlinkedPagesOf } from '@seo/shared';
import { runSiteTaskCheck } from '../src/services/siteTasks';

// R3-P3 (backlinks spec item 1): the step `bl_internal:<path>` is checked by the same free links check as the index links step, on the page
// other websites link to; one of the suggested links is enough (the index links step still needs every link). Invented site: linkworks-demo.com.

const t = vi.hoisted(() => ({ web: {} as Record<string, { status: number; text: string } | null>, fetched: [] as string[] }));
vi.hoisted(() => {
  process.env.LOG_LEVEL = 'silent';
  process.env.SITE_TASK_JOBS = 'false';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_API_KEY = 'test-only';
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/services/verify', async (orig) => {
  const real = await orig<typeof import('../src/services/verify')>();
  return {
    ...real,
    fetchPublicText: vi.fn(async (url: string) => {
      t.fetched.push(url);
      const r = url in t.web ? t.web[url] : { status: 404, text: 'not found' };
      return r ? { status: r.status, text: r.text, finalUrl: url, headers: {} } : null;
    }),
  };
});

const D = 'linkworks-demo.com';
const U = (p: string) => `https://${D}${p}`;
const reading = backlinkedPagesOf({
  at: '2026-12-08T07:30:00.000Z',
  pages: [
    {
      url: U('/blog/erp-guide'),
      path: '/blog/erp-guide',
      title: 'ERP guide',
      domains: 4,
      dofollow: 3,
      links: [
        { target: U('/services/erp-implementation'), target_title: 'ERP implementation', anchor: 'ERP implementation', sentence: 'If you need help with this, see our page on ERP implementation.' },
        { target: U('/services/crm'), target_title: 'CRM services', anchor: 'CRM services', sentence: 'Want this done for you? See CRM services.' },
        { target: U('/pricing'), target_title: 'Pricing', anchor: 'Pricing', sentence: 'To see how we can help, read about Pricing.' },
      ],
    },
  ],
});
const payload = siteTaskPayload({ domain: D, indexnow: null, access: null, reclaim: null, blInternal: reading }, [], 'bl_internal:/blog/erp-guide')!.payload;
const html = (body: string) => ({ status: 200, text: `<html><body><main><h1>ERP guide</h1><p>${'A long guide to choosing ERP software for a growing business. '.repeat(10)}</p>${body}</main></body></html>` });

describe('R3-P3: the bl_internal step is checked on the backlinked page', () => {
  it('one suggested link on the page is enough', async () => {
    t.web = { [U('/blog/erp-guide')]: html('<p>Want this done for you? See <a href="/services/crm">CRM services</a>.</p>') };
    t.fetched = [];
    const out = await runSiteTaskCheck(D, 'bl_internal', payload);
    expect(out).toMatchObject({ ok: true, reached: true });
    expect(out.message).toBe('We found 1 of the 3 suggested links on /blog/erp-guide.');
    expect(t.fetched).toEqual([U('/blog/erp-guide')]);   // one page opened, free (our own fetch)
  });
  it('no suggested link yet: to do, with what is missing', async () => {
    t.web = { [U('/blog/erp-guide')]: html('<p>No links here.</p>') };
    const out = await runSiteTaskCheck(D, 'bl_internal', payload);
    expect(out).toMatchObject({ ok: false, reached: true });
    expect(out.message).toContain('0 of 3 links found');
  });
  it('the index links step still needs every link (unchanged)', async () => {
    t.web = { [U('/blog/erp-guide')]: html('<a href="/services/crm">CRM services</a>') };
    const pairs = [{ target: U('/services/crm'), source: U('/blog/erp-guide'), since: '2026-12-08T00:00:00.000Z' }, { target: U('/pricing'), source: U('/blog/erp-guide'), since: '2026-12-08T00:00:00.000Z' }];
    const out = await runSiteTaskCheck(D, 'index_links', { pairs, total: 2 });
    expect(out).toMatchObject({ ok: false, reached: true });
  });
  it('a page that does not answer records nothing', async () => {
    t.web = { [U('/blog/erp-guide')]: null };
    expect(await runSiteTaskCheck(D, 'bl_internal', payload)).toMatchObject({ ok: false, reached: false });
  });
});
