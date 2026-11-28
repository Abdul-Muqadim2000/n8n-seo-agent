import type { ReactNode } from 'react';
import { AlertTriangle, BadgeCheck, BarChart3, Bot, CalendarClock, CheckCircle2, CircleMinus, Coins, Eye, FileText, Gauge, Globe, Link2, ListOrdered, MessageSquareQuote, MessagesSquare, PieChart, Search, ShieldCheck, Smile, Sparkles, Users, XCircle } from 'lucide-react';
import { AI_ENGINES, AI_RANK_EXECUTOR_TEXT, plural, aiAlertsOf, aiRankReportOf, aiRankStatusText, questionWin, type AiRankReport, type ReportDetail } from '@seo/shared';
import { fmtDateTime } from '@/lib/utils';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Callout } from '@/components/ui/feedback';
import { ExternalLink } from '@/components/ui/misc';
import { ChangeVerdict } from '@/components/insight/verdict';
import { simplifyOn } from '@/lib/flags';
import { CountUp, HeroStat, InsightItem, MetricCard, Stagger } from '@/components/insight';
import { DataTable, type Column } from '@/components/ui/table';
import { ShareBars } from '@/components/charts';
import { ActionList, BriefCard } from './actions';
import { AlertList, arr, Block, Chips, Empty, Facts, has, CreditsCard, n, num, obj, objs, pct, SectionTitle, shortUrl, str, strs, type P } from './kit';
import { ReportHero, ScoreMark } from './visuals';
import { AiRankClientNote } from '@/components/site/AiRankClientNote';

const ENGINE_ORDER = AI_ENGINES.map((e) => e.value as string);
const engineRank = (k: string) => {
  const i = ENGINE_ORDER.indexOf(k);
  return i < 0 ? 99 : i;
};
const engineName = (key: string, engines: P) => str(obj(engines[key]).name) || AI_ENGINES.find((e) => e.value === key)?.label || key;

const CELL: Record<string, { label: string; cls: string; icon: ReactNode }> = {
  cited: { label: 'Cited', cls: 'bg-good-soft text-good-text', icon: <Link2 className="size-3.5" aria-hidden /> },
  mentioned: { label: 'Named', cls: 'bg-good-soft text-good-text', icon: <CheckCircle2 className="size-3.5" aria-hidden /> },
  absent: { label: 'Not named', cls: 'bg-surface-2 text-ink-3', icon: <XCircle className="size-3.5" aria-hidden /> },
  error: { label: 'Error', cls: 'bg-warning-soft text-warning-text', icon: <AlertTriangle className="size-3.5" aria-hidden /> },
  monthly: { label: 'Monthly', cls: 'bg-surface-2 text-ink-3', icon: <CalendarClock className="size-3.5" aria-hidden /> },
  none: { label: 'No answer', cls: 'bg-surface-2 text-ink-3', icon: <CircleMinus className="size-3.5" aria-hidden /> },
};

function AnswerCell({ value }: { value: string }) {
  const c = CELL[value] ?? CELL.none;
  return (
    <span className={`inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-md px-1.5 text-xs font-medium ${c.cls}`}>
      {c.icon}
      {c.label}
    </span>
  );
}

/** B8-6: a question's week, with the range and the "too few answers" state the engine sends (`win.ci`, `win.enough`). */
function WeekWin({ q }: { q: P }) {
  const w = questionWin({ winRate: num(q.win_rate), samples: num(q.samples) ?? 0, win: has(q.win) ? obj(q.win) : null });
  if (!w.samples) return <span className="text-xs text-ink-3">-</span>;
  if (!w.enough || w.rate == null)
    return (
      <span className="text-xs text-ink-3" title={w.why}>
        too few
        <span className="block">{w.samples} {w.samples === 1 ? 'answer' : 'answers'}</span>
      </span>
    );
  return (
    <span className="tabular text-[13px] text-ink">
      {pct(w.rate, 0)}
      {w.ci && <span className="block text-xs text-ink-3">{`${pct(w.ci[0], 0)} to ${pct(w.ci[1], 0)} · ${w.samples} answers`}</span>}
    </span>
  );
}

/**
 * A14 (2026-10-23): every headline change carries its own test (the engine's `delta.tests`, B8-1); a change the test did not call real is
 * grey, with the words for it, never coloured like a result.
 */
export type ReportVerdict = 'real' | 'noise' | 'untested';
export const reportVerdict = (t: unknown, fallback?: unknown): ReportVerdict => {
  const sig = t && typeof t === 'object' ? (t as Record<string, unknown>).significant : fallback;
  return sig === true ? 'real' : sig === false ? 'noise' : 'untested';
};
// UX-4: a plain verdict ("Up 2.0 pts vs last check", grey "No real change"); the test's words in the method tip. Simplify off: as before.
const ptsDelta = (v: unknown, verdict: ReportVerdict = 'untested') =>
  num(v) == null ? undefined : <ChangeVerdict value={num(v)} suffix=" pts" digits={1} test={verdict} label="vs last check" legacyLabel={verdict === 'real' ? 'vs last check, a real change' : verdict === 'noise' ? 'vs last check, within noise' : 'vs last check, not tested'} method={verdict === 'real' ? 'A test called this change real at 95%.' : undefined} />;
