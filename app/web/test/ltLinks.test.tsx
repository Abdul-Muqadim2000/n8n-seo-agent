import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { BacklinkLink, BacklinkRef, BacklinksData } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { TooltipProvider } from '@/components/ui/overlay';
import { ThemeProvider } from '@/lib/theme';
import { ReportSummaryLine } from '@/components/reports';
import { LinkTabs } from '@/pages/site/BacklinksPage';
import fx from '../../shared/src/__fixtures__/tr28g-backlinks.json';
import { renderReport, report, text } from './renderReport';

// LT-G2 / LT-G4 (launch test 2026-12-01): devaicon.com's Backlinks tabs said Lost 4 / New 4 beside tiles of 2 lost / 3 new, a link-farm
// alert said 534 beside a Spammy tab of 1, and the Link building report line said "0 pitches to approve" while 3 waited for an edit.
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

type Row = [string, string, string, string, number, number, string, number, string];
const dev = (fx as unknown as Record<string, { refs: Row[]; snapshot: { newFrom: string[] } }>)['devaicon.com']!;
const base = { toUrl: '', anchor: '', anchorKind: '', rel: '', placement: '', relevance: null, note: '', firstSeen: '', lastSeen: '', lostAt: '2026-11-20', lostReason: 'link_removed', verifiedAt: '', noindex: false, pageTitle: '', context: '', authority: 0, dr: null, ccRank: null, pageKeywords: 0, original: true, keyEvents: 0, aiCited: false, seoValue: 10, referralValue: 0, brandValue: 0 };
const refs: BacklinkRef[] = dev.refs.map(([refDomain, linkType, verify, sources, spamScore, visits, status, hasPage, kind]) =>
  ({ ...base, refDomain, linkType, verify, sources: sources ? sources.split(',') : [], spamScore, visits, status, fromUrl: hasPage ? `https://${refDomain}/p` : '', kind }));
const link = (fromDomain: string) => ({ fromDomain, fromUrl: `https://${fromDomain}/p`, toUrl: '', anchor: '', dofollow: true, domainRank: 0, spam: 0, firstSeen: '', lastSeen: '', title: '' }) as BacklinkLink;
const data = {
  refs,
  latest: { lost: [], new: dev.snapshot.newFrom.map(link) },
  report: { spammy: [link('spam.example')], alerts: [] },
} as unknown as BacklinksData;
const tab = (t: string, label: string) => new RegExp(`${label}\\s+(\\d+)`).exec(t)?.[1];

describe('LT-G2: the Backlinks tabs count what the tiles count', () => {
  const t = text(wrap(<LinkTabs d={data} live={refs.filter((x) => x.status !== 'lost' && x.kind === 'web')} />));
  it('Lost 2 (checked twice and gone), as the tile', () => expect(tab(t, 'Lost')).toBe('2'));
  it('New 3 (new referring sites that count), as the tile', () => expect(tab(t, 'New')).toBe('3'));
  it('the spam tab says it lists the new spam links', () => expect(tab(t, 'New spam')).toBe('1'));
});

describe('LT-G2: the report names what the link-farm line counts', () => {
  it('534 referring sites labelled link farms, beside a New spam tab', () => {
    const t = text(renderReport(report('backlinks', {
      alerts: [{ level: 'low', text: '534 link(s) from link farms / PBN pages set aside (no value, on the disavow candidates for review): a.example, b.example, c.example …. Google ignores them unless you get a manual action.' }],
      spammy: [{ from_domain: 'spam.example', spam: 80 }],
      summary: { available: true, referring_domains: 47 },
    })));
    expect(t).toContain('534 referring sites labelled link farms are set aside and not counted');
    expect(t).not.toContain('534 link(s)');
    expect(t).toContain('New spam');
  });
});

describe('LT-G4 (TR28 M33): the Link building report line counts the run\'s new pitches', () => {
  it('"0 new pitches this run", never "0 pitches to approve"', () => {
    const r = report('link_builder', {}, { summary: { drafted: 0, press: 0, listingsMissing: 0 } });
    const t = text(renderToString(<ReportSummaryLine report={r} />));
    expect(t).toContain('0 new pitches this run');
    expect(t).not.toContain('to approve');
  });
});
