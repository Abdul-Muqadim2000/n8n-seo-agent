// Indexing (Index coverage, 2026-10-29, n8n/seo-agent/docs/indexing-2026-10-29/DESIGN.md §6.1): which of the website's pages Google
// left out of search, the reason Google gives, what it means, what we do and what the client does; new pages apart from the rest;
// pages that dropped out; Google's own updates and what they did to this website. Read only: the engine's daily index check writes the
// data; the client's fixes are "Steps on your website" (checked by us) and a rewrite is always the client's click.
import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { ArrowRight, CalendarClock, CheckCircle2, CircleDashed, FileSearch, History, Link2, ListChecks, Map as MapIcon, MousePointerClick, SearchCheck, Settings2, Sparkles, TrendingDown, TriangleAlert, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  askGoogleStatus,
  INDEX_ACTION_INFO,
  INDEX_ESCALATED,
  INDEX_ESCALATED_LEAD,
  INDEX_GROUP_PREVIEW,
  improveKeywordOf,
  indexEscalationSteps,
  indexInSearchLine,
  INDEX_POPULATION_LINE,
  INDEX_RESOLVED_DAYS,
  indexValidationLine,
  indexValidationOf,
  indexPageChecks,
  indexPageTypeAction,
  indexPath,
  type IndexCheckStatus,
  type IndexSitemapState,
  type GoogleEvent,
  type IndexGroup,
  type IndexingData,
  type IndexLane,
  type IndexPage,
  type IndexReasonGroup,
  type IndexResolved,
  type IndexResolvedStep,
  type UpdateImpact,
  indexVisitLine,
  updateImpactLine,
  INDEX_CAUSE_INFO,
  INDEX_LINK_ANCHOR,
  INDEX_PAGE_STATUS_LABEL,
  indexPagesOfParam,
  type IndexCause,
  type IndexPageStatus,
  type IndexPageVerdict,
} from '@seo/shared';
import { GuideButton } from '@/components/guide';
import { CountUp, HeroLink, HeroNextStep, HeroStat, InfoTip, InsightItem, Stagger, SummaryHero } from '@/components/insight';
import { StatusBadge, type Tone } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Callout, EmptyState } from '@/components/ui/feedback';
import { PageHeader } from '@/components/ui/misc';
import { Tab, TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { SitemapAccessLine } from '@/components/site/MonitorSettingsFields';
import { toastError } from '@/lib/api';
import { ShowAllList } from '@/components/ui/show-all';
import { useAskedGoogle, useIndexing, useIndexingHistory, useIndexingLookup, useIndexingPages, usePageType } from '@/lib/queries';
import { paths } from '@/lib/paths';
import { fmtDay } from '@/lib/utils';
import { DataGate, Panel, useSitePage } from './_components/kit';
import { DashSkeleton, HeroEyebrow } from './_components/visuals';

const n = (v: number) => v.toLocaleString('en-US');
const pages = (c: number) => `${n(c)} page${c === 1 ? '' : 's'}`;

export default function IndexingPage() {
  const { org, site, can } = useSitePage();
  const q = useIndexing(org.id, site.id);
  // CR1201-IX (client report 2026-12-01): "See the pages" on a recommendation opens this page at its pages (?pages=/a,/b#your-pages)
  const [sp] = useSearchParams();
  const focus = indexPagesOfParam(sp.get('pages'));
  const { hash } = useLocation();
  const loaded = !!q.data;
  useEffect(() => {
    if (!hash || !loaded) return;
    const t = window.setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }), 300);
    return () => window.clearTimeout(t);
  }, [hash, loaded]);
  return (
    <div>
      <PageHeader
        icon={<FileSearch />}
        title="Indexing"
        description={`Which pages of ${site.domain} Google left out of search, why, and what to do about each.`}
        actions={<GuideButton id="index-coverage" vars={{ domain: site.domain }} label="How this works" />}
      />
      <DataGate q={q} skeleton={<DashSkeleton cards={4} charts={0} />}>
        {(d) => <Indexing d={d} orgId={org.id} siteId={site.id} domain={site.domain} member={can('member')} focus={focus} />}
      </DataGate>
    </div>
  );
}

type Props = { d: IndexingData | { status: 'unreadable'; error: string }; orgId: string; siteId: string; domain: string; member: boolean; /** CR1201-IX: the pages of the recommendation that opened the page */ focus?: readonly string[] };

/** The page body from one answer (also rendered by the web tests). */
export function Indexing({ d, orgId, siteId, domain, member, focus = [] }: Props) {
  if (d.status === 'unreadable' || !('totals' in d)) {
    return (
      <Stagger className="space-y-6">
        <Callout tone="warning" title="We could not read your index check">
          {('error' in d && d.error) || 'Nothing is lost. Try again in a few minutes.'} The rest of your dashboard is not affected.
        </Callout>
        {'settings' in d && <SettingsCard d={d} orgId={orgId} siteId={siteId} />}
      </Stagger>
    );
  }
  if (!d.settings.on && d.status === 'empty') {
    return (
      <Stagger className="space-y-6">
        <EmptyState icon={<FileSearch />} title="The daily index check is off" description="Switch it on in the website's tracking settings to see which pages Google left out of search and why. It is free." action={<ButtonLink size="sm" to={paths.site(orgId, siteId, 'settings/tracking')}>Open tracking settings</ButtonLink>} />
      </Stagger>
    );
  }
  if (d.status === 'empty') {
    return (
      <Stagger className="space-y-6">
        <EmptyState
          icon={<FileSearch />}
          title="Your first index check is on its way"
          description={`Every morning we read Search Console for the pages of ${domain}, new pages first, within Google's daily limit. The first results appear after the next daily check. It needs Search Console connected; if nothing shows after two days, check the connection.`}
          action={<GuideButton id="search-console-access" vars={{ domain }} label="Connect Search Console" />}
        />
        <SettingsCard d={d} orgId={orgId} siteId={siteId} />
      </Stagger>
    );
  }
  // A4: every check so far could not read Search Console: say so, never "No page needs you"
  if (d.status === 'failed') {
    return (
      <Stagger className="space-y-6">
        <EmptyState
          icon={<TriangleAlert />}
          title={d.notice?.title ?? 'Our last check could not read this website'}
          description={`${d.notice?.text ?? ''} No page of ${domain} has been checked yet.`}
          action={<GuideButton id="search-console-access" vars={{ domain }} label="Check the Search Console connection" />}
        />
        <SettingsCard d={d} orgId={orgId} siteId={siteId} />
      </Stagger>
    );
  }
  return <IndexingBody d={d} orgId={orgId} siteId={siteId} domain={domain} member={member} focus={focus} />;
}

