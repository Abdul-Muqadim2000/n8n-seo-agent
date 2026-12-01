import { useEngineCal } from '@/lib/engine-cal';
import { useCycleDay } from '@/lib/cycle-day';
import { PRICES } from '@/lib/prices';
import { formatCredits, toCredits } from '@/lib/credits';
import { useId, type ReactNode } from 'react';
import { Bot, CheckCircle2, FileSearch, Gauge, Link2, Send, Wallet } from 'lucide-react';
import {
  AI_ENGINES,
  AI_PROMPTS_MAX,
  AI_PULSE_ENGINES,
  CRAWL_PAGE_OPTIONS,
  INDEX_DAILY_CAP,
  INDEX_DAILY_CAP_OPTIONS,
  AI_PAGES_MAX,
  autopilotRows,
  forecastWithChanges,
  type MeasuredForecast,
  aiPanelOptionsOf,
  estimateAiPanelCost,
  estimateAiVisibilityCost,
  monitorSettingsSchema,
  type AiEngine,
  type AutopilotPlan,
  sitemapBlockedText,
  type IndexSitemapAccess,
  type MonitorSettings,
  type SitemapBlocked,
} from '@seo/shared';
import { Callout } from '@/components/ui/feedback';
import { fmtDay } from '@/lib/utils';
import { GuideButton } from '@/components/guide';
import { AiPrecisionTable, type AiMeasuredSample } from '@/components/site/AiPrecision';
import { Checkbox, Field, Select } from '@/components/ui/field';
import { Segmented, SwitchRow } from '@/components/ui/tabs';
import { TagInput } from '@/components/ui/tag-input';
import { cn } from '@/lib/utils';
import { IconTile } from '@/components/ui/icon-tile';
import { creditCost, forecastCost } from '@/lib/credit-format';

// The growth monitors of a website (seo_monitors): AI visibility, backlink monitor and the monthly technical audit, with a live
// monthly estimate in credits (credits (app/docs/CREDITS.md): the schedules' rows of shared autopilotRows, priced with the company's rate).

export const DEFAULT_MONITORS: MonitorSettings = monitorSettingsSchema.parse({});

/** Fills in any missing field (settings from the server may be partial). */
export function completeMonitors(m: Partial<MonitorSettings> | null | undefined): MonitorSettings {
  const engines = (m?.aiEngines ?? DEFAULT_MONITORS.aiEngines).filter((e): e is AiEngine => AI_ENGINES.some((x) => x.value === e));
  return {
    aiVisibility: m?.aiVisibility ?? DEFAULT_MONITORS.aiVisibility,
    aiEngines: engines,
    aiPromptsMax: Math.min(AI_PROMPTS_MAX, Math.max(3, m?.aiPromptsMax ?? DEFAULT_MONITORS.aiPromptsMax)),
    aiPulse: m?.aiPulse ?? DEFAULT_MONITORS.aiPulse,
    aiPersonas: m?.aiPersonas ?? [],
    aiMarkets: m?.aiMarkets ?? [],
    aiPulseMode: m?.aiPulseMode ?? DEFAULT_MONITORS.aiPulseMode,
    aiPulsePerWeek: m?.aiPulsePerWeek ?? DEFAULT_MONITORS.aiPulsePerWeek,
    aiGrowth: m?.aiGrowth ?? DEFAULT_MONITORS.aiGrowth,
    aiPagesPerMonth: Math.min(AI_PAGES_MAX, Math.max(0, m?.aiPagesPerMonth ?? DEFAULT_MONITORS.aiPagesPerMonth)),
    backlinks: m?.backlinks ?? DEFAULT_MONITORS.backlinks,
    linkBuilder: m?.linkBuilder ?? DEFAULT_MONITORS.linkBuilder,
    auditMonthly: m?.auditMonthly ?? DEFAULT_MONITORS.auditMonthly,
    auditPages: m?.auditPages ?? DEFAULT_MONITORS.auditPages,
    auditJs: m?.auditJs ?? DEFAULT_MONITORS.auditJs,
    brandNames: m?.brandNames ?? [],
    // W2 §4: kept only when set (stored or chosen here), so a save never sends what the owner did not set
    ...(m?.aiClaudeWeekly !== undefined ? { aiClaudeWeekly: m.aiClaudeWeekly } : {}),
    ...(m?.aiPulseEngines !== undefined ? { aiPulseEngines: m.aiPulseEngines } : {}),
    ...(m?.aiPersonaContext !== undefined ? { aiPersonaContext: m.aiPersonaContext } : {}),
    ...(m?.aiFanoutCheck !== undefined ? { aiFanoutCheck: m.aiFanoutCheck } : {}),
    ...(m?.aiSovSet !== undefined ? { aiSovSet: m.aiSovSet } : {}),
    ...(m?.aiAlertRules !== undefined ? { aiAlertRules: m.aiAlertRules } : {}),
    ...(m?.aiDemandMarket !== undefined ? { aiDemandMarket: m.aiDemandMarket } : {}),
    // AI-FOCUS (2026-10-27): what the daily check asks and whether the questions follow the keywords (kept only when stored or chosen here)
    ...(m?.aiPulseScope !== undefined ? { aiPulseScope: m.aiPulseScope } : {}),
    ...(m?.aiFocusMode !== undefined ? { aiFocusMode: m.aiFocusMode } : {}),
    // Index coverage (2026-10-29): kept only when stored or chosen here (absent = the engine's default: on, 300 a day)
    ...(m?.indexWatch !== undefined ? { indexWatch: m.indexWatch } : {}),
    ...(m?.indexDailyCap !== undefined ? { indexDailyCap: m.indexDailyCap } : {}),
    // wave 2 (DESIGN_WAVE2 §3.2): kept only when stored or chosen here (absent = the engine's default: off)
    ...(m?.indexSitemapSubmit !== undefined ? { indexSitemapSubmit: m.indexSitemapSubmit } : {}),
  };
}

