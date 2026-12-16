// Keyword-ladder page: "the climb" (rungs side by side, the main page last) and the panel of one page with its actions.
import { Fragment, useMemo, useState } from 'react';
import { ArrowDown, ArrowRight, ExternalLink as ExternalIcon, FileText, Flag, Inbox, Mountain, PenSquare, Play } from 'lucide-react';
import { compactNumber, confirmedDropOf, readMethodChanged, DRAFT_BY_HAND, googleReadingLine, googleResultLines, googleSearchLink, NO_RERUN_NEEDED, noPositionReason, type LadderDetail, type LadderPage } from '@seo/shared';
import { ButtonLink, Button } from '@/components/ui/button';
import { ExternalLink, KeyValue, Meter } from '@/components/ui/misc';
import { IconTile } from '@/components/insight';
import { Dialog } from '@/components/ui/overlay';
import { useOrgCtx, useSiteCtx } from '@/lib/context';
import { useCycleDay } from '@/lib/cycle-day';
import { paths } from '@/lib/paths';
import { cn, fmtDate } from '@/lib/utils';
import { Chips, Panel } from '../kit';
import { daysSince, sortByDate, urlPath } from '../format';
import { PositionHistoryCard } from '../history';
import { asPageType, PageStateBadge, PositionChange, positionWords, rungLabel } from './common';
import { BEFORE_PUBLISH_NOTE, pageGscText } from './rank-notes';
import type { WriteNowItem } from './WriteNowDialog';

/** RANK PROTECTION C1.3 (2026-12-15): a page's change since the last check; a fall is shown only when two readings confirm it (shared
 *  confirmedDropOf), so one low reading never shows as a drop on the climb. */
function pageChange(p: LadderPage): number | null {
  if (p.previousPosition == null || p.position == null || !(p.position > 0) || !(p.previousPosition > 0)) return null;
  if (readMethodChanged(p.history)) return null;   // RP C1.3: read another way than the check before: not compared
  const d = p.previousPosition - p.position;
  return d < 0 && !confirmedDropOf(p.history, { google: p.google ?? null }).drop ? null : d;   // RP fix-app2: with Google's figure, as the engine
}
import { TwoPagesNote } from '@/components/site/TwoPages';
import { RungTip } from '@/components/site/PageUpdate';

const RUNG_HINT: Record<number, string> = {
  1: 'easiest',
  2: 'medium',
  3: 'harder',
  4: 'the goal',
};

/** LADDER PACKAGE (2026-11-09): the buyer's stage of a rung's search, in plain words */
const STAGE_WORDS: Record<string, string> = {
  problem: 'People with a problem to solve',
  solution: 'People looking for a solution',
  compare: 'People comparing providers or options',
  hire: 'People ready to choose a provider',
  info: 'People learning about the topic',
};