function IndexingBody({ d, orgId, siteId, domain, member, focus }: { d: IndexingData; orgId: string; siteId: string; domain: string; member: boolean; focus: readonly string[] }) {
  const t = d.totals;
  const firstFix = d.groups.find((g) => g.action === 'site_fix');
  const [lane, setLane] = useState<IndexLane>(d.lanes.new.needYou > 0 && d.lanes.existing.needYou === 0 ? 'new' : 'existing');
  // A9: the same sentence as the report, from the pages Google gave a reading of
  const title = indexInSearchLine({ indexed: t.indexed, shouldBe: t.shouldBe, known: t.known, notChecked: t.unknown + t.errors }, domain);
  const existing = d.lanes.existing;
  const rest = t.daysToFinish ? `, about ${t.daysToFinish} day${t.daysToFinish === 1 ? '' : 's'} to check the rest at ${n(d.settings.dailyCap)} a day` : '';
  // A4: a check that could not read Search Console never reads as "nothing needs you"
  const needLine = d.notice?.failed ? `${d.notice.title}, so these figures are from ${d.checkedAt ? `the check of ${fmtDay(d.checkedAt)}` : 'an earlier check'}.` : t.needYou ? `${pages(t.needYou)} need you.` : 'No page needs you right now.';
  return (
    <Stagger className="space-y-6">
      {!d.settings.on && (
        <Callout tone="info" title="The daily index check is off">
          What you see is from the last check. Switch it back on in the tracking settings to keep it current.{' '}
          <ButtonLink size="sm" variant="ghost" to={paths.site(orgId, siteId, 'settings/tracking')}>
            Open tracking settings
          </ButtonLink>
        </Callout>
      )}
      {d.notice && (
        <Callout tone={d.notice.tone} title={d.notice.title}>
          {d.notice.text}{' '}
          {d.notice.accessLost && <GuideButton id="search-console-access" vars={{ domain }} label="Check the Search Console connection" />}
        </Callout>
      )}
      {d.sitemapPartial && (
        <Callout tone="info" title="We could not read your whole sitemap">
          Part of your sitemap did not open for us, so nothing is ticked off today because a page is or is not listed in it. The other checks go on as usual.
        </Callout>
      )}
      {d.rollingOut && <UpdateBanner e={d.rollingOut} frozen={d.freeze.on} />}
      {focus.length > 0 && <RecommendedPagesPanel focus={focus} orgId={orgId} siteId={siteId} domain={domain} member={member} freeze={d.freeze.on} />}
      {d.capped && <Callout tone="info">Your website has more pages than we show at once. The figures cover the first {n(d.pagesRead)}; the daily check reads the others too, each page on its own schedule.</Callout>}

      <SummaryHero
        tone="blue"
        eyebrow={<HeroEyebrow tag="Index coverage">{d.notice?.failed ? `Could not check ${fmtDay(d.notice.at)}${d.checkedAt ? `, last check ${fmtDay(d.checkedAt)}` : ''}` : d.checkedAt ? `Checked ${fmtDay(d.checkedAt)}` : 'Not checked yet'}</HeroEyebrow>}
        title={title}
        description={
          <>
            {`${needLine} Existing pages checked: ${n(existing.checked)} of ${n(existing.known)}${rest}.`}
            {/* CR17-C (client report 2026-11-17 F6): which pages the figure counts, in one sentence, on every screen that shows it */}
            <span className="mt-1 block text-[13px] opacity-80">{INDEX_POPULATION_LINE}</span>
          </>
        }
        aside={
          firstFix ? (
            <HeroNextStep title={firstFix.label} actions={<HeroLink to={`${paths.site(orgId, siteId, 'pipeline')}#site-tasks`}>Steps on your website</HeroLink>} />
          ) : undefined
        }
        stats={
          <>
            <HeroStat label="In Google search" value={<CountUp value={t.indexed} format={n} />} hint={`of ${n(t.shouldBe)} that should be`} info={`Pages Google has and can show in search: its own inspection said so, or the page had search impressions in the last 28 days. ${INDEX_POPULATION_LINE}`} />
            <HeroStat label="Need you" value={<CountUp value={t.needYou} format={n} />} hint={`new ${n(d.lanes.new.needYou)} · existing ${n(d.lanes.existing.needYou)}`} info="Pages to fix on your website, to improve, to merge, or to link to, and pages Google has not visited after 3 weeks, in both tabs below. The groups list one tab at a time; pages Google has not visited after 3 weeks have their own panel." />
            <HeroStat label="Not checked yet" value={<CountUp value={t.unknown} format={n} />} info="Google lets each website be checked a limited number of times a day, shared with every tool you use. We check new pages first, then work through the rest." />
            <HeroStat label="Dropped out" value={<CountUp value={d.dropped.length} format={n} />} info="Pages that were in Google search and are not any more." />
          </>
        }
      />

      {(d.reasons?.length ?? 0) > 0 && <ReasonsPanel groups={d.reasons ?? []} orgId={orgId} siteId={siteId} />}

      {((d.resolved?.length ?? 0) > 0 || (d.resolvedSteps?.length ?? 0) > 0) && <ResolvedPanel pages={d.resolved ?? []} steps={d.resolvedSteps ?? []} />}

      {(d.escalated?.length ?? 0) > 0 && <EscalatedPanel items={d.escalated} orgId={orgId} siteId={siteId} domain={domain} member={member} freeze={d.freeze.on} />}

      <Tabs value={lane} onValueChange={(v) => setLane(v as IndexLane)}>
        <TabList>
          <Tab value="new" count={d.lanes.new.known}>
            New pages
          </Tab>
          <Tab value="existing" count={d.lanes.existing.known}>
            Existing pages
          </Tab>
        </TabList>
        {(['new', 'existing'] as const).map((ln) => (
          <TabPanel key={ln} value={ln} className="space-y-4">
            <LaneLine d={d} lane={ln} />
            {d.groups.filter((g) => g.lane === ln).length ? (
              d.groups.filter((g) => g.lane === ln).map((g) => <GroupPanel key={g.id} g={g} orgId={orgId} siteId={siteId} domain={domain} member={member} freeze={d.freeze.on} />)
            ) : (
              <p className="text-sm text-ink-3">{ln === 'new' ? 'No new page from the last 30 days needs anything.' : 'Nothing here needs anything yet.'}</p>
            )}
          </TabPanel>
        ))}
      </Tabs>

      {(d.askGoogle.length > 0 || (d.askedGoogle?.length ?? 0) > 0) && <AskGooglePanel items={d.askGoogle} asked={d.askedGoogle ?? []} domain={domain} orgId={orgId} siteId={siteId} member={member} />}

      {d.dropped.length > 0 && (
        <Panel icon={<TrendingDown />} iconTone="warning" title="Dropped out of Google search" description={`${pages(d.dropped.length)} that ${d.dropped.length === 1 ? 'was' : 'were'} in search before`} flush>
          <ul className="divide-y divide-line border-t border-line">
            {d.dropped.map((p) => (
              <PageRow key={p.url} p={p} orgId={orgId} siteId={siteId} member={member} freeze={d.freeze.on} />
            ))}
          </ul>
        </Panel>
      )}

      {d.sitemap && <SitemapPanel s={d.sitemap} domain={domain} orgId={orgId} siteId={siteId} />}
      <UpdatesPanel events={d.events} impacts={d.impacts} rolling={d.rollingOut} />
      <SettingsCard d={d} orgId={orgId} siteId={siteId} />
    </Stagger>
  );
}

const VALIDATION_TONE: Record<ReturnType<typeof indexValidationOf>['state'], Tone> = { passed: 'good', waiting: 'accent', failed: 'warning', not_started: 'neutral' };

