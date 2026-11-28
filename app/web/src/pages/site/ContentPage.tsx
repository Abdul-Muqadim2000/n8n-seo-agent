import { useEngineCal } from '@/lib/engine-cal';
import { useCycleDay } from '@/lib/cycle-day';
import { PRICES } from '@/lib/prices';
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { BadgeCheck, Briefcase, CalendarClock, CheckCircle2, Clock, ExternalLink as ExternalIcon, FileText, Flame, Inbox, LayoutGrid, PenSquare, Rows3, Send, Target, TrendingDown, TrendingUp, Trophy, Undo2, UserRound, Wrench, XCircle } from 'lucide-react';
import { cmsKindLabel, DRAFT_BY_HAND, generatedRowView, realJobTitle, titleCase, type CaseStudy, type CmsItemView, type ContentData, type ContentItem, type ContentLiveCheck, type Report } from '@seo/shared';
import { GuideButton } from '@/components/guide';
import { TwoPagesNote } from '@/components/site/TwoPages';
import { RungTip, UpdateNote } from '@/components/site/PageUpdate';
import { toastError } from '@/lib/api';
import { paths } from '@/lib/paths';
import { useCmsSiteState, useSiteAdmin, useSiteData } from '@/lib/queries';
import { cn, fmtAgo, fmtDate } from '@/lib/utils';
import { Badge, StatusBadge, verdictTone } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Callout, EmptyState, Skeleton } from '@/components/ui/feedback';
import { PageHeader } from '@/components/ui/misc';
import { Dialog, DialogClose } from '@/components/ui/overlay';
import { Segmented } from '@/components/ui/tabs';
import { DataTable, type Column } from '@/components/ui/table';
import { CountUp, DistributionBar, HeroLink, HeroNextStep, HeroStat, IconTile, ScoreRing, SEQ, Stagger, SummaryHero, type IconTileTone } from '@/components/insight';
import { DataGate, FilterChips, SrOnly, Kind, Panel, RunAnalysisMenu, SectionHeading, ToolButton, useSitePage } from './_components/kit';
import { HeroMeter } from './_components/pipeline/home';
import { contentGroups, isLiveItem, liveCheckText, liveGradeDetail, liveGradeLines, liveLine, needsFixItem, publishNoteSettled, publishPrefill, waitingStepTitle } from './_components/content-status';
import { countBy, daysSince, plural, urlPath } from './_components/format';
import { FileLinks } from './_components/reports';
import { PublishCheckPanel } from './_components/publish-check';
import { ReviewLine } from './_components/review-status';
import { ContentCardActions } from './_components/content-card-actions';
import { simplifyOn } from '@/lib/flags';
import { StageBadge } from '@/components/reports/review/ReviewPanels';
import { verdictLabel } from '@/components/reports/kit';

export default function ContentPage() {
  useEngineCal();   // R99 / R100: re-render with the engine's own prices once they arrive
  const { org, site } = useSitePage();
  const q = useSiteData(org.id, site.id, 'content');
  return (
    <div>
      <PageHeader
        icon={<PenSquare />}
        title="Content"
        description="Pages the engine has written for this website, what is live, the weekly pages for your keyword and the proof that makes pages trustworthy."
        actions={
          <>
            <ToolButton mode="published" icon={<CheckCircle2 className="size-4" />}>
              I published a page
            </ToolButton>
            <ToolButton mode="keyword" variant="primary" icon={<PenSquare className="size-4" />}>
              Write a page
            </ToolButton>
            <RunAnalysisMenu label="More" variant="secondary" />
          </>
        }
      />
      <DataGate
        q={q}
        skeleton={
          <div className="space-y-6" aria-busy="true" aria-label="Loading">
            <Skeleton className="h-[300px] rounded-xl" />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Skeleton className="h-[320px] rounded-xl" />
              <Skeleton className="h-[320px] rounded-xl" />
            </div>
            <Skeleton className="h-[260px] rounded-xl" />
          </div>
        }
      >
        {(d) => <Content d={d} />}
      </DataGate>
    </div>
  );
}

const SOURCE_LABEL: Record<string, string> = {
  ladder: 'Keyword ladder',
  decay: 'Losing traffic',
  striking: 'Striking distance',
  trend: 'Rising trend',
  case_study: 'Case study',
  cadence: 'Weekly cadence',
  manual: 'On demand',
  published: 'Reported live',
};
const sourceLabel = (s: string) => SOURCE_LABEL[s] ?? (s ? titleCase(s) : 'On demand');
const SOURCE_ICON: Record<string, ReactNode> = {
  ladder: <TrendingUp />,
  decay: <TrendingDown />,
  striking: <Target />,
  trend: <Flame />,
  case_study: <Trophy />,
  cadence: <CalendarClock />,
  manual: <PenSquare />,
  published: <CheckCircle2 />,
};
const isLive = (i: ContentItem) => isLiveItem(i);

/** keyword -> newest generated page report (to offer its files next to the pipeline item) */
function reportsByKeyword(reports: readonly Report[]) {
  const m = new Map<string, Report>();
  for (const r of reports) {
    const k = typeof r.summary.keyword === 'string' ? r.summary.keyword.toLowerCase() : '';
    if (k && (!m.has(k) || m.get(k)!.receivedAt < r.receivedAt)) m.set(k, r);
  }
  return m;
}