/** One line under the keyword: where the page stands. */
function pageLine(p: LadderPage, onDay: string): string {
  switch (p.state) {
    case 'published':
      if (p.position == null) {
        // LT-TR-B1: a page checked already says why it has no position (the shared rule), never "First Google check" again
        const why = noPositionReason(p.history);
        return why && why.kind !== 'never' ? `Google position ${why.words}` : `First Google check ${onDay}`;
      }
      return p.position > 0 ? `Google position ${positionWords(p.position).replace('#', '')}` : positionWords(p.position);
    case 'waiting': {
      const d = daysSince(p.writtenAt);
      if (d == null) return p.needsFix ? 'Did not pass the quality check' : 'Ready to publish';
      return `Written ${d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`}${p.needsFix ? ', did not pass the quality check' : ''}`;
    }
    case 'writing':
      return 'Arrives in about 10 minutes';
    case 'gated':
      return 'Written once half the supporting pages are live';
    case 'set_aside':
      // R16: the keyword rule refused this planned page (a competitor's brand, a government portal, an off-topic search). CR23-L: the row's own
      // reason first (a repair can set a page aside for another reason than the keyword rule)
      return p.reason ? `Set aside: ${p.reason}` : 'Set aside: not a search to target (see the weekly content note)';
    case 'stopped':
      // review M5: the row's own reason first (a page can be stopped for another reason than our check)
      return p.reason ? `Stopped: ${p.reason}` : 'Stopped: our check advised against this page';
    case 'failed':
      return 'Its writing stopped without a result; the next page goes on';
    case 'merged':
      return 'Covered as a section of another page of this ladder';
    default:
      return p.pageType ? asPageType(p.pageType) : 'Planned';
  }
}

export function Climb({ ladder, onWrite }: { ladder: LadderDetail; onWrite: (i: WriteNowItem) => void }) {
  const [open, setOpen] = useState<LadderPage | null>(null);
  const day = useCycleDay();
  const columns = useMemo(() => {
    const m = new Map<number, LadderPage[]>();
    for (const p of ladder.pages ?? []) {
      const r = p.rung >= 4 ? 4 : Math.max(1, p.rung);
      m.set(r, [...(m.get(r) ?? []), p]);
    }
    return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([rung, pages]) => ({ rung, pages: [...pages].sort((a, b) => a.pageNo - b.pageNo) }));
  }, [ladder.pages]);

  return (
    <Panel
      icon={<Mountain />}
      title="The climb"
      description={
        columns.length === 1 && columns[0].rung === 4
          ? 'Only the main page for now: the search data has no supporting keywords for this topic yet. Select it for its details and what to do next.'
          : 'Easy pages first, the main page last. Every page links to the main page and makes it stronger. Select a page for its details and what to do next.'
      }
      flush
    >
      {!columns.length ? (
        <p className="px-5 pb-6 pt-3 text-sm text-ink-3">The plan has no pages yet. They appear here once the ladder plan arrives.</p>
      ) : (
        <div className="flex flex-col gap-2 px-5 pb-5 pt-1 lg:flex-row lg:items-stretch lg:gap-0">
          {columns.map((col, i) => {
            const main = col.rung === 4;
            const live = col.pages.filter((p) => p.state === 'published').length;
            return (
              <Fragment key={col.rung}>
                {i > 0 && (
                  <div className="flex shrink-0 items-center justify-center text-accent-text lg:w-9" aria-hidden>
                    <span className="flex size-6 items-center justify-center rounded-full bg-accent-soft">
                      <ArrowDown className="size-3.5 lg:hidden" />
                      <ArrowRight className="hidden size-3.5 lg:block" />
                    </span>
                  </div>
                )}
                <section aria-label={rungLabel(col.rung)} className={cn('min-w-0 flex-1 rounded-xl border p-3', main ? 'border-accent/40 bg-accent-soft/60' : 'border-line bg-surface-2/50')}>
                  <header className="mb-3 px-0.5">
                    <div className="flex items-center gap-2.5">
                      <IconTile size="sm" tone={main ? 'solid' : 'blue'}>
                        {main ? <Flag /> : <span className="font-display text-xs font-semibold">{col.rung}</span>}
                      </IconTile>
                      <div className="min-w-0 flex-1">
                        {/* CR26 fix round (review L9): the tip sits beside the heading, so the heading's name is only "Rung 2" */}
                        <div className="flex items-center gap-1">
                          <h4 className="text-sm font-semibold leading-tight text-ink">{rungLabel(col.rung)}</h4>
                          {!main && <RungTip className="-my-1" />}
                        </div>
                        <p className="text-xs text-ink-3">{RUNG_HINT[col.rung] ?? ''}</p>
                      </div>
                      <span className="whitespace-nowrap text-xs tabular text-ink-3">
                        <span className="font-semibold text-ink">{live}</span> of {col.pages.length} live
                      </span>
                    </div>
                    <Meter value={col.pages.length ? (live / col.pages.length) * 100 : 0} tone={live > 0 && live === col.pages.length ? 'good' : 'accent'} label={`${rungLabel(col.rung)}: pages live`} className="mt-2.5 h-1.5" />
                  </header>
                  <ul className="space-y-2">
                    {col.pages.map((p) => (
                      <li key={`${p.pageNo}-${p.keyword}`}>
                        <button
                          type="button"
                          onClick={() => setOpen(p)}
                          className="group/page w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-left shadow-card transition-[border-color,box-shadow,translate] duration-200 ease-brand hover:-translate-y-0.5 hover:border-line-strong hover:shadow-raised active:translate-y-0"
                        >
                          <PageStateBadge state={p.state} needsFix={p.needsFix} />
                          <span className="mt-1.5 flex items-start justify-between gap-2">
                            <span className="min-w-0 break-words text-sm font-medium leading-snug text-ink transition-colors duration-150 ease-brand group-hover/page:text-accent-text">{p.keyword}</span>
                            <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-ink-3 transition-[translate,color] duration-200 ease-brand group-hover/page:translate-x-0.5 group-hover/page:text-accent-text" aria-hidden />
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-3">
                            {pageLine(p, day.on)}
                            {p.state === 'published' && <PositionChange change={pageChange(p)} />}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              </Fragment>
            );
          })}
        </div>
      )}
      {open && <PagePanel page={open} ladder={ladder} onClose={() => setOpen(null)} onWrite={onWrite} />}
    </Panel>
  );
}

/**
 * CR23 (techand.ai 2026-11-23): what the ladder page panel's buttons start. Pure (tested). The rung's page plan decides the page: an improve
 * rung sends the page it improves (the panel said "Improves an existing page" while the button sent none, and the engine wrote a second page
 * for the search); `choice: 'new'` is "Write a separate page instead", sent with the page it is separate from.
 */
export function climbWriteItem(p: LadderPage, ladder: Pick<LadderDetail, 'id' | 'head'>, choice?: 'new'): WriteNowItem {
  const improves = p.action === 'improve' ? (p.existingPageUrl ?? '') : '';
  return {
    keyword: p.keyword,
    why: `Keyword ladder "${ladder.head}", ${p.rung >= 4 ? 'the main page' : `rung ${p.rung}`}`,
    pageType: p.pageType,
    existingPageUrl: choice === 'new' ? '' : improves,
    ladder: { id: ladder.id, rung: p.rung, head: ladder.head, pageNo: p.pageNo },
    ...(p.state === 'stopped' ? { writeAnyway: true } : {}),
    ...(choice === 'new' && improves ? { pageChoice: 'new' as const, insteadOf: improves } : {}),
  };
}

function PagePanel({ page: p, ladder, onClose, onWrite }: { page: LadderPage; ladder: LadderDetail; onClose: () => void; onWrite: (i: WriteNowItem) => void }) {
  const { org, can } = useOrgCtx();
  const { site } = useSiteCtx();
  const day = useCycleDay(site);
  const canWrite = can('member') && (p.state === 'planned' || p.state === 'gated' || p.state === 'stopped' || p.state === 'failed');
  const history = sortByDate(p.history ?? [], (h) => h.checkedAt);
  // CR23: the panel's "Improves <page>" and the buttons send the same page (all three: Write now, Write it anyway, Write it again)
  const improves = p.action === 'improve' ? (p.existingPageUrl ?? '') : '';
  const write = (choice?: 'new') => {
    onClose();
    onWrite(climbWriteItem(p, ladder, choice));
  };
  return (
    <Dialog
      open
      wide
      onOpenChange={(o) => !o && onClose()}
      title={p.keyword}
      description={`${rungLabel(p.rung)} of the keyword ladder "${ladder.head}"`}
      footer={
        <>
          {p.runId && (
            <ButtonLink to={paths.run(org.id, p.runId)} variant="ghost" size="sm" icon={<Play className="size-4" />}>
              Open the run
            </ButtonLink>
          )}
          {p.reportId && (
            <ButtonLink to={paths.report(org.id, p.reportId)} variant="secondary" size="sm" icon={<FileText className="size-4" />}>
              Open the page and files
            </ButtonLink>
          )}
          {/* 2026-10-23: a draft that needed edits is finished outside the app, so it is reported the same way (the live check names any
              bracket still on the page); the ladder page's keyword is its content-log keyword, so the check finds this draft */}
          {p.state === 'waiting' && can('member') && (
            <ButtonLink to={paths.tool(org.id, 'published', { siteId: site.id, prefill: { keyword: p.keyword } })} size="sm" variant={p.needsFix ? 'secondary' : 'primary'} icon={<Inbox className="size-4" />}>
              I published it
            </ButtonLink>
          )}
          {canWrite && improves && (
            <Button size="sm" variant="ghost" onClick={() => write('new')}>
              Write a separate page instead
            </Button>
          )}
          {canWrite && (
            <Button size="sm" variant={p.state === 'gated' || p.state === 'stopped' ? 'secondary' : 'primary'} icon={<PenSquare className="size-4" />} onClick={() => write()}>
              {p.state === 'stopped' ? 'Write it anyway' : p.state === 'failed' ? 'Write it again' : improves ? <span className="inline-block max-w-[14rem] truncate align-bottom" title={`Improve ${urlPath(improves)}`}>Improve {urlPath(improves)}</span> : 'Write now'}
            </Button>
          )}

          {p.state === 'published' && p.publishedUrl && (
            <a href={p.publishedUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1 rounded-lg px-3 text-[13px] font-medium text-accent-text hover:underline transition-colors duration-150 ease-brand">
              View the live page
              <ExternalIcon className="size-3.5" aria-hidden />
            </a>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <PageStateBadge state={p.state} needsFix={p.needsFix} />
          <span className="text-[13px] text-ink-3">{pageLine(p, day.on)}</span>
        </div>
        {p.state === 'waiting' && p.needsFix && (
          <div className="text-[13px] leading-snug text-ink-2">
            <p>The draft did not pass the quality check, so it is not ready to publish. {DRAFT_BY_HAND}. The page's report says what to do with each bracket. {NO_RERUN_NEEDED}</p>
            {(p.qaReasons?.length ?? 0) > 0 && (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-5 [overflow-wrap:anywhere]">
                {p.qaReasons!.slice(0, 3).map((r, i) => (
                  <li key={`${i}-${r.slice(0, 24)}`}>{r}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {p.state === 'gated' && (
          <p className="text-[13px] leading-snug text-ink-2">
            The main page waits until half of the supporting pages are live (or the main keyword already ranks in the top 30): supporting pages first make it much
            more likely to rank. You can still write it now.
          </p>
        )}
        {(p.state === 'stopped' || p.state === 'failed' || p.state === 'merged') && (
          <p className="text-[13px] leading-snug text-ink-2 [overflow-wrap:anywhere]">
            {p.reason || pageLine(p, day.on)}
            {p.state === 'stopped' && ' Nothing is written for it. If you want this page all the same, choose Write it anyway.'}
            {p.state === 'failed' && ' Nothing was written. If its run finishes after all, the page shows here as written; you can also write it again.'}
          </p>
        )}
        {p.why && p.state !== 'stopped' && p.state !== 'failed' && p.state !== 'merged' && p.state !== 'published' && (
          <p className="text-[13px] leading-snug text-ink-2 [overflow-wrap:anywhere]">
            <span className="font-medium text-ink">{p.action === 'improve' ? (improves ? `New version of ${urlPath(improves)}` : 'A new version of a page you have') : 'A new page'}:</span> {p.why}
          </p>
        )}
        {p.state === 'set_aside' &&
          (p.reason ? (
            <p className="text-[13px] leading-snug text-ink-2 [overflow-wrap:anywhere]">
              Set aside: {p.reason}. Nothing is written for it, and it is not tracked.{ladder.status === 'no_pages_left' ? ' To keep the ladder climbing, choose a way forward on this page.' : ''}
            </p>
          ) : (
            <p className="text-[13px] leading-snug text-ink-2">
              This page was planned before the keyword rule existed, and the rule refuses the search: it names another company, a government portal, or something
              your website does not sell. Nothing is written for it, and it is not tracked. The weekly content note gives the exact reason.
            </p>
          ))}
        {/* CR23 (client report 2026-11-23): another live page answers this page's search, and the step that makes them one page */}
        <TwoPagesNote url={p.publishedUrl || p.targetUrl} />
        <KeyValue
          items={[
            { label: 'Page type', value: p.pageType ? asPageType(p.pageType) : '-' },
            ...(p.volume != null ? [{ label: 'Searches a month', value: compactNumber(p.volume) }] : []),
            ...(p.kd != null ? [{ label: 'Difficulty (0-100)', value: String(p.kd) }] : []),
            ...(p.stage ? [{ label: 'Who searches it', value: STAGE_WORDS[p.stage] ?? p.stage }] : []),
            ...(p.supporting?.length ? [{ label: 'Also covers', value: <Chips items={p.supporting} max={8} /> }] : []),
            ...(p.publishedUrl
              ? [{ label: 'Live at', value: <ExternalLink href={p.publishedUrl}>{urlPath(p.publishedUrl)}</ExternalLink> }]
              : p.targetUrl
                ? [{ label: 'Planned address', value: <span className="break-all">{urlPath(p.targetUrl)}</span> }]
                : []),
            ...(p.writtenAt ? [{ label: 'Written', value: fmtDate(p.writtenAt) }] : []),
            ...(p.publishedAt ? [{ label: 'Published', value: fmtDate(p.publishedAt) }] : []),
            ...(p.position != null ? [{ label: 'Google position', value: positionWords(p.position) }] : []),
            ...(p.bestPosition != null && p.bestPosition > 0 ? [{ label: 'Best so far', value: positionWords(p.bestPosition) }] : []),
            ...(p.state === 'published' && p.gsc ? [{ label: 'In Search Console', value: pageGscText(p.gsc) }] : []),
          ]}
        />
        {p.state === 'published' && p.gsc && p.position === 0 && p.gsc.position != null && p.gsc.position <= 10 && p.gsc.impressions > 0 && (
          <p className="text-[13px] leading-snug text-ink-2">
            Search Console shows this page near the top for some searches, while our weekly check of {`"${p.keyword}"`} did not find it in the top 50: Search Console counts every search and place where Google showed the page, our check reads this one search in one place, desktop, not signed in.
          </p>
        )}
        {history.some((h) => h.beforePublish) && <p className="text-[12px] leading-snug text-ink-3">{BEFORE_PUBLISH_NOTE}</p>}
        <GoogleReading page={p} ladder={ladder} domain={site.domain} />
        {history.some((h) => h.position > 0) ? (
          <PositionHistoryCard title="Position over time" lines={[{ key: 'p', label: p.keyword, history }]} height={170} />
        ) : (
          history.length > 0 && (
            <p className="text-[13px] text-ink-3">
              Checked on Google {history.length === 1 ? 'once' : `${history.length} times`}, not in the top 50 yet. New pages usually need a few weeks after they go live.{p.state === 'published' && p.gsc ? ` Search Console: ${pageGscText(p.gsc)}.` : ''}
            </p>
          )
        )}
      </div>
    </Dialog>
  );
}

/**
 * prod 2026-11-11 (devaicon.com, "Google shows it on page one"): what our latest check of this keyword saw, so the client can compare it
 * with their own search: the top 10 with this website marked, where the website was on a computer and a phone, and a link that opens the
 * same search in the ladder's market. Shown once the keyword was checked.
 */
export function GoogleReading({ page: p, ladder, domain }: { page: LadderPage; ladder: Pick<LadderDetail, 'market'>; domain: string }) {
  const serp = p.serp;
  const link = googleSearchLink(p.keyword, ladder.market?.iso);
  if (!serp || p.position == null) return null;
  const lines = serp.features.unavailable ? [] : googleResultLines(serp.snapshot.top, domain);
  const where = ladder.market?.country ? `Google ${ladder.market.country}` : 'Google';
  const seen = serp.snapshot.at || serp.features.checkedAt;
  // a place outside the ten blue links is not a position, but it is where the client may have seen the website
  const f = serp.features;
  const also = f.unavailable ? [] : [f.featuredSnippet.ours === true && 'the featured answer at the top', f.aiOverview.citesUs === true && 'the AI Overview', f.localPack.ours === true && 'the map results'].filter((x): x is string => !!x);
  return (
    <div className="space-y-2 rounded-lg border border-line bg-surface-2 px-3 py-2.5">
      <p className="text-[13px] font-medium text-ink">
        What Google showed in our check{seen ? ` on ${fmtDate(seen)}` : ''} ({where}, computer, not signed in)
      </p>
      {lines.length > 0 && (
        <ol className="space-y-1" aria-label="The top results of our check">
          {lines.map((t) => (
            <li key={`${t.position}|${t.site}`} className={cn('flex gap-2 text-[13px]', t.ours ? 'font-medium text-ink' : 'text-ink-2')}>
              <span className="tabular w-5 shrink-0 text-right text-ink-3">{t.position}</span>
              <span className="min-w-0 truncate" title={t.title || t.site}>
                {t.title || t.site} <span className="text-ink-3">({t.site}{t.ours ? ', your website' : ''})</span>
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="text-[13px] text-ink-2">{googleReadingLine({ position: p.position, mobile: serp.mobile })}</p>
      {also.length > 0 && <p className="text-[13px] text-ink-2">Google also showed your website in {also.join(' and ')} of this search.</p>}
      {link && (
        <p className="text-[12px] leading-snug text-ink-3">
          <ExternalLink href={link}>Open this search on Google</ExternalLink>. Use a private window: signed in, Google tailors results to you, your place and the pages you
          visited, so your own website often shows higher than it does for a new visitor. A longer search, such as one with your city or country in it,
          is a different search with its own results.
        </p>
      )}
    </div>
  );
}
