import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { ContentItem, Me, Org, Report, ReportFile, Role, Site } from '@seo/shared';
import { TooltipProvider } from '@/components/ui/overlay';
import { DownloadMenu, fileDownloadItems, type DownloadItem } from '@/components/ui/download-menu';
import { CardActions } from '@/components/ui/card-actions';
import { fileUrl } from '@/lib/api';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { ThemeProvider } from '@/lib/theme';
import { ContentCardActions, contentPrimary } from '@/pages/site/_components/content-card-actions';
import { FileLinks } from '@/pages/site/_components/reports';
import { ReviewLine } from '@/pages/site/_components/review-status';
import { backFrom } from '@/pages/runs/ReportPage';

// UX review 2026-11-28, UX-2: one Download menu instead of a button per format, one filled primary button per Content card.

const flags = vi.hoisted(() => ({ simplify: true }));
vi.mock('@/lib/flags', async (orig) => ({ ...(await orig<typeof import('@/lib/flags')>()), simplifyOn: () => flags.simplify }));

const ORG = 'org-ux';
const me = { user: { id: 'u1', email: 'owner@example.org', name: 'Owner' }, orgs: [], platformAdmin: false } as unknown as Me;
const org = { id: ORG, name: 'UX Co', slug: 'ux', industry: '', size: '1-10', website: 'example.org', monthlyBudgetUsd: 25, disabled: false, onboardingStep: 'done', onboardedAt: '2026-10-21T14:08:00.000Z', createdAt: '2026-10-21T14:08:00.000Z', role: 'owner' } as Org;
const site = { id: 'site-1', orgId: ORG, domain: 'example.org', timezone: 'Asia/Dubai', trackingStatus: 'active', cycleWeekday: 3, autopilotLevel: 2, blogsPerWeek: 1, verifiedAt: '2026-10-21T14:08:00.000Z' } as unknown as Site;