function Content({ d }: { d: ContentData }) {
  const { org, site, page, can, tool } = useSitePage();
  const day = useCycleDay();
  const [view, setView] = useState<'board' | 'table'>('board');
  const [source, setSource] = useState('all');
  const [unpublish, setUnpublish] = useState<ContentItem | null>(null);
  const reports = useMemo(() => reportsByKeyword(d.generated), [d.generated]);
  // G2: what each written page is in the website's CMS (a draft, or live), when one is connected
  const cmsQ = useCmsSiteState(org.id, site.id, !!site.verifiedAt);
  const cms = useMemo(() => cmsByKeyword(cmsQ.data?.items ?? []), [cmsQ.data]);
  // B1 / B2: a draft the quality check refused is not "waiting to publish" (Needs you and the Overview call it "needs a fix")
  const { live, waiting, fixing } = contentGroups(d.items);
  const stale = waiting.filter((i) => (daysSince(i.startedAt) ?? 0) > 7);
  const sources = countBy(d.items, (i) => i.source || 'manual');
  const shown = d.items.filter((i) => source === 'all' || (i.source || 'manual') === source);
  const cadenceOn = !!d.cadence && d.cadence.pagesPerWeek > 0 && d.cadence.status !== 'paused';

  const fresh = waiting.length - stale.length;
  // the page waiting longest: the hero's next step (a ready page first; a draft to fix when nothing is ready)
  const oldest = [...waiting].sort((a, b) => a.startedAt.localeCompare(b.startedAt))[0];
  const oldestDays = oldest ? daysSince(oldest.startedAt) : null;
  const toFix = [...fixing].sort((a, b) => a.startedAt.localeCompare(b.startedAt))[0];
  const fixReport = toFix ? reports.get(toFix.keyword.toLowerCase()) : undefined;
  const fixLine = fixing.length ? `${plural(fixing.length, 'draft needs', 'drafts need')} your edits: the quality check did not pass, so finish ${fixing.length === 1 ? 'it' : 'them'} by hand (each bracket ${fixing.length === 1 ? 'its' : 'their'} report lists) before publishing.` : '';

  return (
    <Stagger className="space-y-6">
      <SummaryHero
        tone="blue"
        eyebrow={<span className="font-mono tracking-[0.02em] uppercase">Written pages</span>}
        title={liveLine(live.length, d.items.length)}
        description={
          waiting.length || fixing.length
            ? [
                waiting.length ? `${plural(waiting.length, 'page is', 'pages are')} written and ready to publish${stale.length ? `, ${stale.length} for more than a week` : ''}. Nothing ranks before it is published.` : '',
                fixLine,
              ].filter(Boolean).join(' ')
            : d.items.length
              ? 'Every written page is live and tracked.'
              : 'Pages appear here when you write one for a keyword, when a keyword ladder starts its pages, or when the weekly run writes the next page for your keyword.'
        }
        aside={
          !oldest && toFix && can('member') ? (
            <HeroNextStep
              icon={<Wrench />}
              eyebrow="Next step · needs your edits"
              title={`Finish the draft for "${toFix.keyword}" by hand, then publish it`}
              actions={
                <>
                  {fixReport && (
                    <ButtonLink to={paths.report(org.id, fixReport.id)} size="sm" variant="secondary">
                      See what to edit
                    </ButtonLink>
                  )}
                  <ButtonLink to={tool('published', publishPrefill(toFix))} size="sm" variant="secondary">
                    I published it
                  </ButtonLink>
                  <GuideButton id="page-not-ready" vars={{ domain: site.domain }} label="How to finish it" className="border-line-on-ink/40 bg-on-ink/10 text-on-ink" />
                </>
              }
            />
          ) : oldest && can('member') ? (
            <HeroNextStep
              icon={<Inbox />}
              eyebrow={`Next step · ${oldestDays != null ? `${oldestDays} ${oldestDays === 1 ? 'day' : 'days'} waiting` : 'waiting'}`}
              title={waitingStepTitle(oldest)}
              actions={
                <>
                  <ButtonLink to={tool('published', publishPrefill(oldest))} size="sm" variant="secondary">
                    Report published URL
                  </ButtonLink>
                  <GuideButton id="publish-page" vars={{ domain: site.domain }} label="How to publish it" className="border-line-on-ink/40 bg-on-ink/10 text-on-ink" />
                </>
              }
            />
          ) : undefined
        }
        stats={
          <>
            <HeroStat label="Pages written" value={<CountUp value={d.items.length} />} hint={`${plural(d.generated.length, 'page report')} delivered`} />
            <HeroStat label="Live" value={<CountUp value={live.length} />} hint={d.items.length ? `${Math.round((live.length / d.items.length) * 100)}% of written pages are published` : 'Report a page once it is published'} />
            <HeroStat
              label="Waiting to publish"
              value={<CountUp value={waiting.length} />}
              hint={[stale.length ? `${stale.length} for more than a week` : waiting.length ? 'Nothing ranks before it is live' : '', fixing.length ? `${fixing.length} more ${fixing.length === 1 ? 'needs' : 'need'} your edits first` : ''].filter(Boolean).join(' · ') || 'Nothing ranks before it is live'}
            />
            <HeroStat
              label="Business profile (E-E-A-T)"
              value={<CountUp value={d.readiness.score} format={(v) => `${Math.round(v)}%`} />}
              hint={
                <>
                  <HeroMeter value={d.readiness.score} label="Profile readiness" />
                  <span className="mt-1.5 block">{d.readiness.missing.length ? `${plural(d.readiness.missing.length, 'item')} missing` : 'Complete: bylines and schema are filled in'}</span>
                </>
              }
            />
          </>
        }
      />

      {stale.length > 0 && (
        <Callout tone="warning" title={`${plural(stale.length, 'page has', 'pages have')} been waiting more than a week`}>
          {stale
            .slice(0, 4)
            .map((i) => `"${i.keyword}"`)
            .join(', ')}
          {stale.length > 4 ? ` and ${stale.length - 4} more` : ''}. Publish {stale.length === 1 ? 'it' : 'them'}, then use "Report published URL" so the engine checks the page and starts tracking it.
          <div className="mt-2">
            <GuideButton id="publish-page" vars={{ domain: site.domain }} label="Show me how to publish one" />
          </div>
        </Callout>
      )}

      <section>
        <SectionHeading
          icon={<LayoutGrid />}
          title="Content pipeline"
          description="Every page started by a ladder, the weekly cadence or on demand"
          actions={
            <Segmented
              size="sm"
              value={view}
              onChange={setView}
              options={[
                { value: 'board', label: <span className="inline-flex items-center gap-1"><LayoutGrid className="size-3.5" aria-hidden />Board</span> },
                { value: 'table', label: <span className="inline-flex items-center gap-1"><Rows3 className="size-3.5" aria-hidden />Table</span> },
              ]}
            />
          }
        />
        {d.items.length > 0 && (
          <DistributionBar
            className="mb-4 rounded-xl border border-line bg-surface p-4 shadow-card"
            label="Written pages by status"
            segments={[
              { label: 'Live', value: live.length, color: SEQ[5] },
              { label: 'Waiting up to a week', value: fresh, color: SEQ[2] },
              { label: 'Waiting more than a week', value: stale.length, color: 'var(--warning)' },
              ...(fixing.length ? [{ label: 'Needs your edits', value: fixing.length, color: 'var(--critical)' }] : []),
            ]}
          />
        )}
        {d.items.length > 0 && Object.keys(sources).length > 1 && (
          <FilterChips
            className="mb-3"
            label="Source"
            value={source}
            onChange={setSource}
            options={[{ value: 'all', label: 'All sources', count: d.items.length }, ...Object.entries(sources).map(([k, n]) => ({ value: k, label: sourceLabel(k), count: n, icon: <span className="text-ink-3 [&_svg]:size-3.5">{SOURCE_ICON[k] ?? <PenSquare />}</span> }))]}
          />
        )}
        {!d.items.length ? (
          <Card>
            <EmptyState
              icon={<PenSquare className="size-5" />}
              title="No pages written yet"
              description={`Pages appear here when you write one for a keyword, when a keyword ladder starts its pages, or when the weekly run writes the next page for your keyword ${day.every}.`}
              action={
                <>
                  <ToolButton mode="keyword" variant="primary">
                    Write a page
                  </ToolButton>
                  {can('admin') && (
                    <ButtonLink to={page('settings/tracking')} variant="secondary">
                      Turn on weekly pages
                    </ButtonLink>
                  )}
                </>
              }
            />
          </Card>
        ) : view === 'board' ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <BoardColumn title="Written, not live yet" icon={<Clock />} tone="warning" count={shown.filter((i) => !isLive(i)).length}>
              {shown
                .filter((i) => !isLive(i))
                .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
                .map((i) => (
                  <PipelineCard key={`${i.keyword}-${i.requestId}`} item={i} report={reports.get(i.keyword.toLowerCase())} cms={cms.get(i.keyword.toLowerCase())} onUnpublish={setUnpublish} />
                ))}
            </BoardColumn>
            <BoardColumn title="Published" icon={<CheckCircle2 />} tone="good" count={shown.filter(isLive).length}>
              {shown
                .filter(isLive)
                .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''))
                .map((i) => (
                  <PipelineCard key={`${i.keyword}-${i.requestId}`} item={i} report={reports.get(i.keyword.toLowerCase())} cms={cms.get(i.keyword.toLowerCase())} onUnpublish={setUnpublish} />
                ))}
            </BoardColumn>
          </div>
        ) : (
          <Card className="p-4">
            <PipelineTable rows={shown} reports={reports} cms={cms} onUnpublish={setUnpublish} />
          </Card>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <CadenceCard cadence={d.cadence} on={cadenceOn} />
        <ProfileCard d={d} />
      </div>

      <CaseStudies items={d.caseStudies} />

      {can('member') && (
        <section>
          <PublishCheckPanel orgId={org.id} siteId={site.id} />
        </section>
      )}

      <section>
        <Panel icon={<FileText />} title="Generated pages" description="Keyword reports and finished pages with their downloads (Word, PDF, HTML, Markdown and meta.json)">
          <GeneratedTable reports={d.generated} orgId={org.id} />
        </Panel>
      </section>

      {unpublish && <UnpublishDialog item={unpublish} onClose={() => setUnpublish(null)} />}
    </Stagger>
  );
}

