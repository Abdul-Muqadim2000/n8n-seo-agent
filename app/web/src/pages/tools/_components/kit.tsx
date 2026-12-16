import { useEffect, useRef, useState, type BaseSyntheticEvent, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import type { FieldValues, Path, UseFormRegisterReturn, UseFormReturn } from 'react-hook-form';
import { isValid, parseISO } from 'date-fns';
import { AlertTriangle, CheckCircle2, ClipboardList, Clock, Coins, Globe, Mail, PackageCheck, Play, Repeat } from 'lucide-react';
import {
  cleanDomain,
  COUNTRIES,
  domainOk,
  formatCredits,
  GOALS,
  MODES,
  NOTICE_MODES,
  outcomeCostText,
  outcomeKindOfMode,
  PAGE_TYPES,
  consistencyWarnings,
  TONES,
  type ModeId,
  type NoticeFormat,
  type NoticeInput,
  type PipelineNotice,
  type Site,
  type Warning,
} from '@seo/shared';
import { openWarnings, Warnings } from '@/components/warnings/Warnings';
import { api, ApiRequestError, DONE_INSTEAD, errorMessage, isConfirmCancelled, toastError } from '@/lib/api';
import { useOrgCtx } from '@/lib/context';
import { useBilling, useProviders, useSiteData } from '@/lib/queries';
import { paths } from '@/lib/paths';
import { siteTimezone } from '@/lib/cycle-day';
import { quoteCredits, quoteLabel } from '@/lib/credits';
import { CreditRefusal, isCreditRefusal } from '@/components/site/CreditRefusal';
import { useStartRun } from '@/lib/queries';
import { cn, fmtAgo } from '@/lib/utils';
import { StatusBadge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Callout } from '@/components/ui/feedback';
import { Checkbox, ChoiceCard, Field, Select } from '@/components/ui/field';
import { TagInput } from '@/components/ui/tag-input';
import { isCountry } from '@/components/reports/meta';
import { CountUp, IconTile, InfoTip, Stagger, SummaryHero } from '@/components/insight';
import { costLabel, etaLabel } from './estimate';
import { quoteCost } from '@/lib/credit-format';

// ---------- errors ----------

/** First message anywhere in a react-hook-form error (arrays of domains report per item). */
export function errMsg(e: unknown, depth = 0): string | undefined {
  if (!e || typeof e !== 'object' || depth > 3) return undefined;
  const m = (e as { message?: unknown }).message;
  if (typeof m === 'string' && m) return m;
  const values = Array.isArray(e) ? e : Object.entries(e as Record<string, unknown>).filter(([k]) => k !== 'ref' && k !== 'types').map(([, v]) => v);
  for (const v of values) {
    const r = errMsg(v, depth + 1);
    if (r) return r;
  }
  return undefined;
}

// ---------- site defaults ----------

export const validTone = (t: string | undefined) => (TONES as readonly string[]).includes(t ?? '') ? (t as (typeof TONES)[number]) : undefined;
export const validGoal = (g: string | undefined) => GOALS.find((x) => x.value === g)?.value;

/** The website's settings as form defaults (the server applies the rest of them when a field is left empty). */
export function siteDefaults(site: Site | null) {
  return {
    country: site && isCountry(site.country) ? site.country : undefined,
    tone: validTone(site?.tone),
    goal: validGoal(site?.goal),
    competitors: site?.competitors ?? [],
  };
}

/** Keeps `?site=` in the URL in step with the form's website (reloads and shared links keep the choice). */
export function useSyncSiteParam(siteId: string | null | undefined) {
  const [, setParams] = useSearchParams();
  useEffect(() => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (siteId) next.set('site', siteId);
        else next.delete('site');
        return next;
      },
      { replace: true },
    );
  }, [siteId, setParams]);
}

/** Runs `cb` when the chosen website changes after the first render (to refresh defaults the user has not touched). */
export function useSiteChange(siteId: string | null | undefined, cb: (site: Site | null) => void) {
  const { sites } = useOrgCtx();
  const prev = useRef(siteId);
  const fn = useRef(cb);
  fn.current = cb;
  useEffect(() => {
    if (prev.current === siteId) return;
    prev.current = siteId;
    fn.current(sites.find((s) => s.id === siteId) ?? null);
  }, [siteId, sites]);
}