const pctCount = (v: unknown) => (num(v) != null ? <CountUp value={num(v)!} format={(x) => pct(x)} /> : '-');

export function AiVisibilityReport({ report }: { report: ReportDetail }) {
  const p = report.payload;
  const m = obj(p.metrics);
  const delta = obj(m.delta);
  const tests = obj(delta.tests);
  // A14: the engine refused to compare (a different panel or different engines): the reader is told why, not shown nothing
  const notCompared = str(m.delta_not_compared) || str(p.delta_not_compared);
  const brand = obj(m.brand);
  const engines = obj(p.engines);
  const engineKeys = Object.keys(engines).sort((a, b) => engineRank(a) - engineRank(b));
  const questions = objs(p.questions);
  const competitors = objs(p.competitors);
  const sources = objs(p.sources);
  const ourPages = objs(p.our_pages);
  const gaps = objs(p.gaps);
  const market = obj(p.market);
  const domain = str(p.domain);

  const sourceCols: Column<P>[] = [
    { key: 'domain', header: 'Source', sortValue: (r) => str(r.domain), cell: (r) => <span className="font-medium text-ink">{str(r.domain)}</span> },
    { key: 'kind', header: 'Type', sortValue: (r) => str(r.kind), cell: (r) => <Badge tone="neutral">{str(r.kind) || 'site'}</Badge> }, // UX-28: a source's type is not a status: neutral
    { key: 'citations', header: 'Citations', align: 'right', sortValue: (r) => num(r.citations), cell: (r) => n(r.citations) },
    { key: 'engines', header: 'Cited by', cell: (r) => <span className="text-[13px] text-ink-2">{strs(r.engines).join(', ')}</span>, hideOnMobile: true },
    { key: 'topics', header: 'For', cell: (r) => <span className="text-[13px] text-ink-3">{strs(r.topics).slice(0, 3).join(' · ')}</span>, hideOnMobile: true },
  ];

  const sov = [
    ...(num(m.share_of_voice) != null ? [{ label: domain || 'You', value: num(m.share_of_voice) ?? 0 }] : []),
    ...competitors.map((c) => ({ label: str(c.domain), value: num(c.share) ?? 0, sub: `${num(c.mentions) ?? 0} mentions` })),
  ].sort((a, b) => b.value - a.value);

  const vis = num(m.visibility_score);
  // D19 (fix plan of 2026-10-11): the rates count answered requests only, so the hint says how many requests failed
  const failed = num(m.errors) ? ` · ${num(m.errors)} answer${num(m.errors) === 1 ? '' : 's'} not read this time` : '';   // 2026-11-05: plain words
  const mentionHint =
    arr<number>(m.mention_ci).length === 2
      ? `95% range ${pct(arr<number>(m.mention_ci)[0], 0)} to ${pct(arr<number>(m.mention_ci)[1], 0)} · ${num(m.samples) ?? num(m.answered) ?? 0} answers${delta.significant === true ? ' · real change' : delta.significant === false ? ' · change within noise' : ''}${failed}`
      : `${num(m.mentioned) ?? 0} of ${num(m.answered) ?? 0} answers${failed}`;
  // UX-4: the card reads plainly ("4 of 90 answers"); the range, the answers counted and the test sit in its info tip
  const mentionPlain = simplifyOn() && arr<number>(m.mention_ci).length === 2;

  return (
    <Stagger className="space-y-5">
      <ReportHero
        report={report}
        title={num(m.mention_rate) != null ? `${domain || 'Your site'} is named in ${pct(m.mention_rate)} of AI answers` : 'AI visibility report'}
        description={`${questions.length ? `${questions.length} buyer questions asked` : 'Buyer questions asked'} on ${engineKeys.length || 'several'} AI assistants${str(p.checked_at) ? ` · ${fmtDateTime(str(p.checked_at))}` : ''}. Cited with a link in ${pct(m.citation_rate)}; share of voice ${pct(m.share_of_voice)}.`}
        aside={
          vis != null ? (
            <ScoreMark score={vis} label="AI visibility score" display={<CountUp value={Math.round(vis)} />} caption="named, how high in the list, linked; weighted by demand" />
          ) : (
            <ScoreMark score={num(m.mention_rate)} label="Named in AI answers" display={pctCount(m.mention_rate)} suffix="" ringTone="accent" caption={`${num(m.mentioned) ?? 0} of ${num(m.answered) ?? 0} answers`} />
          )
        }
        stats={
          <>
            <HeroStat label="Named in AI answers" value={pctCount(m.mention_rate)} delta={ptsDelta(delta.mention_rate, reportVerdict(tests.mention_rate, delta.significant))} hint={mentionPlain ? `${num(m.mentioned) ?? 0} of ${num(m.answered) ?? 0} answers${failed}` : mentionHint} info={mentionPlain ? mentionHint : undefined} />
            <HeroStat label="Cited with a link" value={pctCount(m.citation_rate)} delta={ptsDelta(delta.citation_rate, reportVerdict(tests.citation_rate))} hint={`${num(m.cited) ?? 0} answers link to your site`} />
            <HeroStat label="Share of voice" value={pctCount(m.share_of_voice)} delta={ptsDelta(delta.share_of_voice, reportVerdict(tests.share_of_voice))} hint="Your mentions among all brands named" />
            <HeroStat
              label="AI knows your brand"
              value={num(brand.answered) ? `${num(brand.known) ?? 0} / ${num(brand.answered)}` : m.brand_known === true ? 'Yes' : m.brand_known === false ? 'No' : '-'}
              // B8-10: a count with its denominator and its range, no verdict from one answer per assistant
              hint={num(brand.answered) ? `assistants asked directly named you${arr<number>(brand.ci).length === 2 ? ` · 95% range ${pct(arr<number>(brand.ci)[0], 0)} to ${pct(arr<number>(brand.ci)[1], 0)}` : ''}` : undefined}
            />
          </>
        }
      />
      {has(p.brief) && <BriefCard brief={obj(p.brief)} />}
      {notCompared && <p className="rounded-lg bg-surface-2 px-3 py-2 text-[13px] leading-snug text-ink-2">{notCompared}</p>}
      {/* 2026-11-05: through aiAlertsOf, so a report stored with the engine's raw failure line reads in plain words */}
      <AlertList alerts={aiAlertsOf(objs(p.alerts)).map((a) => ({ ...a }))} />
      {/* B8-9: the alerts that rest on a test were judged together, at one stated threshold */}
      {(num(obj(m.multiple_tests).tests) ?? 0) > 0 && <p className="text-xs text-ink-3">{str(obj(m.multiple_tests).note)}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <MetricCard icon={<Sparkles />} label="Google AI Overviews shown" value={pctCount(m.aio_presence)} meta={`on your buyer questions · cite you ${pct(m.aio_citation_rate)}`} />
        <MetricCard icon={<MessagesSquare />} label="Answers collected" value={`${num(m.answered) ?? 0} / ${num(m.asked) ?? 0}`} meta={num(m.errors) ? `${num(m.errors)} failed and will be retried` : 'questions × assistants'} />
        <MetricCard icon={<ListOrdered />} label="Average rank when named" value={num(m.avg_rank) ? `#${num(m.avg_rank)}` : '-'} meta="position in the answer's list of brands" className="col-span-2 lg:col-span-1" />
      </div>
      <AiV49Blocks p={p} domain={domain} />

      {questions.length > 0 && (
        <Block title="Buyer questions × AI assistants" description={`Who names ${domain || 'you'} when buyers ask${str(p.checked_at) ? ` · ${fmtDateTime(str(p.checked_at))}` : ''}`} icon={<MessageSquareQuote />}>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-surface-2">
                <tr>
                  <th scope="col" className="border-b border-line px-3 py-2 text-left text-xs font-medium text-ink-3">
                    Question
                  </th>
                  <th scope="col" className="whitespace-nowrap border-b border-line px-2 py-2 text-right text-xs font-medium text-ink-3" title="Share of the week's answers to the question that name you, with its 95% range">
                    Week
                  </th>
                  {engineKeys.map((k) => (
                    <th key={k} scope="col" className="whitespace-nowrap border-b border-line px-2 py-2 text-left text-xs font-medium text-ink-3">
                      {engineName(k, engines)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {questions.map((q, i) => {
                  const cells = obj(q.engines);
                  return (
                    <tr key={i} className="border-b border-line align-top transition-colors duration-150 ease-brand last:border-0 hover:bg-surface-2/50">
                      <td className="min-w-[260px] px-3 py-2.5 transition-colors duration-150 ease-brand">
                        <p className="text-ink">{str(q.prompt)}</p>
                        <p className="mt-0.5 text-xs text-ink-3">
                          {[str(q.kind), str(q.topic)].filter(Boolean).join(' · ')}
                          {q.won === true && <span className="ml-1.5 font-medium text-good-text">· won</span>}
                        </p>
                        {strs(q.competitors).length > 0 && <p className="mt-1 text-xs text-ink-3">Named instead: {strs(q.competitors).slice(0, 4).join(', ')}</p>}
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <WeekWin q={q} />
                      </td>
                      {engineKeys.map((k) => (
                        <td key={k} className="px-2 py-2.5">
                          <AnswerCell value={str(cells[k]) || 'none'} />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink-3">
            <AnswerCell value="mentioned" /> = the answer mentions you
            <AnswerCell value="cited" /> = it also links to your site
            <AnswerCell value="monthly" /> = asked on the monthly full check (Claude; Gemini before October 2026)
          </p>
        </Block>
      )}

      {engineKeys.length > 0 && (
        <Block title="By assistant" icon={<Bot />}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-ink-3">
                  <th className="border-b border-line px-2 py-1.5 text-left font-medium">Assistant</th>
                  <th className="border-b border-line px-2 py-1.5 text-right font-medium">Answered</th>
                  <th className="border-b border-line px-2 py-1.5 text-right font-medium">Named</th>
                  <th className="border-b border-line px-2 py-1.5 text-right font-medium">Cited</th>
                  <th className="border-b border-line px-2 py-1.5 text-left font-medium">Knows brand</th>
                </tr>
              </thead>
              <tbody>
                {engineKeys.map((k) => {
                  const e = obj(engines[k]);
                  return (
                    <tr key={k} className="border-b border-line last:border-0">
                      <td className="px-2 py-2 text-ink">
                        {engineName(k, engines)} {e.carried === true && <Badge className="ml-1">monthly result</Badge>}
                      </td>
                      <td className="px-2 py-2 text-right tabular">
                        {num(e.answered) ?? 0}/{num(e.asked) ?? 0}
                      </td>
                      <td className="px-2 py-2 text-right tabular">
                        <span className="inline-flex items-center justify-end gap-2">
                          {pct(e.mention_rate)}
                          <span className="block h-1.5 w-12 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                            <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(0, Math.min(100, num(e.mention_rate) ?? 0))}%` }} />
                          </span>
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right tabular">{pct(e.citation_rate)}</td>
                      <td className="px-2 py-2">{e.knows_brand === true ? <StatusBadge tone="good">Yes</StatusBadge> : e.knows_brand === false ? <StatusBadge tone="warning">No</StatusBadge> : <span className="text-xs text-ink-3">-</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Block>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {sov.length > 0 && (
          <Block title="Share of voice" description="Brands AI names on your buyer questions" icon={<PieChart />}>
            <ShareBars items={sov} highlight={domain || 'You'} />
          </Block>
        )}
        {ourPages.length > 0 ? (
          <Block title="Your pages AI cites" icon={<FileText />}>
            <ul className="space-y-1.5 text-sm">
              {ourPages.map((x, i) => (
                <li key={i} className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 transition-colors duration-150 ease-brand hover:bg-surface-2/60">
                  <ExternalLink href={str(x.url)} className="text-[13px]">
                    {shortUrl(str(x.url))}
                  </ExternalLink>
                  <span className="shrink-0 tabular text-ink-2">{num(x.citations) ?? 0}×</span>
                </li>
              ))}
            </ul>
          </Block>
        ) : (
          <Block title="Your pages AI cites" icon={<FileText />}>
            <Empty>No page of {domain || 'your site'} was cited this time. Pages that answer the question directly, cite official sources and carry clear facts get cited first.</Empty>
          </Block>
        )}
      </div>

      {sources.length > 0 && (
        <Block title="Sources AI trusts" description="The sites assistants cite for your topics: get mentioned or linked there" icon={<Globe />}>
          <DataTable rows={sources} columns={sourceCols} rowKey={(r, i) => `${str(r.domain)}-${i}`} initialSort={{ key: 'citations', dir: 'desc' }} pageSize={10} />
        </Block>
      )}

      {gaps.length > 0 && (
        <Block title="Questions you are losing" description="Every assistant answered these without you" icon={<MessageSquareQuote />} iconTone="warning" flush>
          <ul className="divide-y divide-line">
            {gaps.map((g, i) => (
              <InsightItem
                key={i}
                tone="warning"
                icon={<MessageSquareQuote />}
                title={str(g.prompt)}
                description={
                  strs(g.competitors).length > 0 || strs(g.sources).length > 0 ? (
                    <div className="mt-1.5 grid gap-2 text-xs sm:grid-cols-2">
                      {strs(g.competitors).length > 0 && (
                        <div>
                          <SectionTitle className="mb-1">Named instead</SectionTitle>
                          <Chips items={strs(g.competitors)} max={6} />
                        </div>
                      )}
                      {strs(g.sources).length > 0 && (
                        <div>
                          <SectionTitle className="mb-1">Sources used</SectionTitle>
                          <Chips items={strs(g.sources)} max={6} />
                        </div>
                      )}
                    </div>
                  ) : undefined
                }
              />
            ))}
          </ul>
        </Block>
      )}

      {/* client report 2026-11-16 (review M1): the report's own question grid lets an older report's action find the question's own search */}
      <ActionList actions={objs(p.actions)} siteId={report.siteId} aiQuestions={objs(p.questions).map((q) => ({ promptId: str(q.prompt_id), prompt: str(q.prompt), keyword: str(q.keyword), topic: str(q.topic), kind: str(q.kind) }))} />

      {has(market) && !str(market.error) && objs(market.top).length > 0 && (
        <Block
          icon={<Users />}
          title="Market view"
          description={`Who AI mentions most for "${str(market.keyword)}" across all its answers (${n(market.total_mentions)} mentions, ${n(market.ai_search_volume)} AI searches)${market.carried === true ? ' · monthly data' : ''}`}
        >
          <ShareBars items={objs(market.top).map((t) => ({ label: str(t.domain), value: num(t.mentions) ?? 0 }))} valueFormat={(v) => `${n(v)} mentions`} />
          {market.you == null && <p className="mt-3 text-[13px] text-ink-3">{domain || 'Your site'} is not among the domains AI mentions for this topic yet.</p>}
        </Block>
      )}
      {str(market.error) && <Callout tone="warning">Market data was not available: {str(market.error)}</Callout>}
      <CreditsCard p={p} />
    </Stagger>
  );
}

/** v4.9 sections of the weekly report: visibility score, AI visits and revenue (GA4), perception and wrong claims, AI crawler access, the
 *  market-wide index, buyer stages and what AI searched. Absent on reports before v4.9. */
function AiV49Blocks({ p, domain }: { p: P; domain: string }) {
  const m = obj(p.metrics);
  const t = obj(p.traffic);
  const per = obj(p.perception);
  const acc = obj(p.access);
  const idx = obj(p.index);
  const stages = objs(obj(p.clusters).stages);
  const fan = objs(p.fanout);
  if (num(m.visibility_score) == null && !has(t) && !has(per) && !has(acc)) return null;
  return (
    <div className="space-y-5">
      <Facts
        items={[
          { icon: <Gauge />, label: 'AI visibility score', value: num(m.visibility_score) != null ? `${Math.round(num(m.visibility_score)!)}/100` : '-', hint: 'named, how high in the list, linked; weighted by demand' },
          { icon: <Smile />, label: 'Sentiment', value: num(m.sentiment_score) != null ? `${num(m.sentiment_score)! > 0 ? '+' : ''}${num(m.sentiment_score)}` : '-', hint: `${num(per.positive) ?? 0} positive · ${num(per.negative) ?? 0} negative` },
          // G10 (fix plan of 2026-10-11): "not checked" is not "nothing wrong", without a fact sheet on file no claim can be judged
          {
            icon: <AlertTriangle />,
            label: 'Wrong claims',
            value: str(per.fact_check) && str(per.fact_check) !== 'checked' ? 'not checked' : n(m.accuracy_issues ?? 0),
            hint: str(per.fact_check) && str(per.fact_check) !== 'checked' ? str(per.fact_check_note) || 'fill in your business profile and the next run checks every answer against it' : 'about you, against your business profile',
          },
          { icon: <PieChart />, label: 'Market-wide share', value: num(idx.sov) != null ? pct(idx.sov) : '-', hint: num(idx.answers_citing_you) ? `${n(idx.answers_citing_you)} AI answers cite you` : 'AI-answer database, monthly' },
        ]}
      />
      {t.connected === true && (
        <Block title="What AI visits are worth" description="GA4, last 28 days (AI Overviews / AI Mode count as organic search there)" icon={<Coins />}>
          <Facts
            items={[
              { icon: <Users />, label: 'AI visits', value: n(t.sessions), hint: num(t.change_pct) != null ? `${num(t.change_pct)! >= 0 ? '+' : ''}${num(t.change_pct)}% vs before` : undefined },
              { label: 'Key events', value: n(t.key_events), hint: `${pct(t.conv_rate)} convert (organic ${pct(t.organic_conv_rate)})` },
              { label: 'Revenue', value: num(t.revenue) ? n(t.revenue) : '-' },
              { label: 'Share of all visits', value: pct(t.share_of_sessions) },
            ]}
          />
          {objs(t.assistants).length > 0 && <p className="mt-3 text-[13px] text-ink-2">{objs(t.assistants).map((a) => `${str(a.name)} ${n(a.sessions)}`).join(' · ')}</p>}
        </Block>
      )}
      {(objs(per.issues).length > 0 || strs(per.descriptors).length > 0) && (
        <Block title="How AI describes you" icon={<Eye />}>
          {strs(per.descriptors).length > 0 && <Chips items={strs(per.descriptors)} max={8} />}
          {objs(per.issues).length > 0 && (
            <ul className="mt-3 space-y-1.5 text-[13px]">
              {objs(per.issues).map((i, k) => (
                <li key={k} className="flex items-start gap-2">
                  <span className="mt-px inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-critical-soft text-critical-text">
                    <AlertTriangle className="size-3.5" aria-hidden />
                  </span>
                  <span>
                    <span className="text-ink">{str(i.text)}</span> <span className="text-xs text-ink-3">({strs(i.engines).join(', ')}{i.new === true ? ', new' : ''})</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Block>
      )}
      {objs(acc.issues).length > 0 && (
        <Block title="Can AI read your site?" icon={<ShieldCheck />}>
          <ul className="space-y-1.5 text-[13px]">
            {objs(acc.issues).map((i, k) => (
              <li key={k}>
                <StatusBadge tone={['critical', 'high'].includes(str(i.level)) ? 'critical' : str(i.level) === 'medium' ? 'warning' : 'neutral'}>{str(i.level)}</StatusBadge> <span className="text-ink">{str(i.text)}</span>
                <span className="block text-xs text-ink-3">{str(i.fix)}</span>
              </li>
            ))}
          </ul>
        </Block>
      )}
      {objs(idx.brands).length > 1 && (
        <Block title="Market-wide: every AI answer" description="Answers across the AI-answer database that cite each business" icon={<BarChart3 />}>
          <ShareBars items={objs(idx.brands).filter((b) => num(b.share) != null).map((b) => ({ label: str(b.domain), value: num(b.share) ?? 0, sub: `${n(b.mentions)}` }))} highlight={domain} />
        </Block>
      )}
      {objs(obj(p.segments).rows).length > 0 && <AiSegmentBlocks p={p} />}
      {stages.length > 0 && (
        <Block title="By buyer stage" icon={<BadgeCheck />}>
          <p className="text-[13px] text-ink-2">{stages.map((g) => `${str(g.key)}: named ${pct(g.mention_rate, 0)}${str(g.leader) ? ` (leader ${str(g.leader)})` : ''}`).join(' · ')}</p>
        </Block>
      )}
      {fan.length > 0 && (
        <Block title="What AI searched before answering" description="A page that ranks for these is the page the assistants read and cite" icon={<Search />}>
          <Chips items={fan.map((f) => str(f.query))} max={10} />
        </Block>
      )}
    </div>
  );
}

/** G6 (2026-10-18): the weekly report's segments, topic, buyer role and market, each rate with its 95% range or "too few answers",
 *  the moves a Benjamini-Hochberg screen called real, and how precise the panel is. Absent on reports before G6. */
function AiSegmentBlocks({ p }: { p: P }) {
  const seg = obj(p.segments);
  const rows = objs(seg.rows);
  const fam = obj(seg.family);
  const pan = obj(p.panel);
  const hw = obj(obj(pan.half_width).measured), ac = obj(obj(pan.half_width).achievable);
  const line = (dim: string, title: string) => {
    const r = rows.filter((s) => str(s.dim) === dim).slice(0, 8);
    if (!r.length) return null;
    return (
      <p className="text-[13px] text-ink-2">
        <span className="font-medium text-ink">{title}: </span>
        {r.map((s) => (s.enough ? `${str(s.key)} ${num(s.rate)}% (${(s.ci as number[] | undefined)?.join('-') ?? ''}%, ${n(s.n)} answers)` : `${str(s.key)} too few answers (${n(s.n)})`)).join(' · ')}
      </p>
    );
  };
  return (
    <Block title="By topic, buyer role and market" description={str(fam.note)} icon={<BarChart3 />}>
      <div className="space-y-1.5">
        {line('cluster', 'Topics')}
        {line('persona', 'Buyer roles')}
        {line('market', 'Markets')}
        {objs(seg.moves).length > 0 && (
          <p className="text-[13px] text-ink-2"><span className="font-medium text-ink">Real moves: </span>{objs(seg.moves).map((x) => `${str(x.dim)} ${str(x.key)} ${num(x.delta)! > 0 ? '+' : ''}${num(x.delta)} pts`).join(' · ')}</p>
        )}
        {num(hw.headline) != null && (
          <p className="text-xs text-ink-3">Measured to ±{num(hw.headline)} points on the headline; this panel can reach ±{num(ac.headline)} on the headline and ±{num(ac.cluster)} on a 12-question topic (95%).</p>
        )}
      </div>
    </Block>
  );
}

/** The daily AI Pulse callback (only sent when something really changed, or on demand). */
export function AiPulseReport({ report }: { report: ReportDetail }) {
  const p = report.payload;
  const ci = arr<number>(p.mention_ci);
  const engines = obj(p.engines);
  const alerts = objs(p.alerts);
  // A7 (2026-10-23): above 50 questions a morning asks a rotating sample of the panel; a morning with too few answers has no rate
  const sample = obj(p.sample);
  const sampled = str(sample.mode) === 'sample';
  const asked = num(sample.asked) ?? arr(sample.asked).length ?? null;
  const panelSize = num(p.panel_size);
  const today = obj(p.today_rate);
  const enough = today.enough === false ? false : (num(p.samples) ?? 0) >= 12;
  const notes = [str(obj(p.readable).note), str(p.baseline_note)].filter(Boolean);
  const size = panelSize ? `${panelSize} ` : '';
  const scope = sampled ? `${asked ? `${asked} of your ` : 'a rotating sample of your '}${size}questions (this morning's sample)` : `your ${size}tracked questions`;
  return (
    <Stagger className="space-y-5">
      <ReportHero
        report={report}
        title={alerts.length ? `${alerts.length} real ${alerts.length === 1 ? 'change' : 'changes'} in today's AI answers` : 'No real change in today\'s AI answers'}
        description={`Named in ${pct(p.mention_rate)} of ${n(p.samples)} answers to ${scope} from the fast engines.${enough ? '' : ' Too few answers for a rate this morning.'}`}
        aside={num(p.visibility_score) != null ? <ScoreMark score={Math.round(num(p.visibility_score)!)} label="Visibility score" /> : undefined}
        stats={
          <>
            <HeroStat label="Named today" value={enough ? pctCount(p.mention_rate) : 'Too few answers'} hint={!enough ? `${n(p.samples)} answers; a rate needs 12` : ci.length === 2 ? `95% range ${pct(ci[0], 0)} to ${pct(ci[1], 0)}` : undefined} />
            <HeroStat label="Your pages cited" value={pctCount(p.citation_rate)} />
            <HeroStat label="Visibility score" value={num(p.visibility_score) != null ? `${Math.round(num(p.visibility_score)!)}/100` : '-'} />
            <HeroStat label="Answers" value={n(p.samples)} hint="ChatGPT, Gemini and Google AI Mode" />
          </>
        }
      />
      {notes.length > 0 && <p className="rounded-lg bg-surface-2 px-3 py-2 text-[13px] leading-snug text-ink-2">{notes.join(' ')}</p>}
      <AlertList alerts={alerts} />
      {Object.keys(engines).length > 0 && (
        <Block title="By engine" icon={<Bot />}>
          <ul className="divide-y divide-line text-[13px]">
            {Object.entries(engines).map(([k, v]) => {
              const e = obj(v);
              const answered = num(e.answered) ?? 0;
              return (
                <li key={k} className="flex items-center justify-between gap-3 py-2">
                  <span className="font-medium text-ink">{engineName(k, {})}</span>
                  <span className="flex items-center gap-2.5 tabular text-ink-2">
                    named {num(e.mentioned) ?? 0}/{answered} · cited {num(e.cited) ?? 0}
                    <span className="block h-1.5 w-14 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                      <span className="block h-full rounded-full bg-accent" style={{ width: `${answered ? ((num(e.mentioned) ?? 0) / answered) * 100 : 0}%` }} />
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </Block>
      )}
      <p className="text-xs text-ink-3">The AI pulse asks your tracked questions on the mornings between weekly runs (every question each morning; from 50 questions up, a rotating sample so every question is asked a few times a week); the next weekly AI visibility report adds these answers to its figures. A message is sent only when a change is beyond normal answer-to-answer variation.</p>
      <CreditsCard p={p} />
    </Stagger>
  );
}


const EARNED_KIND: Record<string, string> = { list: '"Best of" list', article: 'Article', news: 'News', review: 'Review site', forum: 'Forum thread', video: 'Video', social: 'Social post', official: 'Official list', encyclopedia: 'Encyclopedia', competitor: 'Competitor page', maker: 'Platform maker page' };

/** v4.12 (AI_GROWTH_SPEC.md): the weekly AI growth loop, done for you, what to do next, earned media, key pages, questions to win. */
export function AiGrowthReport({ report }: { report: ReportDetail }) {
  const p = report.payload;
  const sub = obj(p.submitted), bing = obj(sub.bing), inx = obj(sub.indexnow);
  const sent = (num(bing.submitted) ?? 0) + (num(inx.submitted) ?? 0);
  const pages = objs(p.pages), earned = objs(p.earned).filter((e) => str(e.kind) !== 'competitor'), targets = objs(p.targets).filter((t) => ['queued', 'writing', 'won'].includes(str(t.status)));
  const alerts = objs(p.alerts).filter((a) => str(a.level) !== 'good'), wins = objs(p.alerts).filter((a) => str(a.level) === 'good');
  const actions = objs(p.actions);
  // D-4 (re-rating 2026-10-17): a dry run (`dry_run: true`, exec 783) submitted nothing; it must not read as the week's work done
  const dry = p.dry_run === true;
  const high = actions.filter((a) => num(a.priority) === 1).length;
  return (
    <Stagger className="space-y-5">
      {dry && (
        <Callout tone="warning" title="Dry run: nothing was submitted">
          {str(p.dry_run_note) || 'A test run: no page was sent to Bing or IndexNow. The weekly run submits.'}
        </Callout>
      )}
      <ReportHero
        report={report}
        title={dry ? 'AI growth dry run: what this week would do' : high ? `${plural(high, 'high-value step')} to get named in AI answers` : 'AI growth: done for you this week'}
        description={
          dry
            ? 'What the weekly run would send to Bing and IndexNow (nothing was sent), key pages checked for AI readiness, the pages AI cites without naming you, and the questions queued for an AI answer page.'
            : 'Pages sent to Bing and IndexNow, key pages checked for AI readiness, the pages AI cites without naming you, and the questions queued for an AI answer page.'
        }
        aside={num(p.avg_score) != null ? <ScoreMark score={Math.round(num(p.avg_score)!)} label="Key pages AI-ready" /> : undefined}
        stats={
          <>
            <HeroStat label={dry ? 'Sent to Bing / IndexNow (dry run)' : 'Sent to Bing / IndexNow'} value={sent} hint={str(inx.verified) === 'true' || inx.verified === true ? 'IndexNow ready' : 'IndexNow waits for its key file'} />
            <HeroStat label="Key pages checked" value={pages.length} hint={num(p.avg_score) != null ? `average ${Math.round(num(p.avg_score)!)}/100` : undefined} />
            <HeroStat label="Pages citing others" value={earned.filter((e) => e.mentions_us !== true).length} hint={plural(earned.filter((e) => e.draft).length, 'draft')} />
            <HeroStat label="Questions queued" value={targets.filter((t) => str(t.status) === 'queued').length} />
          </>
        }
      />
      {wins.length > 0 && (
        <Callout tone="good" title="Wins">
          <ul className="space-y-1">{wins.map((a, i) => <li key={i}>{str(a.text)}</li>)}</ul>
        </Callout>
      )}
      <AlertList alerts={alerts} />
      {actions.length > 0 && (
        <Block title="What to do next" icon={<BadgeCheck />}>
          <ul className="divide-y divide-line text-[13px]">
            {actions.map((a, i) => (
              <li key={i} className="py-2">
                <span className="font-medium text-ink [overflow-wrap:anywhere]">{str(a.action)}</span>
                <span className="mt-0.5 block text-ink-2 [overflow-wrap:anywhere]">{str(a.why)}</span>
                {has(a.draft) && (
                  <span className="mt-1.5 block whitespace-pre-line rounded-lg bg-surface-2 p-2 text-ink-2 [overflow-wrap:anywhere]">
                    {str(obj(a.draft).subject) ? str(obj(a.draft).subject) + '\n\n' : ''}
                    {str(obj(a.draft).body)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Block>
      )}
      {/* AIR (2026-11-06): the AI ranking plan, carried only by the reports of a website in AI ranking's On mode (absent: nothing new) */}
      <AiRankReportBlock r={aiRankReportOf(p)} />
      {earned.length > 0 && (
        <Block title="Pages AI cites without naming you" icon={<MessagesSquare />} description="Be named on these pages and the answers can name you">
          <ul className="divide-y divide-line text-[13px]">
            {earned.slice(0, 12).map((e, i) => (
              <li key={i} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-start sm:justify-between">
                <span className="min-w-0">
                  <ExternalLink href={str(e.url)}>{str(e.title) || shortUrl(str(e.url))}</ExternalLink>
                  <span className="block text-xs text-ink-3">{EARNED_KIND[str(e.kind)] ?? str(e.kind)} · cited {n(e.citations)}× · {strs(e.engines).map((k) => engineName(k, {})).join(', ')}</span>
                  <span className="block text-ink-2">{str(e.action)}</span>
                </span>
                <span className="shrink-0 text-xs text-ink-2">{e.mentions_us === true ? <StatusBadge tone="good">Names you</StatusBadge> : strs(e.competitors_named).join(', ') || '-'}</span>
              </li>
            ))}
          </ul>
        </Block>
      )}
      {pages.length > 0 && (
        <Block title="Key pages: can AI read and quote them?" icon={<ShieldCheck />}>
          <ul className="divide-y divide-line text-[13px]">
            {pages.slice().sort((a, b) => (num(a.score) ?? 0) - (num(b.score) ?? 0)).map((x, i) => (
              <li key={i} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-start sm:justify-between">
                <span className="min-w-0">
                  <ExternalLink href={str(x.url)}>{shortUrl(str(x.url))}</ExternalLink>
                  <span className="block text-ink-2">{strs(x.issues)[0] ?? 'Ready to be quoted'}</span>
                </span>
                <span className="shrink-0 tabular text-ink-2">{(num(x.status) ?? 0) >= 200 && (num(x.status) ?? 0) < 300 ? `${num(x.score) ?? 0}/100` : `HTTP ${num(x.status) ?? '-'}`}</span>
              </li>
            ))}
          </ul>
        </Block>
      )}
      {targets.length > 0 && (
        <Block title="Questions to win" icon={<Search />} description="The weekly content run picks the most valuable one">
          <ul className="divide-y divide-line text-[13px]">
            {targets.slice(0, 10).map((t, i) => (
              <li key={i} className="flex items-start justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="font-medium text-ink">{str(t.question)}</span>
                  <span className="block text-xs text-ink-3">{str(t.kind) === 'refresh' ? `Refresh ${shortUrl(str(t.page_url))}` : 'New answer page'}</span>
                </span>
                <Badge tone={str(t.status) === 'won' ? 'good' : 'accent'}>{str(t.status) === 'won' ? 'Won' : str(t.status) === 'writing' ? 'Being written' : 'Queued'}</Badge>
              </li>
            ))}
          </ul>
        </Block>
      )}
      <CreditsCard p={p} />
    </Stagger>
  );
}

/** AIR (2026-11-06): the `ai_rank` key of an AI growth report. Every field may be missing; a report without the key renders nothing here. */
function AiRankReportBlock({ r }: { r: AiRankReport | null }) {
  if (!r) return null;
  // FX-C RC-1: the client view only (the owner's memo never reaches a customer's payload); an older report without it shows its steps only
  if (!r.client && !r.actions.length && !r.steps.length) return null;
  return (
    <Block title="AI ranking plan" icon={<Sparkles />} description="This week's steps to get you named in AI answers, and what changed">
      <div className="space-y-4 text-[13px]">
        {r.actions.length > 0 && (
          <ul className="divide-y divide-line">
            {r.actions.map((a, i) => (
              <li key={a.actionId || i} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-start sm:justify-between">
                <span className="min-w-0">
                  <span className="font-medium text-ink [overflow-wrap:anywhere]">{a.label}</span>
                  {a.url && <span className="block text-xs text-ink-3 [overflow-wrap:anywhere]">{shortUrl(a.url)}</span>}
                  {a.why && <span className="block text-ink-2 [overflow-wrap:anywhere]">{a.why}</span>}
                </span>
                <span className="flex shrink-0 flex-wrap gap-1.5">
                  <Badge>{AI_RANK_EXECUTOR_TEXT[a.executor]}</Badge>
                  {a.status && <Badge tone={['done', 'verified'].includes(a.status) ? 'good' : 'neutral'}>{aiRankStatusText(a.status)}</Badge>}
                </span>
              </li>
            ))}
          </ul>
        )}
        {r.client && <AiRankClientNote note={r.client} />}
      </div>
    </Block>
  );
}