/** G2: keyword -> its newest CMS item */
function cmsByKeyword(items: readonly CmsItemView[]) {
  const m = new Map<string, CmsItemView>();
  for (const i of items) {
    const k = i.keyword.toLowerCase();
    if (k && (!m.has(k) || m.get(k)!.updatedAt < i.updatedAt)) m.set(k, i);
  }
  return m;
}

/** "Draft in WordPress" / "Live in Webflow", linking to the item when the CMS gave an address. */
function CmsBadge({ item }: { item: CmsItemView }) {
  const label = `${item.remoteStatus === 'published' ? 'Live' : 'Draft'} in ${cmsKindLabel(item.kind)}`;
  const badge = <Badge tone={item.remoteStatus === 'published' ? 'good' : 'neutral'} icon={<Send className="size-3" aria-hidden />}>{label}</Badge>;
  return item.remoteUrl ? (
    <a href={item.remoteUrl} target="_blank" rel="noopener noreferrer" aria-label={`${label} (opens the CMS)`} className="rounded-md transition-opacity duration-150 ease-brand hover:opacity-80">
      {badge}
    </a>
  ) : (
    badge
  );
}

function BoardColumn({ title, icon, tone, count, children }: { title: string; icon: ReactNode; tone: IconTileTone; count: number; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2/70 p-3">
      <div className="mb-3 flex items-center gap-2.5 px-1">
        <IconTile size="sm" tone={count ? tone : 'neutral'}>
          {icon}
        </IconTile>
        <h3 className="min-w-0 flex-1 font-display text-sm font-semibold tracking-[-0.01em] text-ink">{title}</h3>
        <span className="rounded-full bg-surface px-2 text-xs font-semibold tabular text-ink-2 shadow-card">{count}</span>
      </div>
      <div className="space-y-2">{count ? children : <p className="px-1 py-6 text-center text-[13px] text-ink-3">Nothing here.</p>}</div>
    </div>
  );
}