/** wave 2: what Google reports about our access, from the newest daily index check that read it (null: not read yet). Wave 2 review W1:
 *  `blocked` is the engine's reason it will not submit on its next run (shown only with the switch on). */
export type SitemapAccessInfo = { access: IndexSitemapAccess; at: string | null; blocked?: SitemapBlocked | '' } | null;

/** The line next to the sitemap switch: whether Google lets us submit (Full access), or the warning and the guide; with the switch on, the
 *  engine's reason it will not submit (W1). */
export function SitemapAccessLine({ info, domain, on }: { info: SitemapAccessInfo | undefined; domain: string; on: boolean }) {
  const access = info?.access ?? 'unknown';
  // W1: the reasons the access line itself does not already say (read-only access and a refusal have their own callouts)
  const blocked = on && info?.blocked && info.blocked !== 'switch_off' && info.blocked !== 'not_full_access' && info.blocked !== 'refused' ? info.blocked : '';
  const why = blocked ? sitemapBlockedText(blocked) : '';
  if (access === 'refused')
    return (
      // W7: Google reports Full access for us but refused the submission: not read-only access, and Full access is not the fix
      <Callout tone={on ? 'warning' : 'info'} title="Google refused our sitemap submission">
        {sitemapBlockedText('refused')} Google reports Full access for us{info?.at ? ` (daily index check of ${fmtDay(info.at)})` : ''}, so there is nothing to change in your access.
      </Callout>
    );
  if (access === 'full')
    return (
      <>
        <p className="flex items-start gap-1.5 text-[13px] text-ink-2">
          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-good-text" aria-hidden />
          <span>
            {why ? 'Google' : 'We can submit your sitemap: Google'} reports Full access for us{info?.at ? ` (daily index check of ${fmtDay(info.at)})` : ''}.
          </span>
        </p>
        {why && <p className="text-[13px] text-ink-2">{why}</p>}
      </>
    );
  if (access === 'restricted')
    return (
      <Callout tone={on ? 'warning' : 'info'} title="We cannot submit your sitemap">
        Google gives us read-only access, so we cannot submit your sitemap. Give us Full access in Search Console, or submit it yourself.{' '}
        <GuideButton id="search-console-full-access" vars={{ domain }} label="Give us Full access" />
      </Callout>
    );
  return (
    <>
      <p className="text-[13px] text-ink-3">We will know after the next daily check whether Google lets us submit it (it needs Full access in Search Console).</p>
      {why && <p className="text-[13px] text-ink-2">{why}</p>}
    </>
  );
}

/**
 * Review 2026-10-23 (coordinator): the buyer-role context and the market trend have not had their one live engine check yet, so both say
 * so and stay off until the owner ticks them.
 */
export const PREVIEW_NOTE = 'Preview: needs a one-time check on our side before its figures can be relied on.';

/**
 * W2-A: the panel's cost with the wave-2 options (WAVE2_CONTRACTS.md §4), priced by the one AI-panel formula (`estimateAiPanelCost`, the mirror
 * of the engine's AIP.cost, W2-E3). W2-FIX (2026-10-23): the buyer roles are passed too (the persona test asks (roles + 1) x 12 answers, so it
 * was priced at 0 without them) and the monthly market trend is included.
 */