/** Sets a field only while the user has not edited it. */
export function setPristine<T extends FieldValues, O>(form: UseFormReturn<T, unknown, O>, name: Path<T>, value: unknown) {
  if (value === undefined || form.getFieldState(name).isDirty) return;
  form.setValue(name, value as never, { shouldValidate: form.formState.isSubmitted });
}

// ---------- submit ----------

export function useRunSubmit<TIn extends FieldValues, TOut>(form: UseFormReturn<TIn, unknown, TOut>) {
  const { org } = useOrgCtx();
  const start = useStartRun(org.id);
  const navigate = useNavigate();
  const [error, setError] = useState<unknown>(null);
  // MKT (2026-10-27): `acknowledge` = the warnings the person ticked ("... anyway"); the server checks the same warnings and records them
  const onSubmit = (e?: BaseSyntheticEvent, acknowledge: string[] = []) =>
    form.handleSubmit((values) => {
    setError(null);
    start.mutate(acknowledge.length ? { ...(values as object), acknowledge } : values, {
      onSuccess: (run) => {
        if (run.status === 'failed') toast.error('The SEO engine did not accept this run', { description: run.error ?? undefined });
        else toast.success('Run started', { description: `${run.title}. Results appear on the run page as they arrive.` });
        navigate(paths.run(org.id, run.id));
      },
      onError: (e) => {
        // Cancel in "Check this first" (409 confirm_needed): nothing changed, the form keeps what was typed, no error
        if (isConfirmCancelled(e)) return;
        // AUDIT E-2: an Accept that did something else instead (e.g. "Add it to <ladder> instead") succeeded: say what was done, no error box
        if (e instanceof ApiRequestError && e.code === DONE_INSTEAD) return void toastError(e);
        if (e instanceof ApiRequestError && Object.keys(e.fields).length) {
          const known = Object.keys(form.getValues());
          let unmatched = false;
          for (const [k, m] of Object.entries(e.fields)) {
            const root = k.split('.')[0];
            if (known.includes(root)) form.setError(root as Path<TIn>, { type: 'server', message: m }, { shouldFocus: true });
            else unmatched = true;
          }
          if (unmatched || e.status !== 400) setError(e);
        } else setError(e);
      },
    });
  })(e);
  // Accept on a warning: its correction is written into the form (only fields the form has)
  const onAccept = (set: Record<string, unknown>) => {
    const known = Object.keys(form.getValues());
    for (const [k, v] of Object.entries(set)) if (known.includes(k)) form.setValue(k as Path<TIn>, v as never, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
  };
  return { onSubmit, onAccept, pending: start.isPending, error };
}

/** Why a run did not start. Nothing when there is no error, or when the person cancelled "Check this first" (that is not an error). */
export function SubmitError({ error, siteId }: { error: unknown; siteId?: string | null }) {
  if (!error || isConfirmCancelled(error)) return null;
  return <SubmitErrorCard error={error} siteId={siteId} />;
}

function SubmitErrorCard({ error, siteId }: { error: unknown; siteId?: string | null }) {
  const { org } = useOrgCtx();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);
  let body: ReactNode = <Callout tone="critical" title="The run did not start">{errorMessage(error)}</Callout>;
  if (error instanceof ApiRequestError) {
    // credits (app/docs/CREDITS.md): a 402 is a credit refusal (not enough credits, kept for autopilot, over the on-demand limit) or
    // the platform's usage limit; the server's sentence is already in credits
    if (isCreditRefusal(error)) body = <CreditRefusal orgId={org.id} error={error} />;
    else if (error.status === 403 && /e-?mail/i.test(error.message))
      body = (
        <Callout
          tone="warning"
          title="Verify your e-mail address first"
          action={
            <ButtonLink to={paths.account} variant="secondary" size="sm">
              Your account
            </ButtonLink>
          }
        >
          {error.message}
        </Callout>
      );
    else if (error.status === 403 && /verify|own/i.test(error.message))
      body = (
        <Callout
          tone="warning"
          title="Verify the website first"
          action={
            siteId && (
              <ButtonLink to={paths.site(org.id, siteId, 'settings/verification')} variant="secondary" size="sm">
                Verify ownership
              </ButtonLink>
            )
          }
        >
          {error.message}
        </Callout>
      );
    else if (error.status === 403)
      body = (
        <Callout tone="warning" title="Not allowed">
          {error.message}
        </Callout>
      );
    else if (error.status === 502 || error.status === 0)
      body = (
        <Callout tone="critical" title="The SEO engine is not reachable">
          {error.message} Nothing was charged; try again in a few minutes.
        </Callout>
      );
    else if (error.status === 400)
      body = (
        <Callout tone="critical" title="Some details need fixing">
          {error.message}
          {Object.entries(error.fields).length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {Object.entries(error.fields).map(([k, m]) => (
                <li key={k}>
                  {k}: {m}
                </li>
              ))}
            </ul>
          )}
        </Callout>
      );
  }
  return <div ref={ref}>{body}</div>;
}