function SourceLine({ item }: { item: ContentItem }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-ink-3">
      <span className="text-accent-text [&_svg]:size-3.5" aria-hidden>
        {SOURCE_ICON[item.source || 'manual'] ?? <PenSquare />}
      </span>
      {sourceLabel(item.source)}
      {item.source === 'ladder' && item.rung ? (
        <>
          {` · ${item.rung >= 4 ? 'main page' : `rung ${item.rung}`}`}
          {item.rung < 4 && <RungTip className="-my-1" />}
        </>
      ) : (
        ''
      )}
      {item.week ? ` · week ${item.week}` : ''}
    </span>
  );
}

function LiveCheckLine({ check, orgId, deliveredImages }: { check: ContentLiveCheck; orgId: string; deliveredImages?: number }) {
  return (
    <p className="text-ink-2 [overflow-wrap:anywhere]">
      {liveCheckText(check, { deliveredImages })}.{' '}
      <Link to={paths.report(orgId, check.reportId)} className="font-medium text-accent-text hover:underline transition-colors duration-150 ease-brand">
        See the check
      </Link>
    </p>
  );
}

/** Client reports 2026-11-11: the grade of the live page (the engine's reading of the published page), the page's main grade once it is live. */
function LiveGradeLine({ review, orgId }: { review: NonNullable<ContentItem['review']>; orgId: string }) {
  const l = liveGradeLines(review);
  if (!l) return null;
  const tone = l.tone === 'good' ? 'text-good-text' : l.tone === 'warning' ? 'text-warning-text' : l.tone === 'critical' ? 'text-critical-text' : 'text-ink-2';
  return (
    <div className="space-y-0.5 [overflow-wrap:anywhere]">
      {l.grade && <p className={`text-[13px] font-semibold ${tone}`}>{l.grade}</p>}
      {l.blockers.length > 0 && (
        <p className="text-ink-2">
          Still to fix on the live page: {l.blockers.join('; ')}.
          {l.checkReportId && (
            <>
              {' '}
              <Link to={paths.report(orgId, l.checkReportId)} className="font-medium text-accent-text hover:underline transition-colors duration-150 ease-brand">
                See the check
              </Link>
            </>
          )}
        </p>
      )}
      {l.note && <p className="text-ink-3">{l.note}.</p>}
      <LiveGradeWhy review={review} />
    </div>
  );
}

/**
 * Client reports 2026-11-16 (devaicon.com: "the version we delivered 95+/100, the live page 84, why?"): whose text is live, where the live
 * page lost points against the version we delivered and what to change on the website, the longest sentences behind a toggle, and what our
 * check did not count against the page. Nothing for a grade stored before the engine said it.
 */
function LiveGradeWhy({ review }: { review: NonNullable<ContentItem['review']> }) {
  const d = liveGradeDetail(review);
  if (!d) return null;
  return (
    <div className="space-y-1 pt-0.5 text-ink-2" data-testid="live-grade-why">
      {d.ownVersion && <p>{d.ownVersion}</p>}
      {d.parts.length > 0 && (
        <>
          <p className="font-medium text-ink">Where the live page lost points (change these on your website, then press Re-check):</p>
          <ul className="list-disc space-y-0.5 pl-4">
            {d.parts.map((p) => (
              <li key={p.key}>
                <span className="font-medium text-ink">{p.title}</span>
                {p.why.length > 0 && <>: {p.why.join('; ')}</>}.{p.fix && <> To fix: {p.fix.charAt(0).toLowerCase() + p.fix.slice(1)}.</>}
              </li>
            ))}
          </ul>
        </>
      )}
      {d.longest.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer font-medium text-accent-text hover:underline transition-colors duration-150 ease-brand">
            Show the {d.longest.length === 1 ? 'longest sentence' : `${d.longest.length} longest sentences`}
          </summary>
          <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-ink-2">
            {d.longest.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ol>
        </details>
      )}
      {d.notCounted.length > 0 && <p className="text-ink-3">Not counted against your page: {d.notCounted.join('. ')}.</p>}
    </div>
  );
}

/** the publish note of a new version marked published at another address (engine _publish_verify.js reasonShort) */
const OTHER_ADDRESS_NOTE = /sent at another address than the page it updates/i;

