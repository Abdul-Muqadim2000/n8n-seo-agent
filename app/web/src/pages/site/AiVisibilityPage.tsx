import { useMemo, useState } from 'react';
import { ArrowRight, BadgeCheck, CheckCircle2, OctagonAlert, Bot, LineChart as LineChartIcon, ExternalLink as ExternalIcon, FileText, Gauge, Globe, Grid3x3, Library, Lightbulb, ListChecks, MessageCircleQuestion, MessagesSquare, ScanSearch, ShieldAlert, ShieldCheck, Sparkles, Trophy } from 'lucide-react';
import { AI_ENGINE_VALUES, type AiQuestionInputs, type EngineAction, aiCiMethodLabel, aiEnginesSummary, aiPanelQuestions, aiPulseCadenceText, aiRunQuestions, aiFilterQuery, aiInRange, aiTrendRows, aiWindowLabel, compactNumber, estimateAiVisibilityCost, titleCase, type AiData, type AiDay, type AiEngine, type AiEngineStat, type AiFilter, type AiRun } from '@seo/shared';
import { formatCredits, quoteLabel } from '@/lib/credits';
import { AiPrecisionTable } from '@/components/site/AiPrecision';
import { useSiteData } from '@/lib/queries';
import { NotCompetitorButton } from './_components/not-competitor';
import { useCycleDay } from '@/lib/cycle-day';
import { cn, fmtAgo, fmtDate } from '@/lib/utils';
import { AnnotationLegend, ChartCard, Sparkline, TimeSeriesChart, type Series } from '@/components/charts';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Callout, EmptyState } from '@/components/ui/feedback';
import { Delta, Meter, PageHeader } from '@/components/ui/misc';
import { CountUp, HeroNextStep, HeroStat, IconTile, MetricCard, ScoreRing, Stagger, SummaryHero } from '@/components/insight';
import { DataTable, type Column } from '@/components/ui/table';
import { EngineActionList, RUN_LABEL, runFromApiBody, typeLabel, type ResolvedAction } from './_components/actions';
import { aiInputsOf, AiQuestionButton, resolveAiAction, resolveAiQuestion } from './_components/ai-question';
import { QuestionGrid, engineLabel } from './_components/ai';
import { AiFilterBar, ScopePanel, useAiFilter } from './_components/ai-filter';
import { AnswersBrowser, QuestionDialog } from './_components/ai-answers';
import { breakMarks, EngineTrendPanel, SovTrendPanel } from './_components/ai-trends';
import { AdsLocalPanel, AiReportsCard, CompetitorsPanel, CopilotTruth, DemandPanel, FanoutGapPanel, ImpactPanel, OurPagesPanel, PersonaEffectPanel, SentimentPanel2, ShoppingPanel, SourcesPanel2 } from './_components/ai-panels2';
import { AlertRulesPanel } from './_components/ai-rules';
import { AiPilotPanel } from './_components/ai-pilot';
import { PanelManager, SegmentsSection } from './_components/ai-panel';
import { AiQuestionCoverage } from './_components/ai-question-coverage';
import { AccessPanel, AiTrafficPanel, DiscoveryPanel, GroupsPanel, IndexPanel, PerceptionPanel } from './_components/ai-insights';
import { AiGrowthSection } from './_components/ai-growth';
import { AiRankSection, AiRankShadowPanel } from './_components/ai-rank';
import { useOrgCtx } from '@/lib/context';
import { Chips, DataGate, FillHeight, MetricSwitch, Kind, Panel, SectionHeading, ToolButton, YesNo, useSitePage } from './_components/kit';
import { lastTwo, pct, sortByDate, timeAxisFormat, urlPath } from './_components/format';
import { AiDelta, aiHeadline, aiNamedHint, aiRateMethod, compareNote } from './_components/ai-compare';
import { simplifyOn } from '@/lib/flags';
import { ChartTitle, DashSkeleton, FigureTile, HeroEyebrow, RankedBars } from './_components/visuals';

export default function AiVisibilityPage() {
  const { org, site } = useSitePage();
  const day = useCycleDay(site);
  // W2-A: one filter bar scopes the page; it lives in the URL (?engine=&cluster=&persona=&market=&stage=&from=&to=)
  const [filter, setFilter, clearFilter] = useAiFilter();
  const q = useSiteData(org.id, site.id, 'ai', aiFilterQuery(filter));
  // TR28-E (M27): the engines and the panel size from the website's own data (one count everywhere), never "above 50 questions" for 10
  const engines = aiEnginesSummary(q.data?.latest?.engines.map((e) => e.key));
  const panelN = q.data ? aiPanelQuestions(q.data.prompts, q.data.promptsMax) : 0;   // LT-E2: the questions asked, cut at the panel size (never the retired ones)
  return (
    <div>
      <PageHeader
        icon={<Bot />}
        title="AI visibility"
        description={`Is ${site.domain} named when buyers ask AI assistants, and what is that worth? Your questions go to ${engines.text}, in the weekly run ${day.every}. The daily pulse asks ${aiPulseCadenceText(panelN)} on ChatGPT, Gemini and Google AI Mode.`}
        actions={
          <ToolButton mode="ai_visibility" variant="primary" icon={<Bot className="size-4" />}>
            Run an AI visibility check
          </ToolButton>
        }
      />
      <DataGate q={q} skeleton={<DashSkeleton />}>
        {(d) => <AiBody d={d} refetching={q.isFetching} filter={filter} setFilter={setFilter} clearFilter={clearFilter} />}
      </DataGate>
    </div>
  );
}

