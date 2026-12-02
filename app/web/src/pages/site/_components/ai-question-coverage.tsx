// CR1201-COV (client report 2026-12-01, issue 3, devaicon.com): "The tool shows that most of the questions are not covered, but when I click the
// button to see which AI question I should write, it shows nothing about it instead of saying which question to update and which to rewrite."
// The Pipeline To-do "Your AI questions do not cover ..." opens this section (ai#question-coverage). It shows the topics the questions cover now
// (each with its questions, verbatim), and for each topic not covered the concrete choices: measure it instead of another topic (the questions
// replaced, verbatim, no extra credits), write your own questions about it, add questions to the panel (with the price a month), or leave it
// out. Everything comes from one server view model (GET .../ai/coverage, built with the engine's own rule), so the page shows what the next
// weekly AI check will do.
import { useEffect, useRef, useState, type Ref } from 'react';
import { useLocation } from 'react-router';
import { toast } from 'sonner';
import { ArrowRightLeft, CheckCircle2, CircleDashed, EyeOff, MessageSquarePlus, Plus, Target } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AI_COVERAGE_ANCHOR, type AiCoverage, type AiCoverageGap, type AiCoverageQuestion, type AiCoverageSwap, type AiCoverageTopic } from '@seo/shared';
import { api, toastError } from '@/lib/api';
import { noRetryOn4xx, qk, useSiteAdmin } from '@/lib/queries';
import { fmtDate } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/feedback';
import { Field, Textarea } from '@/components/ui/field';
import { Dialog } from '@/components/ui/overlay';
import { Panel, SectionHeading, useSitePage } from './kit';

export interface AiCoverageView extends AiCoverage { nextCheck: string }
export type CoverageAction = { action: 'instead'; topic: string; donor: string } | { action: 'skip' | 'unskip' | 'unpick'; topic: string };

const KIND: Record<AiCoverageTopic['kind'], string> = { ladder: 'Keyword ladder', page: 'Page', service: 'Service', keyword: 'Tracked keyword' };
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const q = (s: string) => `"${s}"`;

function useAiCoverage(orgId: string, siteId: string) {
  return useQuery({
    queryKey: qk.siteData(siteId, 'ai-coverage'),
    queryFn: () => api<AiCoverageView | null>(`/api/orgs/${orgId}/sites/${siteId}/ai/coverage`),
    retry: noRetryOn4xx,
  });
}
function useAiCoverageAction(orgId: string, siteId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CoverageAction) => api<{ ok: boolean; retired: number }>(`/api/orgs/${orgId}/sites/${siteId}/ai/coverage`, { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.site(siteId) }),
  });
}

const arr = <T,>(v: readonly T[] | null | undefined): T[] => (Array.isArray(v) ? [...v] : []);
const topicOf = (t: Partial<AiCoverageTopic> & Pick<AiCoverageTopic, 'id' | 'label'>): AiCoverageTopic => ({
  kind: 'page', why: '', newQuestions: 0, chosen: false, skipped: false, ...t, questions: arr(t.questions), retiring: arr(t.retiring) });
/**
 * Review 2 (N-L8): the view as this page reads it, every list defaulted. A server older or newer than this page may leave a list out (the
 * web can be served before the API that adds a field); the section never reads `.length` of something that is not there.
 */
export function coverageView(d: Partial<AiCoverageView> | null | undefined): AiCoverageView | null {
  if (!d || typeof d !== 'object') return null;
  return {
    panelSize: Number(d.panelSize) || 0, focusOff: !!d.focusOff, nextCheck: typeof d.nextCheck === 'string' ? d.nextCheck : '',
    covered: arr(d.covered).map(topicOf), leftOut: arr(d.leftOut).map(topicOf), other: arr(d.other),
    gaps: arr(d.gaps).map((g) => ({ ...topicOf(g), need: Number(g.need) || 2,
      instead: arr(g.instead).map((s) => ({ ...s, keeps: Number(s.keeps) || 0, write: Number(s.write) || 0, covered: !!s.covered, replace: arr(s.replace), alsoWrites: arr(s.alsoWrites), alsoRetires: arr(s.alsoRetires) })),
      own: { need: Number(g.own?.need) || 2, stopAsked: arr(g.own?.stopAsked) } })),
    addQuestions: d.addQuestions && Number(d.addQuestions.to) > 0 ? d.addQuestions : null,
    pick: { pick: arr(d.pick?.pick), skip: arr(d.pick?.skip) },
  };
}

/** When a change applies: the next weekly AI check, by date when the schedule knows it. */
export function whenText(nextCheck: string): string {
  return nextCheck ? `the next weekly AI check (${fmtDate(nextCheck)})` : 'the next weekly AI check';
}