function PipelineCard({ item, report, cms, onUnpublish }: { item: ContentItem; report?: Report; cms?: CmsItemView; onUnpublish: (i: ContentItem) => void }) {
  const { org, can, tool } = useSitePage();
  const liveNow = isLive(item);
  const fix = needsFixItem(item);
  const days = daysSince(item.startedAt);
  const reasons = (item.qaReasons ?? '').split(/;\s+/).map((r) => r.trim()).filter(Boolean);
  return (
    <Card className="p-3.5 transition-[border-color,box-shadow,translate] duration-200 ease-brand hover:-translate-y-0.5 hover:border-line-strong hover:shadow-raised">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">{item.keyword}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <SourceLine item={item} />
            {item.pageType && <Kind>{item.pageType}</Kind>}
          </div>
        </div>
        <span className="flex flex-wrap items-center gap-1.5">
          {cms && <CmsBadge item={cms} />}
          {liveNow ? <StatusBadge tone="good">Live</StatusBadge> : fix ? <StatusBadge tone="critical">Needs your edits</StatusBadge> : <Badge tone={days != null && days > 7 ? 'warning' : 'accent'} icon={<CalendarClock className="size-3" aria-hidden />}>{days != null ? `${days} ${days === 1 ? 'day' : 'days'} waiting` : 'Waiting'}</Badge>}
        </span>
      </div>
      <div className="mt-2 space-y-1 text-xs text-ink-3">
        <p>Started {fmtDate(item.startedAt)}{liveNow && item.publishedAt ? ` · published ${fmtDate(item.publishedAt)}` : ''}</p>
        {/* CR26 (client report 2026-11-26, PLAN O3): a page that improves a live page is a new version of it, written or live, and says which
            page and where it stands (CR23's "Meant to improve" line, which image1 of the report lacked because the screenshot predates the
            web deploy of 2026-11-24, said only the fact) */}
        <UpdateNote item={item} live={liveNow} />
        {liveNow && <TwoPagesNote url={item.publishedUrl} compact />}
        {liveNow && item.review && <LiveGradeLine review={item.review} orgId={org.id} />}
        {item.review && <ReviewLine review={item.review} orgId={org.id} live={liveNow} />}
        {liveNow && item.liveCheck && <LiveCheckLine check={item.liveCheck} orgId={org.id} deliveredImages={item.review?.liveGrade?.delivered?.images} />}
        {fix && !item.review && (
          <p className="text-ink-2 [overflow-wrap:anywhere]">
            Did not pass the quality check, so it is not ready to publish{reasons.length ? `: ${reasons.slice(0, 2).join('; ')}` : ''}. {DRAFT_BY_HAND}.
          </p>
        )}
        {liveNow && item.moved && (
          <p className="text-ink-2 [overflow-wrap:anywhere]">
            Moved: {urlPath(item.moved.from)} now redirects here (checked {fmtDate(item.moved.at)}).
          </p>
        )}
        {liveNow && !item.moved && item.ownPageFromHome && !(item.improvesUrl || item.existingPageUrl) && <p className="text-ink-2">Published as a page of its own; your home page stays as it is.</p>}
        {/* CR26: "sent at another address than the page it updates" is said by the new-version lines above, with the step */}
        {liveNow && item.publishNote && !publishNoteSettled(item) && !(OTHER_ADDRESS_NOTE.test(item.publishNote) && (item.improvesUrl || item.existingPageUrl)) && (
          <p className="text-warning-text [overflow-wrap:anywhere]">Not verified: {item.publishNote.replace(/^Marked published by you after a warning: /, 'marked published on your word, ')}.</p>
        )}
        {item.publishedUrl && (
          <a href={item.publishedUrl} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 truncate text-accent-text hover:underline transition-colors duration-150 ease-brand">
            {urlPath(item.publishedUrl)}
            <ExternalIcon className="size-3 shrink-0" aria-hidden />
          </a>
        )}
      </div>
      {/* UX-2 (2026-11-28): one primary button chosen by the page's state; files in one Download menu; the rest in "More actions" */}
      {simplifyOn() ? (
        <ContentCardActions item={item} report={report} live={liveNow} fix={fix} onUnpublish={onUnpublish} />
      ) : (
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {report ? (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <Link to={paths.report(org.id, report.id)} className="text-xs font-medium text-accent-text hover:underline transition-colors duration-150 ease-brand">
              Report
            </Link>
            <FileLinks orgId={org.id} files={report.files} />
          </span>
        ) : (
          <span />
        )}
        <span className="flex flex-wrap gap-1.5">
          {!liveNow && !fix && can('member') && (
            <ButtonLink to={tool('published', publishPrefill(item))} size="sm">
              Report published URL
            </ButtonLink>
          )}
          {fix && report && (
            <ButtonLink to={paths.report(org.id, report.id)} size="sm">
              See what to edit
            </ButtonLink>
          )}
          {fix && can('member') && (
            <ButtonLink to={tool('published', publishPrefill(item))} size="sm" variant="secondary">
              I published it
            </ButtonLink>
          )}
          {liveNow && can('member') && (
            <ButtonLink to={tool('published', publishPrefill(item))} size="sm" variant="ghost">
              Re-check page
            </ButtonLink>
          )}
          {liveNow && can('admin') && (
            <Button size="sm" variant="ghost" icon={<Undo2 className="size-3.5" />} onClick={() => onUnpublish(item)}>
              Unpublish
            </Button>
          )}
        </span>
      </div>
      )}
    </Card>
  );
}