function render(node: ReactNode, role: Role = 'owner'): string {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  return renderToString(
    <ThemeProvider>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <MemoryRouter>
            <OrgContext.Provider value={{ me, org, role, sites: [site], can: makeCan(role) }}>
              <SiteContext.Provider value={{ site }}>{node}</SiteContext.Provider>
            </OrgContext.Provider>
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
/** filled primary buttons (the primary variant's own classes) */
const primaries = (html: string) => (html.match(/bg-accent text-accent-ink/g) ?? []).length;

const f = (id: string, field: string, kind: ReportFile['kind'], fileName: string, size = 1000): ReportFile => ({ id, field, kind, fileName, mimeType: '', size });
const FILES: ReportFile[] = [
  f('p', 'pdf', 'pdf', 'erp-uae.pdf'),
  f('w', 'file', 'doc', 'erp-uae.doc'),
  f('h', 'html', 'html', 'erp-uae.html'),
  f('m', 'markdown', 'md', 'erp-uae.md'),
  f('j', 'meta', 'json', 'erp-uae.meta.json'),
  f('i1', 'images[0]', 'image', 'erp-hero.webp'),
  f('i2', 'images[1]', 'image', 'erp-choose.webp'),
];

beforeEach(() => {
  flags.simplify = true;
});

describe('DownloadMenu', () => {
  const one: DownloadItem[] = [{ key: 'p', label: 'PDF', href: '/x.pdf', newTab: true }];
  it('one file: a plain link "Download PDF", no menu', () => {
    const html = render(<DownloadMenu items={one} context="the report" />);
    expect(html).toContain('href="/x.pdf"');
    expect(html).toContain('target="_blank"');
    expect(html).not.toContain('aria-haspopup');
    expect(text(html)).toContain('Download PDF');
    expect(html).toContain('aria-label="Download PDF of the report (opens in a new tab)"');
  });
  it('several files: one "Download" menu button with a popup and a named label', () => {
    const items = fileDownloadItems(ORG, FILES, { inline: (x) => x.kind === 'pdf', label: (x) => x.kind });
    const html = render(<DownloadMenu items={items} context="the page" />);
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-label="Download the page (7 files)"');
    expect(text(html)).toBe('Download');
    expect((html.match(/<button/g) ?? []).length).toBe(1);
  });
  it('no files: nothing', () => {
    expect(render(<DownloadMenu items={[]} />)).toBe('');
  });
  it('menu lines keep the old links: PDF opens in a tab, the rest download under their own name', () => {
    const items = fileDownloadItems(ORG, FILES, { inline: (x) => x.kind === 'pdf', label: (x) => x.kind.toUpperCase() });
    const pdf = items.find((i) => i.key === 'p')!;
    const doc = items.find((i) => i.key === 'w')!;
    expect(pdf.href).toBe(fileUrl(ORG, 'p', false));
    expect(pdf.newTab).toBe(true);
    expect(pdf.fileName).toBeUndefined();
    expect(doc.href).toBe(fileUrl(ORG, 'w', true));
    expect(doc.fileName).toBe('erp-uae.doc');
    expect(items.map((i) => i.label)).toEqual(['PDF', 'DOC', 'HTML', 'MD', 'JSON', 'IMAGE', 'IMAGE']);
  });
});

describe('FileLinks (report rows, Content tables)', () => {
  it('simplify on: one Download menu instead of PDF / Word / HTML / Markdown / Files chips', () => {
    const html = render(<FileLinks orgId={ORG} files={FILES} context="the page for erp" />);
    expect(html).toContain('aria-haspopup="menu"');
    expect(text(html)).toBe('Download');
    expect(text(html)).not.toMatch(/\bWord\b|\bMarkdown\b/);
  });
  it('simplify off: the chips as before', () => {
    flags.simplify = false;
    const t = text(render(<FileLinks orgId={ORG} files={FILES} />));
    // the old chip renders "Files ( 3 files)" (a JSX space): compare without spaces
    for (const w of ['PDF', 'Word', 'HTML', 'Markdown', 'Files(3files)']) expect(t.replace(/\s+/g, '')).toContain(w);
  });
});

describe('CardActions', () => {
  const actions = [
    { label: 'Report', to: '/o/x/reports/1' },
    { label: 'Re-check page', to: '/o/x/tools/published' },
    { label: 'Unpublish', onSelect: () => undefined, danger: true },
  ];
  it('one primary, the first secondary as a link, the rest behind "More actions for <item>"', () => {
    const html = render(<CardActions item="erp software" primary={<button className="bg-accent text-accent-ink">Open the page</button>} secondary={actions} />);
    expect(primaries(html)).toBe(1);
    expect(text(html)).toContain('Report');
    expect(text(html)).not.toContain('Unpublish');
    expect(html).toContain('aria-label="More actions for erp software"');
    expect(html).toContain('aria-haspopup="menu"');
  });
  it('no menu when everything fits inline', () => {
    const html = render(<CardActions item="x" secondary={actions.slice(0, 1)} />);
    expect(html).not.toContain('More actions');
  });
  it('simplify off: every secondary action inline, no menu', () => {
    flags.simplify = false;
    const html = render(<CardActions item="x" secondary={actions} />);
    expect(html).not.toContain('More actions');
    expect(text(html)).toContain('Unpublish');
  });
});

describe('Content card: exactly one filled button per state', () => {
  const base = { keyword: 'erp software uae', source: 'ladder', requestId: 'r1', startedAt: '2026-11-01T00:00:00.000Z', publishedAt: '', publishedUrl: '', status: 'written' } as unknown as ContentItem;
  const rep = { id: 'rep-9', stage: 'content', title: 'erp', summary: { keyword: 'erp software uae' }, receivedAt: '2026-11-01T00:00:00.000Z', files: FILES } as unknown as Report;
  const card = (o: { live?: boolean; fix?: boolean; url?: string; report?: Report | undefined }, role: Role = 'owner') =>
    render(<ContentCardActions item={{ ...base, publishedUrl: o.url ?? '' }} report={o.report} live={!!o.live} fix={!!o.fix} onUnpublish={() => undefined} />, role);

  it('waiting to publish: "I published it" is the one primary; Report link; one Download menu', () => {
    const html = card({ report: rep });
    expect(primaries(html)).toBe(1);
    expect(text(html)).toContain('I published it');
    expect(text(html)).toContain('Report');
    expect((html.match(/aria-haspopup="menu"/g) ?? []).length).toBe(1);
  });
  it('needs a fix: "See what to edit" is the primary, "I published it" a link, Report not repeated', () => {
    const html = card({ fix: true, report: rep });
    expect(primaries(html)).toBe(1);
    expect(text(html)).toMatch(/I published it.*Download.*See what to edit/);
    expect(text(html)).not.toMatch(/\bReport\b/);
    // the report link carries the way back to Content
    expect(html).toContain('href="/o/org-ux/reports/rep-9"');
  });
  it('needs a fix with no report: "I published it" is the primary', () => {
    const html = card({ fix: true });
    expect(primaries(html)).toBe(1);
    expect(text(html)).toContain('I published it');
  });
  it('live: "Open the page" is the primary (new tab), Re-check and Unpublish in "More actions"', () => {
    const html = card({ live: true, url: 'https://example.org/erp', report: rep });
    expect(primaries(html)).toBe(1);
    expect(html).toContain('href="https://example.org/erp"');
    expect(text(html)).toContain('Open the page');
    expect(text(html)).not.toContain('Unpublish');
    expect(html).toContain('aria-label="More actions for erp software uae"');
  });
  it('a viewer of a waiting page: the report is the primary, nothing to report published', () => {
    const html = card({ report: rep }, 'viewer');
    expect(primaries(html)).toBe(1);
    expect(text(html)).toContain('Open the report');
    expect(text(html)).not.toContain('I published it');
  });
  it('the choice itself, per state', () => {
    expect(contentPrimary({ live: true, fix: false, hasReport: true, hasUrl: true, member: true })).toBe('open');
    expect(contentPrimary({ live: true, fix: false, hasReport: true, hasUrl: false, member: true })).toBe('recheck');
    expect(contentPrimary({ live: false, fix: true, hasReport: true, hasUrl: false, member: true })).toBe('edit');
    expect(contentPrimary({ live: false, fix: true, hasReport: false, hasUrl: false, member: true })).toBe('published');
    expect(contentPrimary({ live: false, fix: false, hasReport: true, hasUrl: false, member: true })).toBe('published');
    expect(contentPrimary({ live: false, fix: false, hasReport: false, hasUrl: false, member: false })).toBeNull();
  });
});

describe('copy and the way back', () => {
  it('the free re-make link reads "Make the final version again (free)"', () => {
    const t = text(render(<ReviewLine review={{ reportId: 'rep-1', stage: 'not_ready', label: '', questions: 0, answered: 0, grade: 59, recheck: true }} orgId={ORG} />));
    expect(t).toContain('Make the final version again (free)');
    expect(t).not.toContain('Make it again');
  });
  // enable with ux-review-deferred/comp.patch
  it.skip('a report opened from Content offers "Back to Content"; other state is ignored', () => {
    expect(backFrom({ back: { to: '/o/a/sites/b/content', label: 'Back to Content' } })).toEqual({ to: '/o/a/sites/b/content', label: 'Back to Content' });
    expect(backFrom({ back: { to: 'https://evil.example', label: 'x' } })).toBeNull();
    expect(backFrom(null)).toBeNull();
    expect(backFrom(undefined)).toBeNull();
  });
});