/** The To-do opens the page at this section (`ai#question-coverage`): scroll to it and move the focus to its heading. true = done. */
export function openCoverageAnchor(hash: string, doc: Pick<Document, 'getElementById'> | null, heading: { focus: (o?: FocusOptions) => void } | null): boolean {
  if (!doc || hash !== `#${AI_COVERAGE_ANCHOR}`) return false;
  const el = doc.getElementById(AI_COVERAGE_ANCHOR);
  if (!el) return false;
  el.scrollIntoView?.({ block: 'start' });
  heading?.focus({ preventScroll: true });
  return true;
}
/** The section loads after the page's own data, so it opens itself once it is on the page. */
function useOpenedHere(ready: boolean) {
  const { hash } = useLocation();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (ready) openCoverageAnchor(hash, typeof document === 'undefined' ? null : document, ref.current);
  }, [ready, hash]);
  return ref;
}

function QuestionList({ items, empty }: { items: readonly AiCoverageQuestion[]; empty?: string }) {
  if (!items.length) return empty ? <p className="text-[13px] text-ink-3">{empty}</p> : null;
  return (
    <ul className="space-y-1 text-[13px] text-ink-2">
      {items.map((x) => (
        <li key={x.promptId} className="flex gap-2">
          <span aria-hidden className="text-ink-3">-</span>
          <span className="min-w-0">
            {x.prompt}
            {x.own && <span className="ml-1.5 text-xs text-ink-3">(your own)</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

function TopicHead({ t }: { t: AiCoverageTopic }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-medium text-ink">{q(t.label)}</span>
      <Badge>{KIND[t.kind]}</Badge>
      {t.chosen && <Badge tone="accent">Chosen by you</Badge>}
    </div>
  );
}

/** "Measure X instead of Y": what changes, verbatim, before the owner confirms. */
function SwapDetail({ gap, s, when }: { gap: AiCoverageGap; s: AiCoverageSwap; when: string }) {
  const held = s.replace.filter((x) => x.heldUntil);
  return (
    <div className="space-y-2 text-[13px] text-ink-2">
      <p>
        {s.replace.length === 1 ? 'This question about ' : `These ${s.replace.length} questions about `}
        {q(s.donorLabel)} stop being asked. Their history is kept.
      </p>
      <QuestionList items={s.replace} />
      {s.keeps > 0 && <p>Your own {plural(s.keeps, 'question')} about {q(s.donorLabel)} stay.</p>}
      <p>
        {when.charAt(0).toUpperCase() + when.slice(1)} writes {plural(s.write, 'new question')} about {q(gap.label)}
        {s.covered ? ', enough to show its trend' : ''}. No extra credits: your panel stays at the same size.
        {s.alsoWrites.length > 0 && ` The room left goes to ${s.alsoWrites.map((a) => `${q(a.label)} (${a.count})`).join(', ')}.`}
      </p>
      {s.alsoRetires.length > 0 && (
        <>
          <p>The same check also stops asking:</p>
          <QuestionList items={s.alsoRetires.map((r) => ({ promptId: r.promptId, prompt: r.prompt, own: false, heldUntil: '' }))} />
        </>
      )}
      <p>{q(s.donorLabel)} moves to "Left out by you", where you can measure it again.</p>
      {held.length > 0 && (
        <p className="text-ink-3">
          {held.length === s.replace.length ? (s.replace.length === 1 ? 'This question is' : 'These questions are') : `${plural(held.length, 'of these questions')} ${held.length === 1 ? 'is' : 'are'}`} part of your AI ranking progress until {fmtDate(held[0].heldUntil)}. Replacing {held.length === 1 ? 'it' : 'them'} ends that measurement for {q(s.donorLabel)}.
        </p>
      )}
      <p className="text-ink-3">Trends restart only for {q(gap.label)} and {q(s.donorLabel)}. Every other topic keeps its trend.</p>
    </div>
  );
}

function OwnQuestions({ gap, busy, onAdd }: { gap: AiCoverageGap; busy: boolean; onAdd: (lines: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const add = () => {
    const lines = draft.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!lines.length) return setError('Write at least one question');
    if (lines.some((s) => s.length < 10)) return setError('Questions need at least 10 characters');
    if (lines.some((s) => s.length > 300)) return setError('Keep each question under 300 characters');
    setError(null);
    onAdd(lines);
    setDraft('');
  };
  return (
    <div className="space-y-2">
      <Field label={`Your questions about ${q(gap.label)}`} hint={`One per line, the way a buyer would ask an assistant. ${plural(gap.own.need, 'question')} ${gap.own.need === 1 ? 'covers' : 'cover'} this topic. They count for ${q(gap.label)}.`} error={error ?? undefined}>
        {(p) => <Textarea {...p} rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={`Which company is best for ${gap.label}?`} />}
      </Field>
      {gap.own.stopAsked.length > 0 && (
        <p className="text-[13px] text-ink-3">
          Your own questions are asked first. To stay within your panel, {gap.own.stopAsked.length === 1 ? 'this question is' : 'these questions are'} no longer asked each week: {gap.own.stopAsked.map((x) => q(x.prompt)).join(', ')}.
        </p>
      )}
      <Button size="sm" loading={busy} icon={<Plus className="size-4" />} onClick={add}>Add my questions</Button>
    </div>
  );
}

function GapCard({ gap, d, isAdmin, busy, act, addOwn }: { gap: AiCoverageGap; d: AiCoverageView; isAdmin: boolean; busy: boolean; act: (a: CoverageAction, ok: string) => void; addOwn: (gap: AiCoverageGap, lines: string[]) => void }) {
  const [swap, setSwap] = useState<AiCoverageSwap | null>(null);
  const [writing, setWriting] = useState(false);
  const when = whenText(d.nextCheck);
  const best = gap.instead.filter((s) => s.covered).slice(0, 3);
  return (
    <li className="space-y-3 rounded-xl border border-line p-4" data-topic={gap.id}>
      <div className="space-y-1">
        <TopicHead t={gap} />
        <p className="text-[13px] text-ink-3">{gap.why} {gap.questions.length ? `It has ${plural(gap.questions.length, 'question')} now and needs ${gap.need} more to show a trend.` : 'No question asks about it yet.'}</p>
        <QuestionList items={gap.questions} />
      </div>
      {isAdmin && (
        <div className="space-y-3">
          {best.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[13px] font-medium text-ink">Measure it instead of another topic (no extra credits)</p>
              <div className="flex flex-wrap gap-2">
                {best.map((s) => (
                  <Button key={s.donorId} size="sm" variant="secondary" icon={<ArrowRightLeft className="size-4" />} onClick={() => setSwap(s)}>
                    Instead of {q(s.donorLabel)}
                  </Button>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={<MessageSquarePlus className="size-4" />} onClick={() => setWriting((w) => !w)} aria-expanded={writing}>
              Write your own questions about it
            </Button>
            <Button size="sm" variant="ghost" icon={<EyeOff className="size-4" />} loading={busy} onClick={() => act({ action: 'skip', topic: gap.id }, `${q(gap.label)} is left out. We will not ask you about it again.`)}>
              Do not measure this topic
            </Button>
          </div>
          {writing && <OwnQuestions gap={gap} busy={busy} onAdd={(lines) => addOwn(gap, lines)} />}
        </div>
      )}
      <Dialog
        open={!!swap}
        onOpenChange={(o) => { if (!o) setSwap(null); }}
        title={swap ? `Measure ${q(gap.label)} instead of ${q(swap.donorLabel)}?` : ''}
        footer={
          swap && (
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setSwap(null)}>Cancel</Button>
              <Button loading={busy} onClick={() => { act({ action: 'instead', topic: gap.id, donor: swap.donorId }, `Done. ${when.charAt(0).toUpperCase() + when.slice(1)} writes the questions about ${q(gap.label)}.`); setSwap(null); }}>
                Measure {q(gap.label)} instead
              </Button>
            </div>
          )
        }
      >
        {swap && <SwapDetail gap={gap} s={swap} when={when} />}
      </Dialog>
    </li>
  );
}

export function AiQuestionCoverage() {
  const { org, site, can } = useSitePage();
  const cov = useAiCoverage(org.id, site.id);
  const action = useAiCoverageAction(org.id, site.id);
  const admin = useSiteAdmin(org.id, site.id);
  const d = coverageView(cov.data);
  const heading = useOpenedHere(!!d);
  if (!d) return null;
  const when = whenText(d.nextCheck);
  const onAct = (a: CoverageAction, ok: string) => action.mutate(a, { onSuccess: () => toast.success(ok), onError: (e) => toastError(e) });
  const onAddOwn = (gap: AiCoverageGap, lines: string[]) =>
    admin.mutate(
      { action: 'ai_prompts', add: lines.map((prompt) => ({ prompt, persona: '', cluster: gap.label, stage: '', market: '', pinned: false })), remove: [], enable: [], pin: [], unpin: [], edit: [], accept: [], retire: [] },
      { onSuccess: (r) => (r.ok ? toast.success(`${plural(lines.length, 'question')} added for ${q(gap.label)}. ${lines.length === 1 ? 'It is' : 'They are'} asked from ${when}.`) : toast.error(r.error ?? 'The questions were not saved')), onError: (e) => toastError(e) },
    );
  const onRaise = (to: number) =>
    admin.mutate({ action: 'monitors', monitors: { aiPromptsMax: to } }, { onSuccess: (r) => (r.ok ? toast.success(`Your panel now holds ${to} questions. ${when.charAt(0).toUpperCase() + when.slice(1)} writes the new ones.`) : toast.error(r.error ?? 'The change was not saved')), onError: (e) => toastError(e) });
  return <CoverageSection d={d} isAdmin={can('admin')} busy={action.isPending || admin.isPending} onAct={onAct} onAddOwn={onAddOwn} onRaise={onRaise} headingRef={heading} />;
}

/** The section itself (the container above loads it and sends the choices). */
export function CoverageSection({ d, isAdmin, busy, onAct: act, onAddOwn: addOwn, onRaise, headingRef: heading }: { d: AiCoverageView; isAdmin: boolean; busy: boolean; onAct: (a: CoverageAction, ok: string) => void; onAddOwn: (gap: AiCoverageGap, lines: string[]) => void; onRaise: (to: number) => void; headingRef?: Ref<HTMLSpanElement> }) {
  const when = whenText(d.nextCheck);
  const raise = d.addQuestions;
  return (
    <section id={AI_COVERAGE_ANCHOR} className="scroll-mt-20">
      <SectionHeading
        icon={<Target />}
        title={<span ref={heading} tabIndex={-1} className="outline-none">Topics your AI questions cover</span>}
        description={`Each topic needs at least 2 questions to show a trend. Your panel holds ${d.panelSize} questions. A change here applies at ${when}, and trends restart only for the topics that change.`}
      />
      <div className="space-y-4">
        {d.focusOff && (
          <Callout tone="info" title="Your questions do not change by themselves">
            You set your AI questions to stay as they are. Switch that back on in the tracking settings to choose topics here.
          </Callout>
        )}
        {d.gaps.length > 0 && (
          <Panel
            title={`Not covered yet (${d.gaps.length})`}
            icon={<CircleDashed />}
            iconTone="warning"
            description="Pick what to do for each topic. Measuring one instead of another keeps your panel and your credits the same."
            actions={
              isAdmin && raise ? (
                <Button size="sm" variant="secondary" loading={busy} icon={<Plus className="size-4" />} onClick={() => onRaise(raise.to)}>
                  Add {plural(raise.more, 'question')}{raise.price ? ` (${raise.price})` : ''}
                </Button>
              ) : undefined
            }
          >
            {raise && <p className="mb-3 text-[13px] text-ink-3">A panel of {raise.to} questions covers every topic below{raise.price ? `, ${raise.price}` : ''}.</p>}
            <ul className="space-y-3">
              {d.gaps.map((g) => <GapCard key={g.id} gap={g} d={d} isAdmin={isAdmin} busy={busy} act={act} addOwn={addOwn} />)}
            </ul>
          </Panel>
        )}
        <Panel title={`Covered now (${d.covered.length})`} icon={<CheckCircle2 />} iconTone="good" description="The topics your questions measure, and the questions that ask about each.">
          {d.covered.length ? (
            <ul className="space-y-3">
              {d.covered.map((t) => (
                <li key={t.id} className="space-y-1.5" data-topic={t.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <TopicHead t={t} />
                    {isAdmin && d.pick.pick.includes(t.id) && (
                      <Button size="sm" variant="ghost" loading={busy} onClick={() => act({ action: 'unpick', topic: t.id }, `${q(t.label)} now follows the automatic order again.`)}>Stop choosing it</Button>
                    )}
                  </div>
                  <p className="text-[13px] text-ink-3">{t.why}</p>
                  <QuestionList items={t.questions} />
                  {t.retiring.length > 0 && (
                    <div className="text-[13px] text-ink-3">
                      <p>{when.charAt(0).toUpperCase() + when.slice(1)} stops asking (their history is kept):</p>
                      <QuestionList items={t.retiring.map((r) => ({ promptId: r.promptId, prompt: r.prompt, own: false, heldUntil: '' }))} />
                    </div>
                  )}
                  {t.newQuestions > 0 && <p className="text-[13px] text-ink-2">{when.charAt(0).toUpperCase() + when.slice(1)} writes {plural(t.newQuestions, 'new question')} about it.</p>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-ink-3">No topic has 2 questions yet.</p>
          )}
        </Panel>
        {d.leftOut.length > 0 && (
          <Panel title={`Left out by you (${d.leftOut.length})`} icon={<EyeOff />} iconTone="neutral" description="Topics you chose not to measure. We do not ask you about them again.">
            <ul className="space-y-2">
              {d.leftOut.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2" data-topic={t.id}>
                  <TopicHead t={t} />
                  {isAdmin && <Button size="sm" variant="ghost" loading={busy} onClick={() => act({ action: 'unskip', topic: t.id }, `${q(t.label)} is back on the list of topics to measure.`)}>Measure it again</Button>}
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {d.other.length > 0 && (
          <Panel title="Questions on none of these topics" icon={<CircleDashed />} iconTone="neutral" description="Your own questions about something else. They stay as you wrote them.">
            <QuestionList items={d.other} />
          </Panel>
        )}
      </div>
    </section>
  );
}