function PipelineTable({ rows, reports, cms, onUnpublish }: { rows: ContentItem[]; reports: Map<string, Report>; cms: Map<string, CmsItemView>; onUnpublish: (i: ContentItem) => void }) {
  const { org, can, tool } = useSitePage();
  const columns: Column<ContentItem>[] = [
    { key: 'keyword', header: 'Keyword', sortValue: (r) => r.keyword, cell: (r) => <span className="font-medium text-ink">{r.keyword}</span> },
    { key: 'source', header: 'Source', sortValue: (r) => r.source, cell: (r) => <SourceLine item={r} /> },
    { key: 'pageType', header: 'Page type', hideOnMobile: true, sortValue: (r) => r.pageType, cell: (r) => (r.pageType ? <Kind>{r.pageType}</Kind> : '-') },
    { key: 'status', header: 'Status', sortValue: (r) => (isLive(r) ? 2 : needsFixItem(r) ? 0 : 1), cell: (r) => (r.review && !isLive(r) ? <StageBadge stage={r.review.stage} /> : isLive(r) ? <StatusBadge tone="good">Live</StatusBadge> : needsFixItem(r) ? <StatusBadge tone="critical">Needs your edits</StatusBadge> : <Badge tone="accent" icon={<CalendarClock className="size-3" aria-hidden />}>Waiting</Badge>) },
    { key: 'cms', header: 'CMS', hideOnMobile: true, sortValue: (r) => cms.get(r.keyword.toLowerCase())?.remoteStatus ?? '', cell: (r) => { const c = cms.get(r.keyword.toLowerCase()); return c ? <CmsBadge item={c} /> : <span className="text-ink-3">-</span>; } },
    { key: 'startedAt', header: 'Started', sortValue: (r) => r.startedAt, cell: (r) => <span className="text-[13px] text-ink-2">{fmtDate(r.startedAt)}</span> },
    { key: 'publishedAt', header: 'Published', hideOnMobile: true, sortValue: (r) => r.publishedAt || '', cell: (r) => <span className="text-[13px] text-ink-2">{r.publishedAt ? fmtDate(r.publishedAt) : '-'}</span> },
    {
      key: 'url',
      header: 'URL',
      hideOnMobile: true,
      sortValue: (r) => r.publishedUrl,
      cell: (r) =>
        r.publishedUrl ? (
          <a href={r.publishedUrl} target="_blank" rel="noopener noreferrer" className="block max-w-[14rem] truncate text-[13px] text-accent-text hover:underline transition-colors duration-150 ease-brand">
            {urlPath(r.publishedUrl)}
          </a>
        ) : (
          '-'
        ),
    },
    {
      key: 'files',
      header: 'Files',
      hideOnMobile: true,
      cell: (r) => {
        const rep = reports.get(r.keyword.toLowerCase());
        return rep ? <FileLinks orgId={org.id} files={rep.files} context={`the page for ${r.keyword}`} /> : <span className="text-ink-3">-</span>;
      },
    },
    {
      key: 'act',
      header: <SrOnly>Actions</SrOnly>,
      align: 'right',
      cell: (r) =>
        isLive(r) ? (
          can('admin') ? (
            <Button size="sm" variant="ghost" onClick={() => onUnpublish(r)}>
              Unpublish
            </Button>
          ) : null
        ) : can('member') ? (
          needsFixItem(r) ? (
            <span className="flex flex-wrap gap-1.5">
              {reports.get(r.keyword.toLowerCase()) && (
                <ButtonLink to={paths.report(org.id, reports.get(r.keyword.toLowerCase())!.id)} size="sm" variant="secondary">
                  See what to edit
                </ButtonLink>
              )}
              <ButtonLink to={tool('published', publishPrefill(r))} size="sm" variant="ghost">
                I published it
              </ButtonLink>
            </span>
          ) : (
            <ButtonLink to={tool('published', publishPrefill(r))} size="sm" variant="secondary">
              Report URL
            </ButtonLink>
          )
        ) : null,
    },
  ];
  return <DataTable rows={rows} columns={columns} rowKey={(r) => `${r.keyword}-${r.requestId}`} initialSort={{ key: 'startedAt', dir: 'desc' }} searchable searchPlaceholder="Search keywords" dense />;
}