/** CR1201-IX: Google's reason for one page of a reason group, in a few words ("Google has not found it yet", "redirects to /x"). */
const reasonPageLine = (p: IndexPage): string => {
  if (p.finalUrl && p.finalUrl !== p.url && (p.cause === 'redirect' || p.action === 'leave_out')) return `redirects to ${indexPath(p.finalUrl)}`;
  return p.cause in INDEX_CAUSE_INFO ? INDEX_CAUSE_INFO[p.cause as IndexCause].label : '';
};
/** The reason families that need nothing (old addresses that redirect, pages left out on purpose), and how they are counted in words. */
const CALM: ReadonlySet<IndexReasonGroup['reason']> = new Set(['moved', 'left_out']);
const calmWords = (g: IndexReasonGroup) => (g.reason === 'moved' ? `${n(g.count)} old address${g.count === 1 ? '' : 'es'} that now redirect${g.count === 1 ? 's' : ''}` : `${pages(g.count)} left out on purpose`);

/**
 * CR17-C (client report 2026-11-17 Q1): the pages Google does not have, grouped by Google's reason as Search Console does, each with what to
 * do now and its validation (passed in the last 28 days, waiting for Google, failed, not started), the pages old addresses moved to first.
 * CR1201-IX (client report 2026-12-01): each group names its pages, and the families with nothing to do (old addresses that redirect, pages
 * left out on purpose) are one calm line apart, so a redirect never reads as the reason a page is missing.
 */
export function ReasonsPanel({ groups, orgId, siteId }: { groups: IndexReasonGroup[]; orgId: string; siteId: string }) {
  const problems = groups.filter((g) => !CALM.has(g.reason));
  const calm = groups.filter((g) => CALM.has(g.reason) && g.count > 0);
  return (
    <Panel
      icon={<ListChecks />}
      iconTone="blue"
      title="Why Google left pages out, and what to do now"
      description={problems.some((g) => g.count > 0) ? 'Grouped by the reason Google gives, like Search Console\'s Page indexing report.' : 'No page that should be in Google is left out right now.'}
      flush
    >
      {problems.length > 0 && (
        <ul className="divide-y divide-line border-t border-line">
          {problems.map((g) => (
            <ReasonRow key={g.reason} g={g} orgId={orgId} siteId={siteId} />
          ))}
        </ul>
      )}
      {calm.length > 0 && (
        <details className="group border-t border-line px-5 py-3 text-[13px]" data-testid="index-nothing-to-do">
          <summary className="cursor-pointer list-none text-ink-2 marker:hidden">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="size-4 text-good-text" aria-hidden />
              <span>{`Nothing to do: ${calm.map(calmWords).join(', ')}.`}</span>
              <span className="text-accent-text underline-offset-2 group-open:hidden hover:underline">Show them</span>
            </span>
          </summary>
          <div className="mt-2 space-y-3">
            {calm.map((g) => (
              <div key={g.reason}>
                <p className="text-ink-2">{g.doNow}</p>
                <ul className="mt-1 space-y-0.5 text-ink-3">
                  {g.pages.map((p) => (
                    <li key={p.url} className="break-all">
                      {p.path}
                      {reasonPageLine(p) ? `: ${reasonPageLine(p)}` : ''}
                    </li>
                  ))}
                  {g.count > g.pages.length && <li>{`and ${n(g.count - g.pages.length)} more`}</li>}
                </ul>
              </div>
            ))}
          </div>
        </details>
      )}
    </Panel>
  );
}

