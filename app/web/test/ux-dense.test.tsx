import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { BacklinkLink, CrawlerData } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { TooltipProvider } from '@/components/ui/overlay';
import { ThemeProvider } from '@/lib/theme';
import { text } from './renderReport';

// UX-8 (2026-11-28): long lists show the first items and a "Show all N" button; spam links and the not-connected Crawlers page are calm.
const flag = vi.hoisted(() => ({ on: true }));
vi.mock('@/lib/flags', async (orig) => ({ ...(await orig<typeof import('@/lib/flags')>()), simplifyOn: () => flag.on }));

import { ShowAllList } from '@/components/ui/show-all';
import { SpamLinks } from '@/pages/site/BacklinksPage';
import { Crawlers } from '@/pages/site/CrawlersPage';

const wrap = (node: ReactNode) =>
  renderToString(
    <ThemeProvider>
      <QueryClientProvider client={new QueryClient()}>
        <TooltipProvider>
          <GuideProvider>
            <MemoryRouter>{node}</MemoryRouter>
          </GuideProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );

beforeEach(() => {
  flag.on = true;
});

const items = Array.from({ length: 12 }, (_, i) => `item-${i}`);
const list = (limit?: number) => <ShowAllList items={items} limit={limit} noun="things" render={(s) => <p key={s}>{s}</p>} />;

describe('ShowAllList', () => {
  it('shows the first 5 and a button with the count, closed', () => {
    const html = wrap(list());
    expect(html).toContain('item-4');
    expect(html).not.toContain('item-5<');
    expect(text(html)).toContain('Show all 12 things');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls=');
  });
  it('a short list has no button', () => {
    expect(wrap(list(20))).not.toContain('Show all');
  });
  it('with simplify off it renders every item and no button', () => {
    flag.on = false;
    const html = wrap(list());
    expect(html).toContain('item-11');
    expect(html).not.toContain('Show all');
  });
});

const link = (i: number) => ({ refDomain: `spam${i}.example`, fromUrl: `https://spam${i}.example/`, toUrl: '', anchor: '', rank: 0, spam: 80 }) as unknown as BacklinkLink;

// enable with ux-review-deferred/dense.patch
describe.skip('Backlinks spam line', () => {
  it('collapses to one calm line with the same count', () => {
    const t = text(wrap(<SpamLinks rows={[link(1), link(2), link(3)]} />));
    expect(t).toContain('3 spam links ignored. No action needed.');
  });
  it('simplify off: the list as before, no line', () => {
    flag.on = false;
    expect(text(wrap(<SpamLinks rows={[link(1)]} />))).not.toContain('ignored. No action needed');
  });
});

const setup: CrawlerData['setup'] = {
  retentionDays: 30,
  push: { enabled: false, prefix: null, createdAt: null, lastPushAt: null, pushes24h: 0 },
  endpoint: 'https://app.example/api/ingest/logs/site-1',
  header: 'X-Alaventra-Log-Key',
  limits: { uploadMaxBytes: 1, pushMaxBytes: 1, rollupDays: 400 },
  ranges: [],
};
const empty = {
  windowDays: 30, from: '2026-09-19', to: '2026-10-18', hasData: false, dataFrom: null, dataTo: null,
  totals: { hits: 0, search: 0, googlebot: 0, ai: 0, aiUser: 0, spoofed: 0, verifiedShare: null, uncheckedShare: null },
  bots: [], daily: [],
  coverage: { source: 'none', inventory: 0, inSitemap: 0, fetchedByGoogle: 0, fetchedByAi: 0, neverGoogle: [], neverAi: [], unknownToInventory: [], error: null },
  waste: { googleHits: 0, redirects: 0, clientErrors: 0, serverErrors: 0, paramHits: 0, share: null, top: [], paramPatterns: [] },
  newPages: [], aiDemand: [], responseTimes: [], spoofed: [], blocked: [], recommendations: [], setup, ingests: [],
} as unknown as CrawlerData;
const props = { orgId: 'o', siteId: 's', domain: 'techand.ai', onUpload: () => {}, admin: true, member: true };

describe('Crawlers not connected', () => {
  it('one sentence, one primary button above the fold, the rest behind Details', () => {
    const html = wrap(<Crawlers d={empty} {...props} />);
    const hero = html.slice(0, html.indexOf('More ways to connect'));
    expect(hero.match(/Upload a log/g)?.length).toBe(1);
    expect(text(html)).toContain('More ways to connect, and details');
    expect(html).toContain('aria-expanded="false"');
  });
  it('simplify off: the full page as before', () => {
    flag.on = false;
    const t = text(wrap(<Crawlers d={empty} {...props} />));
    expect(t).not.toContain('More ways to connect');
    expect(t).toContain('Search Console shows what Google decided');
  });
});