function UnpublishDialog({ item, onClose }: { item: ContentItem; onClose: () => void }) {
  const { org, site } = useSitePage();
  const admin = useSiteAdmin(org.id, site.id);
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Mark "${item.keyword}" as not published?`}
      description="Use this when the page was taken down or reported by mistake. It moves back to &quot;waiting to publish&quot;, the ladder rung goes back to written, and weekly checks stop treating it as live. The page itself is not touched."
      footer={
        <>
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button
            variant="danger"
            loading={admin.isPending}
            onClick={() =>
              admin.mutate(
                { action: 'unpublish', keyword: item.keyword },
                {
                  onSuccess: (r) => {
                    if (r.ok) {
                      toast.success(`"${item.keyword}" marked as not published`);
                      onClose();
                    } else toast.error(r.error ?? 'The website admin workflow did not apply the change');
                  },
                  onError: (e) => toastError(e),
                },
              )
            }
          >
            Unpublish
          </Button>
        </>
      }
    >
      {item.publishedUrl && (
        <p className="text-sm text-ink-2">
          Live URL: <span className="break-all text-ink">{item.publishedUrl}</span>
        </p>
      )}
    </Dialog>
  );
}

function CadenceCard({ cadence, on }: { cadence: ContentData['cadence']; on: boolean }) {
  const { can, page } = useSitePage();
  const day = useCycleDay();
  return (
    <Panel
      title="Pages a week for your keyword"
      icon={<CalendarClock className="size-4" />}
      description={day.name ? `Written every ${day.name} in your weekly run` : 'Written in your weekly run'}
      actions={
        can('admin') ? (
          <ButtonLink to={page('settings/tracking')} size="sm" variant="secondary">
            Change
          </ButtonLink>
        ) : undefined
      }
    >
      <div className="flex items-center gap-4 rounded-lg bg-surface-2/60 p-3.5">
        <IconTile size="lg" tone={on ? 'solid' : 'neutral'}>
          <PenSquare />
        </IconTile>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="font-display text-3xl leading-none font-semibold tracking-[-0.01em] text-ink">
            <CountUp value={on ? cadence!.pagesPerWeek : 0} />
          </span>
          <span className="text-sm text-ink-2">{on ? (cadence!.pagesPerWeek === 1 ? 'page a week' : 'pages a week') : 'pages a week (off)'}</span>
          {cadence?.status === 'paused' && <StatusBadge tone="warning">Paused</StatusBadge>}
        </div>
      </div>
      <p className="mt-3 text-[13px] leading-relaxed text-ink-2">
        {on
          ? `${day.name ? `Each ${day.name}` : 'Each week'} the engine writes the next pages of the keyword ladders you chose. Other ideas, such as queries in striking distance (positions 4-20) and rising Google Trends searches, come as suggestions that wait for your OK unless your autopilot level covers them. Each page arrives as HTML, Markdown and meta.json, ready to publish.`
          : `Turn on 1-3 pages a week and the engine writes them ${day.every} for the keywords you chose, at about ${PRICES.page()} per page.`}
      </p>
    </Panel>
  );
}

function ProfileCard({ d }: { d: ContentData }) {
  const { page, can } = useSitePage();
  const p = d.profile;
  const score = d.readiness.score;
  return (
    <Panel
      title="Business profile (E-E-A-T)"
      icon={<BadgeCheck className="size-4" />}
      description="Author byline, expert reviewer and business details used in every page and its schema"
      actions={
        can('admin') ? (
          <ButtonLink to={page('settings/profile')} size="sm" variant={score < 100 ? 'primary' : 'secondary'}>
            {score < 100 ? 'Complete the profile' : 'Edit'}
          </ButtonLink>
        ) : undefined
      }
    >
      <div className="flex items-center gap-4">
        <ScoreRing label="Profile readiness" value={score} display={<CountUp value={score} format={(v) => `${Math.round(v)}%`} />} valueText={`${score}%`} size={72} />
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">{score >= 100 ? 'Complete' : score >= 60 ? 'Nearly there' : 'Needs work'}</p>
          <p className="mt-0.5 text-[13px] text-ink-3">{d.readiness.missing.length ? `${plural(d.readiness.missing.length, 'item')} missing` : 'Every item is filled in'}</p>
        </div>
      </div>
      {p && (p.author.name || p.reviewer.name || p.businessName) && (
        <dl className="mt-4 grid grid-cols-1 gap-2 text-[13px] sm:grid-cols-2">
          {p.author.name && (
            <div className="flex items-start gap-2">
              <UserRound className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
              <div>
                <dt className="text-xs text-ink-3">Author</dt>
                <dd className="text-ink">
                  {p.author.name}
                  {realJobTitle(p.author.jobTitle) ? `, ${realJobTitle(p.author.jobTitle)}` : ''}
                </dd>
              </div>
            </div>
          )}
          {p.reviewer.name && (
            <div className="flex items-start gap-2">
              <BadgeCheck className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
              <div>
                <dt className="text-xs text-ink-3">Expert reviewer</dt>
                <dd className="text-ink">
                  {p.reviewer.name}
                  {realJobTitle(p.reviewer.jobTitle) ? `, ${realJobTitle(p.reviewer.jobTitle)}` : ''}
                </dd>
              </div>
            </div>
          )}
          {p.businessName && (
            <div className="sm:col-span-2">
              <dt className="text-xs text-ink-3">Business</dt>
              <dd className="text-ink">
                {p.businessName}
                {[p.address.city, p.address.country].filter(Boolean).length ? ` · ${[p.address.city, p.address.country].filter(Boolean).join(', ')}` : ''}
              </dd>
            </div>
          )}
        </dl>
      )}
      {d.readiness.missing.length > 0 ? (
        <div className="mt-4">
          <p className="mb-1.5 text-xs font-medium text-ink-2">Missing</p>
          <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
            {d.readiness.missing.map((m) => (
              <li key={m} className="flex items-start gap-2 text-[13px] text-ink-2">
                <XCircle className="mt-0.5 size-3.5 shrink-0 text-ink-3" aria-hidden />
                {m}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-4 flex items-center gap-1.5 text-[13px] text-good-text">
          <CheckCircle2 className="size-4" aria-hidden />
          Every page carries a byline, author box and Person schema
        </p>
      )}
    </Panel>
  );
}

function CaseStudies({ items }: { items: CaseStudy[] }) {
  return (
    <section>
      <SectionHeading icon={<Briefcase />} title="Case studies" description="Proof library: results that later pages cite, each with its own page" actions={<ToolButton mode="case_study" size="sm">Write a case study</ToolButton>} />
      {items.length ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((c) => {
            const live = c.status === 'published' || !!c.pageUrl;
            return (
              <Card key={c.caseId} className="flex flex-col p-4 transition-[border-color,box-shadow,translate] duration-200 ease-brand hover:-translate-y-0.5 hover:border-line-strong hover:shadow-raised">
                <div className="flex items-start justify-between gap-2">
                  <span className="flex min-w-0 items-start gap-3">
                    <IconTile size="sm" tone={live ? 'good' : 'blue'}>
                      <Trophy />
                    </IconTile>
                    <h3 className="min-w-0 pt-1 text-sm font-semibold leading-snug text-ink">{c.title || c.service}</h3>
                  </span>
                  {live ? <StatusBadge tone="good">Published</StatusBadge> : <Badge tone="accent">{c.status ? titleCase(c.status) : 'Draft'}</Badge>}
                </div>
                <p className="mt-1 text-xs text-ink-3">
                  {c.clientPublic ? c.clientName : `${c.clientName || 'Client'} (anonymised)`}
                  {c.industry ? ` · ${c.industry}` : ''} · {fmtDate(c.createdAt)}
                </p>
                {c.results && <p className="mt-2 line-clamp-3 text-[13px] leading-relaxed text-ink-2">{c.results}</p>}
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
                  {c.service && <Kind>{c.service}</Kind>}
                  {c.keyword && <Kind>{c.keyword}</Kind>}
                  {c.pageUrl && (
                    <a href={c.pageUrl} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 text-xs text-accent-text hover:underline transition-colors duration-150 ease-brand">
                      View page
                      <ExternalIcon className="size-3" aria-hidden />
                    </a>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <EmptyState
            className="py-8"
            icon={<Briefcase className="size-5" />}
            title="No case studies yet"
            description="A case study turns one client result into proof: its own page now, and evidence that every later page can cite. It is one of the strongest trust signals for Google and AI answers."
            action={<ToolButton mode="case_study" variant="primary">Write a case study</ToolButton>}
          />
        </Card>
      )}
    </section>
  );
}

/** Said in the Downloads cell of a report stored without files. */
export const NO_DOWNLOADS = 'No downloads for this version: open it to read the page';

export function GeneratedTable({ reports, orgId }: { reports: Report[]; orgId: string }) {
  const s = (v: unknown) => (typeof v === 'string' ? v : '');
  const columns: Column<Report>[] = [
    {
      key: 'title',
      header: 'Page',
      sortValue: (r) => r.title,
      cell: (r) => (
        <Link to={paths.report(orgId, r.id)} className="block min-w-[9rem] font-medium text-ink transition-colors duration-150 ease-brand hover:text-accent-text">
          {s(r.summary.keyword) || r.title}
          {/* client reports 2026-11-11 (techand.ai): a final version is the same page made again with the client's answers, not a new page */}
          {generatedRowView(r).finalVersion && <span className="block text-xs font-normal text-ink-3">Final version of this page</span>}
        </Link>
      ),
    },
    {
      key: 'verdict',
      header: 'Verdict',
      sortValue: (r) => (generatedRowView(r).finalVersion ? 'Final version' : s(r.summary.verdict)),
      cell: (r) => {
        const v = generatedRowView(r);
        if (v.finalVersion) return <Badge tone="accent">Final version</Badge>;
        return v.verdict ? <StatusBadge tone={verdictTone(v.verdict)}>{verdictLabel(v.verdict)}</StatusBadge> : '-';
      },
    },
    {
      key: 'score',
      header: 'Score',
      align: 'right',
      sortValue: (r) => generatedRowView(r).score,
      cell: (r) => {
        // TR28-K M20: each cell names its measure (opportunity of the search, or grade of a final version's text)
        const v = generatedRowView(r);
        return v.scoreText ? <span className="whitespace-nowrap" title={v.scoreTitle}>{v.scoreText}</span> : '-';
      },
    },
    { key: 'page', header: 'Page type', hideOnMobile: true, sortValue: (r) => s(r.summary.page), cell: (r) => (s(r.summary.page) ? <Kind className="h-auto max-w-[18rem] whitespace-normal py-0.5 leading-snug">{s(r.summary.page)}</Kind> : '-') },
    { key: 'kind', header: 'Contains', hideOnMobile: true, cell: (r) => <span className="text-[13px] text-ink-2">{r.summary.hasPage ? 'Report + page' : 'Keyword report'}</span> },
    // TR28-H (L15): one date format in the page's tables ("Started" and "Published" are dates; "Delivered" was "3 days ago")
    { key: 'receivedAt', header: 'Delivered', sortValue: (r) => r.receivedAt, cell: (r) => <span className="whitespace-nowrap text-[13px] text-ink-2" title={fmtAgo(r.receivedAt)}>{fmtDate(r.receivedAt)}</span> },
    // TR28-H (L15): three final versions of 28-30 Oct 2026 were stored before final versions carried their files: say so, never an empty cell
    { key: 'files', header: 'Downloads', cell: (r) => (r.files.length ? <FileLinks orgId={orgId} files={r.files} context={r.title} /> : <span className="text-xs text-ink-3">{NO_DOWNLOADS}</span>) },
  ];
  return (
    <DataTable
      rows={reports}
      columns={columns}
      rowKey={(r) => r.id}
      initialSort={{ key: 'receivedAt', dir: 'desc' }}
      searchable
      searchPlaceholder="Search pages"
      searchText={(r) => `${r.title} ${s(r.summary.keyword)}`}
      pageSize={10}
      empty={<span>No pages generated yet. Use "Write a page" for a keyword to get the report and the finished page.</span>}
      className={cn(!reports.length && 'opacity-90')}
    />
  );
}