/** One reason family that needs something: what to do now, its validation and its pages (the first 5, all of the preview on request). */
function ReasonRow({ g, orgId, siteId }: { g: IndexReasonGroup; orgId: string; siteId: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? g.pages : g.pages.slice(0, 5);
  return (
    <li className="space-y-1.5 px-5 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-ink">{g.label}</span>
        <StatusBadge tone="neutral">{pages(g.count)}</StatusBadge>
        {g.validation.waiting > 0 && <StatusBadge tone="accent">{`${n(g.validation.waiting)} waiting for Google`}</StatusBadge>}
        {g.validation.failed > 0 && <StatusBadge tone="warning">{`${n(g.validation.failed)} failed`}</StatusBadge>}
        {g.validation.passed > 0 && <StatusBadge tone="good">{`${n(g.validation.passed)} passed`}</StatusBadge>}
      </div>
      <p className="text-[13px] text-ink-2">{g.doNow}</p>
      {indexValidationLine(g.validation) && <p className="text-xs text-ink-3">{indexValidationLine(g.validation)}</p>}
      {shown.length > 0 && (
        <ul className="space-y-0.5 text-[13px] text-ink-2">
          {shown.map((p) => (
            <li key={p.url} className="break-all">
              <span className="text-ink">{p.path}</span>
              {reasonPageLine(p) ? <span className="text-ink-3">{` · ${reasonPageLine(p)}`}</span> : null}
            </li>
          ))}
        </ul>
      )}
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {!all && g.pages.length > 5 && (
          <Button size="sm" variant="ghost" onClick={() => setAll(true)}>
            {`Show all ${pages(g.count)}`}
          </Button>
        )}
        {(all || g.pages.length <= 5) && g.count > g.pages.length && <span className="text-xs text-ink-3">{`The first ${n(g.pages.length)} are listed here; the groups below list every page.`}</span>}
        {g.reason === 'fault' && (
          <ButtonLink size="sm" variant="ghost" to={`${paths.site(orgId, siteId, 'pipeline')}#site-tasks`}>
            Steps on your website
          </ButtonLink>
        )}
      </span>
    </li>
  );
}

const STATUS_TONE: Record<IndexPageStatus, Tone> = { in_google: 'good', moved: 'neutral', left_out: 'neutral', not_in_google: 'warning', not_checked: 'neutral' };

/**
 * CR1201-IX (client report 2026-12-01, devaicon.com): the pages the recommendation named, at the top of the page it opened. Each page with
 * the one rule's answer (the card's own rule): in Google since when, an old address that redirects, left out on purpose, or not in Google
 * with Google's reason, what Google last did and the one next step. A page that is in Google now says so instead of going missing.
 */
function RecommendedPagesPanel({ focus, orgId, siteId, domain, member, freeze }: { focus: readonly string[]; orgId: string; siteId: string; domain: string; member: boolean; freeze: boolean }) {
  const q = useIndexingLookup(orgId, siteId, focus);
  const items = q.data?.status === 'ok' ? q.data.items : null;
  return (
    <section id={INDEX_LINK_ANCHOR} className="scroll-mt-20">
      <RecommendedPages items={items} failed={q.isError || q.data?.status === 'unreadable'} count={focus.length} orgId={orgId} siteId={siteId} domain={domain} member={member} freeze={freeze} />
    </section>
  );
}

/** The panel's body from the answer (also rendered by the web tests). `items` null: still reading (or `failed`). */
export function RecommendedPages({ items, failed = false, count, orgId, siteId, domain, member, freeze }: { items: IndexPageVerdict[] | null; failed?: boolean; count: number; orgId: string; siteId: string; domain: string; member: boolean; freeze: boolean }) {
  const ask = useAskedGoogle(orgId, siteId);
  const out = items?.filter((v) => v.status === 'not_in_google').length ?? 0;
  return (
    <Panel
      icon={<MousePointerClick />}
      iconTone="blue"
      title="The pages from your recommendation"
      description={
        items
          ? out === items.length
            ? `What Google says about each of these ${pages(items.length)} today, and the one next step.`
            : `${n(out)} of these ${pages(items.length)} ${out === 1 ? 'is' : 'are'} not in Google today. Each one says what Google did and the one next step.`
          : failed
            ? 'We could not read these pages just now. Nothing is lost; try again in a few minutes.'
            : `Reading ${pages(count)}`
      }
      flush
    >
      {items && items.length > 0 && (
        <ul className="divide-y divide-line border-t border-line">
          {items.map((v) => {
            const p = v.page;
            const st = p ? askGoogleStatus(p) : null;
            const canAsk = member && !!p && v.guide === 'index-request-indexing' && !!st && (st.state === 'none' || st.state === 'quiet' || st.state === 'lost');
            const improve = member && !!p && v.reason === 'read_left_out' && p.action === 'quality' && !freeze && !p.utility;
            const facts = [
              v.status === 'not_in_google' ? (v.lastCrawl ? `Google last read it on ${fmtDay(v.lastCrawl)}` : 'Google has not read it yet') : '',
              v.checkedAt ? `checked ${fmtDay(v.checkedAt)}` : '',
            ].filter(Boolean);
            return (
              <InsightItem
                key={v.key}
                tone={v.status === 'in_google' ? 'good' : v.status === 'not_in_google' ? (v.reason === 'fault' ? 'warning' : 'blue') : 'neutral'}
                icon={v.status === 'in_google' ? <CheckCircle2 className="size-4" /> : <FileSearch className="size-4" />}
                meta={<StatusBadge tone={STATUS_TONE[v.status]}>{INDEX_PAGE_STATUS_LABEL[v.status]}</StatusBadge>}
                title={<span className="break-all">{v.path}</span>}
                titleAttr={p?.title || v.url}
                description={
                  <>
                    <span className="block text-ink">{v.label}</span>
                    {facts.length > 0 && <span className="block">{facts.join(' · ')}</span>}
                    <span className="mt-1 block text-ink">{v.nextStep}</span>
                  </>
                }
                actionPosition="side"
                action={
                  v.guide || canAsk || improve ? (
                    <span className="flex flex-wrap items-center gap-1.5">
                      {improve && (
                        <ButtonLink size="sm" variant="secondary" to={paths.tool(orgId, 'keyword', { siteId, prefill: { keyword: improveKeywordOf(p!.title, p!.url), existingPageUrl: p!.url } })} icon={<ArrowRight className="size-4" />}>
                          Improve this page
                        </ButtonLink>
                      )}
                      {v.guide && <GuideButton id={v.guide} vars={{ domain, pageUrl: v.url }} />}
                      {canAsk && (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<CheckCircle2 className="size-4" />}
                          loading={ask.isPending && ask.variables === p!.url}
                          onClick={() => ask.mutate(p!.url, { onSuccess: () => toast.success(`Noted. ${v.path} is waiting for Google to read it.`), onError: (e) => toastError(e) })}
                        >
                          I asked Google
                        </Button>
                      )}
                    </span>
                  ) : undefined
                }
              />
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/** CR17-C (Q1): what got resolved lately: the pages that went into Google (and when the client asked), and the steps that finished. */
function ResolvedPanel({ pages: xs, steps }: { pages: IndexResolved[]; steps: IndexResolvedStep[] }) {
  return (
    <Panel
      icon={<CheckCircle2 />}
      iconTone="good"
      title="Resolved recently"
      description={`In the last ${INDEX_RESOLVED_DAYS} days: ${pages(xs.length)} went into Google${steps.length ? `, ${steps.length} step${steps.length === 1 ? '' : 's'} on your website finished` : ''}.`}
      flush
    >
      <ul className="divide-y divide-line border-t border-line">
        {xs.slice(0, 20).map((r) => (
          <InsightItem key={r.url} tone="good" icon={<CheckCircle2 className="size-4" />} meta={<StatusBadge tone="good">Passed</StatusBadge>} title={<span className="break-all">{r.line}</span>} titleAttr={r.url} />
        ))}
        {steps.map((x) => (
          <InsightItem key={x.key} tone={x.notNeeded ? 'blue' : 'good'} icon={<ListChecks className="size-4" />} meta={<StatusBadge tone={x.notNeeded ? 'neutral' : 'good'}>{x.notNeeded ? 'Not needed any more' : 'Done'}</StatusBadge>} title={x.line} />
        ))}
      </ul>
    </Panel>
  );
}

function UpdateBanner({ e, frozen }: { e: GoogleEvent; frozen: boolean }) {
  return (
    <Callout tone="info" title={`${e.title} is rolling out`}>
      Google is changing how it ranks pages{e.startedAt ? ` (since ${fmtDay(e.startedAt)})` : ''}. Pages move around while it rolls out
      {frozen ? ', so we hold back rewrite suggestions until it is over' : ''}. We then compare your pages before and after.
    </Callout>
  );
}

/** FIX_CONTRACT (X8) + wave 2 (DESIGN_WAVE2 §3.2): the few pages where asking Google to read them again in Search Console is the right next
 *  step. Never automated: the client asks Google, presses "I asked Google", and the page then follows Google's next reading. */
function AskGooglePanel({ items, asked, domain, orgId, siteId, member }: { items: IndexPage[]; asked: IndexPage[]; domain: string; orgId: string; siteId: string; member: boolean }) {
  const mark = useAskedGoogle(orgId, siteId);
  const why = (p: IndexPage) => (p.fixSeenAt ? 'fixed on your site, Google has not read it again yet' : p.improvedWaiting ? 'you published an improved version, Google has not read it yet' : p.lane === 'new' ? 'a new page Google has not put in search yet' : 'an important page Google has not read yet');
  return (
    <Panel
      icon={<MousePointerClick />}
      iconTone="blue"
      title="Ask Google to read these pages again"
      description="A few pages a day, by hand in Search Console. We never do it for you, and Google still decides. Press I asked Google once you have: we then follow what Google does."
      actions={<GuideButton id="index-request-indexing" vars={{ domain, pageUrl: items[0]?.url ?? asked[0]?.url ?? '' }} />}
      flush
    >
      <ul className="divide-y divide-line border-t border-line">
        {[...items, ...asked].map((p) => {
          const st = askGoogleStatus(p);
          // ENGINE_BUILD wave 2 contract 6: a press the daily check did not keep ("lost") can be pressed again
          const canMark = member && ((items.includes(p) && (st.state === 'none' || st.state === 'quiet')) || st.state === 'lost');
          return (
            <InsightItem
              key={p.url}
              tone={st.state === 'read' ? 'good' : 'blue'}
              icon={<SearchCheck className="size-4" />}
              meta={st.state === 'read' ? <StatusBadge tone="good">Read again</StatusBadge> : st.state === 'waiting' ? <StatusBadge tone="accent">Waiting for Google</StatusBadge> : st.state === 'lost' ? <StatusBadge tone="warning">Not recorded</StatusBadge> : undefined}
              title={<span className="break-all">{p.path}</span>}
              titleAttr={p.title || p.url}
              description={st.text ? `${st.text}${st.state === 'read' ? ` ${p.state === 'indexed' ? 'It is in Google search now.' : 'Google has not put it in search yet; the groups above say why.'}` : ''}` : why(p)}
              actionPosition="side"
              action={
                canMark ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<CheckCircle2 className="size-4" />}
                    loading={mark.isPending && mark.variables === p.url}
                    onClick={() =>
                      mark.mutate(p.url, {
                        onSuccess: () => toast.success(`Noted. ${indexPath(p.url)} is waiting for Google to read it again.`),
                        onError: (e) => toastError(e),
                      })
                    }
                  >
                    I asked Google
                  </Button>
                ) : undefined
              }
            />
          );
        })}
      </ul>
    </Panel>
  );
}

const SUBMISSION_STATUS: Record<IndexSitemapState['submissions'][number]['status'], { tone: Tone; label: string }> = {
  ok: { tone: 'good', label: 'Submitted' },
  refused: { tone: 'warning', label: 'Refused by Google' },
  // wave 2 review W13: an attempt recorded before Google's answer, with no answer kept: never shown as done
  pending: { tone: 'neutral', label: 'Last attempt, not confirmed' },
  error: { tone: 'warning', label: 'Not submitted' },
};

/** Wave 2 review W1: reasons that stop every submission until something changes (the card does not describe what we would submit then). */
const HELD: ReadonlySet<string> = new Set(['paused', 'no_sitemap', 'outside_property', 'not_set_up']);

/** wave 2 (DESIGN_WAVE2 §3.2): the sitemap switch, the access Google reports for us, and every submission with Google's read date. */
function SitemapPanel({ s, domain, orgId, siteId }: { s: IndexSitemapState; domain: string; orgId: string; siteId: string }) {
  // wave 2 review W1: "we will submit it" ONLY when the engine's newest check says it will (`submit.will_submit === true`); otherwise,
  // with the switch on, the engine's reason in words, and the "Submit your sitemap" step stays on Steps on your website
  const willSubmit = s.submitOn && s.willSubmit;
  if (!s.submitOn && !s.submissions.length && s.access !== 'restricted' && s.access !== 'refused') return null;
  return (
    <Panel
      icon={<MapIcon />}
      title="Your sitemap in Search Console"
      description={
        !s.submitOn
          ? 'Sitemap submission is off: you submit your sitemap in Search Console yourself.'
          : s.access === 'refused'
            ? 'Sitemap submission is on, but Google refused our last submission, so nothing is submitted for now.'
            : s.access === 'full' && HELD.has(s.blocked)
              ? 'Sitemap submission is on, but we will not submit your sitemap on the next daily check. Why is below.'
              : s.access === 'full'
                ? 'Sitemap submission is on: when your sitemap is missing from Search Console or has changed, we submit it, at most once a week.'
              : 'Sitemap submission is on, but nothing can be submitted until Google gives us Full access.'
      }
      actions={
        <ButtonLink size="sm" variant="secondary" to={paths.site(orgId, siteId, 'settings/tracking')}>
          Change
        </ButtonLink>
      }
      flush
    >
      <div className="space-y-2 border-t border-line px-5 py-3">
        <SitemapAccessLine info={{ access: s.access, at: s.accessAt, blocked: s.blocked }} domain={domain} on={s.submitOn} />
        {willSubmit &&
          (s.submitted === 0 ? (
            <p className="text-[13px] text-ink-2">Search Console lists no sitemap for {domain} yet. We will submit it on the next daily check; there is nothing to do on your side.</p>
          ) : (
            <p className="text-[13px] text-ink-2">Your sitemap changed since it was last submitted. We will submit it again on the next daily check; there is nothing to do on your side.</p>
          ))}
        {s.submitOn && !willSubmit && s.submitted === 0 && (
          <p className="text-[13px] text-ink-2">
            Search Console lists no sitemap for {domain}, and we will not submit it on the next daily check, so it stays a step for you under Steps on your website.
          </p>
        )}
      </div>
      {s.submissions.length > 0 ? (
        <ul className="divide-y divide-line border-t border-line">
          {s.submissions.map((x) => (
            <InsightItem
              key={`${x.path}-${x.at}`}
              tone={x.status === 'ok' ? 'good' : x.status === 'pending' ? 'neutral' : 'warning'}
              icon={<MapIcon className="size-4" />}
              meta={<StatusBadge tone={SUBMISSION_STATUS[x.status].tone}>{SUBMISSION_STATUS[x.status].label}</StatusBadge>}
              title={<span className="break-all">{indexPath(x.path)}</span>}
              titleAttr={x.path}
              description={[
                `${x.status === 'ok' ? 'Submitted' : 'Tried'} on ${fmtDay(x.at)}`,
                x.status === 'pending' ? 'Search Console has not listed it since' : null,
                x.reason ? `because ${x.reason}` : null,
                x.status === 'ok' ? (x.readAt ? `Google read your sitemap on ${fmtDay(x.readAt)}` : 'Google has not read it since') : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          ))}
        </ul>
      ) : (
        // W1: only when nothing else on the card already says why (a listed sitemap, no reason from the engine)
        s.submitOn && s.submitted !== 0 && !s.blocked && !s.willSubmit && <p className="border-t border-line px-5 py-3 text-[13px] text-ink-3">Nothing submitted yet. Search Console already lists your sitemap, or the daily check has not run since you switched it on.</p>
      )}
    </Panel>
  );
}

function LaneLine({ d, lane }: { d: IndexingData; lane: IndexLane }) {
  const l = d.lanes[lane];
  return (
    <p className="text-sm text-ink-2">
      {lane === 'new' ? 'Pages we wrote, or that appeared in your sitemap, in the last 30 days. ' : 'Every other page we know on your website. '}
      {n(l.indexed)} of {n(l.shouldBe)} in search · {n(l.needYou)} need you · {n(l.unknown)} not checked yet
    </p>
  );
}

const ACTION_TONE: Record<IndexGroup['action'], 'warning' | 'blue' | 'good' | 'neutral'> = {
  site_fix: 'warning',
  quality: 'blue',
  duplicate: 'blue',
  links: 'blue',
  review: 'warning',
  wait: 'neutral',
  retry: 'neutral',
  leave_out: 'neutral',
  none: 'good',
};

function GroupPanel({ g, orgId, siteId, domain, member, freeze }: { g: IndexGroup; orgId: string; siteId: string; domain: string; member: boolean; freeze: boolean }) {
  const [page, setPage] = useState(1);
  // a short list first (none for pages that need nothing), the whole group on request, paged by 25
  const [all, setAll] = useState(false);
  // wave 3 (DESIGN_WAVE3 §3.1 / §3.4): the waiting to-do and the policy card show their first pages, with what can be done on each
  const listed = g.cause === 'linked_waiting' || g.cause === 'utility' || g.cause === 'marked_utility' || g.cause === 'type_pending';
  // CR1201-IX: pages Google has not visited yet are the client's pages to act on (a link, the sitemap, asking Google): listed like the others;
  // pages left out on purpose, in search or waiting for a re-check stay behind "Show the N pages"
  const first = !listed && (g.action === 'leave_out' || g.action === 'retry' || g.action === 'none') ? 0 : 5;
  const more = all && g.count > INDEX_GROUP_PREVIEW;
  const q = useIndexingPages(orgId, siteId, more && page > 1 ? { lane: g.lane, action: g.action, cause: g.cause, page } : null);
  // A19: page 2 and on show their own rows only (never page 1's under a "Page 2" label while reading or after a failed read)
  const pageRead = page > 1 ? (q.data?.status === 'ok' ? q.data.items : null) : g.pages;
  const shown = !all ? g.pages.slice(0, first) : (pageRead ?? []);
  const last = Math.max(1, Math.ceil(g.count / INDEX_GROUP_PREVIEW));
  return (
    <Panel
      icon={g.action === 'site_fix' || g.action === 'review' ? <TriangleAlert /> : g.action === 'none' ? <CheckCircle2 /> : g.action === 'links' ? <Link2 /> : g.action === 'quality' ? <Sparkles /> : <CircleDashed />}
      iconTone={ACTION_TONE[g.action]}
      title={
        <span className="inline-flex flex-wrap items-center gap-2">
          {g.label}
          <span className="rounded-full bg-surface-2 px-2 text-xs font-semibold tabular text-ink-2">{n(g.count)}</span>
        </span>
      }
      // wave 3 (§3.1): the waiting group is a to-do, never "Give it time"
      description={g.todo ? 'What helps Google find them' : INDEX_ACTION_INFO[g.action].label}
      actions={
        <span className="flex flex-wrap items-center gap-1.5">
          {g.taskKey && (
            <ButtonLink size="sm" variant="secondary" to={`${paths.site(orgId, siteId, 'pipeline')}#site-tasks`} icon={<ListChecks className="size-4" />}>
              Open the step
            </ButtonLink>
          )}
          {g.guide && <GuideButton id={g.guide} vars={{ domain, pageUrl: g.pages[0]?.url ?? '' }} />}
        </span>
      }
      flush
    >
      <dl className="grid gap-3 border-t border-line px-5 py-4 text-[13px] leading-snug sm:grid-cols-3">
        <div>
          <dt className="font-medium text-ink">What it means</dt>
          <dd className="mt-0.5 text-ink-2">{g.meaning}</dd>
        </div>
        <div>
          <dt className="font-medium text-ink">What we do</dt>
          <dd className="mt-0.5 text-ink-2">{g.weDo}</dd>
        </div>
        <div>
          <dt className="font-medium text-ink">What you do</dt>
          <dd className="mt-0.5 text-ink-2">{g.youDo}</dd>
        </div>
      </dl>
      {g.todo && (
        <div className="border-t border-line bg-surface-2 px-5 py-3 text-[13px] text-ink">
          <p className="flex items-start gap-2">
            <ListChecks className="mt-0.5 size-4 shrink-0 text-accent-text" aria-hidden />
            <span>{g.todo.text}</span>
          </p>
          {(g.todo.askToday > 0 || g.todo.sitemapDates || g.todo.notFromHome > 0) && (
            <span className="mt-2 flex flex-wrap gap-1.5 pl-6">
              {g.todo.askToday > 0 && <GuideButton id="index-request-indexing" vars={{ domain, pageUrl: g.pages.find((p) => p.askGoogle)?.url ?? '' }} label="How to ask Google" />}
              {g.todo.sitemapDates && <GuideButton id="index-sitemap-dates" vars={{ domain }} label="How to add dates" />}
              {g.todo.notFromHome > 0 && <GuideButton id="index-add-internal-links" vars={{ domain, pageUrl: g.pages.find((p) => p.linkDepth >= 2)?.url ?? '' }} label="How to add links" />}
            </span>
          )}
        </div>
      )}
      {g.action === 'quality' && freeze && <p className="border-t border-line px-5 py-3 text-[13px] text-ink-2">A Google update is rolling out. Wait until it is over before you change these pages.</p>}
      {all && page > 1 && !pageRead && (
        <p className="border-t border-line px-5 py-3 text-[13px] text-ink-3">{q.isError || q.data?.status === 'unreadable' ? 'This page of the list could not be read just now.' : 'Reading this page of the list'}</p>
      )}
      {shown.length > 0 && (
        <ul className="divide-y divide-line border-t border-line">
          {shown.map((p) => (
            <PageRow key={p.url} p={p} orgId={orgId} siteId={siteId} member={member} freeze={freeze} checks={g.cause === 'linked_waiting'} />
          ))}
        </ul>
      )}
      {!all && g.count > first && (
        <div className="border-t border-line px-5 py-2.5">
          <Button size="sm" variant="ghost" onClick={() => setAll(true)}>
            {first ? `Show all ${pages(g.count)}` : `Show the ${pages(g.count)}`}
          </Button>
        </div>
      )}
      {more && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3 text-[13px] text-ink-3">
          <span>
            Page {page} of {last} · {pages(g.count)}
          </span>
          <span className="flex gap-1.5">
            <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            <Button size="sm" variant="ghost" disabled={page >= last} loading={q.isFetching} onClick={() => setPage(page + 1)}>
              Next
            </Button>
          </span>
        </div>
      )}
    </Panel>
  );
}

const STATE: Record<IndexPage['state'], { tone: Tone; label: string }> = {
  indexed: { tone: 'good', label: 'In search' },
  not_indexed: { tone: 'warning', label: 'Left out' },
  excluded: { tone: 'neutral', label: 'Left out' },
  unknown: { tone: 'neutral', label: 'Not checked yet' },
  error: { tone: 'neutral', label: 'Could not check' },
};

function PageRow({ p, orgId, siteId, member, freeze, checks = false }: { p: IndexPage; orgId: string; siteId: string; member: boolean; freeze: boolean; checks?: boolean }) {
  const st = p.typePending
    ? { tone: 'neutral' as Tone, label: 'Waiting for our next check' }
    : p.fixSeenAt
    ? { tone: 'good' as Tone, label: 'Fixed, waiting for Google' }
    : p.improvedWaiting
      ? { tone: 'good' as Tone, label: 'Improved, waiting for Google' }
      : p.improvedTo
        ? { tone: 'warning' as Tone, label: 'Improved at another address' }
        : p.action === 'wait' && (p.cause === 'unknown_to_google' || p.cause === 'discovered_not_crawled')
          ? { tone: 'neutral' as Tone, label: 'Not visited yet' }
          : STATE[p.state];
  const facts = [
    p.checkedAt ? `checked ${fmtDay(p.checkedAt)}` : 'not checked yet',
    p.fixSeenAt ? `we saw it fixed on ${fmtDay(p.fixSeenAt)}` : null,
    // R1 (final browser check): the row says it too, not only its details: Google read it again after the change we saw, problem still there
    p.fixFailedAt ? `Google read it again on ${fmtDay(p.fixFailedAt)}, after the change we saw, and still sees the problem` : null,
    // 2026-11-05: the client published an improved version; Google decides once it reads it
    p.improvedWaiting ? `you published an improved version on ${fmtDay(p.improvedAt)}, Google has not read it yet` : null,
    p.improvedReadAt ? `Google read your improved version on ${fmtDay(p.improvedReadAt)} and still left it out` : null,
    p.improvedTo ? `its improved version went live at ${indexPath(p.improvedTo)}: redirect this address there (301)` : null,
    p.impressions28d ? `${n(p.impressions28d)} impressions in 28 days` : null,
    p.inSitemap ? 'in your sitemap' : 'not in your sitemap',
    // wave 2: which pages of the website link to it (the engine reads the home page and the parent pages)
    p.linkedBy.length ? `linked from ${p.linkedBy.map(indexPath).join(', ')}` : null,
    askGoogleStatus(p).text || null,
    p.needsPerson ? 'unchanged after 4 checks: worth a closer look' : null,
  ].filter(Boolean);
  // CR17-C (Q1): the page's validation, like Search Console's (waiting for Google / passed / failed); nothing shown before anything was done
  const val = indexValidationOf(p);
  const improve = p.action === 'quality' && !freeze && member && !p.utility;
  const mark = indexPageTypeAction(p);
  return (
    <InsightItem
      tone={p.state === 'indexed' ? 'good' : p.action === 'site_fix' ? 'warning' : 'blue'}
      icon={<FileSearch className="size-4" />}
      meta={
        <span className="inline-flex flex-wrap items-center gap-1">
          <PageBadges st={st} p={p} />
          {val.state !== 'not_started' && p.state !== 'indexed' && <StatusBadge tone={VALIDATION_TONE[val.state]}>{`Validation: ${val.label.toLowerCase()}`}</StatusBadge>}
        </span>
      }
      title={<span className="break-all">{p.path}</span>}
      titleAttr={p.title || p.url}
      description={
        <>
          {facts.join(' · ')}
          {mark?.text && <span className="mt-1 block text-ink">{mark.text}</span>}
          {checks && <PageChecks p={p} />}
        </>
      }
      detail={<PageDetail p={p} orgId={orgId} siteId={siteId} />}
      detailLabel="Details and history"
      actionPosition="side"
      action={
        improve || (mark && member) ? (
          <span className="flex flex-wrap items-center gap-1.5">
            {improve && (
              <ButtonLink size="sm" variant="secondary" to={paths.tool(orgId, 'keyword', { siteId, prefill: { keyword: improveKeywordOf(p.title, p.url), existingPageUrl: p.url } })} icon={<ArrowRight className="size-4" />}>
                Improve this page
              </ButtonLink>
            )}
            {mark && member && <PageTypeButton p={p} orgId={orgId} siteId={siteId} />}
          </span>
        ) : undefined
      }
    />
  );
}

function PageBadges({ st, p }: { st: { tone: Tone; label: string }; p: IndexPage }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {p.doFirst && <StatusBadge tone="accent">Do first</StatusBadge>}
      <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
    </span>
  );
}

const CHECK_TONE: Record<IndexCheckStatus, string> = { ok: 'text-ink-2', fail: 'text-warning-text', warn: 'text-warning-text', unknown: 'text-ink-3' };

/** wave 3 (DESIGN_WAVE3 §3.1): "What we checked" on one page, from its row. A failed check in the warning colour; a value we could not read
 *  says "not checked", never a pass. */
function PageChecks({ p }: { p: IndexPage }) {
  const xs = indexPageChecks(p);
  return (
    <span className="mt-1.5 block text-[12px] leading-snug">
      <span className="font-medium text-ink">What we checked: </span>
      {xs.map((c, i) => (
        <span key={c.key} className={CHECK_TONE[c.status]}>
          {c.text}
          {i < xs.length - 1 ? ' · ' : ''}
        </span>
      ))}
    </span>
  );
}

/** wave 3 (§3.4): "This is an important page", "Fine to leave out", or "Undo" on a page the client marked. Members and up. */
function PageTypeButton({ p, orgId, siteId }: { p: IndexPage; orgId: string; siteId: string }) {
  const m = usePageType(orgId, siteId);
  const a = indexPageTypeAction(p);
  if (!a) return null;
  const done: Record<string, string> = {
    important: `Noted. ${p.path} is marked as important; our next daily check reads it again as a normal page.`,
    utility: `Noted. ${p.path} is marked as fine to leave out of Google.`,
    '': `Undone. Our next daily check files ${p.path} again.`,
  };
  return (
    <Button
      size="sm"
      variant={a.type === 'important' ? 'secondary' : 'ghost'}
      icon={a.type === '' ? <Undo2 className="size-4" /> : a.type === 'important' ? <CheckCircle2 className="size-4" /> : undefined}
      loading={m.isPending}
      onClick={() => m.mutate({ url: p.url, type: a.type }, { onSuccess: () => toast.success(done[a.type]), onError: (e) => toastError(e) })}
    >
      {a.label}
    </Button>
  );
}

/** wave 3 (DESIGN_WAVE3 §3.2): pages Google has not visited in the 3 weeks we watched them, each with its likely reasons as steps. */
function EscalatedPanel({ items, orgId, siteId, domain, member, freeze }: { items: IndexPage[]; orgId: string; siteId: string; domain: string; member: boolean; freeze: boolean }) {
  const ask = useAskedGoogle(orgId, siteId);
  return (
    <Panel
      icon={<TriangleAlert />}
      iconTone="warning"
      title={
        <span className="inline-flex flex-wrap items-center gap-2">
          {INDEX_ESCALATED.label}
          <span className="rounded-full bg-surface-2 px-2 text-xs font-semibold tabular text-ink-2">{n(items.length)}</span>
        </span>
      }
      description={INDEX_ESCALATED.meaning}
      flush
    >
      <ul className="divide-y divide-line border-t border-line">
        {items.map((p) => {
          const steps = indexEscalationSteps(p, { freeze });
          const st = askGoogleStatus(p);
          const canAsk = member && p.escalateWhy.includes('not_asked') && (st.state === 'none' || st.state === 'quiet' || st.state === 'lost');
          return (
            <InsightItem
              key={p.url}
              tone="warning"
              icon={<CircleDashed className="size-4" />}
              meta={<PageBadges st={{ tone: 'warning', label: 'Not visited after 3 weeks' }} p={p} />}
              title={<span className="break-all">{p.path}</span>}
              titleAttr={p.title || p.url}
              description={
                <>
                  {INDEX_ESCALATED_LEAD}
                  {st.text ? ` ${st.text}` : ''}
                  {steps.length > 0 && (
                    <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-ink">
                      {steps.map((x) => (
                        <li key={x.code}>
                          <span>{x.text}</span>{' '}
                          {x.guide && <GuideButton id={x.guide} vars={{ domain, pageUrl: p.url }} />}
                          {x.improve && member && (
                            <ButtonLink size="sm" variant="ghost" to={paths.tool(orgId, 'keyword', { siteId, prefill: { keyword: improveKeywordOf(p.title, p.url), existingPageUrl: p.url } })} icon={<ArrowRight className="size-4" />}>
                              Improve this page
                            </ButtonLink>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                  <PageChecks p={p} />
                </>
              }
              detail={<PageDetail p={p} orgId={orgId} siteId={siteId} />}
              detailLabel="Details and history"
              actionPosition="side"
              action={
                member ? (
                  <span className="flex flex-wrap items-center gap-1.5">
                    {canAsk && (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<CheckCircle2 className="size-4" />}
                        loading={ask.isPending && ask.variables === p.url}
                        onClick={() => ask.mutate(p.url, { onSuccess: () => toast.success(`Noted. ${indexPath(p.url)} is waiting for Google to read it.`), onError: (e) => toastError(e) })}
                      >
                        I asked Google
                      </Button>
                    )}
                    <PageTypeButton p={p} orgId={orgId} siteId={siteId} />
                  </span>
                ) : undefined
              }
            />
          );
        })}
      </ul>
    </Panel>
  );
}

function PageFacts({ p }: { p: IndexPage }) {
  const rows = [
    p.note ? { k: 'In short', v: p.note } : null,
    p.coverage ? { k: 'Google says', v: p.coverage } : null,
    p.httpStatus ? { k: 'Our visit', v: indexVisitLine(p) } : null,   // TR28-F M24: a redirect reads as one, never "answered 200"
    p.googleCanonical && p.googleCanonical !== p.url ? { k: 'Main version Google chose', v: p.googleCanonical } : null,
    p.pageCanonical && p.pageCanonical !== p.url ? { k: 'Main version the page names', v: p.pageCanonical } : null,
    p.mergeInto ? { k: 'Suggested to merge into', v: p.mergeInto } : null,
    p.lastCrawl ? { k: 'Google last read it', v: fmtDay(p.lastCrawl) } : null,
    p.nextCheckAt ? { k: 'Next check', v: fmtDay(p.nextCheckAt) } : null,
  ].filter((x): x is { k: string; v: string } => !!x);
  return (
    <div className="space-y-2">
      {rows.length > 0 && (
        <dl className="grid gap-1 sm:grid-cols-[max-content_minmax(0,1fr)] sm:gap-x-3">
          {rows.map((r) => (
            <div key={r.k} className="contents">
              <dt className="text-ink-3">{r.k}</dt>
              <dd className="break-all text-ink-2">{r.v}</dd>
            </div>
          ))}
        </dl>
      )}
      {p.linkFrom.length > 0 && (
        <div>
          <p className="font-medium text-ink">Link to it from these pages of yours in search</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {p.linkFrom.map((l) => (
              <li key={l.url} className="break-all">
                {l.title || l.url}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** The page's facts, and its history read only when asked for (closed details stay in the page, so nothing is read for rows nobody opens). */
function PageDetail({ p, orgId, siteId }: { p: IndexPage; orgId: string; siteId: string }) {
  const [want, setWant] = useState(false);
  const h = useIndexingHistory(orgId, siteId, want ? p.url : null);
  return (
    <div className="space-y-3">
      <PageFacts p={p} />
      <div>
        <p className="flex items-center gap-1.5 font-medium text-ink">
          <History className="size-3.5" aria-hidden /> History
        </p>
        {!want ? (
          <Button size="sm" variant="ghost" className="mt-1" onClick={() => setWant(true)}>
            Show what changed over time
          </Button>
        ) : h.isLoading ? (
          <p className="text-ink-3">Reading the history</p>
        ) : h.data?.status === 'ok' && h.data.history.length ? (
          <ul className="mt-1 space-y-0.5">
            {h.data.history.map((e) => (
              <li key={`${e.at}-${e.cause}`}>
                <span className="tabular text-ink-3">{fmtDay(e.at)}</span> · {e.label}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-3">{h.data?.status === 'unreadable' || h.isError ? 'The history could not be read just now.' : 'No change recorded yet.'}</p>
        )}
      </div>
    </div>
  );
}

const EVENT_STATUS: Record<GoogleEvent['status'], { tone: Tone; label: string }> = {
  rolling_out: { tone: 'warning', label: 'Rolling out' },
  complete: { tone: 'good', label: 'Finished' },
  changed: { tone: 'accent', label: 'Policy page changed' },
  other: { tone: 'neutral', label: 'Announced' },
};

function UpdatesPanel({ events, impacts, rolling }: { events: GoogleEvent[]; impacts: UpdateImpact[]; rolling: GoogleEvent | null }) {
  return (
    <Panel
      icon={<CalendarClock />}
      title="Google updates"
      description={rolling ? `${rolling.title} is rolling out` : events.length ? 'What Google announced, and what it did to your pages' : 'Nothing announced recently'}
      info="Read every day from Google's own Search Status Dashboard. Seven days after an update finishes we compare your pages before and after it."
      flush
    >
      {impacts.length > 0 && (
        <div className="space-y-3 border-t border-line px-5 py-4">
          {impacts.map((i) => (
            <div key={i.eventId} className="text-[13px] text-ink-2">
              <p className="font-medium text-ink">After {i.eventTitle}</p>
              <p>
                {n(i.dropped)} of your pages were shown less in Google search, {n(i.stable)} held and {n(i.gained)} were shown more
                {i.before.from && i.after.to ? ` (${fmtDay(i.before.from)} to ${fmtDay(i.before.to)} against ${fmtDay(i.after.from)} to ${fmtDay(i.after.to)})` : ''}.
                {i.note ? ` ${i.note}` : ''}
              </p>
              {i.rows.filter((r) => r.segment === 'dropped').length > 0 && (
                <ul className="mt-1 space-y-0.5">
                  {i.rows
                    .filter((r) => r.segment === 'dropped')
                    .slice(0, 8)
                    .map((r) => (
                      <li key={r.url} className="break-all">
                        {updateImpactLine(r)}
                      </li>
                    ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
      {events.length > 0 ? (
        <ShowAllList
          as="ul"
          items={events}
          limit={2}
          noun="updates"
          className="divide-y divide-line border-t border-line"
          toggleClassName="mx-5 mb-3"
          render={(e) => (
            <InsightItem
              key={e.id}
              tone={e.status === 'rolling_out' ? 'warning' : 'neutral'}
              icon={<CalendarClock className="size-4" />}
              meta={<StatusBadge tone={EVENT_STATUS[e.status].tone}>{EVENT_STATUS[e.status].label}</StatusBadge>}
              title={e.title}
              description={[e.startedAt ? `from ${fmtDay(e.startedAt)}` : '', e.endedAt ? `to ${fmtDay(e.endedAt)}` : ''].filter(Boolean).join(' ')}
              action={e.url ? <a className="text-[13px] text-accent-text underline" href={e.url} target="_blank" rel="noreferrer">Google&apos;s notice</a> : undefined}
              actionPosition="side"
            />
          )}
        />
      ) : (
        <p className="border-t border-line px-5 py-4 text-[13px] text-ink-3">No core or spam update was announced in the period we keep.</p>
      )}
    </Panel>
  );
}

function SettingsCard({ d, orgId, siteId }: { d: Pick<IndexingData, 'settings'>; orgId: string; siteId: string }) {
  return (
    <Panel
      icon={<Settings2 />}
      title="Settings"
      description="Free: it uses Google's data only, no credits."
      actions={
        <ButtonLink size="sm" variant="secondary" to={paths.site(orgId, siteId, 'settings/tracking')}>
          Change
        </ButtonLink>
      }
    >
      <dl className="grid gap-2 text-[13px] sm:grid-cols-2">
        <div>
          <dt className="text-ink-3">Daily index check</dt>
          <dd className="mt-0.5 font-medium text-ink">{d.settings.on ? 'On' : 'Off'}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1 text-ink-3">
            Pages checked with Google a day
            <InfoTip label="About the daily limit">Google allows 2,000 checks a day for each website, shared by every tool you use. We keep well under it so your other tools keep their share.</InfoTip>
          </dt>
          <dd className="mt-0.5 font-medium tabular text-ink">{n(d.settings.dailyCap)}</dd>
        </div>
      </dl>
    </Panel>
  );
}
