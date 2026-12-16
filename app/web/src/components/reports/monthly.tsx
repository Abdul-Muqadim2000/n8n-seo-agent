import type { ReactNode } from 'react';
import {
  Award,
  Bot,
  CalendarCheck,
  CircleCheck,
  FileSearch,
  Info,
  Link2,
  MousePointerClick,
  PenLine,
  RefreshCw,
  Rocket,
  Send,
  TrendingDown,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import { readMonthlySummary, type MonthlySummary, type MonthlySummaryItem, type ReportDetail } from '@seo/shared';
import { CountUp, HeroStat, IconTile, Stagger, type IconTileTone } from '@/components/insight';
import { cn } from '@/lib/utils';
import { ReportHero } from './visuals';
import { GenericReport } from './simple';

/**
 * R1 (launch gaps 2026-12-16): the monthly client summary, "what we did this month and what it won".
 *
 * One document, drawn the same in the app, on a share link and on paper (A4): a heading block, What we did, What it won, Worth knowing,
 * and About these figures. It uses no company context (the share page has none) and no hero on paper or on the share page (the hero's
 * watermark is ours, and a client's page carries the client's mark). Every figure shows its source and its days; the words come from
 * the composer (`@seo/shared` monthly-summary.ts), never from this file.
 */

const ICON: Record<string, ReactNode> = {
  pages_written: <PenLine />,
  pages_published: <Rocket />,
  pages_improved: <RefreshCw />,
  technical: <Wrench />,
  issues_fixed: <Wrench />,
  links_pursued: <Send />,
  ai_tracked: <Bot />,
  client_steps: <CircleCheck />,
  search: <MousePointerClick />,
  search_down: <TrendingDown />,
  rank_top3: <Award />,
  rank_top10: <TrendingUp />,
  rank_fell: <TrendingDown />,
  new_links: <Link2 />,
  ai_named: <Bot />,
  indexed: <FileSearch />,
};

const toneOf = (item: MonthlySummaryItem, watch: boolean): IconTileTone => (watch ? 'warning' : item.tone === 'good' ? 'good' : 'blue');

function SummaryItem({ item, watch = false }: { item: MonthlySummaryItem; watch?: boolean }) {
  return (
    <li className="flex gap-3.5 rounded-xl border border-line bg-surface-1 p-4 shadow-card [break-inside:avoid] print:shadow-none">
      <IconTile tone={toneOf(item, watch)} size="sm" className="mt-0.5 shrink-0">
        {ICON[item.id] ?? <Info />}
      </IconTile>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <h4 className="text-[14px] font-semibold text-ink">{item.title}</h4>
          <span className="font-display text-xl font-semibold tabular text-ink">
            <CountUp value={item.value} format={(v) => Math.round(v).toLocaleString('en-GB')} />
          </span>
        </div>
        <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{item.text}</p>
        {item.items && item.items.length > 0 && (
          <ul className="mt-2 space-y-1 text-[13px]">
            {item.items.map((l, i) => (
              <li key={`${l.label}-${i}`} className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                {l.url ? (
                  <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="min-w-0 font-medium text-accent-text [overflow-wrap:anywhere] hover:underline">
                    {l.label}
                  </a>
                ) : (
                  <span className="min-w-0 font-medium text-ink [overflow-wrap:anywhere]">{l.label}</span>
                )}
                {l.note && <span className="text-ink-3">{l.note}</span>}
              </li>
            ))}
            {item.more ? <li className="text-ink-3">and {item.more.toLocaleString('en-GB')} more</li> : null}
          </ul>
        )}
        <p className="mt-2.5 font-mono text-[11px] leading-relaxed text-ink-3">
          Source: {item.source} · {item.period}
        </p>
      </div>
    </li>
  );
}

function Group({ id, title, description, items, watch }: { id: string; title: string; description: string; items: MonthlySummaryItem[]; watch?: boolean }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby={id} className="[break-inside:auto]">
      <h3 id={id} className="font-display text-lg font-semibold tracking-[-0.01em] text-ink">
        {title}
      </h3>
      <p className="mt-0.5 mb-3 text-[13px] text-ink-3">{description}</p>
      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 print:grid-cols-2">
        {items.map((it) => (
          <SummaryItem key={it.id} item={it} watch={watch} />
        ))}
      </ul>
    </section>
  );
}