export function aiPanelCostWith(value: MonitorSettings) {
  return estimateAiPanelCost({ panel: value.aiPromptsMax, engines: value.aiEngines, pulse: value.aiPulse, pulseMode: value.aiPulseMode, pulsePerWeek: value.aiPulsePerWeek, ...aiPanelOptionsOf(value) });
}

const JS_MAX_PAGES = 500;
const PROMPT_OPTIONS = [3, 5, 8, 10, 12, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300, 400, 500];

export function MonitorSettingsFields({
  value,
  onChange,
  disabled,
  showBrandNames = true,
  enginesError,
  aiMeasured,
  sitemapAccess,
  sitemapSwitch = false,
  domain = 'your website',
}: {
  value: MonitorSettings;
  onChange: (v: MonitorSettings) => void;
  disabled?: boolean;
  showBrandNames?: boolean;
  enginesError?: string;
  /** B8-7: the latest AI visibility run's own sample, so the precision table is measured rather than modelled */
  aiMeasured?: AiMeasuredSample | null;
  /** wave 2: the access Google reports for us (from the daily index check); absent: not known here */
  sitemapAccess?: SitemapAccessInfo;
  /** wave 2 review W6: show the Indexing row (on / off, checks a day) and "Let Alaventra submit your sitemap to Google". Only the Growth
   *  monitors card of Website settings saves them (Site Admin `monitors`); the onboarding and "Start weekly tracking" forms save through
   *  Track my site, which does not carry them, so they never show settings that would be dropped (new sites start with Indexing on, 300 a day) */
  sitemapSwitch?: boolean;
  domain?: string;
}) {
  useEngineCal();   // R99 / R100: re-render with the engine's own prices once they arrive
  const day = useCycleDay();
  const everyDay = day.name ? `Every ${day.name}` : 'Each week';
  const set = (patch: Partial<MonitorSettings>) => onChange({ ...value, ...patch });
  const enginesId = useId();

  return (
    <fieldset disabled={disabled} className="min-w-0 divide-y divide-line rounded-xl border border-line px-4">
      <MonitorRow icon={<Bot />} on={value.aiVisibility}>
      <SwitchRow
        title="AI visibility"
        description={`Your buyer questions asked on AI assistants and Google's AI answers: whether you are named or cited, who is named instead, how AI describes you, which sources it trusts, whether AI crawlers can read your site and what AI visits are worth (GA4). Full run ${day.every}.`}
        checked={value.aiVisibility}
        onCheckedChange={(v) => set({ aiVisibility: v })}
        disabled={disabled}
        extra={
          value.aiVisibility && (
            <div className="mt-3 space-y-4">
              <fieldset aria-describedby={enginesError ? `${enginesId}-err` : undefined}>
                <legend className="mb-2 text-[13px] font-medium text-ink">Engines to ask</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {AI_ENGINES.map((e) => (
                    <Checkbox
                      key={e.value}
                      label={e.label}
                      checked={value.aiEngines.includes(e.value)}
                      disabled={disabled}
                      onChange={(ev) =>
                        set({
                          aiEngines: ev.target.checked
                            ? AI_ENGINES.map((x) => x.value).filter((x) => x === e.value || value.aiEngines.includes(x))
                            : value.aiEngines.filter((x) => x !== e.value),
                        })
                      }
                    />
                  ))}
                </div>
                {enginesError ? (
                  <p id={`${enginesId}-err`} role="alert" className="mt-1.5 text-[13px] text-critical-text">
                    {enginesError}
                  </p>
                ) : (
                  <p className="mt-1.5 text-[13px] text-ink-3">Claude is asked once a month to keep the weekly run cheap.</p>
                )}
              </fieldset>
              <Field label="Questions tracked" hint="Up to 500, counting one question about your own brand that is asked once a month; the rest are buyer questions asked every week. New ones are written per buyer role and market from real AI searches, Google's &quot;People also ask&quot;, your Search Console queries and your competitors' topics." className="max-w-xs">
                {(p) => (
                  <Select {...p} value={value.aiPromptsMax} disabled={disabled} onChange={(e) => set({ aiPromptsMax: Number(e.target.value) })}>
                    {[...new Set([...PROMPT_OPTIONS, value.aiPromptsMax])].sort((x, y) => x - y).filter((n) => n <= AI_PROMPTS_MAX).map((n) => (
                      <option key={n} value={n}>
                        {n} questions
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
                <Field label="Buyer roles" optional hint="Who asks: the panel is written for each role (e.g. CFO, IT manager). Empty: the engine picks." labelAction={<GuideButton id="ai-buyer-roles" variant="link" label="Which roles?" />}>
                  {(p) => <TagInput id={p.id} describedBy={p['aria-describedby']} value={value.aiPersonas} onChange={(aiPersonas) => set({ aiPersonas })} max={6} normalize={(s) => s.replace(/\s+/g, ' ').trim().slice(0, 40)} placeholder="A buyer role, then Enter" />}
                </Field>
                <Field label="Other markets" optional hint="Countries (and languages) to ask in besides your own, e.g. SA-en or AE-ar." labelAction={<GuideButton id="ai-markets" variant="link" label="How do I write these?" />}>
                  {(p) => (
                    <TagInput id={p.id} describedBy={p['aria-describedby']} value={value.aiMarkets} onChange={(aiMarkets) => set({ aiMarkets: aiMarkets.filter((m) => /^[A-Za-z]{2}([-_ ][A-Za-z]{2,3})?$/.test(m)) })} max={5}
                      normalize={(s) => { const m = s.trim().replace(/[_\s]+/g, '-').match(/^([A-Za-z]{2})(?:-([A-Za-z]{2,3}))?$/); return m ? m[1].toUpperCase() + '-' + (m[2] || 'en').toLowerCase() : s.trim(); }} placeholder="e.g. SA-en, then Enter" />
                  )}
                </Field>
              </div>
              <Checkbox
                label="Daily AI pulse"
                description={`Asks your questions on ${AI_PULSE_ENGINES.filter((e) => value.aiEngines.includes(e)).map((e) => AI_ENGINES.find((x) => x.value === e)!.label).join(', ') || 'the fast engines'} each day except ${day.name ?? 'the day of your weekly run'} (${forecastCost(estimateAiVisibilityCost({ prompts: value.aiPromptsMax, engines: value.aiEngines, pulse: true, pulseMode: value.aiPulseMode, pulsePerWeek: value.aiPulsePerWeek }).pulse, { approx: true, per: 'month' })}). Up to 50 questions it asks every one every morning; a bigger panel is asked as a rotating sample that covers every topic and buyer role each morning. AI answers change between asks: daily answers give steadier numbers and a same-day alert when something really changes.`}
                checked={value.aiPulse}
                disabled={disabled || !AI_PULSE_ENGINES.some((e) => value.aiEngines.includes(e))}
                onChange={(e) => set({ aiPulse: e.target.checked })}
              />
              {/* AI-FOCUS (2026-10-27): the questions follow the keywords you work on, and the daily check can ask only those */}
              <Checkbox
                label="Follow my keywords"
                description="Your AI questions follow the keywords you work on: when you start a keyword or publish a page, questions about it are added within your panel size, and questions about topics you left are retired (their history is kept). Questions you added or pinned are never changed. Nothing here costs more; a bigger panel is always your choice."
                checked={(value.aiFocusMode ?? 'auto') !== 'off'}
                disabled={disabled}
                onChange={(e) => set({ aiFocusMode: e.target.checked ? 'auto' : 'off' })}
              />
              {value.aiPulse && (
                <Field label="The daily check asks" hint="Questions about your services and keywords you only watch are still asked in the weekly check.">
                  {(p) => (
                    <Select {...p} value={value.aiPulseScope ?? 'all'} onChange={(e) => set({ aiPulseScope: e.target.value as 'focus' | 'all' })}>
                      <option value="focus">Only the questions about the keywords I work on (costs less)</option>
                      <option value="all">Every question in my panel</option>
                    </Select>
                  )}
                </Field>
              )}
              {value.aiPulse && value.aiPromptsMax > 50 && (
                <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
                  <Field label="Pulse sampling">
                    {(p) => (
                      <Select {...p} value={value.aiPulseMode} onChange={(e) => set({ aiPulseMode: e.target.value as MonitorSettings['aiPulseMode'] })}>
                        <option value="auto">Automatic (every question each morning; a rotating sample from 50 questions up)</option>
                        <option value="sample">Rotating sample</option>
                        <option value="full">Every question every morning (as far as one morning allows)</option>
                      </Select>
                    )}
                  </Field>
                  {value.aiPulseMode !== 'full' && (
                    <Field label="Mornings a week per question">
                      {(p) => (
                        <Select {...p} value={value.aiPulsePerWeek} onChange={(e) => set({ aiPulsePerWeek: Number(e.target.value) })}>
                          <option value={0}>Automatic (for ±3 points overall, ±8 per topic)</option>
                          {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} morning{n === 1 ? '' : 's'} a week</option>)}
                        </Select>
                      )}
                    </Field>
                  )}
                </div>
              )}
              <AiMoreOptions value={value} set={set} disabled={disabled} />
              <AiPanelCost value={value} />
              <AiPrecisionTable panel={value.aiPromptsMax} engines={value.aiEngines} pulse={value.aiPulse} pulseMode={value.aiPulseMode} pulsePerWeek={value.aiPulsePerWeek} measured={aiMeasured} />
              <div className="space-y-3 rounded-lg border border-line p-3">
                <Checkbox
                  label="AI growth (weekly)"
                  description={`${everyDay}: sends new and updated pages to Bing and IndexNow, checks your key pages can be read and quoted by AI, lists the pages AI cites without naming you (with outreach drafts) and queues the questions to win.`}
                  checked={value.aiGrowth}
                  disabled={disabled}
                  onChange={(e) => set({ aiGrowth: e.target.checked })}
                />
                {value.aiGrowth && (
                  <Field label="AI answer pages a month" hint={`Suggested by the weekly content run for the questions AI answers without you: a new answer page or a refresh of your page. Written when you approve one, or on its own on full autopilot, at about ${PRICES.page()} each, on top of the pages for your keyword.`} className="max-w-xs">
                    {(p) => (
                      <Select {...p} value={value.aiPagesPerMonth} disabled={disabled} onChange={(e) => set({ aiPagesPerMonth: Number(e.target.value) })}>
                        {[...new Set([0, 1, 2, 3, 4, 6, 8, value.aiPagesPerMonth])].sort((x, y) => x - y).filter((n) => n <= AI_PAGES_MAX).map((n) => (
                          <option key={n} value={n}>
                            {n === 0 ? 'None (only plan them)' : `${n} page${n === 1 ? '' : 's'} a month`}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                )}
              </div>
            </div>
          )
        }
      />
      </MonitorRow>

      <MonitorRow icon={<Link2 />} on={value.backlinks}>
      <SwitchRow
        title="Backlink monitor"
        description="A weekly watch for lost and spammy links. Once a month, a full report: link gap against competitors, broken links to reclaim, unlinked mentions and outreach drafts."
        checked={value.backlinks}
        onCheckedChange={(v) => set({ backlinks: v })}
        disabled={disabled}
      />
      </MonitorRow>

      <MonitorRow icon={<Send />} on={value.linkBuilder}>
      <SwitchRow
        title="Link builder"
        description={`${everyDay}: new link opportunities (journalist requests, dead links to replace, resource pages, lists that leave you out), the right person and the right page of yours, and short e-mail sequences for you to approve. Nothing is sent without your approval, and only from your own mailbox.`}
        checked={value.linkBuilder}
        onCheckedChange={(v) => set({ linkBuilder: v })}
        disabled={disabled}
      />
      </MonitorRow>

      {sitemapSwitch && (   // the Indexing row saves only through Site Admin (Website settings); onboarding / "Start weekly tracking" go through Track my site, which does not carry it
      <MonitorRow icon={<FileSearch />} on={value.indexWatch ?? true}>
      <SwitchRow
        title="Indexing"
        description="Every day we read Search Console to see which of your pages Google left out of search, with the reason and what to do; each page is read again on its own schedule. Free: it uses Google's data only. Needs Search Console connected."
        checked={value.indexWatch ?? true}
        onCheckedChange={(v) => set({ indexWatch: v })}
        disabled={disabled}
        extra={
          (value.indexWatch ?? true) && (
            <div className="mt-3">
              <Field label="Pages checked with Google a day" hint="Google allows 2,000 a day for each website, shared by every tool you use. More finishes the first full check sooner; fewer leaves room for your other tools.">
                {(p) => (
                  <Select {...p} value={value.indexDailyCap ?? INDEX_DAILY_CAP.default} disabled={disabled} onChange={(e) => set({ indexDailyCap: Number(e.target.value) })}>
                    {[...new Set([...INDEX_DAILY_CAP_OPTIONS, value.indexDailyCap ?? INDEX_DAILY_CAP.default])].sort((x, y) => x - y).map((c) => (
                      <option key={c} value={c}>
                        {c.toLocaleString('en-US')} a day{c === INDEX_DAILY_CAP.default ? ' (recommended)' : ''}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              {sitemapSwitch && (
                <div className="mt-3 space-y-2">
                  <Checkbox
                    label="Let Alaventra submit your sitemap to Google"
                    description="Off unless you switch it on. When your sitemap is missing from Search Console, or has changed, we submit it there for you, at most once a week. We only read your Search Console, unless you switch this on, which lets us submit your sitemap and nothing else. Google still decides which pages it keeps."
                    checked={value.indexSitemapSubmit ?? false}
                    disabled={disabled}
                    onChange={(e) => set({ indexSitemapSubmit: e.target.checked })}
                  />
                  <SitemapAccessLine info={sitemapAccess} domain={domain} on={value.indexSitemapSubmit ?? false} />
                </div>
              )}
            </div>
          )
        }
      />
      </MonitorRow>
      )}

      <MonitorRow icon={<Gauge />} on={value.auditMonthly}>
      <SwitchRow
        title="Monthly technical audit"
        description="On the 1st of each month: a crawl, health score, what changed since the last audit and a fix pack. Skipped when your sitemap has not changed (at most 60 days)."
        checked={value.auditMonthly}
        onCheckedChange={(v) => set({ auditMonthly: v })}
        disabled={disabled}
        extra={
          value.auditMonthly && (
            <div className="mt-3 space-y-3">
              <div>
                <p className="mb-1.5 text-[13px] font-medium text-ink">Pages to crawl</p>
                <Segmented
                  value={String(value.auditPages)}
                  onChange={(v) => {
                    const pages = Number(v);
                    set({ auditPages: pages, auditJs: pages > JS_MAX_PAGES ? false : value.auditJs });
                  }}
                  options={CRAWL_PAGE_OPTIONS.map((n) => ({ value: String(n), label: n }))}
                />
                <p className="mt-1.5 text-[13px] text-ink-3">
                  {value.auditJs ? `JavaScript rendering crawls at most ${JS_MAX_PAGES} pages.` : 'Choose roughly the number of pages your site has.'}
                </p>
              </div>
              <Checkbox
                label="Render JavaScript"
                description="For sites built with React, Vue or similar where content appears only after scripts run. Slower; at most 500 pages."
                checked={value.auditJs}
                disabled={disabled}
                onChange={(e) => set({ auditJs: e.target.checked, auditPages: e.target.checked ? Math.min(value.auditPages, JS_MAX_PAGES) : value.auditPages })}
              />
            </div>
          )
        }
      />
      </MonitorRow>

      {showBrandNames && (
        <div className="py-3">
          <Field
            label="Brand names"
            optional
            hint="How AI answers and mentions recognise you. Empty: we look for your business name and your website address. A short name shared with other companies can produce false matches, so list your full brand names."
            labelAction={<GuideButton id="brand-names" variant="link" label="How should I write these?" />}
          >
            {(p) => (
              <TagInput
                id={p.id}
                describedBy={p['aria-describedby']}
                value={value.brandNames}
                onChange={(brandNames) => set({ brandNames })}
                max={10}
                normalize={(s) => s.trim().slice(0, 80)}
                placeholder="Your brand name, then Enter"
              />
            )}
          </Field>
        </div>
      )}
    </fieldset>
  );
}

/**
 * G6 (2026-10-18): what this panel uses and buys, BEFORE it is saved, the one formula the engine reserves with (estimateAiPanelCost).
 * credits (app/docs/CREDITS.md): every figure in credits; no per-task provider price or price basis is shown.
 */
function AiPanelCost({ value }: { value: MonitorSettings }) {
  const c = aiPanelCostWith(value);
  const est = c.prices.filter((p) => /estimate/.test(p.basis));
  return (
    <div className="rounded-lg border border-line bg-surface-2/50 p-3 text-[13px] leading-snug text-ink-2" aria-live="polite">
      <p className="font-medium text-ink">This panel: {forecastCost(c.month.total, { approx: true, per: 'month' })}</p>
      <ul className="mt-1 space-y-0.5">
        <li>Weekly run: {c.requests.weekly.toLocaleString('en-GB')} answers, {forecastCost(c.run.weekly.usd, { approx: true })}{c.executions > 1 ? ` (asked in ${c.executions} parts)` : ''}; the month&apos;s full run (Claude, the brand question, the market-wide index) {forecastCost(c.run.full.usd, { approx: true })}</li>
        <li>{c.perWeek ? `Daily pulse: ${c.pulseQuestionsDay} questions a morning${c.perWeek < 6 ? `, each asked ${c.perWeek}× a week` : ''}, ${forecastCost(c.pulseDay.usd, { approx: true, per: 'morning' })}` : 'Daily pulse: off'}</li>
        <li>Precision at 95%: ±{c.halfWidth.headline} points on the headline, ±{c.halfWidth.cluster} on a 12-question topic</li>
      </ul>
      {c.pulseCapped && <p className="mt-1 text-xs text-ink-3">{c.pulseWhy}.</p>}
      {est.length > 0 && <p className="mt-1 text-xs text-ink-3">{est.map((p) => AI_ENGINES.find((e) => e.value === p.engine)?.label ?? p.engine).join(' and ')}: an estimate until the first run measures it.</p>}
    </div>
  );
}

/** The engines the daily pulse can ask (AI_PANEL_PULSE_ENGINES plus the two read weekly today). */
const PULSE_CHOICES: AiEngine[] = ['chatgpt', 'gemini', 'ai_mode', 'perplexity', 'ai_overview', 'copilot'];

/**
 * W2-A (WAVE2_CONTRACTS.md §4): the engine options. Every one is off (today's behaviour and cost) until the owner sets it; the panel's
 * monthly figure below includes them, priced by the one AI-panel cost formula.
 */
function AiMoreOptions({ value, set, disabled }: { value: MonitorSettings; set: (p: Partial<MonitorSettings>) => void; disabled?: boolean }) {
  const pulseEngines = value.aiPulseEngines ?? [];
  const delta = (patch: Partial<MonitorSettings>) => {
    const a = aiPanelCostWith(value).month.total, b = aiPanelCostWith({ ...value, ...patch }).month.total;
    const d = b - a;
    return Math.abs(d) < 0.005 ? '' : ` (${d > 0 ? '+' : '-'}${forecastCost(Math.abs(d), { per: 'month' })})`;
  };
  return (
    <details className="group rounded-lg border border-line p-3 [&_summary::-webkit-details-marker]:hidden">
      <summary className="cursor-pointer select-none text-[13px] font-medium text-ink">More engine options</summary>
      <div className="mt-3 space-y-3">
        {value.aiEngines.includes('claude') && (
          <Checkbox
            label="Ask Claude every week"
            description={`Claude is asked once a month by default. Weekly gives it as many answers as the other engines${delta({ aiClaudeWeekly: !value.aiClaudeWeekly })}.`}
            checked={!!value.aiClaudeWeekly}
            disabled={disabled}
            onChange={(e) => set({ aiClaudeWeekly: e.target.checked })}
          />
        )}
        {value.aiPulse && (
          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium text-ink">Engines in the daily pulse</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {PULSE_CHOICES.filter((e) => value.aiEngines.includes(e)).map((e) => (
                <Checkbox
                  key={e}
                  label={AI_ENGINES.find((x) => x.value === e)?.label ?? e}
                  checked={pulseEngines.length ? pulseEngines.includes(e) : AI_PULSE_ENGINES.includes(e as (typeof AI_PULSE_ENGINES)[number])}
                  disabled={disabled}
                  onChange={(ev) => {
                    const base = pulseEngines.length ? pulseEngines : PULSE_CHOICES.filter((x) => AI_PULSE_ENGINES.includes(x as (typeof AI_PULSE_ENGINES)[number]) && value.aiEngines.includes(x));
                    set({ aiPulseEngines: ev.target.checked ? PULSE_CHOICES.filter((x) => x === e || base.includes(x)) : base.filter((x) => x !== e) });
                  }}
                />
              ))}
            </div>
            <p className="mt-1 text-xs text-ink-3">Perplexity and AI Overviews are read weekly by default; adding them to the pulse gives them daily answers too.</p>
          </fieldset>
        )}
        <Checkbox
          label="Send each buyer role as context (API answers)"
          description={`${PREVIEW_NOTE} The engines' APIs can take the buyer role as context, which the apps cannot. A small sub-panel is asked with and without each role, to show whether the role changes the answer${delta({ aiPersonaContext: !value.aiPersonaContext })}. Kept apart from the headline figures.`}
          checked={!!value.aiPersonaContext}
          disabled={disabled || !value.aiPersonas.length}
          onChange={(e) => set({ aiPersonaContext: e.target.checked })}
        />
        <Field label="Check the searches behind the answers" hint="Assistants search the web before they answer. This checks the most frequent of those searches in Google each week: whether you rank, and which page should." className="max-w-xs">
          {(p) => (
            <Select {...p} value={value.aiFanoutCheck ?? 0} disabled={disabled} onChange={(e) => set({ aiFanoutCheck: Number(e.target.value) })}>
              {[0, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n === 0 ? 'Off' : `${n} searches a week${delta({ aiFanoutCheck: n }) && (value.aiFanoutCheck ?? 0) !== n ? delta({ aiFanoutCheck: n }) : ''}`}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Checkbox
          label="Track how often AI names businesses in your market, month by month"
          description={`${PREVIEW_NOTE} Once a month, from a database of AI answers: how often you are named and in which answers, mentions won and lost, and the ten brands AI names most for your main topic${delta({ aiDemandMarket: !value.aiDemandMarket })}. For websites outside the US the figures come from Google's AI answers; ChatGPT data covers US-English only.`}
          checked={!!value.aiDemandMarket}
          disabled={disabled}
          onChange={(e) => set({ aiDemandMarket: e.target.checked })}
        />
        <Field label="Share of voice counted against" optional hint="A fixed set of brands keeps share of voice comparable week to week. Empty: the competitors you set." labelAction={<GuideButton id="competitors" variant="link" label="Who counts?" />}>
          {(p) => <TagInput id={p.id} describedBy={p['aria-describedby']} value={value.aiSovSet ?? []} onChange={(aiSovSet) => set({ aiSovSet })} max={12} normalize={(x) => x.trim().toLowerCase().slice(0, 120)} placeholder="A brand or domain, then Enter" />}
        </Field>
      </div>
    </details>
  );
}

/** A monitor's switch row with its icon tile (brand tint while on, neutral while off). */
function MonitorRow({ icon, on, children }: { icon: ReactNode; on: boolean; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <IconTile size="sm" tone={on ? 'blue' : 'neutral'} className="mt-3 transition-colors duration-200 ease-brand">
        {icon}
      </IconTile>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/**
 * The schedules' monthly estimate with its breakdown, in credits (credits (app/docs/CREDITS.md)): the rows of shared `autopilotRows`,
 * the same rows the Credits page's forecast and the server's reserve for the schedules use, each turned into credits.
 */
export function MonitoringCost({
  monitors,
  blogsPerWeek,
  plan,
  measured,
  saved,
  loading = false,
  className,
}: {
  monitors: MonitorSettings;
  blogsPerWeek: number;
  plan?: AutopilotPlan;
  /** LT TR-C1: the website's measured forecast (shared measuredForecastOf of the Pipeline's data): the Pipeline's and Credits page's figure */
  measured?: MeasuredForecast | null;
  /** the settings as saved: rows the person has not changed keep their measured credits */
  saved?: { monitors: MonitorSettings; blogsPerWeek: number };
  /** LT TR-C1: the website's plan (ladders, level) is still loading: no figure yet, never one priced without the keyword ladders */
  loading?: boolean;
  className?: string;
}) {
  useEngineCal();   // re-render with the company's credit rate once it arrives
  // B4: with the website's plan (level, keyword pages, rank checks) this is the Credits page's figure for the website
  const f = forecastWithChanges(
    autopilotRows(monitors, blogsPerWeek, plan),
    saved ? autopilotRows(saved.monitors, saved.blogsPerWeek, plan) : [],
    saved ? (measured ?? null) : null,
    toCredits,
  );
  const rows = f.rows;
  const total = f.total;
  const totalOn = rows.reduce((t, r) => t + r.credits, 0);
  if (loading)
    return (
      <div className={cn('rounded-xl border border-line bg-surface p-4', className)} aria-busy>
        <h4 className="flex items-center gap-2.5 text-sm font-semibold text-ink">
          <IconTile size="sm">
            <Wallet />
          </IconTile>
          Estimated credits a month
        </h4>
        <p className="mt-3 text-xs text-ink-3">Reading your keyword ladders and last weeks' usage.</p>
      </div>
    );
  return (
    <div className={cn('rounded-xl border border-line bg-surface', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
        <h4 className="flex items-center gap-2.5 text-sm font-semibold text-ink">
          <IconTile size="sm">
            <Wallet />
          </IconTile>
          Estimated credits a month
        </h4>
        <p className="font-display text-2xl font-semibold tracking-[-0.01em] text-ink" aria-live="polite">
          {formatCredits(total, { unit: false })}
          <span className="ml-1 text-sm font-normal text-ink-3">credits / month</span>
        </p>
      </div>
      <div className="overflow-x-auto px-4 pb-3 pt-2">
        <table className="w-full text-sm">
          <caption className="sr-only">Credits a month by schedule</caption>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-b-0">
                <td className="py-2 pr-3">
                  <span className={cn('block', r.on ? 'text-ink' : 'text-ink-3')}>{r.label}</span>
                  <span className="block text-xs text-ink-3">{r.detail}</span>
                  {r.on && totalOn > 0 && (
                    <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                      <span className="block h-full rounded-full bg-accent transition-[width] duration-500 ease-brand" style={{ width: `${Math.max(2, Math.min(100, (r.credits / totalOn) * 100))}%` }} />
                    </span>
                  )}
                </td>
                <td className={cn('whitespace-nowrap py-2 text-right tabular', r.on ? 'text-ink' : 'text-ink-3')}>{r.on ? creditCost(r.credits) : 'Off'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-ink-3">
        {f.measured
          ? `From what your schedules really used in the last weeks, the same figure as your Pipeline and Credits pages${rows.some((r) => r.changed) ? '; a change you have not saved yet is priced from the price list' : ''}. Analyses you start yourself use credits separately.`
          : 'Estimates in credits, from live runs; usually less is used because data that has not changed is reused. Settings, then Credits, shows what was really used. Analyses you start yourself use credits separately.'}
      </p>
    </div>
  );
}
