import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import type { UseQueryResult } from '@tanstack/react-query';
import { CalendarClock, FlaskConical, History, ListChecks, MousePointerClick, SearchX, TrendingUp, TriangleAlert, Unplug } from 'lucide-react';
import { changePct, compactNumber, SNIPPET_OPEN, titleWord, type ClickPage, type ClicksData, type SnippetChangeView, type ClicksAnswer } from '@seo/shared';
import { GuideButton } from '@/components/guide';
import { CollapsePanel, Collapsible, CountUp, DisclosureButton, HeroStat, IconTile, Stagger, SummaryHero } from '@/components/insight';
import { ChangeVerdict } from '@/components/insight/verdict';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Callout, EmptyState } from '@/components/ui/feedback';
import { ExternalLink } from '@/components/ui/misc';
import { ShowAllList } from '@/components/ui/show-all';
import { errorMessage } from '@/lib/api';
import {
  CAUSE_TEXT,
  changeParts,
  clicksAnswer,
  clicksNotes,
  estimated,
  inOrder,
  lastCheckText,
  NOT_PROOF,
  notWinnableRows,
  openLabel,
  resultText,
  rowSentence,
  startsOpen,
  STATUS_CHIP,
  togetherText,
  VERDICT,
} from '@/lib/click-rate';
import { paths } from '@/lib/paths';
import { fmtDate, fmtDateTime } from '@/lib/utils';
import { fmtRange, urlPath } from './format';
import { Panel, useSitePage } from './kit';
import { PutBack, SnippetWork } from './snippet-change';
import { HeroEyebrow } from './visuals';

// CLICKS TO WIN (2026-12-27, app/docs/CLICK_RATE.md W): the second tab of Search & traffic. Top to bottom: why clicks moved, the pages that
// could get more, the showings no title can win, and what became of each change. Off (and a trial, for a client) never reaches this file.

export function ClicksTab({ d, q }: { d: ClicksData; q?: Pick<UseQueryResult<ClicksAnswer, unknown>, 'isError' | 'error' | 'refetch'> }) {
  return (
    <Stagger className="space-y-6">
      {d.mode === 'shadow' && (
        <Callout tone="info" title="Trial: only platform admins see this tab">
          The client sees the page as it was. Switch it on in the website settings, under Tracking.
        </Callout>
      )}
      {q?.isError && (
        <Callout
          tone="warning"
          title="These figures could not be refreshed"
          action={
            <Button size="sm" variant="secondary" onClick={() => void q.refetch()}>
              Try again
            </Button>
          }
        >
          {errorMessage(q.error)} You see the last ones we loaded.
        </Callout>
      )}
      {d.stale && d.accessLost && (
        <Callout tone="warning" title="We cannot read Search Console for the whole website" action={<Connect label="Connect it again" />}>
          {d.fetchedAt ? `You see the reading of ${fmtDateTime(d.fetchedAt)}.` : 'You see an older reading.'} Either our access ended, or it covers only one folder of the website. Give us access to the property of the whole website and the readings go on.
        </Callout>
      )}
      {d.stale && !d.accessLost && (
        <Callout tone="warning" title="The last reading of Google's figures did not work">
          {d.fetchedAt ? `You see the reading of ${fmtDateTime(d.fetchedAt)}.` : 'You see an older reading.'} We try again by ourselves.
        </Callout>
      )}
      {d.empty ? (
        <NoReading why={d.empty} />
      ) : (
        <>
          <Answer d={d} />
          <PageList d={d} />
          <NotWinnable d={d} />
        </>
      )}
      <Finished d={d} />
    </Stagger>
  );
}

function Connect({ label }: { label: string }) {
  const { site, can, page } = useSitePage();
  return (
    <span className="flex flex-wrap items-center gap-2">
      {can('admin') && (
        <ButtonLink to={page('settings/verification')} size="sm">
          {label}
        </ButtonLink>
      )}
      <GuideButton id="search-console-access" vars={{ domain: site.domain }} />
    </span>
  );
}