// ---------- layout ----------

/**
 * One group of fields: a numbered tile (CSS counter set by ToolShell, so cards shown conditionally renumber themselves), the
 * title, a short description and, for longer explanations, an info tip next to the title.
 */
export function FormCard({ title, description, info, children, className, aside }: { title: ReactNode; description?: ReactNode; info?: ReactNode; children: ReactNode; className?: string; aside?: ReactNode }) {
  // view-only: the form's fieldset is disabled, which disables the info tip's button too, so the explanation is shown as text
  const readOnly = !useOrgCtx().can('member');
  return (
    <Card className={cn('p-5 [counter-increment:formcard] sm:p-6', className)}>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className="flex size-7 shrink-0 items-center justify-center rounded-md bg-accent-soft font-display text-xs font-semibold text-accent-text before:content-[counter(formcard)]"
            aria-hidden
          />
          <div className="min-w-0 pt-0.5">
            <h2 className="flex items-center gap-1 font-display text-[15px] leading-snug font-semibold tracking-[-0.01em] text-ink">
              {title}
              {info && !readOnly && <InfoTip label={typeof title === 'string' ? `About ${title.toLowerCase()}` : 'What this means'}>{info}</InfoTip>}
            </h2>
            {description && <p className="mt-0.5 text-[13px] leading-snug text-ink-3">{description}</p>}
            {info && readOnly && <p className="mt-1 text-[13px] leading-snug text-ink-3">{info}</p>}
          </div>
        </div>
        {aside}
      </div>
      <div className="space-y-5">{children}</div>
    </Card>
  );
}

export interface ShellProps {
  mode: ModeId;
  site: Site | null;
  cost: number;
  eta: number;
  emailCopy: boolean;
  /** extra deliverables chosen in the form ("plus a full SEO report") */
  extras?: string[];
  /** the form's submit; ToolShell hands it the warning ids the person ticked */
  onSubmit: (e?: FormEvent<HTMLFormElement>, acknowledge?: string[]) => unknown;
  pending: boolean;
  error: unknown;
  submitLabel?: string;
  /** a reason the run cannot start (shown instead of enabling the button) */
  blocked?: ReactNode;
  /** the form values the warnings compare (keyword, country, existing page, keywords to watch ...) */
  values?: NoticeInput & Record<string, unknown>;
  /** applies the pipeline's own plan for a keyword (existing page to improve) to the form */
  onUsePlan?: (plan: NonNullable<PipelineNotice['usePlan']>) => void;
  /** MKT: Accept on a warning, its correction written into the form (useRunSubmit's onAccept) */
  onAccept?: (set: Record<string, unknown>) => void;
  /** W0-D (2026-10-29): one more line under the price (Write a page: what a held keyword uses) */
  priceNote?: ReactNode;
  children: ReactNode;
}