function AiBody({ d, refetching, filter, setFilter, clearFilter }: { d: AiData; refetching: boolean; filter: AiFilter; setFilter: (p: Partial<AiFilter>) => void; clearFilter: () => void }) {
  const { site, can, page } = useSitePage();
  const { org, me } = useOrgCtx();
  const runs = useMemo(() => sortByDate(d.runs, (r) => r.checkedAt), [d.runs]);
  const [L, P] = lastTwo(runs);
  const engineNames = useMemo(() => Object.fromEntries((d.latest?.engines ?? []).map((e) => [e.key, e.name])), [d.latest]);
  // W2-A: the date range scopes the charts and run tables; the headline stays the latest run's (its comparison is with the run before)
  const shownRuns = useMemo(() => runs.filter((r) => aiInRange(r.checkedAt, filter)), [runs, filter]);
  const shownDays = useMemo(() => d.daily.filter((x) => aiInRange(x.date, filter)), [d.daily, filter]);
  const [question, setQuestion] = useState<string | null>(null);
  const x = d.latest?.extras ?? null;
  const promptText = (id: string) => d.prompts.find((p) => p.promptId === id)?.prompt ?? id;
  // the page's answers come paged (W2-A); a server without the paging still sends `answers`, read as before
  const results = d.answerResults ?? d.answers.map((a) => ({ promptId: a.promptId, engine: a.engine, result: (!a.answered ? 'none' : a.cited ? 'cited' : a.mentioned ? 'named' : 'absent') as 'none' | 'cited' | 'named' | 'absent' }));

  if (!L && !d.latest && !d.report)
    return (
      <div className="space-y-6">
        <EmptyState
          icon={<Bot className="size-5" />}
          title="No AI visibility check yet"
          description={`The check asks your buyers' questions on ChatGPT, Gemini, Perplexity, Claude, Google AI Mode and AI Overviews (Copilot optional), and shows who gets named, how AI describes you, which sources it trusts, whether AI crawlers can read your site and what AI visits are worth. About ${quoteLabel(estimateAiVisibilityCost().fullRun + estimateAiVisibilityCost().weekly / 4.33)} for the first full check.`}
          action={
            <>
              <ToolButton mode="ai_visibility" variant="primary">
                Run the first check
              </ToolButton>
              {can('admin') && (
                <ButtonLink to={page('settings/tracking')} variant="secondary">
                  Weekly monitor settings
                </ButtonLink>
              )}
            </>
          }
        />
        {/* browser pass D4 (2026-11-06): a website in AI ranking `on` says when its first plan comes, even before the first check */}
        {d.aiRank && <AiRankSection plan={d.aiRank} domain={site.domain} />}
      </div>
    );

  // A6 (2026-10-23): the report's prose, grid and actions are shown as current only when they were written for the latest run
  const reportCurrent = !!d.report && (d.report.current || !L);
  const reportLabel = d.report ? `From the report of ${fmtDate(d.report.receivedAt)}` : '';
  const brief = d.report?.brief;
  // A4: the engine's alerts with their level (it joins them with " | "; a text may hold commas)
  // 2026-11-05 (client report): only what needs a look is an alert; a note about the run (a request an AI engine did not answer, a lookup
  // read from an earlier run) sits in a calm box of its own instead of the warning
  const alerts = (L?.alertItems ?? []).filter((a) => a.level === 'high' || a.level === 'medium');
  const notes = (L?.alertItems ?? []).filter((a) => a.level !== 'high' && a.level !== 'medium');
  // A1: no subtraction of two runs here; the comparison (and its reason when there is none) comes with the run
  const cmp = L?.compare ?? null;
  // A8: the period the rates were counted over, as the run records it
  const period = aiWindowLabel(cmp);
  const runNote = L ? (P ? `Run of ${fmtDate(L.checkedAt)}, rates counted over ${period}. ${compareNote(cmp, fmtDate) ?? ''} AI answers vary between asks: read a change against the 95% range.` : `First run, ${fmtDate(L.checkedAt)}: changes appear from the next comparable run.`) : null;
  // UX-4: the hero says the run and, when there is no comparison, why; the method (95% range, the test) stays in the info tips
  const runPlain = L && P && simplifyOn() ? `Run of ${fmtDate(L.checkedAt)}, rates counted over ${period}.${cmp && !cmp.comparable ? ` ${cmp.reason}` : ''}` : runNote;
  const namedHint = L ? aiNamedHint(L, period, d.panel?.size) : null;
  const engines = d.latest?.engines ?? [];
  const askedBrand = engines.filter((e) => e.knowsBrand != null);
  const knownBrand = askedBrand.filter((e) => e.knowsBrand).length;
  const access = d.latest?.access ?? null;

  return (
    <Stagger className="space-y-6">
      <AiFilterBar d={d} filter={filter} onChange={setFilter} onClear={clearFilter} engineNames={engineNames} />
      {d.scope && <ScopePanel scope={d.scope} engineNames={engineNames} />}
      {alerts.length > 0 && (
        <Callout tone="warning" title="Alerts from the latest run">
          <ul className="list-disc space-y-0.5 pl-4">
            {alerts.map((a) => (
              <li key={a.level + a.text}>
                <span className="font-medium">{a.level === 'high' ? 'Important: ' : 'Worth a look: '}</span>
                {a.text}
              </li>
            ))}
          </ul>
        </Callout>
      )}
      {notes.length > 0 && (
        <Callout tone="info" title="About the latest run">
          <ul className="list-disc space-y-0.5 pl-4">
            {notes.map((a) => (
              <li key={a.level + a.text}>{a.text}</li>
            ))}
          </ul>
        </Callout>
      )}

      {/* are you named when buyers ask AI, and what changed since the last run */}
      <SummaryHero
        tone="blue"
        eyebrow={
          <HeroEyebrow tag="AI answers">
            {L ? `Run of ${fmtDate(L.checkedAt)} · ${compactNumber(L.answers)} answers to ${aiRunQuestions(L, d.panel?.size).text}${cmp?.comparable && cmp.previousAt ? ` · change vs ${fmtDate(cmp.previousAt)}` : P ? ' · not compared with the previous run' : ''}` : d.report ? `Weekly AI visibility report · ${fmtAgo(d.report.receivedAt)}` : undefined}
          </HeroEyebrow>
        }
        title={aiHeadline(L?.mentionRate ?? null, cmp, reportCurrent ? brief?.headline : undefined)}
        description={L ? ((reportCurrent ? brief?.headline : undefined) ?? runPlain ?? undefined) : undefined}
        aside={d.report && reportCurrent && d.report.actions.length > 0 ? <AiNextStep actions={d.report.actions} inputs={aiInputsOf(d, site.country)} /> : undefined}
        stats={
          L ? (
            <>
              <HeroStat
                label="Named in answers"
                info={simplifyOn() && namedHint?.method ? <>{runNote} {namedHint.method}.</> : runNote}
                value={L.mentionRate == null ? <span className="text-base">Not measured</span> : <CountUp value={L.mentionRate} format={(v) => pct(v)} />}
                delta={<AiDelta compare={cmp} metric="named_rate" method={namedHint?.method} />}
                trend={<Sparkline data={runs.map((r) => ({ v: r.mentionRate }))} dataKey="v" />}
                hint={simplifyOn() && namedHint ? namedHint.hint : L.ciNamed ? `95% range ${pct(L.ciNamed[0], 0)} to ${pct(L.ciNamed[1], 0)} · ${compactNumber(L.samples)} answers, ${period}` : L.mentionLo != null && L.mentionHi != null ? `95% range ${pct(L.mentionLo, 0)} to ${pct(L.mentionHi, 0)} · ${compactNumber(L.samples)} answers, ${period}` : `of ${compactNumber(L.answers)} answers to ${aiRunQuestions(L, d.panel?.size).text}`}
              />
              <HeroStat
                label="Share of voice"
                info="Your mentions among all brands named"
                value={L.shareOfVoice == null ? <span className="text-base">Not measured</span> : <CountUp value={L.shareOfVoice} format={(v) => pct(v)} />}
                delta={<AiDelta compare={cmp} metric="share_of_voice" method={aiRateMethod(null, L.samples || L.answers, period)} />}
                trend={<Sparkline data={runs.map((r) => ({ v: r.shareOfVoice }))} dataKey="v" />}
                hint={L.indexSov != null ? `Market-wide (every AI answer): ${pct(L.indexSov)}` : 'Your mentions among all brands named'}
              />
              <HeroStat
                label="Your pages cited"
                value={<CountUp value={L.citationRate} format={(v) => pct(v)} />}
                delta={<AiDelta compare={cmp} metric="cited_rate" method={aiRateMethod(L.ciCited, L.samples || L.answers, period)} />}
                trend={<Sparkline data={runs.map((r) => ({ v: r.citationRate }))} dataKey="v" />}
                hint={`Answers that link to a page of yours, of ${compactNumber(L.samples || L.answers)} answers, ${period} · AI Overview shown for ${pct(L.aioPresence, 0)} of your searches`}
              />
              <HeroStat
                label="AI visits (28 days)"
                value={L.aiSessions != null ? <CountUp value={L.aiSessions} format={compactNumber} /> : '-'}
                delta={L.aiSessions != null && P?.aiSessions != null && P.aiSessions > 0 ? <Delta value={(100 * (L.aiSessions - P.aiSessions)) / P.aiSessions} suffix="%" /> : undefined}
                trend={runs.some((r) => r.aiSessions != null) ? <Sparkline data={runs.filter((r) => r.aiSessions != null).map((r) => ({ v: r.aiSessions }))} dataKey="v" /> : undefined}
                hint={L.aiSessions != null ? `${compactNumber(L.aiConversions ?? 0)} key events${L.aiRevenue ? ` · ${compactNumber(L.aiRevenue)} revenue` : ''} from ChatGPT, Gemini, Perplexity ...` : L.runKind ? 'Connect GA4 to see visits and revenue from AI' : 'From the next weekly run (GA4 visits and revenue from AI)'}
              />
            </>
          ) : undefined
        }
      />

      {(brief?.headline || brief?.summary) && (
        <Panel title={reportCurrent ? "This week's AI summary" : `AI summary, ${reportLabel.toLowerCase()}`} icon={<Sparkles />} description={d.report ? (reportCurrent ? `Weekly AI visibility report · ${fmtAgo(d.report.receivedAt)}` : `Written for an earlier run than the figures above (${fmtAgo(d.report.receivedAt)})`) : undefined}>
          {!brief?.summary && brief?.headline && <p className="text-sm font-medium text-ink">{brief.headline}</p>}
          {brief?.summary && <p className="max-w-4xl text-sm leading-relaxed text-ink-2">{brief.summary}</p>}
        </Panel>
      )}

      {L && (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <MetricCard
            label="AI visibility score"
            icon={<Gauge />}
            visual={L.visibilityScore != null ? <ScoreRing label="AI visibility score" value={L.visibilityScore} tone="accent" display={<CountUp value={L.visibilityScore} format={(v) => v.toFixed(0)} />} suffix="/100" size={68} /> : undefined}
            value="-"
            delta={<AiDelta compare={cmp} metric="visibility_score" suffix="" method={aiRateMethod(null, L.samples || L.answers, period)} />}
            sparkline={runs.some((r) => r.visibilityScore != null) ? <Sparkline data={runs.filter((r) => r.visibilityScore != null).map((r) => ({ v: r.visibilityScore }))} dataKey="v" /> : undefined}
            meta="Whether you are named, how high and whether you are linked, weighted by how often each question is asked"
          />
          <MetricCard
            label="Assistants that know you"
            icon={<BadgeCheck />}
            info="&quot;Knows your brand&quot; asks each assistant directly what it knows about you. A brand it does not know is rarely recommended."
            visual={askedBrand.length ? <ScoreRing label="Assistants that know your brand" value={(knownBrand / askedBrand.length) * 100} tone="accent" display={`${knownBrand}/${askedBrand.length}`} valueText={`${knownBrand} of ${askedBrand.length}`} size={68} /> : undefined}
            value="-"
            meta={askedBrand.length ? `${knownBrand} of ${askedBrand.length} assistants asked know your brand${engines.length > askedBrand.length ? ` · ${engines.length - askedBrand.length} not asked` : ''}` : 'Asked on the monthly full run'}
          />
          <MetricCard
            label="AI Overview shown"
            icon={<ScanSearch />}
            info="Share of your tracked searches where Google shows an AI Overview"
            visual={<ScoreRing label="AI Overview shown" value={L.aioPresence} tone="accent" display={<CountUp value={L.aioPresence} format={(v) => pct(v, 0)} />} valueText={pct(L.aioPresence, 0)} size={68} />}
            value="-"
            meta={`You cited in AI Overviews: ${pct(L.aioCitationRate)}`}
          />
          <MetricCard
            label="AI crawlers"
            icon={access ? access.ok ? <ShieldCheck /> : <ShieldAlert /> : <ShieldCheck />}
            tone={access ? (access.ok ? 'good' : 'critical') : 'blue'}
            info="An assistant can only cite a page its crawler may fetch"
            value={access ? (access.ok ? 'Allowed' : 'Blocked') : '-'}
            meta={
              access ? (
                <span className={cn('inline-flex items-start gap-1.5 font-medium', access.ok ? 'text-good-text' : 'text-critical-text')}>
                  {access.ok ? <CheckCircle2 className="mt-px size-3.5 shrink-0" aria-hidden /> : <OctagonAlert className="mt-px size-3.5 shrink-0" aria-hidden />}
                  {access.ok ? 'AI search crawlers can read the site' : 'Some AI crawlers are blocked'}
                </span>
              ) : (
                'Checked with the weekly run'
              )
            }
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <RunsTrend runs={shownRuns} daily={shownDays} loading={refetching} className="xl:col-span-3" />
        <Panel title="Share of voice" icon={<Trophy />} description="Competitors named across all answers in the latest run" info="Share of all brand mentions; the number is mentions. ★ = a competitor you set; others were found in the answers." className="xl:col-span-2">
          {d.latest?.competitors.length || L ? (
            <>
              <RankedBars
                you={site.domain}
                items={[
                  ...(d.latest?.competitors ?? [])
                    .filter((c) => c.domain !== site.domain)
                    .map((c) => ({ label: c.domain, value: c.share, sub: `${c.mentions}${c.auto ? '' : ' ★'}`, action: can('member') && c.domain.includes('.') ? <NotCompetitorButton domain={c.domain} /> : undefined })),
                  ...(L && L.shareOfVoice != null ? [{ label: site.domain, value: L.shareOfVoice, sub: '' }] : []),
                ]
                  .sort((a, b) => b.value - a.value)
                  .slice(0, 9)}
              />
              <p className="mt-3 text-xs text-ink-3">Share of all brand mentions; the number is mentions. ★ = a competitor you set; others were found in the answers.</p>
            </>
          ) : (
            <EmptyState className="py-6" icon={<Trophy className="size-5" />} title="No brands named yet." />
          )}
          {/* CR17-F (client report C5): software makers and platforms AI names are products, never competitors, never in the share of voice */}
          {(d.latest?.softwareNamed?.length ?? 0) > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <h3 className="text-sm font-medium text-ink">Software and platforms AI names</h3>
              <p className="mt-0.5 text-xs text-ink-3">These are products AI mentions, not businesses competing with you. They are not in the share of voice.</p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {d.latest!.softwareNamed.slice(0, 12).map((x) => (
                  <li key={x.domain || x.name} className="inline-flex h-6 items-center gap-1 rounded-md bg-surface-2 px-2 text-xs text-ink-2" title={x.domain || x.name}>
                    <span className="max-w-[12rem] truncate">{x.name || x.domain}</span>
                    <span className="tabular text-ink-3">{x.answers}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      </div>

      {/* W2-A: per engine and per competitor over time, from the rows already stored, broken where a run was not compared */}
      {runs.length > 0 && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <EngineTrendPanel runs={runs} filter={filter} engineNames={engineNames} />
          <SovTrendPanel runs={runs} filter={filter} domain={site.domain} />
        </div>
      )}
      {L?.ciMethod && <p className="-mt-3 text-xs text-ink-3">Ranges on this run are {aiCiMethodLabel(L.ciMethod)}{x?.ci?.note ? `: ${x.ci.note}` : ''}.</p>}

      {(x?.sov || x?.sources) && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:items-start">
          {x?.sov && <CompetitorsPanel sov={x.sov} domain={site.domain} ownShare={L?.shareOfVoice ?? null} />}
          {x?.sources && <SourcesPanel2 sources={x.sources} />}
        </div>
      )}
      {x?.urls && <OurPagesPanel urls={x.urls} />}
      {x?.impact && x.impact.length > 0 && <ImpactPanel impact={x.impact} questionText={promptText} />}
      {x?.fanoutGap && x.fanoutGap.queries.length > 0 && <FanoutGapPanel gap={x.fanoutGap} />}
      {(x?.sentiment || x?.personaEffect?.length) && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:items-start">
          {x?.sentiment && <SentimentPanel2 sentiment={x.sentiment} />}
          {x?.personaEffect && x.personaEffect.length > 0 && <PersonaEffectPanel effect={x.personaEffect} />}
        </div>
      )}
      {(x?.shopping || x?.adsLocal) && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:items-start">
          {x?.shopping && <ShoppingPanel shopping={x.shopping} />}
          {x?.adsLocal && <AdsLocalPanel adsLocal={x.adsLocal} />}
        </div>
      )}
      {x?.demand && x.demand.questions.length > 0 && <DemandPanel demand={x.demand} questionText={promptText} />}
      {x?.notes && (x.notes.lostNote || x.notes.unanalysedNote) && <p className="text-xs text-ink-3">{[x.notes.lostNote, x.notes.unanalysedNote].filter(Boolean).join(' ')}</p>}

      {d.latest && <AiTrafficPanel traffic={d.latest.traffic} />}

      {d.latest && (d.latest.perception || d.latest.access) && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:items-start">
          <PerceptionPanel perception={d.latest.perception} />
          <AccessPanel access={d.latest.access} />
        </div>
      )}

      {d.segments && d.segments.rows.length > 0 ? <SegmentsSection segments={d.segments} panel={d.panel} /> : d.latest && <GroupsPanel stages={d.latest.stages} clusters={d.latest.clusters} />}

      {d.report && d.report.questions.length > 0 && (
        <section>
          <SectionHeading icon={<Grid3x3 />} title="Question × engine" description={`Every tracked buyer question on every engine · report of ${fmtDate(d.report.receivedAt)}${reportCurrent ? '' : ' (an earlier run than the figures above)'}`} info="Darker blue = stronger presence: cited (links to your page), then named; grey = answered without you." />
          <Card className="p-4">
            <QuestionGrid questions={d.report.questions} engineNames={engineNames} />
          </Card>
        </section>
      )}

      {d.latest && d.latest.engines.length > 0 && (
        <section>
          <SectionHeading icon={<Bot />} title="By engine" description={`Each assistant over ${period} (the weekly run plus the daily pulse on the fast engines, when it is on). Claude is asked on the monthly full run; its result is carried between runs.`} />
          <Card className="p-4">
            <EngineTable engines={d.latest.engines} />
            {/* R-A10: Copilot's ground truth is the owner's own Bing export whenever one is in the period (W2-E3 §4: its label is the line) */}
            {x?.imports?.copilot && <CopilotTruth c={x.imports.copilot} />}
          </Card>
          {L && L.samples > 0 && <MeasuredPrecision run={L} engines={d.latest.engines} />}
        </section>
      )}

      {d.latest && d.latest.gaps.length > 0 && <Gaps d={d} />}

      {d.report && d.report.actions.length > 0 && (
        <Panel title="What to do next" description={reportCurrent ? "The engine's actions from the latest AI visibility report" : `${reportLabel}, an earlier run than the figures above`} icon={<Lightbulb />} flush>
          <EngineActionList actions={d.report.actions} resolve={aiResolver(aiInputsOf(d, site.country))} />
        </Panel>
      )}

      <AiGrowthSection growth={d.growth} inputs={aiInputsOf(d, site.country)} />
      {/* AIR (2026-11-06): the AI ranking plan of a website in `on` mode (nothing for off or the private trial); the trial view for platform admins */}
      <AiRankSection plan={d.aiRank} domain={site.domain} />
      {me.platformAdmin && <AiRankShadowPanel orgId={org.id} siteId={site.id} />}

      {d.latest?.index && <IndexPanel index={d.latest.index} domain={site.domain} />}
      {d.latest?.index && <DiscoveryPanel index={d.latest.index} tracked={d.prompts.map((p) => p.prompt)} />}

      {d.latest && !x?.sources && (
        <Panel title="Sources AI trusts" icon={<Library />} description="Domains the assistants cite for your questions. Being mentioned there is how you get into the answers" flush>
          <div className="px-4 pb-4">
            <SourcesTable sources={d.latest.sources} />
          </div>
        </Panel>
      )}

      {d.latest && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
          <div className="contents">
            {!x?.urls && <Panel title="Your pages AI cites" icon={<FileText />} description="Pages of yours used as a source">
              {d.latest.pages.length ? (
                <ul className="divide-y divide-line">
                  {d.latest.pages.map((p) => (
                    <li key={p.url} className="flex items-start justify-between gap-3 py-2 text-sm first:pt-0 last:pb-0">
                      <a href={p.url} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate text-accent-text hover:underline transition-colors duration-150 ease-brand" title={p.url}>
                        {urlPath(p.url)}
                      </a>
                      <span className="shrink-0 text-right text-xs text-ink-3">
                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-soft px-1.5 font-medium tabular text-accent-text">{p.citations}</span> · {p.engines.map((e) => engineLabel(e, e)).join(', ')}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] leading-relaxed text-ink-2">No page of yours is cited yet. Pages that answer one question directly, with sources and a clear author, are the ones assistants quote. See "What to do next".</p>
              )}
            </Panel>}
            {d.latest.market && <MarketView market={d.latest.market} domain={site.domain} />}
          </div>
        </div>
      )}

      <section>
        <SectionHeading icon={<MessagesSquare />} title="Answers" description="What each assistant said: the brands in the order named, every citation, the pages it read and the searches it ran. Open a question for every engine side by side and its history." />
        <Card className="p-4">
          <AnswersBrowser filter={filter} engineNames={engineNames} embedded={d.answers.length ? { answers: d.answers, runId: L?.runId ?? null, checkedAt: L?.checkedAt ?? null } : undefined} />
        </Card>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:items-start">
        <AlertRulesPanel d={d} engineNames={engineNames} />
        <AiReportsCard used={x?.imports ?? null} />
        <AiPilotPanel />
      </div>

      <AiQuestionCoverage />
      <section>
        <SectionHeading icon={<ListChecks />} title="Your question panel" description={can('admin') ? 'Up to 500 buyer questions by topic, buyer role and market: add, import, edit, pin or switch off' : 'The questions asked every week (admins can change them)'} />
        <Card className="p-4">
          <PanelManager prompts={d.prompts} results={results} suggestions={d.latest?.index?.suggestions?.map((s) => ({ question: s.question, volume: s.volume })) ?? []} setting={d.promptsMax} engines={d.latest?.engines.map((e) => e.key) ?? []} onQuestion={setQuestion} />
        </Card>
      </section>
      <QuestionDialog promptId={question} onClose={() => setQuestion(null)} engineNames={engineNames} />
    </Stagger>
  );
}

/**
 * Client report 2026-11-16 (issue 1): an AI question's page action, through the shared resolver (the question's own search, the AI target,
 * "Improve <page>" or no write button when its page exists). Every other action keeps the engine's own run.
 */
function aiResolver(inputs: AiQuestionInputs) {
  return (a: EngineAction): ResolvedAction => {
    const r = resolveAiAction(a, inputs);
    if (!r) return undefined;
    return { keyword: r.keyword, run: r.run, label: r.label, ...(r.step === 'open' && r.pageUrl ? { href: r.pageUrl } : {}), note: r.note };
  };
}

/** The engine's top action, as the hero's next step (same form and prefill as its button in "What to do next"). */
function AiNextStep({ actions, inputs }: { actions: NonNullable<AiData['report']>['actions']; inputs: AiQuestionInputs }) {
  const { can, tool } = useSitePage();
  const a = [...actions].sort((x, y) => x.priority - y.priority)[0];
  if (!a) return null;
  const ai = resolveAiAction(a, inputs);
  const run = runFromApiBody(a.apiBody) ?? (a.type === 'publish' && a.keyword ? { mode: 'published' as const, prefill: { keyword: a.keyword, ...(a.url ? { publishedUrl: a.url } : {}) } } : null);
  return (
    <HeroNextStep
      icon={<Lightbulb />}
      eyebrow={`Next step${a.type ? ` · ${typeLabel(a.type)}` : ''}`}
      title={a.action}
      actions={
        ai ? (
          <>
            <AiQuestionButton action={ai} onDark />
            {ai.note && <p className="w-full text-xs leading-snug text-on-ink/90">{ai.note}</p>}
          </>
        ) : run && can('member') ? (
          <ButtonLink to={tool(run.mode, run.prefill)} size="sm" variant="secondary">
            {RUN_LABEL[run.mode] ?? 'Start'}
            <ArrowRight className="size-3.5" aria-hidden />
          </ButtonLink>
        ) : undefined
      }
    />
  );
}

type TMetric = 'you' | 'daily' | 'score' | 'aio';
function RunsTrend({ runs, daily, loading, className }: { runs: AiRun[]; daily: AiDay[]; loading: boolean; className?: string }) {
  const [m, setM] = useState<TMetric>('you');
  const pctS = (key: string, label: string): Series => ({ key, label, format: (v) => pct(v) });
  const series: Series[] =
    m === 'you'
      ? [pctS('mentionRate', 'Named'), pctS('citationRate', 'Cited'), pctS('shareOfVoice', 'Share of voice')]
      : m === 'daily'
        ? [pctS('mentionRate', 'Named'), pctS('citationRate', 'Cited')]
        : m === 'score'
          ? [{ key: 'visibilityScore', label: 'Visibility score', format: (v) => `${v.toFixed(0)}/100` }]
          : [pctS('aioPresence', 'AI Overview shown'), pctS('aioCitationRate', 'You cited in AI Overviews')];
  // credits (app/docs/CREDITS.md): a run shows the credits the ledger charged for it (A9: null = no charge on record, never a rebuilt figure)
  const rows = runs.map((r) => ({ checkedAt: r.checkedAt, mentionRate: r.mentionRate, citationRate: r.citationRate, shareOfVoice: r.shareOfVoice, aioPresence: r.aioPresence, aioCitationRate: r.aioCitationRate, visibilityScore: r.visibilityScore, prompts: r.prompts, answers: r.answers, credits: r.credits, compared: r.compare ? (r.compare.comparable ? 'Yes' : 'No: ' + (r.compare.reason ?? '')) : '-' }));
  // A7: a sampled or partial morning, or one under the answer floor, is marked in the table; the line is the pooled reading
  const dayRows = daily.map((x) => ({ checkedAt: `${x.date}T12:00:00.000Z`, mentionRate: x.mentionRate, citationRate: x.citationRate, visibilityScore: x.visibilityScore, answers: x.samples, asked: pulseAskedLabel(x) }));
  const sampledDays = daily.filter((x) => x.sampleMode === 'sample').length;
  const markedDays = daily.filter((x) => x.partial || x.enough === false).length;
  // W2-A (finishes F3's A1 step 4): a run that was not compared with the run before starts a new line, with a numbered marker
  const runRows = m === 'score' ? runs.filter((r) => r.visibilityScore != null) : runs;
  const broken = aiTrendRows(runRows, (r) => rows.find((x) => x.checkedAt === r.checkedAt) as unknown as Record<string, number | null>);
  const marks = m === 'daily' ? [] : breakMarks(broken.breaks);
  const data = m === 'daily' ? dayRows : broken.rows;
  const options: { value: TMetric; label: string }[] = [
    { value: 'you', label: 'Weekly' },
    ...(daily.length ? [{ value: 'daily' as const, label: 'Daily' }] : []),
    ...(runs.some((r) => r.visibilityScore != null) ? [{ value: 'score' as const, label: 'Score' }] : []),
    { value: 'aio', label: 'AI Overviews' },
  ];
  return (
    <ChartCard
      className={className}
      title={<ChartTitle icon={<LineChartIcon />}>Over time</ChartTitle>}
      description={
        m === 'daily'
          ? `${daily.length} days of the AI pulse (fast engines) · percent of answers${sampledDays ? ` · ${sampledDays} mornings asked a rotating sample of the panel, so day-to-day moves are partly which questions were drawn` : ''}${markedDays ? ` · ${markedDays} partial or thin mornings are marked in the table` : ''}`
          : `${runs.length} ${runs.length === 1 ? 'run' : 'runs'} · ${m === 'score' ? '0-100' : 'percent of answers'}${runs.some((r) => r.compare && !r.compare.comparable && r.compare.previousAt) ? ' · runs marked "not compared" changed the questions, the engines or the way answers are counted; the table says why for each' : ''}`
      }
      series={series}
      loading={loading}
      actions={<MetricSwitch label="Metric" value={m} onChange={setM} options={options} />}
      table={{
        columns: [
          { key: 'checkedAt', label: m === 'daily' ? 'Day' : 'Run', format: (v) => fmtDate(String(v)) },
          { key: 'mentionRate', label: 'Named', align: 'right', format: (v) => pct(Number(v)) },
          { key: 'citationRate', label: 'Cited', align: 'right', format: (v) => pct(Number(v)) },
          ...(m === 'daily' ? [] : [{ key: 'shareOfVoice', label: 'SoV', align: 'right' as const, format: (v: unknown) => pct(Number(v)) }, { key: 'aioPresence', label: 'AIO shown', align: 'right' as const, format: (v: unknown) => pct(Number(v)) }]),
          { key: 'visibilityScore', label: 'Score', align: 'right', format: (v) => (v == null ? '-' : Number(v).toFixed(0)) },
          { key: 'answers', label: 'Answers', align: 'right' },
          ...(m === 'daily'
            ? [{ key: 'asked', label: 'Asked' }]
            : [
                { key: 'credits', label: 'Credits charged', align: 'right' as const, format: (v: unknown) => (v == null ? '-' : formatCredits(Number(v), { unit: false })) },
                { key: 'compared', label: 'Compared with the run before' },
              ]),
        ],
        rows: [...data].filter((r) => !(r as { gap?: boolean }).gap).reverse(),
      }}
      footer={marks.length ? <AnnotationLegend annotations={marks} data={data} xKey="checkedAt" /> : undefined}
    >
      {data.length ? (
        <FillHeight min={250}>
          {(h) => <TimeSeriesChart data={data} xKey="checkedAt" xFormat={timeAxisFormat(data.map((r) => String(r.checkedAt)))} series={series} height={h} yFormat={(v) => (m === 'score' ? `${v}` : `${v}%`)} yDomain={[0, m === 'score' ? 100 : 'auto']} connectNulls={m === 'daily'} annotations={marks} />}
        </FillHeight>
      ) : (
        <EmptyState className="py-10" icon={<LineChartIcon className="size-5" />} title="No runs stored yet" />
      )}
    </ChartCard>
  );
}

/**
 * B8-7: what this panel and cadence can tell apart, from the latest run's own sample (answers over 7 days per buyer question). The
 * brand question (asked on the month's full run) is not a buyer question and is left out of the count.
 */
/** A7: what one pulse morning asked, in words for the table. */
export function pulseAskedLabel(x: AiDay): string {
  const parts: string[] = [];
  if (x.sampleMode === 'sample') parts.push(x.questionsAsked != null ? `sample of ${x.questionsAsked}${x.panelSize ? ` of ${x.panelSize}` : ''}` : 'rotating sample');
  else if (x.sampleMode === 'full') parts.push(x.questionsAsked != null ? `all ${x.questionsAsked}` : 'whole panel');
  if (x.partial) parts.push('partial: an engine returned nothing');
  if (x.enough === false) parts.push('too few answers for a rate');
  return parts.join(' · ') || '-';
}

function MeasuredPrecision({ run, engines }: { run: AiRun; engines: AiEngineStat[] }) {
  const asked = engines.filter((e) => !e.carried && e.asked > 0);
  const keys = asked.map((e) => e.key).filter((k): k is AiEngine => AI_ENGINE_VALUES.includes(k as AiEngine));
  const pulseSamples = engines.reduce((s, e) => s + (e.pulseSamples || 0), 0);
  const questions = Math.max(1, aiRunQuestions(run).buyer);   // the brand question is asked on the month's full run (LT-E2: and on demand)
  return (
    <AiPrecisionTable
      className="mt-3"
      panel={run.prompts}
      engines={keys}
      pulse={pulseSamples > 0}
      measured={{ samples: run.samples, pulseSamples, questions, checkedAt: run.checkedAt, ratePeriod: run.compare?.window ? aiWindowLabel(run.compare) : null }}
    />
  );
}

function EngineTable({ engines }: { engines: AiEngineStat[] }) {
  const columns: Column<AiEngineStat>[] = [
    {
      key: 'name',
      header: 'Engine',
      sortValue: (e) => e.name,
      cell: (e) => (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-ink">{e.name || engineLabel(e.key)}</span>
          {e.carried && <Kind>monthly · carried</Kind>}
        </span>
      ),
    },
    { key: 'samples', header: 'Answers counted', align: 'right', sortValue: (e) => e.samples, cell: (e) => <span title={e.pulseSamples ? `${e.pulseSamples} from the daily pulse` : undefined}>{e.samples}{e.pulseSamples ? <span className="text-xs text-ink-3"> ({e.pulseSamples} daily)</span> : null}</span> },
    {
      key: 'mentioned',
      header: 'Named',
      align: 'right',
      sortValue: (e) => e.mentionRate,
      cell: (e) => (
        <span className="inline-flex items-center justify-end gap-2">
          <Meter value={e.mentionRate} className="hidden w-14 sm:block" label={`${e.name || engineLabel(e.key)} named in ${pct(e.mentionRate, 0)}`} />
          <span>
            {e.mentioned} <span className="text-xs text-ink-3">({pct(e.mentionRate, 0)})</span>
          </span>
        </span>
      ),
    },
    {
      key: 'cited',
      header: 'Cited',
      align: 'right',
      sortValue: (e) => e.citationRate,
      cell: (e) => (
        <span>
          {e.cited} <span className="text-xs text-ink-3">({pct(e.citationRate, 0)})</span>
        </span>
      ),
    },
    { key: 'ci', header: '95% range', hideOnMobile: true, sortValue: (e) => (e.ci ? e.ci[1] - e.ci[0] : 999), cell: (e) => (e.ci ? <span className="tabular text-[13px] text-ink-2">{pct(e.ci[0], 0)} to {pct(e.ci[1], 0)}</span> : <span className="text-ink-3">-</span>) },
    { key: 'knows', header: 'Knows your brand', sortValue: (e) => (e.knowsBrand == null ? -1 : e.knowsBrand ? 1 : 0), cell: (e) => <YesNo value={e.knowsBrand} unknown="Not asked" /> },
    { key: 'errors', header: 'Errors', align: 'right', hideOnMobile: true, sortValue: (e) => e.errors, cell: (e) => (e.errors ? <span className="text-warning-text">{e.errors}</span> : <span className="text-ink-3">0</span>) },
  ];
  return (
    <>
      <DataTable rows={engines} columns={columns} rowKey={(e) => e.key} dense pageSize={20} />
      <p className="mt-2 text-xs text-ink-3">"Knows your brand" asks each assistant directly what it knows about you. A brand it does not know is rarely recommended. The 95% range is where the true rate most likely lies; it narrows as answers add up.</p>
    </>
  );
}

function Gaps({ d }: { d: AiData }) {
  const { site } = useSitePage();
  // client report 2026-11-16 (issue 1): the question's own search (never the panel topic), its AI target, and no second page
  const inputs = aiInputsOf(d, site.country);
  const actionOf = (g: NonNullable<AiData['latest']>['gaps'][number]) =>
    resolveAiQuestion({ question: g.prompt, promptId: g.promptId, keyword: g.keyword, topic: g.topic, kind: g.kind, fanout: g.fanout, competitors: g.competitors }, inputs);
  return (
    <section>
      <SectionHeading
        icon={<MessageCircleQuestion />}
        title="Questions you lose"
        description={`${d.latest!.gaps.length} ${d.latest!.gaps.length === 1 ? 'question' : 'questions'} answered without you`}
        info="Assistants answer these without you. The page that wins them answers the question directly and is cited by the sources listed."
      />
      <Stagger className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {d.latest!.gaps.map((g) => (
          <Card key={g.prompt} className="flex flex-col p-4">
            <div className="flex items-start gap-3">
              <IconTile size="sm" tone="neutral" className="mt-0.5">
                <MessageCircleQuestion />
              </IconTile>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-snug text-ink">{g.prompt}</p>
                {(g.volume || g.stage) && (
                  <p className="mt-1 flex flex-wrap gap-1.5 text-xs text-ink-3">
                    {g.stage && <Kind>{titleCase(g.stage)}</Kind>}
                    {g.volume ? <span>{compactNumber(g.volume)} AI searches / month</span> : null}
                  </p>
                )}
              </div>
            </div>
            <dl className="mt-3 space-y-2.5 rounded-lg bg-surface-2/60 p-3 text-xs">
              <div>
                <dt className="mb-1 font-medium text-ink-3">Named instead</dt>
                <dd>
                  <Chips items={g.competitors} max={5} empty="No brand named" />
                </dd>
              </div>
              <div>
                <dt className="mb-1 font-medium text-ink-3">Sources the answers rely on</dt>
                <dd>
                  <Chips items={g.sources} max={5} />
                </dd>
              </div>
              {g.fanout.length > 0 && (
                <div>
                  <dt className="mb-1 font-medium text-ink-3">What AI searched to answer it</dt>
                  <dd className="text-ink-2">{g.fanout.slice(0, 2).join(' · ')}</dd>
                </div>
              )}
            </dl>
            {(() => {
              const act = actionOf(g);
              return (
                <div className="mt-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1.5 pt-3">
                  {act.note && <p className="mr-auto min-w-0 text-xs leading-snug text-ink-3">{act.note}</p>}
                  <AiQuestionButton action={act} />
                </div>
              );
            })()}
          </Card>
        ))}
      </Stagger>
    </section>
  );
}

type Source = NonNullable<AiData['latest']>['sources'][number];
function SourcesTable({ sources }: { sources: Source[] }) {
  const columns: Column<Source>[] = [
    {
      key: 'domain',
      header: 'Domain',
      sortValue: (s) => s.domain,
      cell: (s) => (
        <a href={`https://${s.domain}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-ink hover:text-accent-text transition-colors duration-150 ease-brand">
          <Globe className="size-3.5 text-ink-3" aria-hidden />
          {s.domain}
          <ExternalIcon className="size-3 text-ink-3" aria-hidden />
        </a>
      ),
    },
    { key: 'kind', header: 'Kind', sortValue: (s) => s.kind, cell: (s) => (s.kind ? <Kind>{titleCase(s.kind)}</Kind> : '-') },
    { key: 'citations', header: 'Citations', align: 'right', sortValue: (s) => s.citations, cell: (s) => s.citations },
    { key: 'engines', header: 'Cited by', hideOnMobile: true, sortValue: (s) => s.engines.length, cell: (s) => <span className="text-[13px] text-ink-2">{s.engines.join(', ') || '-'}</span> },
    { key: 'topics', header: 'For questions about', hideOnMobile: true, cell: (s) => <Chips items={s.topics} max={2} /> },
  ];
  return <DataTable rows={sources} columns={columns} rowKey={(s) => s.domain} initialSort={{ key: 'citations', dir: 'desc' }} dense pageSize={10} empty="No sources cited in the latest run." />;
}

function MarketView({ market, domain }: { market: NonNullable<NonNullable<AiData['latest']>['market']>; domain: string }) {
  const items = [...market.top.filter((t) => t.domain !== domain).map((t) => ({ label: t.domain, value: t.mentions, sub: '' })), ...(market.you ? [{ label: domain, value: market.you.mentions, sub: '' }] : [])].sort((a, b) => b.value - a.value);
  return (
    <Panel title="Market view" icon={<Globe />} description={`AI mentions for "${market.keyword}" across the market · ${fmtDate(market.checkedAt)}`}>
      <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <FigureTile label="Mentions in AI answers" value={compactNumber(market.totalMentions)} />
        <FigureTile label="AI search volume" value={compactNumber(market.aiSearchVolume)} />
        <FigureTile label="You" value={market.you ? `${compactNumber(market.you.mentions)} mentions` : <Badge>Not mentioned</Badge>} />
      </div>
      {items.length > 0 && <RankedBars items={items} you={domain} valueFormat={(v) => compactNumber(v)} />}
      <p className="mt-3 text-xs text-ink-3">Refreshed monthly from AI answer data across the market, not only your questions.</p>
    </Panel>
  );
}
