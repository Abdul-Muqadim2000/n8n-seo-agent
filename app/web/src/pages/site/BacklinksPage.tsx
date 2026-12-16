import { useEngineCal } from '@/lib/engine-cal';
import { PRICES } from '@/lib/prices';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { ArrowUpDown, AtSign, BarChart3, BellRing, Bot, CalendarRange, CheckCircle2, Clock, Download, ExternalLink as ExternalIcon, FileText, FileUp, Globe, Link2, ListOrdered, Mail, Network, Plug, Quote, Send, ShieldAlert, Sparkles, Swords, Target, TriangleAlert, Trophy, Unlink, Wrench } from 'lucide-react';
import { backlinkedCountText, fixPlurals, LINK_KINDS, LINK_KIND_ORDER, PROSPECT_STATUSES, anchorShares, backlinkFigures, bingSourceText, farmAlertText, newLinksThatCount, checkNote, clientText, linkAlertsOf, linkChangeOf, compactNumber, linkBreakdown, linkCounts, linkKindOf, onlyHereText, openProspectCount, spamScoreReading, titleCase, relLabel, ANCHOR_GROUPS, ANCHOR_GROUP_LABEL, anchorKeywordWarnings, anchorSampleNote, SCORECARD_TILES, scorecardTile, type ScorecardWeek, type BacklinkedPage, type BacklinkLink, type BacklinkRef, type BacklinksData, type BingCheck, type LinkBreakdown, type LinkKind, type Prospect, type LostRowAction, type RedirectToAdd, lostReasonOf, lostRowAction, type ProspectStatus, decodeImportBytes, freshExportText, importSummaryLines, importToolName, staleImports, type LinkImportSummary } from '@seo/shared';
import { useMutation } from '@tanstack/react-query';
import { GuideButton } from '@/components/guide';
import { api, fileUrl, toastError } from '@/lib/api';
import { useLinkImport, useLostLinkAction, useSiteAdmin, useSiteData } from '@/lib/queries';
import { Redirects } from './_components/links/listings';
import { cn, fmtDate } from '@/lib/utils';
import { BarsChart, ChartCard, ShareBars, Sparkline, TimeSeriesChart, type Series } from '@/components/charts';
import { Badge, StatusBadge, severityTone, type Tone } from '@/components/ui/badge';
import { Button, ButtonLink, buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Callout, EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { CopyButton, Delta, ExternalLink, KeyValue, PageHeader } from '@/components/ui/misc';
import { simplifyOn } from '@/lib/flags';
import { Collapsible, CountUp, DistributionBar, HeroStat, IconTile, InfoTip, InsightItem, MetricCard, ScoreRing, SEQ, Stagger, SummaryHero, type IconTileTone } from '@/components/insight';
import { Dialog } from '@/components/ui/overlay';
import { Tab, TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { DataTable, type Column } from '@/components/ui/table';
import { Chips, DataGate, FilterChips, MetricSwitch, Kind, Panel, RelBadge, SectionHeading, ToolButton, useSitePage } from './_components/kit';
import { countBy, diff, fmtMonthShort, lastTwo, plural, sortByDate, timeAxisFormat, urlPath } from './_components/format';
import { ChartTitle, DashSkeleton, HeroChip, HeroEyebrow } from './_components/visuals';
import { PitchPart } from './_components/links/pitch';
import { CompetitorLinksSection } from './_components/links/competitor-links';

// v4.10 (n8n/seo-agent/BACKLINKS_SPEC.md): DataForSEO is one source among several, Bing Webmaster Tools, the Search Console export you
// upload, GA4 referrals, the Common Crawl web graph, Wikipedia, Hacker News, news and web search, and every important link is checked on
// its page by our own crawler: lost means "checked twice and gone", with the reason.

const SOURCE_LABEL: Record<string, string> = { dfs: 'DataForSEO', bing: 'Bing', gsc: 'Search Console', ga4: 'GA4 visits', cc: 'Common Crawl', wiki: 'Wikipedia', hn: 'Hacker News', news: 'News', web: 'Web search', import: 'Your uploads' };
const sourceLabel = (s: string) => SOURCE_LABEL[s] ?? titleCase(s);
const VERIFY: Record<string, { tone: Tone; label: string }> = {
  found: { tone: 'good', label: 'On the page' },
  missing: { tone: 'warning', label: 'Not on the page' },
  gone: { tone: 'serious', label: 'Page gone' },
  redirected_away: { tone: 'warning', label: 'Sends visitors to another site' },   // BL-C: the page redirects to another site, so the link is not there
  blocked: { tone: 'neutral', label: 'Bot-blocked' },
  js: { tone: 'neutral', label: 'Needs JavaScript' },
  error: { tone: 'neutral', label: 'Error' },
  unchecked: { tone: 'neutral', label: 'Not checked yet' },
};
const verifyOf = (v: string) => VERIFY[v] ?? VERIFY.unchecked!;

export default function BacklinksPage() {
  useEngineCal();   // R99 / R100: re-render with the engine's own prices once they arrive
  const { org, site } = useSitePage();
  const q = useSiteData(org.id, site.id, 'backlinks');
  const r = q.data?.report;
  return (
    <div>
      <PageHeader
        icon={<Link2 />}
        title="Backlinks"
        description={`Who links to ${site.domain}, from every source we can read, with each important link checked on its page. What you lost and why, and the sites worth winning next.`}
        actions={
          <>
            {r?.prospectsCsvFileId && (
              <a href={fileUrl(org.id, r.prospectsCsvFileId, true)} className={buttonClass('secondary')} download>
                <Download className="size-4" aria-hidden />
                prospects.csv
              </a>
            )}
            {r?.disavowFileId && (
              <a href={fileUrl(org.id, r.disavowFileId, true)} className={buttonClass('secondary')} download>
                <Download className="size-4" aria-hidden />
                disavow.txt
              </a>
            )}
            <ToolButton mode="backlinks" variant="primary" icon={<Link2 className="size-4" />}>
              Run a backlink check
            </ToolButton>
          </>
        }
      />
      <DataGate q={q} skeleton={<DashSkeleton />}>
        {(d) => <Backlinks d={d} refetching={q.isFetching} />}
      </DataGate>
    </div>
  );
}

function Backlinks({ d, refetching }: { d: BacklinksData; refetching: boolean }) {
  const { can, page } = useSitePage();
  const snaps = useMemo(() => sortByDate(d.snapshots, (s) => s.checkedAt), [d.snapshots]);
  const [L, P] = lastTwo(snaps);
  // DataForSEO's own figures (spam, its referring-domain count) come from the latest check that used it: a free-sources-only check has none
  const dfsSnaps = useMemo(() => snaps.filter((s) => s.mode !== 'free'), [snaps]);
  const [D, DP] = lastTwo(dfsSnaps);
  const unionSnaps = useMemo(() => snaps.filter((s) => s.unionDomains != null), [snaps]);

  if (!L && !d.latest && !d.report && !d.prospects.length && !d.refs.length)
    return (
      <EmptyState
        icon={<Link2 className="size-5" />}
        title="No backlink check yet"
        description={`The check merges every source we can read (DataForSEO, Bing, your Search Console export, GA4 visits, the Common Crawl web graph, Wikipedia, news), checks the important links on their pages, and drafts the outreach. About ${PRICES.backlinksFull()} a month for the full check; a light weekly watch in between.`}
        action={
          <>
            <ToolButton mode="backlinks" variant="primary">
              Run the first check
            </ToolButton>
            {can('admin') && (
              <ButtonLink to={page('settings/tracking')} variant="secondary">
                Monitor settings
              </ButtonLink>
            )}
          </>
        }
      />
    );

  const since = P ? `against the check of ${fmtDate(P.checkedAt)}` : 'appear from the next check';
  const union = L?.unionDomains ?? null;
  const prevUnion = unionSnaps.length > 1 ? unionSnaps[unionSnaps.length - 2]!.unionDomains : null;
  const sparkUnion = (union != null ? unionSnaps.map((s) => ({ v: s.unionDomains })) : dfsSnaps.map((s) => ({ v: s.referringDomains })));
  const live = d.refs.filter((x) => x.status !== 'lost' && x.kind === 'web');
  // TR28-G M29 M30: one set of figures (shared backlinkFigures), the same the Pipeline row shows
  const fig = useMemo(() => backlinkFigures(d.refs, (d.latest?.new ?? []).map((x) => x.fromDomain)), [d.refs, d.latest?.new]);
  // N45 (client report 2026-11-11): what each referring site is. Automatic report pages and link farms are listed, never counted as links
  const breakdown = useMemo(() => linkBreakdown(d.refs.filter((x) => x.kind === 'web')), [d.refs]);
  const ignoredShown = d.refs.length > 0 && breakdown.ignored > 0;
  const bestCount = live.filter((x) => x.seoValue >= 50 && linkCounts(x)).length;
  const drShown = d.refs.some((x) => x.dr != null);
  // presentation only: counts of what the tabs and the pipeline below already list
  const referring = d.refs.length ? fig.sites : (union ?? D?.referringDomains ?? 0);
  const lostRefs = fig.lost;
  const atRiskRefs = fig.atRisk;
  const droppedJunk = d.refs.filter((x) => (x.status === 'lost' || x.status === 'at_risk') && !linkCounts(x)).length;
  const spamRead = D ? spamScoreReading(D.spamScore, d.refs.length ? breakdown : null) : null;
  // CR17-E (F9): the one link status (shared link-status.ts): a site the Link Builder left out, a pitch already sent or a site that already
  // links to you is not "to contact"
  const lc = d.linkCounts;
  const openProspects = lc ? openProspectCount(lc) : d.prospects.filter((p) => statusOf(p) === 'new').length;
  const perSource = d.refs.length ? fig.sources.perSource : (d.latest?.coverage?.perSource ?? {});
  // BL-C (2026-12-10): the weekly check of the won and best links, shown on their own; the general alerts leave those lines out
  const linkAlerts = linkAlertsOf(d.latest?.linkAlerts, d.report?.alerts ?? []);
  const otherAlerts = (d.report?.alerts ?? []).filter((a) => !(a.domain && a.change));
  // BL-C: real linking sites against every linking site (raw), from the ledger when it is here, else the check's own counts
  const cov = d.latest?.coverage;
  const realN = d.refs.length ? fig.sites : (L?.realDomains ?? cov?.realDomains ?? null);
  const rawN = d.refs.length ? fig.sites + fig.ignored : (cov?.rawDomains ?? null);
  const unverifiedN = d.refs.length ? fig.unverified : (cov?.unverified ?? 0);

  return (
    <Stagger className="space-y-6">
      {linkAlerts.length > 0 && <LinkAlerts alerts={linkAlerts} />}

      {otherAlerts.length > 0 && (
        <Panel title="Alerts from the latest check" icon={<BellRing />} iconTone="warning" flush>
          <ul className="divide-y divide-line border-t border-line">
            {otherAlerts.map((a, i) => (
              // LT-G2: the engine's link-farm line counts its own rows; here it reads the page's own figure (the headline's "automatic or spam pages")
              <InsightItem key={i} tone={SEV_TONE[severityTone(a.level)]} meta={<StatusBadge tone={severityTone(a.level)}>{titleCase(a.level)}</StatusBadge>} title={fixPlurals(farmAlertText(a.text, d.refs.length ? fig.ignored : undefined))} />
            ))}
          </ul>
        </Panel>
      )}

      {L && (
        <SummaryHero
          tone="blue"
          eyebrow={<HeroEyebrow tag="Backlinks">{L.mode === 'free' ? `Free-sources check of ${fmtDate(L.checkedAt)} (no DataForSEO, no credits used); changes ${since}.` : `${titleCase(L.mode || 'light')} check of ${fmtDate(L.checkedAt)}; changes ${since}.`}</HeroEyebrow>}
          title={
            ignoredShown
              ? `${compactNumber(breakdown.counted)} real linking ${breakdown.counted === 1 ? 'site' : 'sites'}, out of ${compactNumber(breakdown.total)} in all. The other ${compactNumber(breakdown.ignored)} are automatic or spam pages Google ignores`
              : `${compactNumber(referring)} referring ${referring === 1 ? 'site' : 'sites'}: ${compactNumber(L.newLinks)} new, ${compactNumber(L.lostLinks)} lost since the last check`
          }
          description={union != null ? `Merged from every source we can read, each important link checked on its page. DataForSEO's own count of referring domains: ${D ? compactNumber(D.referringDomains) : '-'}${D && D !== L ? ` (check of ${fmtDate(D.checkedAt)})` : ''}, from its index alone.` : `${compactNumber(D?.referringDomainsNofollow ?? 0)} of them nofollow only.`}
          actions={
            Object.keys(perSource).length > 0 ? (
              <>
                {Object.entries(perSource)
                  .filter(([, n]) => n > 0)
                  .sort((a, b) => b[1] - a[1])
                  .map(([k, n]) => (
                    <HeroChip key={k} icon={<Link2 />}>
                      {sourceLabel(k)} <span className="tabular opacity-90">· {n}</span>
                    </HeroChip>
                  ))}
              </>
            ) : undefined
          }
          stats={
            <>
              <HeroStat
                label={realN != null && rawN != null && rawN > realN ? 'Real linking sites' : 'Referring sites'}
                info="Real linking sites leave out automatic report pages, link farms and your own sites. Tools make those for every website and Google ignores them"
                value={<CountUp value={realN ?? referring} format={compactNumber} />}
                delta={d.refs.length ? undefined : <Delta value={union != null ? diff(union, prevUnion) : diff(D?.referringDomains, DP?.referringDomains)} suffix="" digits={0} />}
                trend={<Sparkline data={sparkUnion} dataKey="v" />}
                hint={realN != null && rawN != null && rawN > realN ? [`${compactNumber(rawN)} linking sites in all, ${compactNumber(rawN - realN)} of them automatic or spam pages Google ignores`, unverifiedN ? `${compactNumber(unverifiedN)} with no page to open yet` : '', `DataForSEO's own count: ${D ? compactNumber(D.referringDomains) : '-'}`].filter(Boolean).join(' · ') : union != null ? `all sources · DataForSEO: ${D ? compactNumber(D.referringDomains) : '-'}${D && D !== L ? ` (check of ${fmtDate(D.checkedAt)})` : ''}` : `${compactNumber(D?.referringDomainsNofollow ?? 0)} nofollow only`}
              />
              <HeroStat label="Best links" info="SEO value 50+ (authority, relevance, placement, follow, checked live)" value={d.refs.length ? <CountUp value={bestCount} /> : L.bestLinks != null ? <CountUp value={L.bestLinks} /> : '-'} hint="SEO value 50+, automatic pages and link farms left out" />
              <HeroStat label="Checked on the page" value={L.verifiedLive != null ? <CountUp value={L.verifiedLive} /> : '-'} hint={L.atRisk ? `${L.atRisk} missed once and will be checked again on the next weekly run` : 'links our crawler found where they should be'} />
              <HeroStat label="Visits from links" value={L.referralVisits != null ? <CountUp value={L.referralVisits} format={compactNumber} /> : '-'} hint="GA4 referrals, past year" />
            </>
          }
        />
      )}

      {L && (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <MetricCard
            label="Spam score"
            icon={<ShieldAlert />}
            tone={spamRead ? spamRead.tone : 'blue'}
            info="How spammy the pages that link to you look, 0-100 (DataForSEO). It rates the linking pages, not your website: lower is better"
            visual={D && spamRead ? <ScoreRing label="Spam score" value={D.spamScore} tone={spamRead.tone === 'serious' ? 'critical' : spamRead.tone} display={<CountUp value={D.spamScore} />} suffix="/100" size={68} /> : undefined}
            value="-"
            delta={<Delta value={diff(D?.spamScore, DP?.spamScore)} suffix="" digits={0} upIsGood={false} />}
            meta={
              D ? (
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <StatusBadge tone={spamRead!.tone}>{spamRead!.badge}</StatusBadge>
                  <span>
                    {spamRead!.text} {D.spammyNew} spammy new {D.spammyNew === 1 ? 'link' : 'links'}{D !== L ? ` (check of ${fmtDate(D.checkedAt)})` : ''}.
                  </span>
                </span>
              ) : (
                'measured by the full check (DataForSEO)'
              )
            }
          />
          <MetricCard
            label="Lost links"
            icon={<Unlink />}
            tone={lostRefs ? 'serious' : 'blue'}
            info="Lost means checked twice on the page and gone, with the reason"
            value={<CountUp value={lostRefs} />}
            meta={[atRiskRefs ? `${atRiskRefs} more missed once and will be checked again on the next weekly run` : lostRefs ? 'each checked twice on its page and gone' : 'every link checked twice is still there', droppedJunk ? `${compactNumber(droppedJunk)} automatic or spam pages that dropped out are not counted` : ''].filter(Boolean).join(' · ')}
          />
          <MetricCard label="New links" icon={<Sparkles />} value={<CountUp value={d.refs.length ? fig.newSites : (d.latest?.new.length ?? 0)} />} meta={[d.refs.length ? 'referring sites that count, since the previous check' : 'since the previous check', fig.newIgnored ? `${fig.newIgnored} automatic or spam ${fig.newIgnored === 1 ? 'page' : 'pages'} left out` : '', L.newLinks > (d.latest?.new.length ?? 0) ? `DataForSEO counts ${compactNumber(L.newLinks)} new links (its index, every link on every page)` : ''].filter(Boolean).join(' · ')} />
          <MetricCard label="Prospects to contact" icon={<Send />} info="Scored by value × likelihood; drafted outreach e-mails are in the pipeline below" value={<CountUp value={openProspects} />} meta={`${plural(d.prospects.length, 'prospect')} in the outreach pipeline`} />
        </div>
      )}

      {(d.scorecard?.length ?? 0) > 0 && <ScorecardStrip weeks={d.scorecard!} />}

      {ignoredShown && <LinkKinds b={breakdown} />}

      <Coverage d={d} />

      <section>
        <SectionHeading
          icon={<Link2 />}
          title="Links"
          description="Every referring site with its SEO, visits and brand value, and what our crawler found on the page"
          info="SEO value is what a link passes in search, visits what it sends, brand the earned media and sources AI cites. Each is scored 0-100."
        />
        <Card className="px-4 pb-4">
          {live.length > 0 && (
            <div className="border-b border-line px-1 pt-4 pb-4">
              <div className="mb-2 flex items-center gap-1 text-xs font-medium text-ink-2">
                SEO value of your live links
                <InfoTip label="About link value">Every live link scored 0-100 for what it passes in search: authority, relevance, placement and follow, checked on the page.</InfoTip>
              </div>
              <DistributionBar label="Live links by SEO value" segments={valueSegments(live)} />
            </div>
          )}
          <LinkTabs d={d} live={live} />
          {drShown && (
            <p className="mt-3 text-xs text-ink-3">
              DR: <a className="underline" href="https://ahrefs.com/" target="_blank" rel="noopener noreferrer">Domain Rating by Ahrefs</a>. Authority: DataForSEO rank, 0-1,000.
            </p>
          )}
        </Card>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <HistoryChart rows={d.latest?.timeseries ?? []} loading={refetching} />
        <ChangesChart snaps={snaps} loading={refetching} />
      </div>

      {(d.latest?.anchors || (d.latest?.pages.length ?? 0) > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <AnchorsPanel anchors={d.latest?.anchors ?? null} limit={d.anchorLimit} />
          <PagesPanel pages={d.latest?.pages ?? []} reclaim={d.report?.reclaim ?? []} />
        </div>
      )}

      {(d.latest?.internal?.pages.length ?? 0) > 0 && <LandingPanel pages={d.latest!.internal!.pages} />}

      <Opportunities d={d} />

      {d.competitorLinks && <CompetitorLinksSection v={d.competitorLinks} />}

      <section>
        <SectionHeading
          icon={<Send />}
          title="Outreach pipeline"
          description="Prospects scored by value × likelihood, with the contact found on their site and a drafted e-mail"
          info="An unlinked mention converts far more often than a cold site. Contacted prospects get follow-up drafts after 7 and 14 days. Won only when you wrote to the site and our own check then found your link on their page; a site that links to you without a pitch is listed as already linking, never as won."
        />
        <Card className="px-4 pb-4">
          <Pipeline prospects={d.prospects} />
        </Card>
      </section>
    </Stagger>
  );
}

/** BL-C (2026-12-10): the weekly check of the links you won and your best links: one line per change, with the page and what to do. */
function LinkAlerts({ alerts }: { alerts: ReturnType<typeof linkAlertsOf> }) {
  return (
    <Panel title="Changes to your won and best links" icon={<BellRing />} iconTone="warning" flush>
      <ul className="divide-y divide-line border-t border-line">
        {alerts.map((a, i) => {
          const c = linkChangeOf(a.change);
          return (
            <InsightItem
              key={`${a.domain}-${a.change}-${i}`}
              tone={SEV_TONE[c.tone]}
              meta={<StatusBadge tone={c.tone}>{c.label}</StatusBadge>}
              title={
                <span>
                  {a.won ? 'A link you won' : 'One of your best links'}: <span className="font-medium">{a.domain}</span>
                </span>
              }
              description={
                <span className="flex flex-col gap-0.5">
                  {a.url && <ExternalLink href={a.url} className="max-w-full truncate text-xs">{urlPath(a.url) || a.url}</ExternalLink>}
                  {c.todo && <span>{c.todo}</span>}
                </span>
              }
            />
          );
        })}
      </ul>
    </Panel>
  );
}

const SEV_TONE: Record<Tone, IconTileTone> = { neutral: 'neutral', accent: 'blue', good: 'good', warning: 'warning', serious: 'serious', critical: 'critical' };

/** Live links split by SEO value on the blue ramp (strongest = 75+). */
function valueSegments(rows: BacklinkRef[]) {
  const n = (lo: number, hi: number) => rows.filter((x) => x.seoValue >= lo && x.seoValue < hi).length;
  return [
    { label: '75+', value: n(75, 1000), color: SEQ[5] },
    { label: '50-74', value: n(50, 75), color: SEQ[3] },
    { label: '25-49', value: n(25, 50), color: SEQ[1] },
    { label: 'Under 25', value: n(-1000, 25), color: 'var(--surface-3)' },
  ];
}

// ---------------- what the links are (N45, client report 2026-11-11) ----------------
const KIND_TONE: Record<LinkKind, IconTileTone> = { real: 'good', listing: 'blue', unknown: 'neutral', auto: 'neutral', farm: 'warning' };
const KIND_COLOR: Record<LinkKind, string> = { real: SEQ[5]!, listing: SEQ[3]!, unknown: SEQ[1]!, auto: 'var(--surface-3)', farm: 'var(--line)' };
function LinkKinds({ b }: { b: LinkBreakdown }) {
  return (
    <Panel
      title="What your links are"
      icon={<ListOrdered />}
      description={`Of ${compactNumber(b.total)} referring sites, ${compactNumber(b.counted)} are links or listings and ${compactNumber(b.ignored)} are pages Google ignores. Only the first group counts in Best, Lost and the totals above.`}
      flush
    >
      <div className="border-t border-line px-5 pt-4 pb-2">
        <DistributionBar label="Referring sites by kind" segments={LINK_KIND_ORDER.map((k) => ({ label: LINK_KINDS[k].label, value: b.counts[k], color: KIND_COLOR[k] }))} format={(v) => compactNumber(v)} />
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {LINK_KIND_ORDER.filter((k) => b.counts[k] > 0).map((k) => (
          <InsightItem
            key={k}
            tone={KIND_TONE[k]}
            meta={<span className="tabular text-sm font-semibold text-ink">{compactNumber(b.counts[k])}</span>}
            title={LINK_KINDS[k].label}
            description={`${LINK_KINDS[k].what} ${LINK_KINDS[k].todo}`}
          />
        ))}
      </ul>
    </Panel>
  );
}

// ---------------- where the links come from ----------------
function Coverage({ d }: { d: BacklinksData }) {
  const { can, site, org } = useSitePage();
  const [upload, setUpload] = useState(false);
  const c = d.latest?.coverage ?? null;
  const st = c?.status ?? null;
  // N45: a light weekly check reads only the new links, so its own per-source counts said "DataForSEO finds 0%" beside a ledger of 1,288
  // sites it built. The bars count every source that has reported each site in the ledger.
  const ledger = useMemo(() => (d.refs.length ? backlinkFigures(d.refs).sources : null), [d.refs]);   // TR28-G M30: over the sites that count, as the hero
  const bingCheck = useMutation({
    mutationFn: () => api<BingCheck>(`/api/orgs/${org.id}/sites/${site.id}/backlinks/bing/check`, { method: 'POST', body: {} }),
    onError: (e) => toastError(e),
  });
  const bing = bingSourceText(st ? st.bing : null, bingCheck.data ?? null, d.bingShareWith ?? '');
  const gscUpload = d.imports.filter((i) => i.source.startsWith('gsc')).sort((a, b) => b.importedAt.localeCompare(a.importedAt))[0];
  // launch gaps B1: every tool's newest upload by name (Ahrefs, Semrush, Moz, Majestic, a backlink file), and the monthly reminder
  const others = d.imports.filter((i) => !i.source.startsWith('gsc')).sort((a, b) => b.importedAt.localeCompare(a.importedAt));
  const fresh = freshExportText(staleImports(d.imports));
  const per = ledger?.perSource ?? c?.perSource ?? {};
  const only = ledger?.onlyIn ?? c?.onlyIn ?? {};
  const rows = ['dfs', 'bing', 'gsc', 'ga4', 'cc', 'wiki', 'hn', 'news', 'web', 'import']
    .filter((k) => (per[k] ?? 0) > 0 || ['dfs', 'bing', 'gsc', 'ga4', 'cc'].includes(k))
    .map((k) => ({ label: sourceLabel(k), value: per[k] ?? 0, sub: onlyHereText(only[k]) }));
  const union = ledger?.union ?? c?.union ?? 0;
  const dfsShare = ledger?.dfsShare ?? c?.dfsShare ?? 0;
  const gSample = ledger?.googleSample ?? c?.gscSample ?? 0;
  const gDfs = ledger ? ledger.dfsSeesGoogle : (c?.dfsSeesGoogle ?? null);
  const gAll = ledger ? ledger.allSeeGoogle : (c?.allSeeGoogle ?? null);
  const status: { name: string; ok: boolean | null; text: string; guide?: string }[] = [
    { name: 'Bing Webmaster Tools', guide: 'bing-webmaster', ok: bing.ok, text: bing.text },
    { name: 'Search Console export', guide: 'search-console-links-export', ok: gscUpload ? true : false, text: gscUpload ? `${gscUpload.rows} rows, uploaded ${fmtDate(gscUpload.importedAt)}` : 'not uploaded (Google\'s own sample of your links)' },
    { name: 'GA4 referrals', guide: 'ga4-access', ok: st ? st.ga4.connected : null, text: !st ? 'after the next check' : st.ga4.connected ? `${compactNumber(st.ga4.visits)} visits from ${st.ga4.sources} sites` : st.ga4.property ? st.ga4.error || 'no answer' : 'connect GA4 in tracking settings' },
    { name: 'Common Crawl web graph', ok: d.linkGraph ? true : null, text: d.linkGraph ? `release ${d.linkGraph.release}` : 'the monthly job has not written this site yet' },
  ];
  return (
    <section>
      <SectionHeading
        icon={<Network />}
        title="Where your links come from"
        description="No index sees every link. Merging the free sources with DataForSEO and measuring against Google's own sample shows how complete the picture is."
        actions={
          can('member') ? (
            <Button variant="secondary" size="sm" icon={<FileUp className="size-4" />} onClick={() => setUpload(true)}>
              Upload links from a file
            </Button>
          ) : undefined
        }
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3 xl:items-start">
        <Panel title="Referring sites by source" icon={<BarChart3 />} description={c || ledger ? `${union} referring ${union === 1 ? 'site' : 'sites'} that count, by every source that has reported each one (automatic report pages and link farms left out) · DataForSEO has reported ${dfsShare}% of them` : 'Fills after the next full check'} className="xl:col-span-2">
          {c || ledger ? <ShareBars items={rows} valueFormat={(v: number) => String(v)} /> : <p className="text-[13px] text-ink-3">Run a backlink check to merge the sources.</p>}
          {gSample > 0 && (
            <p className="mt-4 text-[13px] text-ink-2">
              Of the <b>{gSample}</b> sites in Google's own sample, DataForSEO sees <b>{gDfs ?? 0}%</b>; another source confirms {gAll ?? 0}%.
              {(gDfs ?? 0) < 50 && dfsShare >= 90 ? ' So the links Google counts for you come from your Search Console upload, while most of what DataForSEO lists are pages Google ignores (see What your links are).' : ''}
            </p>
          )}
          {c && <p className="mt-2 text-xs text-ink-3">{c.verified} {c.verified === 1 ? 'link' : 'links'} checked on their page{c.blocked ? ` · ${plural(c.blocked, 'page')} ${c.blocked === 1 ? 'blocks' : 'block'} bots (never counted as lost)` : ''}{c.social ? ` · ${plural(c.social, 'social profile')} (not counted)` : ''}</p>}
        </Panel>
        <Panel title="Sources" icon={<Plug />} description="Free sources the monitor reads" flush>
          <ul className="divide-y divide-line border-t border-line">
            {status.map((s) => (
              <li key={s.name} className="flex items-start gap-3 px-5 py-3 text-sm transition-colors duration-150 ease-brand hover:bg-surface-2/50">
                <IconTile size="sm" tone={s.ok === true ? 'good' : s.ok === false ? 'warning' : 'neutral'} className="mt-0.5">
                  {s.ok === true ? <CheckCircle2 /> : s.ok === false ? <TriangleAlert /> : <Clock />}
                </IconTile>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-ink">{s.name}</span>
                    {s.ok === true ? <StatusBadge tone="good">On</StatusBadge> : s.ok === false ? <StatusBadge tone="warning">Missing</StatusBadge> : <Badge>Waiting</Badge>}
                  </div>
                  <p className="text-xs text-ink-3">{s.text}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-3">
                    {s.ok !== true && s.guide && <GuideButton id={s.guide} vars={{ domain: site.domain }} variant="link" label="Show me how" />}
                    {s.guide === 'bing-webmaster' && s.ok !== true && can('member') && (!st || st.bing.enabled) && (
                      <Button variant="link" size="sm" loading={bingCheck.isPending} onClick={() => bingCheck.mutate()}>
                        Check Bing now
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            ))}
            {others.map((o) => (
              <li key={o.source} className="px-5 py-3 text-xs text-ink-3">
                {o.tool ?? importToolName(o.source)} upload: {plural(o.rows, 'row')}, {fmtDate(o.importedAt)}
              </li>
            ))}
            {fresh && (
              <li className="px-5 py-3 text-xs text-ink-2">
                <p className="font-medium text-ink">{fresh.title}</p>
                <p className="mt-0.5 text-ink-3">{fresh.detail}</p>
                {can('member') && (
                  <Button variant="link" size="sm" className="mt-1" onClick={() => setUpload(true)}>
                    Upload a fresh export
                  </Button>
                )}
              </li>
            )}
          </ul>
        </Panel>
      </div>
      {upload && <ImportDialog onClose={() => setUpload(false)} />}
    </section>
  );
}

function ImportDialog({ onClose }: { onClose: () => void }) {
  const { org, site } = useSitePage();
  const imp = useLinkImport(org.id, site.id);
  const file = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [done, setDone] = useState<LinkImportSummary | null>(null);
  const send = async () => {
    const f = file.current?.files?.[0];
    if (!f) return toast.error('Choose the file first');
    // launch gaps B1: the bytes, not f.text() (UTF-8 only): Ahrefs and Excel save UTF-16, often tab separated
    if (f.size > 30_000_000) return toast.error('The file is larger than 30 MB: export the "Latest links" or "Backlinks" table only');
    let csv: string;
    try {
      csv = decodeImportBytes(await f.arrayBuffer());
    } catch {
      return toast.error('This file could not be read. Save it as CSV or as a tab separated text file and try again.');
    }
    if (csv.length > 15_000_000) return toast.error('The file is too large: export the "Latest links" or "Backlinks" table only');
    imp.mutate(
      { csv, fileName: f.name },
      {
        onSuccess: (r) => {
          toast.success(`${r.label}: ${plural(r.rows, 'link')} from ${plural(r.domains, 'site')} saved. The next check reads them.`);
          setDone(r);
        },
        onError: (e) => toastError(e),
      },
    );
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={done ? `${done.tool ?? 'Your'} links saved` : 'Upload links from a file'}
      description={done ? done.label : "Google's API has no links, and other tools keep theirs to themselves, so their lists come in as a file. The monitor merges them and checks every page itself."}
      footer={
        done ? (
          <Button onClick={onClose}>Done</Button>
        ) : (
          <Button onClick={send} loading={imp.isPending} icon={<FileUp className="size-4" />}>
            Upload
          </Button>
        )
      }
    >
      {done ? (
        <ul className="list-disc space-y-1.5 pl-5 text-[13px] text-ink-2">
          {importSummaryLines(done).map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      ) : (
        <>
          <ol className="mb-3 list-decimal space-y-1 pl-5 text-[13px] text-ink-2">
            <li>
              In <ExternalLink href="https://search.google.com/search-console/links">Search Console &gt; Links</ExternalLink>, choose <b>Export external links &gt; Latest links</b> (or More sample links), then <b>Download CSV</b>.
            </li>
            <li>
              Or export the backlinks of your own website from Ahrefs (free for a site you have verified there), Semrush, Moz or Majestic. CSV and tab separated files work, in UTF-8 or UTF-16.
            </li>
            <li>Upload the file here. A new upload from the same tool replaces the old one; uploads from other tools are kept.</li>
          </ol>
          <div className="mb-4">
            <GuideButton id="search-console-links-export" vars={{ domain: site.domain }} label="Walk me through the Search Console export" />
          </div>
          <Field label="File" hint={`"Top linking sites" and "Referring domains" lists work too. We keep the Ahrefs Domain rating and each link's type (follow, nofollow, ugc, sponsored), and check every page ourselves.`}>
            {(f) => <Input {...f} ref={file} type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" onChange={(e) => setName(e.target.files?.[0]?.name ?? '')} />}
          </Field>
          {name && <p className="mt-2 text-xs text-ink-3">{name}</p>}
        </>
      )}
    </Dialog>
  );
}

// ---------------- the link tables ----------------
export function LinkTabs({ d, live }: { d: BacklinksData; live: BacklinkRef[] }) {
  // N45: automatic report pages and link farms are never Best, Lost or at risk: nothing was won there and nothing can be lost
  const lost = d.refs.filter((x) => x.status === 'lost' && linkCounts(x)).sort((a, b) => b.lostAt.localeCompare(a.lostAt));
  const atRisk = d.refs.filter((x) => x.status === 'at_risk' && linkCounts(x));
  const sending = live.filter((x) => x.visits > 0).sort((a, b) => b.visits - a.visits);
  const best = live.filter((x) => x.seoValue >= 50 && linkCounts(x));
  const [src, setSrc] = useState('all');
  const [kind, setKind] = useState<'all' | LinkKind>('all');
  const srcCounts = countBy(live.flatMap((x) => x.sources), (s) => s);
  const kindCounts = countBy(live, (x) => linkKindOf(x));
  const all = live.filter((x) => (src === 'all' || x.sources.includes(src)) && (kind === 'all' || linkKindOf(x) === kind));
  // LT-G2: the tabs count what the tiles count. Lost = checked twice and gone (the links missed once are named inside the tab, as on the
  // tile); New = one row per new referring site that counts (shared newLinksThatCount, the tile's rule); the spam tab is the check's NEW spam
  // links, so it says so (the link farms set aside are counted in the headline and the kinds panel)
  const fresh = newLinksThatCount(d.refs, d.latest?.new ?? []);
  const tabs = [
    { key: 'best', label: 'Best', count: best.length },
    { key: 'all', label: 'All', count: live.length },
    { key: 'lost', label: 'Lost', count: lost.length },
    { key: 'new', label: 'New', count: fresh.counted.length },
    { key: 'visits', label: 'Send visits', count: sending.length },
    { key: 'spammy', label: 'New spam', count: d.report?.spammy.length ?? 0 },
  ];
  if (!d.refs.length)
    return (
      <Tabs defaultValue={(d.latest?.lost.length ?? 0) > 0 ? 'lost' : 'new'}>
        <TabList>
          <Tab value="lost" count={d.latest?.lost.length ?? 0}>
            Lost
          </Tab>
          <Tab value="new" count={d.latest?.new.length ?? 0}>
            New
          </Tab>
        </TabList>
        <TabPanel value="lost">
          <LinkTable rows={d.latest?.lost ?? []} empty="No links lost since the previous check." />
        </TabPanel>
        <TabPanel value="new">
          <LinkTable rows={d.latest?.new ?? []} empty="No new links since the previous check." />
        </TabPanel>
      </Tabs>
    );
  return (
    <Tabs defaultValue={best.length ? 'best' : 'all'}>
      <TabList>
        {tabs.map((t) => (
          <Tab key={t.key} value={t.key} count={t.count}>
            {t.label}
          </Tab>
        ))}
      </TabList>
      <TabPanel value="best">
        <RefTable rows={best} empty="No link reaches an SEO value of 50 yet." />
      </TabPanel>
      <TabPanel value="all">
        {Object.keys(kindCounts).length > 1 && (
          <FilterChips className="mb-2" label="What it is" value={kind} onChange={setKind} options={[{ value: 'all' as const, label: 'Every kind', count: live.length }, ...LINK_KIND_ORDER.filter((k) => kindCounts[k]).map((k) => ({ value: k, label: LINK_KINDS[k].label, count: kindCounts[k] }))]} />
        )}
        {Object.keys(srcCounts).length > 1 && (
          <FilterChips className="mb-3" label="Source" value={src} onChange={setSrc} options={[{ value: 'all', label: 'All sources', count: live.length }, ...Object.entries(srcCounts).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ value: k, label: sourceLabel(k), count: n }))]} />
        )}
        <RefTable rows={all} empty="No referring sites from this source." search />
      </TabPanel>
      <TabPanel value="lost">
        {atRisk.length > 0 && (
          <Callout tone="warning" className="mb-3">
            Not found on their page this week, checked again next week before they count as lost: {atRisk.slice(0, 8).map((x) => x.refDomain).join(', ')}
            {atRisk.length > 8 ? ` and ${atRisk.length - 8} more` : ''}.
          </Callout>
        )}
        <LostTable rows={lost} prospects={d.prospects} redirects={d.redirects ?? []} />
        {(d.redirects?.length ?? 0) > 0 && (
          <div className="mt-4">
            <Redirects items={d.redirects ?? []} />
          </div>
        )}
      </TabPanel>
      <TabPanel value="new">
        <LinkTable rows={fresh.counted} empty="No new links since the previous check." />
        {fresh.ignored.length > 0 && <p className="mt-2 text-xs text-ink-3">{plural(fresh.ignored.length, 'automatic or spam page')} also linked to you for the first time; not counted.</p>}
      </TabPanel>
      <TabPanel value="visits">
        <RefTable rows={sending} empty="No link sent a visit in GA4 over the past year (or GA4 is not connected)." sortKey="visits" />
      </TabPanel>
      <TabPanel value="spammy">
        <SpamLinks rows={d.report?.spammy ?? []} />
        {(d.report?.spammy.length ?? 0) > 0 && (
          <p className="mt-2 text-xs text-ink-3">
            <ShieldAlert className="mr-1 inline size-3.5" aria-hidden />
            Google ignores most link spam on its own. Disavow only after a manual action or for a paid-link pattern you did not create. {d.report?.disavowFileId ? 'The disavow list above is ready for review.' : ''}
          </p>
        )}
      </TabPanel>
    </Tabs>
  );
}

/** UX-8: the spam links are one calm line ("N spam links ignored. No action needed.") that opens the list; counts are the same rows as before. */
export function SpamLinks({ rows }: { rows: BacklinkLink[] }) {
  if (!simplifyOn() || !rows.length) return <LinkTable rows={rows} empty="No spammy links found." />;
  return (
    <Collapsible label={`${rows.length.toLocaleString('en-US')} spam ${rows.length === 1 ? 'link' : 'links'} ignored. No action needed. Show the list`} openLabel="Hide the list" contentClassName="pt-3">
      <LinkTable rows={rows} empty="No spammy links found." />
    </Collapsible>
  );
}

function RefTable({ rows, empty, search, sortKey = 'seo' }: { rows: BacklinkRef[]; empty: string; search?: boolean; sortKey?: string }) {
  const columns: Column<BacklinkRef>[] = [
    {
      key: 'from',
      header: 'From',
      sortValue: (x) => x.refDomain,
      cell: (x) => (
        <div className="min-w-[12rem] max-w-[22rem]">
          <a href={x.fromUrl || `https://${x.refDomain}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-ink hover:text-accent-text transition-colors duration-150 ease-brand">
            {x.refDomain}
            <ExternalIcon className="size-3 text-ink-3" aria-hidden />
          </a>
          {(x.pageTitle || x.note) && (
            <p className="truncate text-xs text-ink-3" title={x.note || x.pageTitle}>
              {x.note || x.pageTitle}
            </p>
          )}
          <Chips className="mt-1" items={x.sources.map(sourceLabel)} max={4} />
        </div>
      ),
    },
    {
      key: 'seo',
      header: 'Value',
      align: 'right',
      sortValue: (x) => x.seoValue,
      cell: (x) => (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap tabular" title="SEO / visits / brand value, 0-100">
          <span className={cn('inline-flex h-6 min-w-[2.25rem] items-center justify-center rounded-full px-1.5 text-xs font-semibold', x.seoValue >= 75 ? 'bg-accent text-accent-ink' : x.seoValue >= 50 ? 'bg-accent-soft text-accent-text ring-1 ring-accent/25' : 'bg-surface-2 text-ink')}>{x.seoValue}</span>
          <span className="text-ink-3">· {x.referralValue} · {x.brandValue}</span>
        </span>
      ),
    },
    { key: 'kind', header: 'What it is', sortValue: (x) => LINK_KIND_ORDER.indexOf(linkKindOf(x)), cell: (x) => <span className={cn('whitespace-nowrap text-[13px]', linkCounts(x) ? 'text-ink-2' : 'text-ink-3')} title={LINK_KINDS[linkKindOf(x)].todo}>{LINK_KINDS[linkKindOf(x)].label}</span> },
    { key: 'type', header: 'Link', hideOnMobile: true, sortValue: (x) => x.linkType, cell: (x) => <span className="whitespace-nowrap text-[13px] text-ink-2">{[x.linkType && titleCase(x.linkType.replace('_', ' ')), x.placement && x.placement !== 'body' ? x.placement : ''].filter(Boolean).join(' · ') || '-'}</span> },
    { key: 'rel', header: 'Follow', sortValue: (x) => relLabel(x.rel), cell: (x) => <RelBadge rel={x.rel} /> },
    { key: 'anchor', header: 'Anchor', hideOnMobile: true, sortValue: (x) => x.anchor, cell: (x) => <span className="block max-w-[12rem] truncate text-[13px] text-ink-2" title={x.anchor}>{x.anchor || <span className="text-ink-3">-</span>}</span> },
    {
      key: 'authority',
      header: 'Authority',
      align: 'right',
      sortValue: (x) => x.dr ?? (x.authority ? x.authority / 10 : x.ccRank ? Math.max(0, 70 - 10 * Math.log10(x.ccRank)) : 0),
      cell: (x) => (
        <span className="whitespace-nowrap tabular" title={x.ccRank ? `Common Crawl: #${x.ccRank.toLocaleString('en-GB')} of ~133M domains` : undefined}>
          {x.authority || (x.ccRank ? `CC #${compactNumber(x.ccRank)}` : '-')}
          {x.dr != null && <span className="text-ink-3"> · DR {x.dr}</span>}
        </span>
      ),
    },
    { key: 'visits', header: 'Visits', align: 'right', hideOnMobile: true, sortValue: (x) => x.visits, cell: (x) => (x.visits ? compactNumber(x.visits) : '-') },
    {
      key: 'check',
      header: 'Check',
      sortValue: (x) => x.verifiedAt,
      cell: (x) => (
        <span className="flex flex-col items-start gap-0.5">
          {checkNote(x) ? <span className="text-xs text-ink-3">{checkNote(x)}</span> : <StatusBadge tone={verifyOf(x.verify).tone}>{verifyOf(x.verify).label}</StatusBadge>}
          {x.verifiedAt && <span className="text-[11px] text-ink-3">{fmtDate(x.verifiedAt)}</span>}
        </span>
      ),
    },
  ];
  return <DataTable rows={rows} columns={columns} rowKey={(x) => x.refDomain} initialSort={{ key: sortKey, dir: 'desc' }} dense pageSize={12} empty={empty} searchable={search} searchText={(x) => `${x.refDomain} ${x.pageTitle} ${x.anchor} ${x.note}`} />;
}

// R3-P1 (item 2): every lost link says why (shared lost-links.ts) and has one action: ask for it back (link taken out), ask where it
// moved (their page gone), add the redirect (your page gone) or dismiss (site down, or not worth asking). A pitch is drafted for
// approval; nothing is sent from here.
function LostTable({ rows, prospects, redirects }: { rows: BacklinkRef[]; prospects: Prospect[]; redirects: readonly RedirectToAdd[] }) {
  const { org, site, can } = useSitePage();
  const act = useLostLinkAction(org.id, site.id);
  const [done, setDone] = useState<Record<string, 'asked' | 'dismissed'>>({});
  const lostProspect = useMemo(() => new Map(prospects.filter((p) => p.type === 'lost').map((p) => [p.prospectDomain.toLowerCase(), p])), [prospects]);
  const actionOf = (x: BacklinkRef) => {
    const p = lostProspect.get(x.refDomain.toLowerCase());
    return lostRowAction(
      { refDomain: x.refDomain, fromUrl: x.fromUrl, toUrl: x.toUrl, lostReason: x.lostReason, linkType: x.linkType, spamScore: x.spamScore, pageTitle: x.pageTitle },
      { prospect: p ? { status: p.status, linkState: p.linkState } : null, redirects },
    );
  };
  const run = (x: BacklinkRef, a: LostRowAction) => {
    if (a.kind === 'redirect') {
      document.getElementById('redirects')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const body = a.pitch ?? { prospectDomain: x.refDomain, type: 'lost' as const };
    act.mutate(a.pitch ? { kind: 'pitch', body: a.pitch } : { kind: 'dismiss', body: { prospectDomain: body.prospectDomain, type: 'lost' } }, {
      onSuccess: () => {
        setDone((m) => ({ ...m, [x.refDomain]: a.pitch ? 'asked' : 'dismissed' }));
        toast.success(a.pitch ? 'We are writing the pitch. It will wait in Link building for your approval.' : 'Dismissed. We will not suggest asking this site.');
      },
      onError: (e) => toastError(e),
    });
  };
  const columns: Column<BacklinkRef>[] = [
    { key: 'from', header: 'From', sortValue: (x) => x.refDomain, cell: (x) => <ExternalLink href={x.fromUrl || `https://${x.refDomain}`} className="font-medium">{x.refDomain}</ExternalLink> },
    {
      key: 'reason',
      header: 'Why',
      sortValue: (x) => x.lostReason,
      cell: (x) => {
        const r = lostReasonOf(x.lostReason);
        return (
          <span className="inline-flex items-center gap-1">
            <StatusBadge tone={r.tone}>{r.label}</StatusBadge>
            {r.text && <InfoTip>{r.text}</InfoTip>}
          </span>
        );
      },
    },
    { key: 'rel', header: 'Follow', sortValue: (x) => relLabel(x.rel), cell: (x) => <RelBadge rel={x.rel} /> },
    { key: 'to', header: 'Pointed to', hideOnMobile: true, cell: (x) => <span className="text-[13px] text-ink-2">{urlPath(x.toUrl)}</span> },
    { key: 'authority', header: 'Authority', align: 'right', hideOnMobile: true, sortValue: (x) => x.authority, cell: (x) => x.authority || '-' },
    { key: 'when', header: 'Lost', sortValue: (x) => x.lostAt, cell: (x) => <span className="whitespace-nowrap text-xs text-ink-3">{fmtDate(x.lostAt)}</span> },
    {
      key: 'action',
      header: 'What to do',
      cell: (x) => {
        const a = actionOf(x);
        const st = done[x.refDomain] ?? a.state;
        if (st) return <span className="text-xs text-ink-3" title={a.why}>{st === 'dismissed' ? 'Dismissed' : 'Pitch in Link building'}</span>;
        if (a.kind === 'none') return <span className="text-xs text-ink-3">{a.why}</span>;
        const canRun = a.kind === 'redirect' ? true : can('member');
        return (
          <span className="inline-flex items-center gap-1">
            <Button size="sm" variant={a.kind === 'dismiss' ? 'ghost' : 'secondary'} disabled={!canRun || act.isPending} onClick={() => run(x, a)}>
              {a.label}
            </Button>
            <InfoTip>{a.redirect ? `${a.why} Rule: ${a.redirect.rule}` : a.why}</InfoTip>
          </span>
        );
      },
    },
  ];
  return <DataTable rows={rows} columns={columns} rowKey={(x) => x.refDomain} initialSort={{ key: 'when', dir: 'desc' }} dense pageSize={10} empty="No link lost: every link checked twice is still there." />;
}

// ---------------- anchors and pages ----------------
const ANCHOR_LABEL: Record<string, string> = { brand: 'Your name', url: 'Web address', generic: 'Generic ("here")', money: 'Keyword', image_or_empty: 'Image / empty' };
function AnchorsPanel({ anchors, limit }: { anchors: NonNullable<BacklinksData['latest']>['anchors']; limit?: number }) {
  // TR28-G M32: the shares are of the sites in the list below (by referring site), link-farm anchors marked and left out of them
  const a = anchorShares(anchors?.top ?? []);
  const money = a.sites ? (a.shares.find((x) => x.kind === 'money')?.sites ?? 0) / a.sites : 0;
  // R3-P4 (item 10): the mix of every live linking site, from our own check, when the check wrote one; the old top-15 view otherwise
  const mix = anchors?.mix ?? null;
  const warn = anchorKeywordWarnings(mix, limit);
  const sample = anchorSampleNote(mix);
  if (mix && mix.sites > 0) {
    return (
      <Panel title="Anchor texts" icon={<Quote />} description={`How your ${mix.sites} live linking ${mix.sites === 1 ? 'site links' : 'sites link'} to you: natural profiles are mostly your name, web address and page titles`}>
        <ShareBars items={ANCHOR_GROUPS.filter((g) => mix.groups[g] > 0).map((g) => ({ label: ANCHOR_GROUP_LABEL[g], value: mix.shares[g] }))} />
        {warn.text && <Callout tone="warning" className="mt-3">{warn.text}</Callout>}
        {!warn.text && sample && <p className="mt-3 text-[13px] text-ink-3">{sample}</p>}
        {mix.byKeyword.length > 0 && (
          <div className="mt-4">
            <p className="mb-1 text-xs font-medium text-ink-2">Your keywords as link text</p>
            <ul className="space-y-1 text-[13px]">
              {mix.byKeyword.slice(0, 6).map((k) => (
                <li key={k.keyword} className="flex justify-between gap-3">
                  <span className="truncate text-ink-2" title={k.keyword}>{k.keyword}</span>
                  <span className="flex shrink-0 items-center gap-2 tabular text-ink-3">
                    {warn.over.some((o) => o.keyword === k.keyword) && <StatusBadge tone="warning">Above your limit</StatusBadge>}
                    {k.sites} {k.sites === 1 ? 'site' : 'sites'} · {k.share}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>
    );
  }
  return (
    <Panel title="Anchor texts" icon={<Quote />} description={a.sites ? `How the ${a.sites} ${a.sites === 1 ? 'site' : 'sites'} in this list link to you: natural profiles are mostly your name and web address` : 'How sites link to you: natural profiles are mostly your name and web address'}>
      {a.sites ? <ShareBars items={a.shares.map((x) => ({ label: ANCHOR_LABEL[x.kind] ?? x.kind, value: x.pct }))} /> : <p className="text-[13px] text-ink-3">{a.farmSites ? 'Every anchor in this list comes from link farms.' : 'Fills after the next full check.'}</p>}
      {money > 0.3 && a.sites >= 10 && <Callout tone="warning" className="mt-3">Over 30% of linking sites use keyword anchors. Ask new links to use your name or the page title.</Callout>}
      {(anchors?.top.length ?? 0) > 0 && (
        <ul className="mt-4 space-y-1 text-[13px]">
          {anchors!.top.slice(0, 6).map((x, i) => (
            <li key={`${x.anchor}|${i}`} className="flex justify-between gap-3">
              <span className="truncate text-ink-2" title={x.anchor}>
                {x.anchor || '(empty)'}
              </span>
              <span className="flex shrink-0 items-center gap-2 tabular text-ink-3">
                {x.farm && <Badge>Link farm, not counted</Badge>}
                {x.referringDomains} {x.referringDomains === 1 ? 'site' : 'sites'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** R3-P4 (contract 12): the last 8 weeks of the backlink scorecard, one tile per figure. */
function ScorecardStrip({ weeks }: { weeks: ScorecardWeek[] }) {
  const icons = [<Network key="r" />, <BarChart3 key="i" />, <Trophy key="w" />, <Bot key="n" />];
  return (
    <section>
      <SectionHeading icon={<CalendarRange />} title="Your weekly scorecard" description={`The last ${weeks.length} ${weeks.length === 1 ? 'week' : 'weeks'}, written after each weekly link building run`} />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {SCORECARD_TILES.map((t, i) => {
          const tile = scorecardTile(weeks, t.key);
          const data = tile.series.map((v, j) => ({ w: weeks[j]!.week, v: v ?? undefined }));
          return (
            <MetricCard
              key={t.key}
              label={t.label}
              icon={icons[i]}
              info={t.noChange ? `${t.help} ${t.noChange}` : t.help}
              value={tile.value == null ? 'Not measured' : `${t.unit === '%' ? tile.value : compactNumber(tile.value)}${t.unit}`}
              delta={tile.change != null ? <Delta value={tile.change} suffix={t.unit === '%' ? ' points' : ''} digits={t.unit === '%' ? 1 : 0} /> : undefined}
              deltaLabel={tile.change != null ? `over ${tile.measured} measured ${tile.measured === 1 ? 'week' : 'weeks'}` : undefined}
              sparkline={tile.measured > 1 ? <Sparkline data={data} dataKey="v" /> : undefined}
              meta={tile.measured ? `${tile.measured} of ${weeks.length} ${weeks.length === 1 ? 'week' : 'weeks'} measured` : 'Fills after the next weekly run'}
            />
          );
        })}
      </div>
    </section>
  );
}

function PagesPanel({ pages, reclaim }: { pages: NonNullable<BacklinksData['latest']>['pages']; reclaim: NonNullable<BacklinksData['report']>['reclaim'] }) {
  return (
    <Panel title="Your most-linked pages" icon={<FileText />} description="Where the links land; a linked page that no longer loads loses them">
      {reclaim.length > 0 && (
        <Callout tone="warning" className="mb-3">
          {reclaim.map((r) => `${urlPath(r.brokenUrl)} (${plural(r.links, 'link')}) redirected with a 301 to ${urlPath(r.redirectTo)}`).join(' · ')}
        </Callout>
      )}
      {pages.length ? (
        <ul className="space-y-1.5 text-[13px]">
          {pages.slice(0, 10).map((p) => (
            <li key={p.url} className="flex justify-between gap-3">
              <ExternalLink href={p.url} className="truncate">
                {urlPath(p.url)}
              </ExternalLink>
              <span className="flex shrink-0 items-center gap-2 tabular text-ink-3">
                {p.referringDomains} sites
                {p.status && p.status >= 400 && <StatusBadge tone="serious">{p.status}</StatusBadge>}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-ink-3">Fills after the next full check.</p>
      )}
    </Panel>
  );
}

// R3-P3 (backlinks spec item 1): the pages other websites link to, and the links to add from them to the pages that sell
function LandingPanel({ pages }: { pages: BacklinkedPage[] }) {
  return (
    <Panel title="Pages your links land on" icon={<Network />} description="Other websites link to these pages. A link in their text to the pages that sell passes some of that value on (a menu or footer link does not count). Each one is also a step in Recommendations, ticked off once a link is in the text of the page.">
      <ul className="space-y-4 text-[13px]">
        {pages.map((p) => (
          <li key={p.url}>
            <div className="flex justify-between gap-3">
              <ExternalLink href={p.url} className="truncate font-medium">
                {p.path === '/' ? 'Your home page' : urlPath(p.url)}
              </ExternalLink>
              <span className="shrink-0 tabular text-ink-3">{backlinkedCountText(p)}</span>
            </div>
            {p.fewerWhy && <p className="mt-1 text-ink-3">{p.fewerWhy}</p>}
            {p.links.length > 0 && (
              <ul className="mt-2 space-y-2 border-l border-line pl-3">
                {p.links.map((l) => (
                  <li key={l.target}>
                    <div className="text-ink-2">
                      Link <span className="font-medium">"{l.anchor}"</span> to{' '}
                      <ExternalLink href={l.target} className="inline">
                        {urlPath(l.target)}
                      </ExternalLink>
                    </div>
                    <div className="mt-0.5 flex items-start gap-2 text-ink-3">
                      <span className="min-w-0 flex-1">{l.sentence}</span>
                      <CopyButton text={l.sentence} label="Copy" ariaLabel="Copy the sentence" />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

// ---------------- opportunities ----------------
function Opportunities({ d }: { d: BacklinksData }) {
  const lists = d.latest?.lists ?? [];
  const compNew = d.latest?.compNew ?? [];
  const gap = d.report?.gap ?? [];
  const mentions = d.report?.mentions ?? [];
  if (!lists.length && !compNew.length && !gap.length && !mentions.length && !(d.latest?.competitors.length ?? 0)) return null;
  const tabs = [
    { key: 'mentions', label: 'Unlinked mentions', count: mentions.length },
    { key: 'lists', label: '"Best of" lists', count: lists.filter((l) => !l.linked).length },
    { key: 'compnew', label: 'Competitors\' new links', count: compNew.length },
    { key: 'gap', label: 'Link gap', count: gap.length },
  ];
  return (
    <section>
      <SectionHeading icon={<Target />} title="Opportunities" description="Sites that name you without a link, lists that name your competitors, sites that just linked to a competitor and the gap (DataForSEO and the Common Crawl graph)" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3 xl:items-start">
        <Card className="px-4 pb-4 xl:col-span-2">
          <Tabs defaultValue={tabs.find((t) => t.count)?.key ?? 'gap'}>
            <TabList>
              {tabs.map((t) => (
                <Tab key={t.key} value={t.key} count={t.count}>
                  {t.label}
                </Tab>
              ))}
            </TabList>
            <TabPanel value="mentions">
              {mentions.length ? (
                <ul className="divide-y divide-line">
                  {mentions.map((m) => (
                    <li key={m.url} className="py-2.5 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <ExternalLink href={m.url} className="font-medium">
                          {m.title || m.domain}
                        </ExternalLink>
                        <span className="text-xs text-ink-3">{m.domain}</span>
                        {m.verified ? <StatusBadge tone="good">Checked: names you, no link</StatusBadge> : <Badge>Not checked</Badge>}
                        {m.who === 'owner' && <Badge>Names your founder</Badge>}
                      </div>
                      {m.context && <p className="mt-1 line-clamp-2 text-xs text-ink-3">&quot;{m.context}&quot;</p>}
                      <PitchPart pitch={m.pitch} domain={m.domain} type="mention" pageUrl={m.url} />
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState className="py-8" title="No unlinked mentions found" description="The full check searches news (GDELT), the web and DataForSEO's content index for pages that name you, then reads each page." />
              )}
              {(d.report?.mentionsRemoved?.length ?? 0) > 0 && (
                <p className="mt-2 text-xs text-ink-3">{plural(d.report?.mentionsRemoved?.length ?? 0, 'page')} left out: job boards, spam and link farms.</p>
              )}
              {mentions.some((m) => m.source === 'news') && (
                <p className="mt-2 text-xs text-ink-3">
                  News: <a className="underline" href="https://www.gdeltproject.org/" target="_blank" rel="noopener noreferrer">the GDELT Project</a>.
                </p>
              )}
            </TabPanel>
            <TabPanel value="lists">
              <DataTable
                rows={lists}
                rowKey={(l) => l.url}
                dense
                pageSize={8}
                empty="No list pages found for your topics yet."
                columns={[
                  { key: 'page', header: 'Page', cell: (l) => <ExternalLink href={l.url} className="font-medium">{l.title || l.domain}</ExternalLink> },
                  { key: 'names', header: 'Names', cell: (l) => <Chips items={l.competitors} max={3} /> },
                  { key: 'you', header: 'You', cell: (l) => (l.linked ? <StatusBadge tone="good">Linked</StatusBadge> : l.named ? <StatusBadge tone="warning">Named, no link</StatusBadge> : <StatusBadge tone="serious">Missing</StatusBadge>) },
                ]}
              />
            </TabPanel>
            <TabPanel value="compnew">
              <DataTable
                rows={compNew}
                rowKey={(c) => c.domain}
                dense
                pageSize={8}
                empty="No competitor gained a followed link since the last full check."
                columns={[
                  { key: 'site', header: 'Site', sortValue: (c) => c.domain, cell: (c) => <ExternalLink href={c.url || `https://${c.domain}`} className="font-medium">{c.domain}</ExternalLink> },
                  { key: 'comp', header: 'Linked to', cell: (c) => <span className="text-[13px] text-ink-2">{c.competitor}</span> },
                  { key: 'when', header: 'When', sortValue: (c) => c.firstSeen, cell: (c) => <span className="text-xs text-ink-3">{fmtDate(c.firstSeen)}</span> },
                  { key: 'auth', header: 'Authority', align: 'right', sortValue: (c) => c.domainRank, cell: (c) => c.domainRank || '-' },
                ]}
              />
            </TabPanel>
            <TabPanel value="gap">
              <GapTable rows={gap} />
              {(d.report?.gapSingle ?? 0) > 0 && <p className="mt-2 text-xs text-ink-3">Shown: sites that link to two or more of your competitors and not to you. {plural(d.report?.gapSingle ?? 0, 'site')} linking to only one competitor left out.</p>}
            </TabPanel>
          </Tabs>
        </Card>
        <Panel title="Competitors compared" icon={<Trophy />} description="From the latest full report and the Common Crawl graph">
          <CompetitorList rows={d.latest?.competitors ?? []} graph={d.linkGraph?.counts ?? {}} />
        </Panel>
      </div>
    </section>
  );
}

type HMetric = 'referringDomains' | 'backlinks' | 'rank';
function HistoryChart({ rows, loading }: { rows: { month: string; backlinks: number; referringDomains: number; rank: number }[]; loading: boolean }) {
  const [m, setM] = useState<HMetric>('referringDomains');
  const series: Record<HMetric, Series> = {
    referringDomains: { key: 'referringDomains', label: 'Referring domains' },
    backlinks: { key: 'backlinks', label: 'Backlinks' },
    rank: { key: 'rank', label: 'Domain rank' },
  };
  const sorted = [...rows].sort((a, b) => a.month.localeCompare(b.month));
  return (
    <ChartCard
      title={<ChartTitle icon={<CalendarRange />}>Monthly history</ChartTitle>}
      description="End-of-month totals from the backlink index"
      loading={loading}
      actions={<MetricSwitch label="Metric" value={m} onChange={setM} options={[{ value: 'referringDomains', label: 'Domains' }, { value: 'backlinks', label: 'Links' }, { value: 'rank', label: 'Rank' }]} />}
      table={{
        columns: [
          { key: 'month', label: 'Month', format: (v) => fmtMonthShort(v) },
          { key: 'referringDomains', label: 'Referring domains', align: 'right' },
          { key: 'backlinks', label: 'Backlinks', align: 'right' },
          { key: 'rank', label: 'Rank', align: 'right' },
        ],
        rows: [...sorted].reverse(),
      }}
    >
      {sorted.length ? (
        <TimeSeriesChart data={sorted} xKey="month" series={[series[m]]} xFormat={fmtMonthShort} area height={230} />
      ) : (
        <EmptyState className="py-10" icon={<CalendarRange className="size-5" />} title="No monthly history yet" description="The monthly full report adds the backlink history." />
      )}
    </ChartCard>
  );
}

function ChangesChart({ snaps, loading }: { snaps: BacklinksData['snapshots']; loading: boolean }) {
  const series: Series[] = [
    { key: 'newLinks', label: 'New links' },
    { key: 'lostLinks', label: 'Lost links' },
  ];
  const rows = snaps.map((s) => ({ checkedAt: s.checkedAt, newLinks: s.newLinks, lostLinks: s.lostLinks, importantLost: s.importantLost, spammyNew: s.spammyNew, mode: s.mode }));
  return (
    <ChartCard
      title={<ChartTitle icon={<ArrowUpDown />}>Link changes per check</ChartTitle>}
      description="Weekly light watch and monthly full checks"
      series={series}
      legendShape="rect"
      loading={loading}
      table={{
        columns: [
          { key: 'checkedAt', label: 'Check', format: (v) => fmtDate(String(v)) },
          { key: 'mode', label: 'Type', format: (v) => titleCase(String(v || '')) },
          { key: 'newLinks', label: 'New', align: 'right' },
          { key: 'lostLinks', label: 'Lost', align: 'right' },
          { key: 'importantLost', label: 'Important lost', align: 'right' },
          { key: 'spammyNew', label: 'Spammy new', align: 'right' },
        ],
        rows: [...rows].reverse(),
      }}
    >
      {rows.length ? (
        <BarsChart data={rows} categoryKey="checkedAt" series={series} categoryFormat={timeAxisFormat(rows.map((r) => r.checkedAt))} height={230} />
      ) : (
        <EmptyState className="py-10" icon={<ArrowUpDown className="size-5" />} title="No checks stored yet" />
      )}
    </ChartCard>
  );
}

function LinkTable({ rows, empty }: { rows: BacklinkLink[]; empty: string }) {
  const columns: Column<BacklinkLink>[] = [
    {
      key: 'from',
      header: 'From',
      sortValue: (l) => l.fromDomain,
      cell: (l) => (
        <div className="min-w-[12rem] max-w-[20rem]">
          <a href={l.fromUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-ink hover:text-accent-text transition-colors duration-150 ease-brand">
            {l.fromDomain}
            <ExternalIcon className="size-3 text-ink-3" aria-hidden />
          </a>
          {l.title && <p className="truncate text-xs text-ink-3" title={l.title}>{l.title}</p>}
        </div>
      ),
    },
    { key: 'anchor', header: 'Anchor', hideOnMobile: true, sortValue: (l) => l.anchor, cell: (l) => <span className="block max-w-[14rem] truncate text-[13px] text-ink-2" title={l.anchor}>{l.anchor || <span className="text-ink-3">(no text)</span>}</span> },
    { key: 'to', header: 'To', hideOnMobile: true, sortValue: (l) => l.toUrl, cell: (l) => <span className="text-[13px] text-ink-2">{urlPath(l.toUrl)}</span> },
    { key: 'follow', header: 'Follow', sortValue: (l) => relLabel(l.rel || l.dofollow), cell: (l) => <RelBadge rel={l.rel || l.dofollow} /> },
    { key: 'rank', header: 'Authority', align: 'right', sortValue: (l) => l.domainRank, cell: (l) => l.domainRank || '-' },
    { key: 'spam', header: 'Spam', align: 'right', sortValue: (l) => l.spam, cell: (l) => (l.spam >= 50 ? <StatusBadge tone="serious">{l.spam}</StatusBadge> : l.spam) },
    { key: 'seen', header: 'Seen', hideOnMobile: true, sortValue: (l) => l.lastSeen, cell: (l) => <span className="whitespace-nowrap text-xs text-ink-3">{fmtDate(l.firstSeen)} to {fmtDate(l.lastSeen)}</span> },
  ];
  return <DataTable rows={rows} columns={columns} rowKey={(l, i) => `${l.fromUrl}-${i}`} initialSort={{ key: 'rank', dir: 'desc' }} dense pageSize={10} empty={empty} />;
}

type Gap = NonNullable<BacklinksData['report']>['gap'][number];
function GapTable({ rows }: { rows: Gap[] }) {
  const columns: Column<Gap>[] = [
    {
      key: 'domain',
      header: 'Domain',
      sortValue: (g) => g.domain,
      cell: (g) => (
        <div className="min-w-[12rem] max-w-[22rem]">
          <ExternalLink href={`https://${g.domain}`} className="font-medium">{g.domain}</ExternalLink>
          {g.pageUrl && <p className="truncate text-xs text-ink-3" title={g.pageUrl}>Their page: {urlPath(g.pageUrl)}</p>}
          {g.refused && !g.pitch?.reason && <p className="text-xs text-ink-3">Not pitched: {g.refused}</p>}
          <PitchPart pitch={g.pitch} domain={g.domain} type="gap" pageUrl={g.pageUrl} compact />
        </div>
      ),
    },
    { key: 'rank', header: 'Authority', align: 'right', sortValue: (g) => g.rank, cell: (g) => g.rank || '-' },
    { key: 'spam', header: 'Spam', align: 'right', sortValue: (g) => g.spam, cell: (g) => (g.spam >= 50 ? <StatusBadge tone="serious">{g.spam}</StatusBadge> : g.spam) },
    { key: 'linksTo', header: 'Links to', cell: (g) => <Chips items={g.linksTo} max={3} /> },
    { key: 'source', header: 'Found by', hideOnMobile: true, sortValue: (g) => g.source, cell: (g) => <Kind>{g.source === 'both' ? 'DataForSEO + Common Crawl' : g.source === 'cc' ? 'Common Crawl' : 'DataForSEO'}</Kind> },
  ];
  return <DataTable rows={rows} columns={columns} rowKey={(g) => g.domain} initialSort={{ key: 'rank', dir: 'desc' }} dense pageSize={8} empty="The DataForSEO gap is refreshed quarterly with the full report; the Common Crawl gap with each monthly graph." />;
}

function CompetitorList({ rows, graph }: { rows: NonNullable<BacklinksData['latest']>['competitors']; graph: Record<string, number> }) {
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  if (!rows.length) return <p className="text-[13px] text-ink-3">Add competitors in the monitor settings to compare links.</p>;
  const own = Object.entries(graph)[0];
  return (
    <ol className="space-y-1">
      {rows.map((c) => {
        const rank = num(c.rank ?? c.domain_rank ?? c.domainRank);
        const rd = num(c.referring_domains ?? c.referringDomains);
        const bl = num(c.backlinks);
        return (
          <li key={c.domain} className="flex items-start gap-3 rounded-lg px-2 py-2 text-sm transition-colors duration-150 ease-brand hover:bg-surface-2/60">
            <IconTile size="xs" tone="neutral" className="mt-0.5">
              <Globe />
            </IconTile>
            <span className="min-w-0 flex-1">
            <a href={`https://${c.domain}`} target="_blank" rel="noopener noreferrer" className="block truncate font-medium text-ink hover:text-accent-text transition-colors duration-150 ease-brand">
              {c.domain}
            </a>
            <span className="text-xs text-ink-3">
              {rd != null && <span className="tabular text-ink">{compactNumber(rd)} domains</span>}
              {bl != null && <span className="tabular"> · {compactNumber(bl)} links</span>}
              {rank != null && <span className="tabular"> · rank {rank}</span>}
              {graph[c.domain] != null && <span className="tabular"> · {compactNumber(graph[c.domain]!)} linking domains (Common Crawl{own ? `; you: ${compactNumber(own[1])}` : ''})</span>}
            </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const TYPE_LABEL: Record<string, string> = { lost: 'Lost link', reclaim: 'Broken-link reclaim', mention: 'Unlinked mention', gap: 'Link gap', list: '"Best of" list', comp_new: 'Linked a competitor', ai_source: 'Cited by AI' };
const typeLabel = (t: string) => TYPE_LABEL[t] ?? (t ? titleCase(t) : 'Prospect');
const STATUS_LABEL: Record<ProspectStatus, string> = { new: 'New', contacted: 'Contacted', replied: 'Replied', won: 'Won', rejected: 'Rejected', ignored: 'Set aside' };   // CR17-E: left out, already linking and low-value sites sit here too
// CR17-E (F9): the board's column follows the one link status (a "won" nobody wrote to, or with no link our check found, is not won;
// a website the Link Builder left out is "not a fit"); rows without it keep their stored status
const statusOf = (p: Prospect): ProspectStatus => {
  const ls = p.linkState;
  if (ls) return ls === 'won' || ls === 'claimed' ? 'won' : ls === 'sent' || ls === 'approved' ? 'contacted' : ls === 'replied' ? 'replied' : ls === 'declined' ? (p.status === 'ignored' ? 'ignored' : 'rejected') : ls === 'left_out' || ls === 'already_links' || ls === 'low_value' || ls === 'lost' ? 'ignored' : 'new';
  return (PROSPECT_STATUSES as readonly string[]).includes(p.status) ? (p.status as ProspectStatus) : 'new';
};

/** Prospect cards shown before "Show more" (the rest stay in the page, folded). */
const PROSPECTS_SHOWN = 8;

function Pipeline({ prospects }: { prospects: Prospect[] }) {
  const [type, setType] = useState('all');
  const [open, setOpen] = useState<Prospect | null>(null);
  const byStatus = countBy(prospects, statusOf);
  const types = countBy(prospects, (p) => p.type || 'other');
  const scoped = prospects.filter((p) => type === 'all' || (p.type || 'other') === type);

  if (!prospects.length) return <EmptyState className="py-8" title="No prospects yet" description="The monthly full backlink report fills the pipeline with lost links to win back, broken links to redirect, mentions without a link, lists that name your competitors and link-gap sites." />;

  return (
    <>
      <Tabs defaultValue={PROSPECT_STATUSES.find((s) => byStatus[s]) ?? 'new'}>
        <TabList>
          {PROSPECT_STATUSES.map((s) => (
            <Tab key={s} value={s} count={byStatus[s] ?? 0}>
              {STATUS_LABEL[s]}
            </Tab>
          ))}
        </TabList>
        {Object.keys(types).length > 1 && (
          <FilterChips className="mt-3" label="Prospect type" value={type} onChange={setType} options={[{ value: 'all', label: 'All types', count: prospects.length }, ...Object.entries(types).map(([k, n]) => ({ value: k, label: typeLabel(k), count: n }))]} />
        )}
        {PROSPECT_STATUSES.map((s) => {
          const rows = scoped.filter((p) => statusOf(p) === s).sort((a, b) => b.score - a.score || b.rank - a.rank);
          return (
            <TabPanel key={s} value={s}>
              {rows.length ? (
                <>
                  <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {rows.slice(0, PROSPECTS_SHOWN).map((p) => (
                      <ProspectCard key={`${p.prospectDomain}-${p.type}`} p={p} onOpen={() => setOpen(p)} />
                    ))}
                  </ul>
                  {rows.length > PROSPECTS_SHOWN && (
                    <Collapsible className="mt-3" label={`Show ${rows.length - PROSPECTS_SHOWN} more ${STATUS_LABEL[s].toLowerCase()} prospects`} openLabel="Show fewer" contentClassName="pt-3">
                      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                        {rows.slice(PROSPECTS_SHOWN).map((p) => (
                          <ProspectCard key={`${p.prospectDomain}-${p.type}`} p={p} onOpen={() => setOpen(p)} />
                        ))}
                      </ul>
                    </Collapsible>
                  )}
                </>
              ) : (
                <p className="py-8 text-center text-sm text-ink-3">No {STATUS_LABEL[s].toLowerCase()} prospects{type !== 'all' ? ' of this type' : ''}.</p>
              )}
            </TabPanel>
          );
        })}
      </Tabs>
      {open && <ProspectDialog p={open} onClose={() => setOpen(null)} />}
    </>
  );
}

const TYPE_ICON: Record<string, ReactNode> = { lost: <Unlink />, reclaim: <Wrench />, mention: <AtSign />, gap: <Network />, list: <ListOrdered />, comp_new: <Swords />, ai_source: <Bot /> };

function ProspectCard({ p, onOpen }: { p: Prospect; onOpen: () => void }) {
  const st = statusOf(p);
  return (
    <li className="flex flex-col rounded-xl border border-line bg-surface p-4 shadow-card transition-colors duration-150 ease-brand hover:border-line-strong">
      <div className="flex items-start gap-3">
        <IconTile size="md" tone={st === 'won' ? 'good' : 'blue'}>
          {TYPE_ICON[p.type] ?? <Link2 />}
        </IconTile>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <ExternalLink href={`https://${p.prospectDomain}`} className="text-sm font-semibold text-ink">
              {p.prospectDomain}
            </ExternalLink>
            {st === 'won' && p.linkState === 'claimed' ? <StatusBadge tone="accent">You marked it won: checking</StatusBadge> : st === 'won' ? <StatusBadge tone="good">Won{p.wonAt ? ` ${fmtDate(p.wonAt)}` : ''}</StatusBadge> : st !== 'new' ? <Badge>{STATUS_LABEL[st]}</Badge> : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Kind>{typeLabel(p.type)}</Kind>
            {p.score > 0 && (
              <Badge tone="accent" className="gap-1.5">
                score {p.score}
                <span className="h-1.5 w-10 overflow-hidden rounded-full bg-accent/15" aria-hidden>
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, p.score)}%` }} />
                </span>
              </Badge>
            )}
            {p.rank > 0 && <span className="text-xs text-ink-3">authority {p.rank}</span>}
            {p.spamScore >= 50 && <StatusBadge tone="serious">spam {p.spamScore}</StatusBadge>}
          </div>
        </div>
      </div>
      {p.detail && <p className="mt-2.5 text-[13px] leading-relaxed text-ink-2">{fixPlurals(p.detail)}</p>}
      {p.contactEmail && <p className="mt-2 text-xs text-ink-3">Contact: {p.contactEmail}</p>}
      {st === 'contacted' && p.followupBody && <p className="mt-2 text-xs font-medium text-warning-text">Follow-up {p.followupStep} is drafted</p>}
      {/* CR17-H (F1): an older note named a lever code ("AI ranking placement (L08)"): the client-copy guard rewrites it */}
      {p.note && clientText(p.note) && <p className="mt-2 rounded-md bg-surface-2 px-2 py-1 text-xs text-ink-2">Note: {clientText(p.note)}</p>}
      <div className="mt-auto flex items-center justify-between gap-2 pt-3">
        <span className="text-xs text-ink-3">since {fmtDate(p.firstSeen)}</span>
        <Button size="sm" variant={p.outreachBody ? 'secondary' : 'ghost'} icon={<Mail className="size-3.5" />} onClick={onOpen}>
          {st === 'contacted' && p.followupBody ? 'Follow-up' : p.outreachBody ? 'Outreach e-mail' : 'Details'}
        </Button>
      </div>
    </li>
  );
}

function ProspectDialog({ p, onClose }: { p: Prospect; onClose: () => void }) {
  const { org, site, can } = useSitePage();
  const admin = useSiteAdmin(org.id, site.id);
  const [status, setStatus] = useState<ProspectStatus>(statusOf(p));
  const [note, setNote] = useState(p.note ?? '');
  const [contact, setContact] = useState(p.contactEmail ?? '');
  const isAdmin = can('admin');
  const dirty = status !== statusOf(p) || note.trim() !== (p.note ?? '').trim() || contact.trim() !== (p.contactEmail ?? '').trim();
  const save = (next?: ProspectStatus) => {
    const s = next ?? status;
    admin.mutate(
      { action: 'prospect', prospectDomain: p.prospectDomain, type: p.type, status: s, note: note.trim(), ...(contact.trim() && contact.trim() !== p.contactEmail ? { contactEmail: contact.trim() } : {}) },
      {
        onSuccess: (r) => {
          if (r.ok) {
            toast.success(`${p.prospectDomain}: ${STATUS_LABEL[s].toLowerCase()}`);
            onClose();
          } else toast.error(r.error ?? 'The prospect was not updated');
        },
        onError: (e) => toastError(e),
      },
    );
  };
  const follow = statusOf(p) === 'contacted' && !!p.followupBody;
  const subject = follow ? p.followupSubject : p.outreachSubject;
  const bodyText = follow ? p.followupBody : p.outreachBody;
  const mailto = bodyText ? `mailto:${encodeURIComponent(contact.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}` : null;
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      wide
      title={p.prospectDomain}
      description={`${typeLabel(p.type)}${p.rank ? ` · authority ${p.rank}` : ''}${p.spamScore ? ` · spam ${p.spamScore}` : ''}`}
      footer={
        isAdmin ? (
          <>
            {statusOf(p) === 'new' && (
              <Button variant="secondary" onClick={() => save('contacted')} loading={admin.isPending && !dirty}>
                Mark as contacted
              </Button>
            )}
            <Button onClick={() => save()} disabled={!dirty} loading={admin.isPending && dirty}>
              Save
            </Button>
          </>
        ) : undefined
      }
    >
      <KeyValue
        className="mb-4"
        items={[
          ...(p.detail ? [{ label: 'Why', value: fixPlurals(p.detail) }] : []),
          ...(p.sourceUrl ? [{ label: 'Their page', value: <ExternalLink href={p.sourceUrl}>{p.sourceUrl}</ExternalLink> }] : []),
          ...(p.targetUrl ? [{ label: 'Your page', value: <ExternalLink href={p.targetUrl}>{urlPath(p.targetUrl)}</ExternalLink> }] : []),
          ...(p.contactEmail ? [{ label: 'Contact', value: <span>{p.contactEmail}{p.contactUrl && <ExternalLink href={p.contactUrl} className="ml-2 text-xs">found here</ExternalLink>}</span> }] : []),
          ...(p.contactedAt ? [{ label: 'Contacted', value: fmtDate(p.contactedAt) }] : []),
          { label: 'First seen', value: fmtDate(p.firstSeen) },
        ]}
      />
      {bodyText ? (
        <div className="space-y-3">
          {follow && <Callout tone="info">No reply yet: follow-up {p.followupStep} of 2 is drafted (same thread). The first e-mail was "{p.outreachSubject}".</Callout>}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[13px] font-medium text-ink">Subject</span>
              <CopyButton text={subject} />
            </div>
            <p className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-ink">{subject}</p>
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[13px] font-medium text-ink">E-mail</span>
              <span className="flex gap-1.5">
                {mailto && (
                  <a href={mailto} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-2 text-xs font-medium text-ink-2 hover:bg-surface-2">
                    <Mail className="size-3.5" aria-hidden />
                    Open in mail
                  </a>
                )}
                <CopyButton text={bodyText} />
              </span>
            </div>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-surface-2 px-3 py-2 font-sans text-sm leading-relaxed text-ink-2">{bodyText}</pre>
          </div>
          <p className="text-xs text-ink-3">Drafted by the engine. Read it, check the contact and send it from your own mailbox. Mark it contacted: follow-ups are drafted after 7 and 14 days without a link.</p>
        </div>
      ) : (
        <p className="rounded-lg bg-surface-2 px-3 py-2 text-[13px] text-ink-2">No outreach e-mail for this prospect; reclaims are fixed on your own site with a 301 redirect.</p>
      )}
      {isAdmin && (
        <div className={cn('mt-5 grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-[200px_1fr]')}>
          <Field label="Status">
            {(f) => (
              <Select {...f} value={status} onChange={(e) => setStatus(e.target.value as ProspectStatus)}>
                {PROSPECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Note" optional hint="Who you contacted, replies, follow-up dates">
            {(f) => <Textarea {...f} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />}
          </Field>
          <Field label="Contact e-mail" optional hint="Found on their site by the engine, or yours to add" className="sm:col-span-2">
            {(f) => <Input {...f} type="email" maxLength={200} value={contact} onChange={(e) => setContact(e.target.value)} />}
          </Field>
        </div>
      )}
    </Dialog>
  );
}