// AUDIT E-5 (2026-12-12): the schedule's times ("next on Mon 15 Dec, 10:00") in the website's zone, named, as the Pipeline states them;
// they were the viewer's browser zone with no label
// A date-only value ("until 2027-01-15", a settle date) is a calendar day, not a moment: it is shown as that day in every zone. Only
// a timestamp is converted to the website's zone (parseISO reads a bare date as the viewer's midnight, which the website's zone moved
// to the day before for any viewer east of it).
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const inZone = (iso: string, tz: string, o: Intl.DateTimeFormatOptions) =>
  DATE_ONLY.test(iso)
    ? new Intl.DateTimeFormat(undefined, { ...o, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
    : new Intl.DateTimeFormat(undefined, { ...o, timeZone: tz }).format(parseISO(iso));
export const noticeFormat = (tz: string): NoticeFormat => ({
  when: (iso) => (isValid(parseISO(iso)) ? `${inZone(iso, tz, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })} (${tz})` : iso),
  day: (iso) => (isValid(parseISO(iso)) ? inZone(iso, tz, { weekday: 'short', day: 'numeric', month: 'short' }) : iso),
  ago: (iso) => fmtAgo(iso),
});

/**
 * What this run means, before it starts (shared/src/consistency.ts, the list the server enforces): what it means for the website's
 * automatic pipeline (the schedule already does it, it is running right now, the page or ladder already exists) and whether it fits the
 * website's market (another country, a keyword about another place or in another script). A warning needs Accept or a tick.
 */
export function usePipelineNotices(mode: ModeId, site: Site | null, values: NoticeInput & Record<string, unknown>, cost: number) {
  const { org } = useOrgCtx();
  const on = NOTICE_MODES.includes(mode) && !!site?.verifiedAt;
  const q = useSiteData(org.id, site?.id ?? '', 'pipeline', undefined, { enabled: on, staleTime: 30_000 });
  // another website's data while this one loads would warn about the wrong pages
  const data = on && !q.isPlaceholderData ? q.data : undefined;
  const notices: Warning[] = consistencyWarnings('run', { ...values, mode }, {
    site: site ? { domain: site.domain, country: site.country, business: site.business, customers: site.customers, businessFacts: site.businessFacts, services: site.services, cta: site.cta, timezone: site.timezone } : null,
    siteApi: site ? `/api/orgs/${org.id}/sites/${site.id}` : undefined,
    pipeline: data,
    pipelineOpts: { fmt: noticeFormat(siteTimezone(site)), costLabel: cost > 0 ? quoteLabel(cost) : undefined },
  });
  const [acked, setAcked] = useState<string[]>([]);
  const unconfirmed = openWarnings(notices, acked);
  const toggle = (id: string, on: boolean) => setAcked((a) => (on ? [...a, id] : a.filter((x) => x !== id)));
  return { notices, acked: acked.filter((id) => notices.some((n) => n.id === id)), toggle, unconfirmed };
}

/** The tool forms' warnings: the shared Warnings component with the company's links and the form's Accept. */
export function PipelineNotices({
  notices,
  acked,
  onToggle,
  onUsePlan,
  onAccept,
  siteId,
}: {
  notices: PipelineNotice[];
  acked: string[];
  onToggle: (id: string, on: boolean) => void;
  onUsePlan?: ShellProps['onUsePlan'];
  onAccept?: ShellProps['onAccept'];
  siteId: string;
}) {
  const { org } = useOrgCtx();
  const navigate = useNavigate();
  const linkFor = (n: PipelineNotice) =>
    n.link?.runId
      ? paths.run(org.id, n.link.runId)
      : n.link?.reportId
        ? paths.report(org.id, n.link.reportId)
        : n.link?.ladderId
          ? paths.ladder(org.id, siteId, n.link.ladderId)
          : n.link?.page
            ? paths.site(org.id, siteId, n.link.page)
            : null;
  const accept = (w: PipelineNotice & { accept?: Warning['accept'] }) => {
    const c = w.accept?.change;
    if (c?.kind === 'fields' && onAccept) onAccept(c.set);
    // MKT (more cases): a correction made on another page ("Add them first") or by a call ("Add it to your ladder instead")
    else if (c?.kind === 'link') navigate(c.tool ? paths.tool(org.id, c.tool, { siteId }) : paths.site(org.id, siteId, c.sitePage ?? 'overview'));
    else if (c?.kind === 'call')
      void api(c.path, { method: c.method, body: c.body ?? {}, noConfirm: true })
        .then(() => {
          toast.success(`Done: ${(w.accept?.label ?? '').replace(/ instead$/, '')}.`);
          if (c.instead) navigate(paths.site(org.id, siteId, 'pipeline'));
        })
        .catch((e) => toastError(e, 'That did not work'));
    else if (w.usePlan && onUsePlan) onUsePlan(w.usePlan);
  };
  return (
    <Warnings
      warnings={notices}
      acked={acked}
      onToggle={onToggle}
      onAccept={onAccept || onUsePlan || notices.some((n) => ['link', 'call'].includes((n as Warning).accept?.change.kind ?? '')) ? accept : undefined}
      linkFor={linkFor}
      renderLink={(to, label) => (
        <Link to={to} className="text-[13px] font-medium text-accent-text hover:underline transition-colors duration-150 ease-brand">
          {label}
        </Link>
      )}
    />
  );
}

/**
 * "about 12 credits" (the quote, LT UX-8: the one wording of lib/credit-format.ts) / "Free"; counts between amounts (never through "Free")
 * when the options change the estimate.
 */
function CostValue({ usd }: { usd: number }) {
  if (usd <= 0) return <>{costLabel(usd)}</>;
  return <CountUp value={usd} format={(n) => quoteCost(Math.max(0.01, n), { approx: true })} animate={false} />;
}

/** The blue intro above the form: what the run delivers, the extras chosen below, its price in credits and the time. */
function ToolIntro({ mode, cost, eta, extras }: { mode: ModeId; cost: number; eta: number; extras: string[] }) {
  const info = MODES[mode];
  return (
    <SummaryHero
      tone="blue"
      className="sm:p-5"
      eyebrow={
        <>
          <span className="font-mono tracking-[0.02em] uppercase">What you get</span>
          <span aria-hidden>·</span>
          <span>{info.siteBound ? 'Runs on your verified website' : 'Website optional'}</span>
        </>
      }
      title={info.delivers}
      actions={
        <ul className="flex flex-wrap items-center gap-2" aria-label="This run">
          <li className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-on-ink px-3 text-accent shadow-card dark:text-ink-surface">
            <Coins className="size-4 shrink-0" aria-hidden />
            <span className="sr-only">Price: </span>
            <span className="font-display text-[15px] font-semibold tracking-[-0.01em]">
              <CostValue usd={cost} />
            </span>
          </li>
          <li className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-on-ink/10 px-3 text-[13px] font-medium text-on-ink ring-1 ring-line-on-ink">
            <Clock className="size-4 shrink-0" aria-hidden />
            <span className="sr-only">Time: </span>
            {etaLabel(eta)}
          </li>
          {extras.map((x) => (
            <li key={x} className="inline-flex min-h-8 animate-fade-in items-center gap-1.5 rounded-lg bg-on-ink/10 px-3 py-1 text-[13px] leading-snug font-medium text-on-ink ring-1 ring-line-on-ink">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden />
              {x}
            </li>
          ))}
        </ul>
      }
    />
  );
}

/**
 * credits (app/docs/CREDITS.md): what on-demand analyses may use now (all rules applied: balance, credits kept for autopilot, the
 * company's on-demand limit), this run's quote on top, and what is left after it, a warning line when the quote is more than that
 * (the server refuses such runs; this only says so in advance). A company whose credits are not enforced and that set no on-demand
 * limit has nothing to meter: it sees what it used this month.
 */
function CreditsMeter({ cost, mode }: { cost: number; mode: ModeId }) {
  const { org } = useOrgCtx();
  const billing = useBilling(org.id);
  const b = billing.data;
  if (!b) return null;
  // CR17-I (F7): the one usage figure; (M2) what this kind of work has really cost this company, beside the quote
  const used = b.usage?.total ?? b.month.autopilotUsed + b.month.onDemandUsed;
  const kind = outcomeKindOfMode(mode);
  const past = kind === 'other' ? null : outcomeCostText((b.costPerOutcome ?? []).find((c) => c.kind === kind));
  if (!b.enforced && b.limits.onDemandMonthly == null)
    return (
      <p className="mt-5 rounded-lg border border-line bg-surface-2/40 p-3.5 text-xs text-ink-3">
        Credits used this month: <span className="tabular font-medium text-ink-2">{formatCredits(used)}</span>
      </p>
    );
  const quote = quoteCredits(cost);
  const avail = Math.max(0, b.onDemandAvailable);
  const over = quote > avail;
  const left = Math.max(0, avail - quote);
  const runPct = avail > 0 ? Math.min(100, (quote / avail) * 100) : quote > 0 ? 100 : 0;
  const leftPct = Math.max(0, 100 - runPct);
  return (
    <div className="mt-5 rounded-lg border border-line bg-surface-2/40 p-3.5">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="inline-flex items-center gap-0.5 font-medium text-ink-2">
          Credits
          <InfoTip label="About credits for analyses">
            An analysis holds its price while it runs and is charged what it really uses, never more; a run that fails is not charged.
            {b.reservedForAutopilot > 0 ? ` ${formatCredits(b.reservedForAutopilot)} are kept for your websites' autopilot this month and are not counted here.` : ''}
          </InfoTip>
        </span>
        <span className="tabular text-ink-3">{formatCredits(avail)} available for analyses</span>
      </div>
      <div
        className="mt-2 flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-surface-3"
        role="meter"
        aria-label="Credits available for analyses, with this run"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(runPct)}
        aria-valuetext={`${formatCredits(avail)} available, this one about ${formatCredits(quote)}, ${over ? 'more than is available' : `${formatCredits(left)} left after it`}`}
      >
        {runPct > 0 && <span className={cn('h-full rounded-l-full transition-[width] duration-500 ease-brand', over ? 'bg-warning' : 'bg-accent/40 dark:bg-accent-text/55')} style={{ width: `${runPct}%` }} />}
        {leftPct > 0 && <span className={cn('h-full bg-accent transition-[width] duration-500 ease-brand', runPct <= 0 && 'rounded-l-full')} style={{ width: `${leftPct}%` }} />}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-3" aria-hidden>
        <li className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-accent/40 dark:bg-accent-text/55" />
          {/* LT UX-8: the bar's legend; the price is said once, in the Price row above */}
          This one
        </li>
        <li className="ml-auto tabular">{over ? 'Not enough' : `${formatCredits(left)} left after it`}</li>
      </ul>
      {past && <p className="mt-2 text-xs text-ink-3">Work like this has used {past}.</p>}
      {over && (
        <p className="mt-2.5 flex items-start gap-1.5 text-xs leading-snug text-warning-text">
          <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden />
          <span>
            This run needs more credits than are available for analyses.{' '}
            <Link to={paths.settings(org.id, 'credits')} className="font-medium underline underline-offset-2">
              Open Credits
            </Link>
          </span>
        </p>
      )}
    </div>
  );
}

/** The form with its sticky summary (right column on desktop, a bar at the bottom on phones). */
export function ToolShell({ mode, site, cost, eta, emailCopy, extras = [], onSubmit, pending, error, submitLabel = 'Start the run', blocked: blockedBy, values = {}, onUsePlan, onAccept, priceNote, children }: ShellProps) {
  const { org, can, me } = useOrgCtx();
  const providers = useProviders();
  const showEmail = emailCopy && !!providers.data?.engineEmails;
  const readOnly = !can('member');
  const pipe = usePipelineNotices(mode, site, values, cost);
  const blocked = blockedBy ?? (pipe.unconfirmed.length ? 'Accept the correction in the warning above, or tick its box to start anyway.' : undefined);
  const disabled = readOnly || !!blocked;
  const info = MODES[mode];
  const summary = (withButton: boolean) => (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2.5 border-b border-line bg-surface-2/50 px-5 py-3.5">
        <IconTile size="sm">
          <ClipboardList />
        </IconTile>
        <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">Summary</h2>
      </div>
      <div className="p-5">
        <dl className="space-y-4 text-sm">
          <SummaryRow icon={<Globe />} label="Website">
            {site ? (
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-ink">{site.domain}</span>
                {site.verifiedAt ? <StatusBadge tone="good">Verified</StatusBadge> : <StatusBadge tone="warning">Not verified</StatusBadge>}
              </span>
            ) : (
              <span className="text-ink-2">{info.siteBound ? 'Choose a website' : 'None: research only'}</span>
            )}
          </SummaryRow>
          <SummaryRow icon={<PackageCheck />} label="What you get">
            <span className="text-ink-2">{info.delivers}</span>
            {extras.map((x) => (
              <span key={x} className="mt-1 flex animate-fade-in items-start gap-1.5 text-ink-2">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-good-text" aria-hidden />
                {x}
              </span>
            ))}
          </SummaryRow>
          <SummaryRow icon={<Coins />} label="Price">
            <span className="font-display text-xl font-semibold tracking-[-0.01em] text-ink">
              <CostValue usd={cost} />
            </span>
            {cost > 0 && <span className="block text-xs text-ink-3">Held while it runs; charged what it uses, never more</span>}
            {priceNote && <span className="mt-1 block text-xs text-ink-3">{priceNote}</span>}
          </SummaryRow>
          <SummaryRow icon={<Clock />} label="Time">
            <span className="text-ink-2">{etaLabel(eta)}</span>
            <span className="block text-xs text-ink-3">You can leave the page: the run keeps going</span>
          </SummaryRow>
          {pipe.notices.length > 0 && (
            <SummaryRow icon={<Repeat />} label="Pipeline">
              {pipe.notices.map((n) => (
                <span key={n.id} className="flex items-start gap-1.5 text-ink-2">
                  {n.tone === 'warning' ? <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning-text" aria-hidden /> : <Repeat className="mt-0.5 size-3.5 shrink-0 text-accent-text" aria-hidden />}
                  {n.short}
                </span>
              ))}
            </SummaryRow>
          )}
          {showEmail && (
            <SummaryRow icon={<Mail />} label="E-mail copy">
              <span className="break-all text-ink-2">{me.user.email}</span>
            </SummaryRow>
          )}
        </dl>
        <CreditsMeter cost={cost} mode={mode} />
        {withButton && (
          <Button type="submit" size="lg" className="mt-5 w-full" loading={pending} disabled={disabled} icon={<Play className="size-4" />}>
            {submitLabel}
          </Button>
        )}
        {readOnly && <p className="mt-2 text-xs text-ink-3">View-only access: ask an admin for the member role to start runs.</p>}
        {!readOnly && blocked && <div className="mt-2 text-xs text-ink-3">{blocked}</div>}
      </div>
    </Card>
  );
  return (
    <form onSubmit={(e) => onSubmit(e, pipe.acked)} noValidate className="pb-24 lg:pb-0">
      <fieldset disabled={readOnly} className="m-0 min-w-0 border-0 p-0">
        <ToolIntro mode={mode} cost={cost} eta={eta} extras={extras} />
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Stagger className="min-w-0 space-y-5 [counter-reset:formcard]">
            <SubmitError error={error} siteId={site?.id} />
            {site && <PipelineNotices notices={pipe.notices} acked={pipe.acked} onToggle={pipe.toggle} onUsePlan={onUsePlan} onAccept={onAccept} siteId={site.id} />}
            {children}
            <div className="lg:hidden">{summary(false)}</div>
          </Stagger>
          <aside className="hidden lg:block">
            <div className="sticky top-6">{summary(true)}</div>
          </aside>
        </div>
        <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-line bg-surface/95 px-4 py-3 shadow-overlay backdrop-blur lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5 text-[13px]">
            <IconTile size="sm" className="max-[340px]:hidden">
              <Coins />
            </IconTile>
            <div className="min-w-0">
              <p className="font-display font-semibold text-ink">
                <CostValue usd={cost} />
              </p>
              <p className="truncate text-ink-3">{etaLabel(eta)}</p>
            </div>
          </div>
          <Button type="submit" loading={pending} disabled={disabled} icon={<Play className="size-4" />}>
            {submitLabel}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

function SummaryRow({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <IconTile size="xs" tone="neutral" className="mt-0.5">
        {icon}
      </IconTile>
      <div className="min-w-0 flex-1">
        <dt className="text-xs font-medium text-ink-3">{label}</dt>
        <dd className="mt-0.5">{children}</dd>
      </div>
    </div>
  );
}

// ---------- fields ----------

export function SiteField({ value, onChange, optional, error }: { value: string | null | undefined; onChange: (id: string | null) => void; optional?: boolean; error?: string }) {
  const { sites, org, can } = useOrgCtx();
  const verified = sites.filter((s) => s.verifiedAt);
  const current = sites.find((s) => s.id === value) ?? null;
  let hint: ReactNode;
  if (!sites.length)
    hint = (
      <>
        No website yet.{' '}
        {can('admin') ? (
          <Link to={paths.newSite(org.id)} className="text-accent-text hover:underline transition-colors duration-150 ease-brand">
            Add your website
          </Link>
        ) : (
          'Ask an admin to add it.'
        )}
      </>
    );
  else if (!verified.length)
    hint = (
      <>
        None of your websites is verified yet.{' '}
        <Link to={paths.site(org.id, sites[0].id, 'settings/verification')} className="text-accent-text hover:underline transition-colors duration-150 ease-brand">
          Verify {sites[0].domain}
        </Link>{' '}
        to run checks against it.
      </>
    );
  else if (current) hint = <>The defaults below come from this website's settings; changes apply to this run only.</>;
  else if (optional) hint = <>Without a website the research is generic: no existing-page checks, no tracking.</>;
  return (
    <Field label="Website" error={error} hint={hint} optional={optional}>
      {(p) => (
        <Select {...p} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
          {optional ? <option value="">No website (research only)</option> : !value && <option value="">Choose a website</option>}
          {sites.map((s) => (
            <option key={s.id} value={s.id} disabled={!s.verifiedAt}>
              {s.domain}
              {s.verifiedAt ? '' : ' (not verified)'}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

export function CountryField({ reg, error, hint = 'The Google market to research (search volumes, rankings and competitors differ by country).', label = 'Country' }: { reg: UseFormRegisterReturn; error?: string; hint?: ReactNode; label?: string }) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(p) => (
        <Select {...p} {...reg}>
          <option value="">Choose a country</option>
          {COUNTRIES.map((c) => (
            <option key={c.iso} value={c.name}>
              {c.name}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

export function ToneField({ reg, error }: { reg: UseFormRegisterReturn; error?: string }) {
  return (
    <Field label="Tone of voice" error={error} hint="How the page should sound. Defaults to your website's tone.">
      {(p) => (
        <Select {...p} {...reg}>
          {TONES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

export function GoalField({ reg, error, hint = 'Shapes the call to action and how commercial the page is.' }: { reg: UseFormRegisterReturn; error?: string; hint?: ReactNode }) {
  return (
    <Field label="Goal" error={error} hint={hint}>
      {(p) => (
        <Select {...p} {...reg}>
          {GOALS.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

const PAGE_TYPE_HELP: Record<string, string> = {
  'Service Page': 'Sells one service: what you do, for whom, proof and a clear call to action.',
  'Product Page': 'One product: benefits, specifications, buying questions and pricing cues.',
  'Blog Post': 'Answers one question or covers one topic. Builds traffic, links and AI citations.',
  'Landing Page': 'A focused campaign page: one offer, one action.',
  Guide: 'An in-depth explainer or how-to that earns links and gets quoted.',
  'Pillar Page': 'A hub for a whole topic, with sections that link to every page in the cluster.',
  'Local Page': 'Your service in one city or area, with your verified address and local proof.',
};

export function PageTypeField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-medium text-ink">Page type</p>
      <div role="radiogroup" aria-label="Page type" className="grid gap-2 sm:grid-cols-2">
        {PAGE_TYPES.map((p) => (
          <ChoiceCard key={p.value} selected={value === p.value} onSelect={() => onChange(p.value)} title={p.label} description={PAGE_TYPE_HELP[p.value]} />
        ))}
      </div>
      {error && <p className="mt-1.5 text-[13px] text-critical-text">{error}</p>}
    </div>
  );
}

export function EmailCopyField({ reg }: { reg: UseFormRegisterReturn }) {
  const { me } = useOrgCtx();
  const providers = useProviders();
  // e-mail delivery is switched off on the platform (ENGINE_EMAILS): every result is here only
  if (!providers.data?.engineEmails) return null;
  return <Checkbox {...reg} label="Also e-mail me a copy" description={`The results and files are always kept here; a copy goes to ${me.user.email}.`} />;
}

/** The "Delivery" card with the e-mail copy box; hidden when e-mail delivery is off (the same condition as the box, so it is never an empty card). */
export function DeliveryCard({ reg }: { reg: UseFormRegisterReturn }) {
  const providers = useProviders();
  if (!providers.data?.engineEmails) return null;
  return (
    <FormCard title="Delivery">
      <EmailCopyField reg={reg} />
    </FormCard>
  );
}

/** Competitor domains: cleaned and validated as they are typed (same rules as the SEO engine). */
export function DomainTagsField({
  value,
  onChange,
  error,
  ownDomain,
  label = 'Competitors',
  hint,
  max = 3,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  error?: string;
  ownDomain?: string;
  label?: string;
  hint?: ReactNode;
  max?: number;
}) {
  return (
    <Field label={label} error={error} hint={hint} optional>
      {(p) => (
        <TagInput
          id={p.id}
          invalid={!!error}
          describedBy={p['aria-describedby']}
          value={value}
          onChange={onChange}
          max={max}
          placeholder="competitor.com"
          normalize={cleanDomain}
          validate={(d) => (!domainOk(d) ? `"${d}" is not a public website address` : ownDomain && d === cleanDomain(ownDomain) ? 'That is your own website' : null)}
        />
      )}
    </Field>
  );
}

/** Plain-text tags (topics, keywords). */
export function TextTagsField({ value, onChange, error, label, hint, max, placeholder, maxLength = 80 }: { value: string[]; onChange: (v: string[]) => void; error?: string; label: string; hint?: ReactNode; max: number; placeholder?: string; maxLength?: number }) {
  return (
    <Field label={label} error={error} hint={hint} optional>
      {(p) => (
        <TagInput
          id={p.id}
          invalid={!!error}
          describedBy={p['aria-describedby']}
          value={value}
          onChange={onChange}
          max={max}
          placeholder={placeholder}
          normalize={(s) => s.trim().replace(/\s+/g, ' ')}
          validate={(s) => (s.length < 2 ? 'Too short' : s.length > maxLength ? `Keep it under ${maxLength} characters` : null)}
        />
      )}
    </Field>
  );
}