function NoReading({ why }: { why: Exclude<ClicksData['empty'], ''> }) {
  const { site } = useSitePage();
  const connect = <Connect label={why === 'expired' ? 'Connect it again' : 'Connect Search Console'} />;
  const T: Record<typeof why, { icon: ReactNode; title: string; text: string; action?: ReactNode }> = {
    not_connected: { icon: <Unplug className="size-5" />, title: 'Search Console is not connected', text: 'We read your clicks and showings from Google Search Console. Once it is connected, this page shows where your next clicks can come from.', action: connect },
    expired: { icon: <Unplug className="size-5" />, title: 'We cannot read Search Console for the whole website', text: `Google does not let us read the figures of ${site.domain}. Either our access ended, or it covers only one folder of the website. Give us access to the property of the whole website and the readings go on.`, action: connect },
    first_reading: { icon: <CalendarClock className="size-5" />, title: 'The first reading is on its way', text: "We read Google's figures once a week. The first answer shows here after the next reading; there is nothing you need to do." },
    no_data: { icon: <SearchX className="size-5" />, title: 'Google has no search figures for this website yet', text: 'Google showed your pages too rarely in the last weeks to report anything. The figures appear here as soon as it does.' },
  };
  const t = T[why];
  return (
    <Card>
      <EmptyState icon={t.icon} title={t.title} description={t.text} action={t.action} />
    </Card>
  );
}

// ---------- why clicks moved ----------