/**
 * The summary as a document. `heading`: 'always' on the share page; 'print' in the app, where the hero above says the same on screen.
 */
export function MonthlySummaryDocument({ summary, heading = 'always', className }: { summary: MonthlySummary; heading?: 'always' | 'print'; className?: string }) {
  const empty = !summary.did.length && !summary.won.length && !summary.watch.length;
  return (
    <article className={cn('alv-print-a4 space-y-7', className)} aria-label={`Monthly summary, ${summary.monthLabel}`}>
      <header className={cn('border-b border-line pb-4', heading === 'print' && 'hidden print:block')}>
        <p className="inline-flex items-center gap-1.5 font-mono text-[12px] tracking-[0.02em] text-accent-text uppercase">
          <CalendarCheck className="size-4" aria-hidden /> {summary.final ? 'Monthly summary' : 'Monthly summary so far'} · {summary.domain}
        </p>
        <h2 className="mt-1 font-display text-2xl font-semibold tracking-[-0.02em] text-ink">{summary.final ? summary.monthLabel : summary.period.label}</h2>
        <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-ink-2">{summary.headline}</p>
      </header>

      {empty ? (
        <p className="text-[14px] text-ink-2">
          Nothing was recorded for this website in these days yet: no page written or published, no check, no result to report. The summary fills in as the work runs.
        </p>
      ) : (
        <>
          <Group id="msum-did" title="What we did" description={`The work on ${summary.domain}, ${summary.period.label}.`} items={summary.did} />
          <Group id="msum-won" title="What it won" description="Results measured in the same days. They are listed next to the work, not claimed as caused by it." items={summary.won} />
          <Group id="msum-watch" title="Worth knowing" description="Results that went the other way, so nothing is hidden." items={summary.watch} watch />
        </>
      )}

      {(summary.notes.length > 0 || summary.method.length > 0) && (
        <section aria-labelledby="msum-about" className="rounded-xl border border-line bg-surface-2/60 p-4 [break-inside:avoid]">
          <h3 id="msum-about" className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
            <Info className="size-4 text-ink-3" aria-hidden /> About these figures
          </h3>
          {summary.notes.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-ink-2">
              {summary.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
          {summary.method.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px] text-ink-3">
              {summary.method.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </section>
      )}
    </article>
  );
}

const valueOf = (list: MonthlySummaryItem[], ...ids: string[]) => list.filter((i) => ids.includes(i.id)).reduce((t, i) => t + i.value, 0);

/** The report view in the app (and the agency portal): the ink hero on screen, the document below (with its own heading on paper). */
export function MonthlySummaryReport({ report }: { report: ReportDetail }) {
  const summary = readMonthlySummary(report.payload);
  if (!summary) return <GenericReport report={report} />;
  const live = valueOf(summary.did, 'pages_published', 'pages_improved');
  const moved = valueOf(summary.won, 'rank_top3', 'rank_top10');
  const clicks = summary.won.find((i) => i.id === 'search') ?? summary.watch.find((i) => i.id === 'search_down');
  return (
    <Stagger className="space-y-6">
      <div data-print-hide>
        <ReportHero
          report={report}
          eyebrow={summary.final ? summary.monthLabel : `so far, ${summary.period.label}`}
          title={summary.headline}
          description={summary.final ? `${summary.period.label}. Share it with the Share button, or save it as a PDF.` : 'The month is not over yet. The whole month\'s summary is made early next month, once the search figures for the whole month are in.'}
          stats={
            <>
              <HeroStat label="Pages written" value={<CountUp value={valueOf(summary.did, 'pages_written')} />} />
              <HeroStat label="Pages live" value={<CountUp value={live} />} />
              <HeroStat label="Searches onto page one" value={<CountUp value={moved} />} hint="confirmed by two checks in a row" />
              {clicks ? <HeroStat label="Clicks from Google" value={<CountUp value={clicks.value} format={(v) => Math.round(v).toLocaleString('en-GB')} />} hint={clicks.period} /> : null}
            </>
          }
        />
      </div>
      <MonthlySummaryDocument summary={summary} heading="print" />
    </Stagger>
  );
}