function Answer({ d }: { d: ClicksData }) {
  const a = clicksAnswer(d);
  const c = d.change;
  const notes = clicksNotes(d);
  const parts = changeParts(d);
  // the kit's own test: a difference it calls steady is never coloured as a rise or a fall
  const test = c?.main === 'steady' ? 'noise' : c?.main === 'no_clicks' ? 'untested' : 'real';
  return (
    <div className="space-y-3">
      <SummaryHero
        tone="blue"
        eyebrow={
          <HeroEyebrow tag="Google Search Console">
            {d.period ? fmtRange(d.period.start, d.period.end) : 'Latest reading'}
            {d.previous ? `, compared with ${fmtRange(d.previous.start, d.previous.end)}` : ''}
          </HeroEyebrow>
        }
        title={a.title}
        description={a.detail}
        stats={
          c ? (
            <>
              <HeroStat label="Clicks" value={<CountUp value={c.clicks.cur} format={compactNumber} />} delta={c.clicks.prev ? <ChangeVerdict value={changePct(c.clicks.cur, c.clicks.prev)} test={test} /> : undefined} hint={`Before: ${compactNumber(c.clicks.prev)}`} />
              <HeroStat label="Times shown in Google" value={<CountUp value={c.impressions.cur} format={compactNumber} />} hint={`Before: ${compactNumber(c.impressions.prev)}`} />
              {d.deepShare != null && <HeroStat label="Shown on page 3 or deeper" value={`${Math.round(d.deepShare * 100)}%`} hint="Share of the times shown" />}
              {d.hiddenShare != null && <HeroStat label="Clicks without a named search" value={`${Math.round(d.hiddenShare * 100)}%`} hint="Google keeps these searches to itself" />}
            </>
          ) : undefined
        }
      />
      {(notes.length > 0 || parts.length > 0) && (
        <Card className="space-y-2 px-5 py-4">
          {notes.map((n) => (
            <p key={n} className="text-sm leading-relaxed text-ink-2">
              {n}
            </p>
          ))}
          {parts.length > 0 && (
            <Collapsible label="What the change is made of">
              <dl className="mt-2 max-w-xl divide-y divide-line text-[13px]">
                {parts.map((p) => (
                  <div key={p.label} className="flex items-baseline justify-between gap-4 py-1.5">
                    <dt className="text-ink-2">{p.label}</dt>
                    <dd className="shrink-0 tabular text-ink">{p.clicks} clicks</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-1 text-xs text-ink-3">Estimates: the split uses the clicks each place usually earns.</p>
            </Collapsible>
          )}
        </Card>
      )}
    </div>
  );
}

// ---------- where the next clicks are ----------

function PageList({ d }: { d: ClicksData }) {
  // a card in Recommendations or Needs you leads to one page of this list
  const [params] = useSearchParams();
  const { key } = useLocation();
  const target = params.get('page') ?? '';
  const past = (id: string) => d.pages.findIndex((p) => p.id === id) >= 5;
  // the row a person works on stays on the screen when a step moves it down the list
  const [working, setWorking] = useState('');
  const reveal = [past(target) ? `${target} ${key}` : '', past(working) ? working : ''].join('|').replace(/^\|$/, '');
  return (
    <Panel
      title="Where your next clicks can come from"
      icon={<ListChecks />}
      description="One line per page: first those that wait for you, then the most promising. Clicks now are Google's figures for the searches a title or a better place can win; clicks it could win are our estimate for 28 days."
      info="We compare each page with what this website usually earns at the same places in Google. Searches for your own name, for other companies and requests typed to an AI assistant are left out first."
      flush
    >
      {d.pages.length ? (
        <ShowAllList as="ul" className="divide-y divide-line border-t border-line" toggleClassName="m-4 mt-3" noun="pages" items={d.pages} reveal={reveal} render={(p) => <PageRow key={p.id} p={p} d={d} linked={p.id === target ? key : ''} onWork={setWorking} />} />
      ) : (
        <EmptyState icon={<MousePointerClick className="size-5" />} title="No page stands out" description="Your pages get about the clicks their places usually earn, or Google shows them too rarely to tell. We look again every week." />
      )}
    </Panel>
  );
}

const Figure = ({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) => (
  <div className="min-w-0">
    <dt className="text-xs text-ink-3">{label}</dt>
    <dd className="mt-0.5 text-sm font-medium text-ink [overflow-wrap:anywhere]">
      {value}
      {hint && <span className="ml-1 text-xs font-normal text-ink-3">{hint}</span>}
    </dd>
  </div>
);

/**
 * After a step the button that was pressed is often gone, and the row says something else. The row's heading then takes the focus (only when
 * nothing else has it) and the new state is said once, in a region that is always there. A change nobody asked for here is said, never focused.
 */
function useRowNews(p: ClickPage) {
  const heading = useRef<HTMLParagraphElement>(null);
  const acted = useRef(false);
  const [tick, setTick] = useState(0);
  const c = p.change;
  const state = `${c?.id ?? ''} ${c?.status ?? ''} ${c?.lastCheck?.at ?? ''}`;
  const seen = useRef(state);
  const [said, setSaid] = useState('');
  const news = c?.lastCheck && c.lastCheck.at !== c.approvedAt ? `${lastCheckText(c.lastCheck, fmtDateTime(c.lastCheck.at), { measuring: c.status === 'testing', title: titleWord(c) }).text} ${rowSentence(p)}` : rowSentence(p);
  useEffect(() => {
    if (seen.current !== state) {
      seen.current = state;
      setSaid(news);
    }
    if (!acted.current) return;
    // a dialog gives the focus back when it is gone from the page: look after that
    const t = setTimeout(() => {
      acted.current = false;
      if (!document.activeElement || document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
    }, 300);
    return () => clearTimeout(t);
  }, [state, tick, news]);
  return { heading, said, onActed: () => { acted.current = true; setTick((n) => n + 1); } };
}

/** `linked`: a link on another page led to this row (a new value for every visit) */
export function PageRow({ p, d, linked = '', onWork }: { p: ClickPage; d: Pick<ClicksData, 'optionsCredits' | 'canApprove' | 'mode'>; linked?: string; onWork?: (id: string) => void }) {
  const [open, setOpen] = useState(startsOpen(p) || !!linked);
  const { heading, said, onActed } = useRowNews(p);
  useEffect(() => {
    if (!linked) return;
    setOpen(true);
    heading.current?.scrollIntoView({ block: 'center' });
    heading.current?.focus({ preventScroll: true });
  }, [linked, heading]);
  const chip = p.change ? STATUS_CHIP[p.change.status] : null;
  const panel = `click-page-${p.id}`;
  return (
    <li id={`page-${p.id}`} className="scroll-mt-20 px-5 py-4" onClickCapture={() => onWork?.(p.id)}>
      <div className="flex items-start gap-3">
        <IconTile tone="blue" size="sm" className="mt-0.5 max-sm:hidden">
          {p.kind === 'ranking' ? <TrendingUp /> : <MousePointerClick />}
        </IconTile>
        <div className="min-w-0 flex-1">
          {chip && (
            <div className="mb-1.5">
              <StatusBadge tone={chip.tone}>{chip.label}</StatusBadge>
            </div>
          )}
          <p ref={heading} tabIndex={-1} className="rounded-sm text-sm font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
            {rowSentence(p)}
          </p>
          <p role="status" className="sr-only">
            {said}
          </p>
          <p className="mt-0.5 text-[13px] leading-snug text-ink-2 [overflow-wrap:anywhere]">
            {p.title && <span>{p.title} · </span>}
            <ExternalLink href={p.url}>{urlPath(p.url) || p.url}</ExternalLink>
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 md:grid-cols-4">
            <Figure label="Clicks now" value={compactNumber(p.clicks)} />
            <Figure label="Could win" value={estimated(p.clicksToWin)} hint={p.clicksToWin > 0 ? 'more (estimate)' : undefined} />
            <Figure label="Average position" value={p.position > 0 ? p.position.toFixed(1) : '-'} />
            <Figure label="Main search" value={p.mainSearch || '-'} />
          </dl>
          <DisclosureButton open={open} onToggle={() => setOpen(!open)} controls={panel} label={openLabel(p)} openLabel="Close" className="mt-3 max-md:min-h-10" />
        </div>
      </div>
      <CollapsePanel open={open} id={panel} className="sm:pl-11">
        {/* a little room, so focus rings are not clipped by the sliding panel */}
        <div className="space-y-5 p-1 pt-3">
          <Why p={p} />
          {p.kind === 'ranking' ? <MoveUp p={p} /> : <SnippetWork page={p} optionsCredits={d.optionsCredits} canApprove={d.canApprove} trial={d.mode === 'shadow'} onActed={onActed} />}
        </div>
      </CollapsePanel>
    </li>
  );
}

function Why({ p }: { p: ClickPage }) {
  return (
    <div className="space-y-3">
      <div className="space-y-1.5 text-[13px] leading-relaxed text-ink-2 [overflow-wrap:anywhere]">
        {p.kind === 'snippet' && <p className="text-ink">{CAUSE_TEXT[p.cause] ?? CAUSE_TEXT.not_checked}</p>}
        {p.evidence.map((e, i) => (
          <p key={i}>{e}</p>
        ))}
        {p.kind === 'snippet' && p.usualClicks > 0 && <p>{`At these places this website usually earns ${estimated(p.usualClicks)} clicks in 28 days (estimate); for the same searches this page got ${compactNumber(p.clicks)}.${p.allClicks > p.clicks ? ` Counting every search, also those for your own name, it got ${compactNumber(p.allClicks)}.` : ''}`}</p>}
      </div>
      {p.searches.length > 0 && (
        <Collapsible label={`See the searches (${p.searches.length})`}>
          <div className="mt-2 overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-left text-[13px]">
              <caption className="sr-only">Searches this page is found for</caption>
              <thead className="bg-surface-2 text-xs text-ink-3">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Search</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Clicks</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Shown</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Position</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {p.searches.map((s) => (
                  <tr key={s.query}>
                    <td className="min-w-40 px-3 py-2 text-ink [overflow-wrap:anywhere]">{s.query}</td>
                    <td className="px-3 py-2 text-right tabular text-ink-2">{compactNumber(s.clicks)}</td>
                    <td className="px-3 py-2 text-right tabular text-ink-2">{compactNumber(s.impressions)}</td>
                    <td className="px-3 py-2 text-right tabular text-ink-2">{s.position.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Collapsible>
      )}
    </div>
  );
}

/** A page shown too low: a title cannot help there, so the row leads to the work that exists. Links only, nothing here costs anything. */
function MoveUp({ p }: { p: ClickPage }) {
  const { org, site, can, page, tool } = useSitePage();
  if (p.hold)
    return (
      <Callout tone="info" title="Nothing can be started for this page now">
        {p.hold}
      </Callout>
    );
  return (
    <div className="space-y-2.5">
      <p className="text-sm text-ink-2">A new title does not help a page that people do not reach. These move it up:</p>
      <div className="flex flex-wrap items-center gap-2">
        {can('member') && (
          <ButtonLink to={tool('keyword', { keyword: p.mainSearch, existingPageUrl: p.url })} size="sm" variant="secondary">
            Improve the page
          </ButtonLink>
        )}
        {can('member') && (
          <ButtonLink to={paths.newLadder(org.id, site.id, { keyword: p.mainSearch })} size="sm" variant="secondary">
            Plan a keyword ladder
          </ButtonLink>
        )}
        {can('viewer') && (
          <ButtonLink to={page('links')} size="sm" variant="secondary">
            Link building
          </ButtonLink>
        )}
        {can('viewer') && (
          <ButtonLink to={page('indexing')} size="sm" variant="secondary">
            Pages in Google
          </ButtonLink>
        )}
        <GuideButton id="improve-ranking-page" />
      </div>
      <p className="text-xs text-ink-3">These open other pages of the app. Anything that costs credits shows its price there before it starts.</p>
    </div>
  );
}

// ---------- what no title can win ----------

function NotWinnable({ d }: { d: ClicksData }) {
  const n = d.notWinnable;
  if (!n.prompts && !n.otherBrand && !n.aiAnswers) return null;
  return (
    <Panel title="Times shown that no title can win" icon={<SearchX />} iconTone="neutral" description="We count these and leave them out of the estimates above. They are not clicks you lost.">
      <dl className="divide-y divide-line">
        {notWinnableRows(n).map((r) => (
          <div key={r.label} className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:gap-6">
            <dt className="shrink-0 text-sm font-medium text-ink sm:w-64">{r.label}</dt>
            <dd className="min-w-0 text-[13px] leading-snug text-ink-2">
              <span className="font-medium tabular text-ink">{r.count}</span>. {r.why}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

// ---------- finished changes ----------

function Finished({ d }: { d: ClicksData }) {
  if (!d.finished.length) return null;
  return (
    <Panel title="Finished changes" icon={<History />} description="What happened after each new title and description went live" flush>
      {d.together && (
        <p className="flex items-start gap-2 border-t border-line px-5 py-3 text-sm leading-relaxed text-ink">
          <FlaskConical className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
          <span className="min-w-0">{togetherText(d.together)}</span>
        </p>
      )}
      <ShowAllList as="ul" className="divide-y divide-line border-t border-line" toggleClassName="m-4 mt-3" noun="changes" items={inOrder(d.finished)} render={(c) => <FinishedRow key={c.id} c={c} d={d} />} />
    </Panel>
  );
}

function FinishedRow({ c, d }: { c: SnippetChangeView; d: ClicksData }) {
  const r = c.result;
  const v = r ? VERDICT[r.verdict] : null;
  const page = d.pages.find((p) => p.url === c.url);
  const change = page?.change;
  const [params, setParams] = useSearchParams();
  const goTo = () => {
    const next = new URLSearchParams(params);
    next.set('page', page!.id);
    setParams(next, { replace: true });
  };
  // one change at a time. A hold stops new texts, never the way back
  const made = change?.restoresId === c.id && (change.status === 'proposed' || change.status === 'approved');
  const wait = change && change.id !== c.id && SNIPPET_OPEN.includes(change.status) ? 'Another change of this page is still open. Finish it first.' : null;
  const judged = !!r && (r.verdict === 'up' || r.verdict === 'down');
  return (
    <li className="space-y-2 px-5 py-4">
      <div className="flex flex-wrap items-center gap-2">
        {v && <StatusBadge tone={v.tone}>{v.label}</StatusBadge>}
        {r && !r.clean && (
          <Badge tone="warning" icon={<TriangleAlert className="size-3" aria-hidden />}>
            Not a clean test
          </Badge>
        )}
        {c.restoresId && <Badge>Earlier text put back</Badge>}
        <span className="text-xs text-ink-3">{c.liveAt ? `Live since ${fmtDate(c.liveAt)}` : `Started ${fmtDate(c.createdAt)}`}</span>
      </div>
      <p className="text-sm font-medium leading-snug text-ink [overflow-wrap:anywhere]">
        {c.chosen?.title || 'New title'} <span className="font-normal text-ink-3">(before: {c.before.title || 'no title'})</span>
      </p>
      <p className="text-[13px]">
        <ExternalLink href={c.url}>{urlPath(c.url) || c.url}</ExternalLink>
      </p>
      <p className="text-[13px] leading-relaxed text-ink-2">
        {r ? resultText(r) : 'No result was kept for this change.'}
        {r && r.verdict !== 'not_tested' ? ` ${compactNumber(r.before.clicks)} ${r.before.clicks === 1 ? 'click' : 'clicks'} in the ${r.days} days before, ${compactNumber(r.after.clicks)} in the ${r.days} days after.` : ''}
        {judged ? ` ${NOT_PROOF}` : ''}
      </p>
      {r && !r.clean && r.reasons.length > 0 && (
        <div className="text-[13px] leading-snug text-ink-2">
          <p>Something else happened in the same weeks, so read this result with care:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {r.reasons.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      {(r?.notes ?? []).map((x) => (
        <p key={x} className="text-[13px] leading-snug text-ink-3">
          {x}
        </p>
      ))}
      {d.canApprove && made && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-ink-2">
          <span>{change.status === 'proposed' ? 'The earlier text is ready. Approve it in the list above, then put it on your website.' : 'The earlier text is approved. Copy it from the list above and put it on your website.'}</span>
          <Button size="sm" variant="secondary" onClick={goTo}>
            Go to the page
          </Button>
        </div>
      )}
      {d.canApprove && !made && <PutBack id={c.id} before={c.before} wait={wait} variant={r?.verdict === 'down' && r.clean && !c.restoresId ? 'primary' : 'secondary'} onActed={() => page && goTo()} />}
    </li>
  );
}

