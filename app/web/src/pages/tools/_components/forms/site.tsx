import { PRICES } from '@/lib/prices';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, type DefaultValues } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { CheckCircle2, FileSpreadsheet, Upload, X } from 'lucide-react';
import { CRAWL_PAGE_OPTIONS, indexPath, pageUpdateOfItem, publishAddressWarningFor, RUN_SCHEMAS, samePageUrl, updateHeadline, updateStepOf, urlOnDomain, type ContentItem, type Site } from '@seo/shared';
import { GuideButton } from '@/components/guide';
import { useOrgCtx } from '@/lib/context';
import { useSiteData } from '@/lib/queries';
import { fmtBytes, fmtDay } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/feedback';
import { Checkbox, ChoiceCard, Field, Select } from '@/components/ui/field';
import { SwitchRow } from '@/components/ui/tabs';
import { Dialog } from '@/components/ui/overlay';
import { IconTile } from '@/components/insight';
import { estimateCost, estimateEta } from '../estimate';
import { CountryField, DeliveryCard, DomainTagsField, EmailCopyField, errMsg, FormCard, setPristine, siteDefaults, SiteField, ToolShell, useRunSubmit, useSiteChange, useSyncSiteParam } from '../kit';
import { TextAreaField, TextField, withChecks, withPrefill, type ToolFormProps } from '../form-utils';

/** What a run checks or returns, as a two-column list with check marks. */
function CheckList({ items }: { items: string[] }) {
  return (
    <ul className="grid gap-2 text-[13px] text-ink-2 sm:grid-cols-2">
      {items.map((x) => (
        <li key={x} className="flex items-center gap-2 rounded-lg border border-line bg-surface-2/50 px-3 py-2">
          <CheckCircle2 className="size-3.5 shrink-0 text-accent-text" aria-hidden />
          {x}
        </li>
      ))}
    </ul>
  );
}

const noVerified = (sites: Site[]) => (sites.some((s) => s.verifiedAt) ? undefined : 'Verify a website first: this check runs against your own site.');

// ---------------- describe ----------------
const DeS = RUN_SCHEMAS.describe;
type DeIn = z.input<typeof DeS>;
type DeOut = z.output<typeof DeS>;

export function DescribeForm({ initialSiteId, prefill }: ToolFormProps) {
  const { sites } = useOrgCtx();
  const form = useForm<DeIn, unknown, DeOut>({
    resolver: zodResolver(DeS),
    mode: 'onTouched',
    defaultValues: withPrefill<DefaultValues<DeIn>>({ mode: 'describe', siteId: initialSiteId ?? '', emailCopy: false }, prefill),
  });
  const { onSubmit, onAccept, pending, error } = useRunSubmit(form);
  const v = form.watch();
  const site = sites.find((s) => s.id === v.siteId) ?? null;
  useSyncSiteParam(v.siteId);
  return (
    <ToolShell onAccept={onAccept} values={v} mode="describe" site={site} cost={estimateCost('describe', v)} eta={estimateEta('describe', v)} emailCopy={!!v.emailCopy} onSubmit={onSubmit} pending={pending} error={error} submitLabel="Describe my website" blocked={noVerified(sites)}>
      <FormCard title="Website" description="We read the homepage and return what the business does, for whom, its offers and proof, plus seed keywords. Keyword runs reuse it for 30 days.">
        <SiteField value={v.siteId} onChange={(id) => form.setValue('siteId', id ?? '', { shouldDirty: true, shouldValidate: true })} error={errMsg(form.formState.errors.siteId)} />
        <CheckList items={['One-line summary and description', 'Products and services', 'Target audience', 'What sets you apart', 'Suggested title and meta description', '8-10 seed keywords']} />
        <EmailCopyField reg={form.register('emailCopy')} />
      </FormCard>
    </ToolShell>
  );
}

// ---------------- audit ----------------
const AS = RUN_SCHEMAS.audit;
type AIn = z.input<typeof AS>;
type AOut = z.output<typeof AS>;

export function AuditForm({ initialSiteId, prefill }: ToolFormProps) {
  const { sites } = useOrgCtx();
  const sd = siteDefaults(sites.find((s) => s.id === initialSiteId) ?? null);
  const form = useForm<AIn, unknown, AOut>({
    resolver: zodResolver(AS),
    mode: 'onTouched',
    defaultValues: withPrefill<DefaultValues<AIn>>({ mode: 'audit', siteId: initialSiteId ?? '', country: sd.country, reportType: 'site_audit', crawlPages: 200, crawlJs: false, competitors: sd.competitors, emailCopy: true }, prefill),
  });
  const { onSubmit, onAccept, pending, error } = useRunSubmit(form);
  const v = form.watch();
  const site = sites.find((s) => s.id === v.siteId) ?? null;
  const e = form.formState.errors;
  useSyncSiteParam(v.siteId);
  useSiteChange(v.siteId, (s) => {
    const d = siteDefaults(s);
    setPristine(form, 'country', d.country);
    setPristine(form, 'competitors', d.competitors);
  });
  const pages = v.crawlPages ?? 200;
  const setJs = (on: boolean) => {
    form.setValue('crawlJs', on, { shouldDirty: true });
    if (on && pages > 500) form.setValue('crawlPages', 500, { shouldDirty: true });
    if (form.formState.isSubmitted) void form.trigger('crawlPages');
  };
  const full = v.reportType === 'full';

  return (
    <ToolShell onAccept={onAccept} values={v}
      mode="audit"
      site={site}
      cost={estimateCost('audit', v)}
      eta={estimateEta('audit', v)}
      emailCopy={!!v.emailCopy}
      extras={full ? ['Competitors, keywords, backlinks and AI visibility'] : []}
      onSubmit={onSubmit}
      pending={pending}
      error={error}
      submitLabel={full ? 'Start the full report' : 'Start the audit'}
      blocked={noVerified(sites)}
    >
      <FormCard title="Website">
        <SiteField value={v.siteId} onChange={(id) => form.setValue('siteId', id ?? '', { shouldDirty: true, shouldValidate: true })} error={errMsg(e.siteId)} />
        <CountryField reg={form.register('country')} error={errMsg(e.country)} hint="The market for rankings, competitors and the Google Business Profile check." />
      </FormCard>

      <FormCard title="Report">
        <div role="radiogroup" aria-label="Report type" className="grid gap-2 md:grid-cols-2">
          <ChoiceCard
            selected={!full}
            onSelect={() => form.setValue('reportType', 'site_audit', { shouldDirty: true })}
            title="Technical audit"
            badge={<Badge>about {PRICES.auditTechnical()} · {estimateEta('audit', { reportType: 'site_audit' })} min</Badge>}
            description="Crawl, speed and caching, indexing and Search Console, structure, schema, brand and entity check, internal links, and a fix pack (robots.txt, llms.txt, redirects, schema)."
          />
          <ChoiceCard
            selected={full}
            onSelect={() => form.setValue('reportType', 'full', { shouldDirty: true })}
            title="Full SEO report"
            badge={<Badge>about {PRICES.auditFull()} · {estimateEta('audit', { reportType: 'full' })} min</Badge>}
            description="Everything in the technical audit plus competitor and keyword analysis, backlinks and link gap, AI visibility and domain ages."
          />
        </div>
      </FormCard>

      <FormCard title="Crawl" description="How many pages to read. Larger crawls find more but take longer.">
        <div role="radiogroup" aria-label="Pages to crawl" className="grid gap-2 sm:grid-cols-3">
          {CRAWL_PAGE_OPTIONS.map((n) => (
            <ChoiceCard
              key={n}
              selected={pages === n}
              onSelect={() => form.setValue('crawlPages', n, { shouldDirty: true, shouldValidate: form.formState.isSubmitted })}
              title={`${n.toLocaleString()} pages`}
              description={n === 200 ? 'Most small and mid-sized sites' : n === 500 ? 'Larger sites and blogs' : 'Big sites (no JavaScript rendering)'}
              disabled={n > 500 && !!v.crawlJs}
            />
          ))}
        </div>
        {errMsg(e.crawlPages) && <p className="text-[13px] text-critical-text">{errMsg(e.crawlPages)}</p>}
        <div className="border-t border-line">
          <SwitchRow
            title="Render JavaScript"
            description="For sites built with React, Vue or Angular whose content only appears after scripts run. Slower, and limited to 500 pages."
            checked={!!v.crawlJs}
            onCheckedChange={setJs}
          />
        </div>
      </FormCard>

      {full && (
        <FormCard title="Competitors" description="Compared with your site for keywords, backlinks and AI visibility.">
          <DomainTagsField
            value={v.competitors ?? []}
            onChange={(c) => form.setValue('competitors', c, { shouldDirty: true, shouldValidate: form.formState.isSubmitted })}
            error={errMsg(e.competitors)}
            ownDomain={site?.domain}
            hint={site?.competitors.length ? 'Pre-filled from the website settings; changes here apply to this report only.' : 'Up to 3. Leave empty and the report finds the sites ranking for your keywords.'}
          />
        </FormCard>
      )}

      <DeliveryCard reg={form.register('emailCopy')} />
    </ToolShell>
  );
}

// ---------------- published ----------------
const PS = RUN_SCHEMAS.published;
type PIn = z.input<typeof PS>;
type POut = z.output<typeof PS>;

const normKw = (k: string) => k.trim().toLowerCase().replace(/\s+/g, ' ');
const draftId = (i: Pick<ContentItem, 'requestId'>) => (/^[A-Za-z0-9:_.-]{1,120}$/.test(i.requestId ?? '') ? i.requestId : '');
const draftKey = (i: Pick<ContentItem, 'requestId' | 'keyword'>) => (draftId(i) ? `id:${draftId(i)}` : `kw:${normKw(i.keyword)}`);

/** CR26 fix round (review M5): what the form's main button says while a new version is sent at another address than its page. */
export const publishChoiceBlocked = 'Choose one of the two buttons above: put it on its page, or keep it as a separate page.';

export function PublishedForm({ initialSiteId, prefill }: ToolFormProps) {
  const { org, sites } = useOrgCtx();
  const form = useForm<PIn, unknown, POut>({
    resolver: withChecks(zodResolver(PS), (x): Record<string, string> => {
      const s = sites.find((y) => y.id === x.siteId);
      return s && x.publishedUrl && /^https?:\/\//i.test(x.publishedUrl) && !urlOnDomain(x.publishedUrl, s.domain) ? { publishedUrl: `Must be a page on ${s.domain}` } : {};
    }),
    mode: 'onTouched',
    defaultValues: withPrefill<DefaultValues<PIn>>({ mode: 'published', siteId: initialSiteId ?? '', keyword: '', publishedUrl: '', contentRequestId: '', confirmMismatch: false, emailCopy: false }, prefill),
  });
  const { onSubmit, onAccept, pending, error } = useRunSubmit(form);
  const v = form.watch();
  const site = sites.find((s) => s.id === v.siteId) ?? null;
  const e = form.formState.errors;
  useSyncSiteParam(v.siteId);
  // 2026-10-27: opened from a check that found the live page did not match the page that was written ("It is the right page, mark it
  // published"): the warning stays in view and needs a tick; a different address is a new check, so the confirmation is dropped
  const confirmedUrl = useRef(prefill?.confirmMismatch === true ? String(prefill.publishedUrl ?? '') : '');
  const [ack, setAck] = useState(false);
  const confirming = !!v.confirmMismatch && !!confirmedUrl.current && (v.publishedUrl ?? '').trim() === confirmedUrl.current.trim();
  useEffect(() => {
    if (v.confirmMismatch && !confirming) form.setValue('confirmMismatch', false, { shouldDirty: true });
  }, [v.confirmMismatch, confirming, form]);
  const pickOther = () => {
    confirmedUrl.current = '';
    setAck(false);
    form.setValue('confirmMismatch', false, { shouldDirty: true });
    form.setValue('publishedUrl', '', { shouldDirty: true });
  };
  // 2026-10-23 (techand.ai on production): the pages written for this website that are not live yet, so the report reaches the right
  // draft (by the engine request id that wrote it) instead of depending on the keyword being typed exactly as stored
  const content = useSiteData(org.id, v.siteId ?? '', 'content', undefined, { enabled: !!site?.verifiedAt });
  const drafts = useMemo(() => {
    const seen = new Set<string>();
    return (content.data?.items ?? [])
      .filter((i) => i.status !== 'published' && i.status !== 'held' && !i.publishedUrl && i.keyword)   // 2026-11-05: a held keyword has no page (failed rows never reach the list)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .filter((i) => (seen.has(draftKey(i)) ? false : (seen.add(draftKey(i)), true)))
      .slice(0, 50);
  }, [content.data]);
  const chosen = drafts.find((i) => (v.contentRequestId ? draftId(i) === v.contentRequestId : normKw(i.keyword) === normKw(v.keyword ?? ''))) ?? null;
  // CR26: the page being reported, live ones too ("Re-check page"), for what it is a new version of (the server reads the same row)
  const known = chosen ?? (content.data?.items ?? []).find((i) => (v.contentRequestId ? draftId(i) === v.contentRequestId : !!v.keyword && normKw(i.keyword) === normKw(v.keyword))) ?? null;
  const update = known ? pageUpdateOfItem(known) : null;
  const choose = (key: string) => {
    const d = drafts.find((i) => draftKey(i) === key);
    if (!d) {
      form.setValue('contentRequestId', '', { shouldDirty: true });   // another page: matched by the keyword typed below
      return;
    }
    form.setValue('keyword', d.keyword, { shouldDirty: true, shouldValidate: !!form.formState.touchedFields.keyword });
    form.setValue('contentRequestId', draftId(d), { shouldDirty: true });
    // CR23: a page written to improve a live page is published there (the page it improves, from the content log or its ladder row)
    const at = d.improvesUrl || d.existingPageUrl;
    if (!v.publishedUrl && at) form.setValue('publishedUrl', at, { shouldDirty: true });
  };
  // CR23 (PLAN D5) + CR26 (client report 2026-11-26, PLAN O4): sent at another address than the page it is a new version of, the ONE shared
  // rule decides (the server enforces the same): a copy address (-2, -copy, -old) is refused; any other address needs one of two choices,
  // "Put it on <page>" or "Keep it as a separate page" (recorded). A new page sent elsewhere than planned is a note, never blocking.
  // CR26 final round (REVIEW_VERIFY N2): the server's rule with what this form knows: a Re-check of the address the page is already recorded
  // published at, or of the address it moved to with a 301 (the item's `moved`, our daily check), runs with no two-choice block (the server
  // stays the authority and answers with its own warning when it knows otherwise)
  const improvesAt = known ? known.improvesUrl || known.existingPageUrl : '';
  const recordedAt = known && /^published$/i.test(known.status) ? known.publishedUrl : '';
  const addressWarning = known
    ? publishAddressWarningFor({
        typed: v.publishedUrl ?? '',
        improvesUrl: improvesAt,
        plannedUrl: known.plannedUrl,
        plannedSlug: known.plannedSlug,
        ladder: !!known.ladderId,
        keyword: known.keyword,
        recordedUrl: recordedAt,
        moved: !!known.moved && !!improvesAt && samePageUrl(known.moved.from, improvesAt) && !!known.publishedUrl && samePageUrl(known.publishedUrl, v.publishedUrl ?? ''),
      })
    : null;
  const putOn = (url: string) => {
    confirmedUrl.current = '';
    setAck(false);
    form.setValue('confirmMismatch', false, { shouldDirty: true });
    form.setValue('publishedUrl', url, { shouldDirty: true, shouldValidate: true });
  };
  // the generic "it is the right page" tick is for a page at the address it was meant for (it did not match the draft); a new version sent
  // elsewhere has its own two choices instead
  const tickConfirm = confirming && addressWarning?.kind !== 'copy' && addressWarning?.kind !== 'improves';
  // CR26 fix round (review M5, PLAN O4): "Keep it as a separate page" asks once before the audited choice starts the check
  const [separateAsk, setSeparateAsk] = useState(false);
  return (
    <ToolShell
      onAccept={onAccept}
      values={v}
      mode="published"
      site={site}
      cost={0}
      eta={estimateEta('published', v)}
      emailCopy={!!v.emailCopy}
      onSubmit={onSubmit}
      pending={pending}
      error={error}
      submitLabel={tickConfirm ? 'Mark it published' : 'Check the page'}
      blocked={
        noVerified(sites) ??
        (addressWarning?.refuse ? `Put it on ${indexPath(known?.improvesUrl || known?.existingPageUrl || '')}: a copy address cannot be marked published.` : undefined) ??
        // CR26 fix round (review M5, PLAN O4): another address has exactly two explicit choices; "Check the page" is not a third way round them
        (addressWarning?.kind === 'improves' ? publishChoiceBlocked : undefined) ??
        (tickConfirm && !ack ? 'Tick the box in the warning above to mark it published anyway.' : undefined)
      }
    >
      {tickConfirm && (
        <Callout tone="warning" title="This page did not match the page that was written">
          <p>
            The last check of {v.publishedUrl} found that it did not match the page written for "{v.keyword}" (or the update was not on it yet), so nothing was marked published. If you are sure it is the right page, it is marked published and
            tracked, and shown as not verified in your content list.
          </p>
          <div className="mt-2">
            <Button type="button" size="sm" variant="secondary" onClick={pickOther}>
              Use the right address
            </Button>
          </div>
          <Checkbox className="mt-3" checked={ack} onChange={(ev) => setAck(ev.target.checked)} label="It is the right page, mark it published anyway" />
        </Callout>
      )}
      <FormCard
        title="The page you published"
        description="We fetch it live, check what Google will see, mark it published (ladder and content log) and start tracking its position."
        aside={<GuideButton id="publish-page" vars={{ domain: site?.domain }} label="How to publish one" />}
      >
        <SiteField value={v.siteId} onChange={(id) => form.setValue('siteId', id ?? '', { shouldDirty: true, shouldValidate: true })} error={errMsg(e.siteId)} />
        {drafts.length > 0 && (
          <Field
            label="Which page did you publish?"
            hint={chosen ? `Marks the page written for "${chosen.keyword}" as published, including the edits you made to it.` : 'Choose the written page, so its report and tracking follow it. Or pick another page and type its keyword below.'}
          >
            {(p) => (
              <Select {...p} value={chosen ? draftKey(chosen) : ''} onChange={(ev) => choose(ev.target.value)}>
                <option value="">Another page (type its keyword below)</option>
                {drafts.map((d) => (
                  <option key={draftKey(d)} value={draftKey(d)}>
                    {d.keyword} · {d.status === 'not_ready' ? 'needed your edits' : 'written'}, {fmtDay(d.startedAt)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        {known && (update || known.plannedUrl) && (
          <p className="text-[13px] leading-snug text-ink-2 [overflow-wrap:anywhere]" data-testid="publish-planned">
            {update ? (
              <>
                <span className="font-medium text-ink">{updateHeadline(update)}.</span> {updateStepOf(known)}
              </>
            ) : (
              `Planned at ${indexPath(known.plannedUrl ?? '')}.`
            )}
          </p>
        )}
        <TextField label="Page address" reg={form.register('publishedUrl')} error={errMsg(e.publishedUrl)} inputMode="url" placeholder={site ? `https://${site.domain}/...` : 'https://...'} hint={site ? `The live URL on ${site.domain}.` : 'The live URL.'} />
        {addressWarning && (
          <Callout tone={addressWarning.refuse ? 'critical' : 'warning'} title={addressWarning.title}>
            <p data-testid="publish-address-warning">{addressWarning.text}</p>
            {addressWarning.steps?.length ? (
              <ol className="mt-1.5 list-decimal space-y-0.5 pl-5 [overflow-wrap:anywhere]" data-testid="publish-address-steps">
                {addressWarning.steps.map((st) => (
                  <li key={st}>{st}</li>
                ))}
              </ol>
            ) : null}
            {(addressWarning.kind === 'copy' || addressWarning.kind === 'improves') && update && (
              <div className="mt-2 flex flex-wrap items-center gap-2" data-testid="publish-address-choices">
                {/* CR26 fix round (review M1): a long address wraps inside the button instead of pushing the page sideways on a phone */}
                <Button type="button" size="sm" variant="primary" className="h-auto min-h-8 max-w-full py-1.5 text-left whitespace-normal [overflow-wrap:anywhere]" onClick={() => putOn(update.url)}>
                  {`Put it on ${update.path}`}
                </Button>
                {addressWarning.choices && (
                  <Dialog
                    open={separateAsk}
                    onOpenChange={setSeparateAsk}
                    title={addressWarning.choices.separate.confirm.title}
                    description={addressWarning.choices.separate.confirm.body}
                    trigger={
                      <Button type="button" size="sm" variant="secondary" disabled={pending}>
                        {addressWarning.choices.separate.label}
                      </Button>
                    }
                    footer={
                      <>
                        <Button type="button" variant="secondary" onClick={() => setSeparateAsk(false)}>
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          variant="primary"
                          loading={pending}
                          onClick={() => {
                            setSeparateAsk(false);
                            onSubmit(undefined, [addressWarning.choices!.separate.ackId]);
                          }}
                        >
                          {addressWarning.choices.separate.confirm.yes}
                        </Button>
                      </>
                    }
                  />
                )}
                <GuideButton id="publish-page" vars={{ domain: site?.domain, updateUrl: update.url }} label="How to put it on the page" />
              </div>
            )}
          </Callout>
        )}
        <TextField label="Target keyword" reg={form.register('keyword')} error={errMsg(e.keyword)} placeholder="e.g. dubai accounting software pricing" hint="The keyword the page was written for (the one in its report)." />
        <CheckList items={['Live (HTTP 200) and indexable', 'Title and meta description', 'One H1, canonical', 'Structured data, author and date', 'Images and alt text', 'Internal links to and from it']} />
        <EmailCopyField reg={form.register('emailCopy')} />
      </FormCard>
    </ToolShell>
  );
}

// ---------------- Search Console check-in ----------------
const CS = RUN_SCHEMAS.checkin;
type CIn = z.input<typeof CS>;
type COut = z.output<typeof CS>;
const MAX_CSV = 400_000;

/** What the engine will read from the export (same header rules as Parse Checkin). */
function detectCsv(text: string): { kind: string; rows: number } {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  const header = (lines[0] ?? '').toLowerCase();
  const rows = Math.max(0, lines.length - 1);
  if (/(^|,)"?reason/.test(header)) return { kind: 'Reasons table (why pages are not indexed)', rows };
  if (/(^|,)"?url/.test(header)) return { kind: 'URL list for one reason', rows };
  if (/(^|,)"?date/.test(header)) return { kind: 'Chart (indexed vs not indexed per day)', rows };
  return { kind: 'Not recognised: export the Pages report as CSV', rows };
}

export function CheckinForm({ initialSiteId, prefill }: ToolFormProps) {
  const { sites } = useOrgCtx();
  const form = useForm<CIn, unknown, COut>({
    resolver: zodResolver(CS),
    mode: 'onTouched',
    defaultValues: withPrefill<DefaultValues<CIn>>({ mode: 'checkin', siteId: initialSiteId ?? '', manualAction: false, securityIssue: false, notes: '', pagesCsv: '', emailCopy: false }, prefill),
  });
  const { onSubmit, onAccept, pending, error } = useRunSubmit(form);
  const v = form.watch();
  const site = sites.find((s) => s.id === v.siteId) ?? null;
  const e = form.formState.errors;
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  useSyncSiteParam(v.siteId);

  const onFile = async (f: File | undefined) => {
    setFileError(null);
    if (!f) return;
    if (!/\.csv$/i.test(f.name) && f.type !== 'text/csv') return setFileError('Upload the CSV file (unzip the export first).');
    if (f.size > MAX_CSV) return setFileError(`The file is ${fmtBytes(f.size)}; the limit is 400 KB. Upload Table.csv rather than a long URL list.`);
    const text = await f.text();
    form.setValue('pagesCsv', text, { shouldDirty: true, shouldValidate: true });
    setFile({ name: f.name, size: f.size });
  };
  const clearFile = () => {
    form.setValue('pagesCsv', '', { shouldDirty: true });
    setFile(null);
    if (fileRef.current) fileRef.current.value = '';
  };
  const detected = v.pagesCsv ? detectCsv(v.pagesCsv) : null;

  const yesNo = (name: 'manualAction' | 'securityIssue', label: string, help: string) => (
    <div>
      <p className="mb-1 text-[13px] font-medium text-ink">{label}</p>
      <p className="mb-2 text-[13px] text-ink-3">{help}</p>
      <div role="radiogroup" aria-label={label} className="grid gap-2 sm:grid-cols-2">
        <ChoiceCard selected={!v[name]} onSelect={() => form.setValue(name, false, { shouldDirty: true })} title="No, nothing listed" />
        <ChoiceCard selected={!!v[name]} onSelect={() => form.setValue(name, true, { shouldDirty: true })} title="Yes, there is one" description="Raised as a critical alert" />
      </div>
    </div>
  );

  return (
    <ToolShell onAccept={onAccept} values={v} mode="checkin" site={site} cost={0} eta={estimateEta('checkin', v)} emailCopy={!!v.emailCopy} onSubmit={onSubmit} pending={pending} error={error} submitLabel="Record the check-in" blocked={noVerified(sites)}>
      <FormCard
        title="This month in Search Console"
        description="Two things the Search Console API cannot see. Takes two minutes once a month; the weekly report reminds you."
        aside={<GuideButton id="search-console-checkin" vars={{ domain: site?.domain }} label="Where do I look?" />}
      >
        <SiteField value={v.siteId} onChange={(id) => form.setValue('siteId', id ?? '', { shouldDirty: true, shouldValidate: true })} error={errMsg(e.siteId)} />
        {yesNo('manualAction', 'Manual actions', 'Search Console > Security & Manual Actions > Manual actions.')}
        {yesNo('securityIssue', 'Security issues', 'Search Console > Security & Manual Actions > Security issues.')}
        {(v.manualAction || v.securityIssue) && (
          <Callout tone="warning">Describe what Search Console shows in the notes below. Fixing a manual action and requesting a review comes before any other SEO work.</Callout>
        )}
      </FormCard>

      <FormCard title="Pages report" description="Optional, and the most useful part: why Google does not index some pages.">
        <ol className="space-y-2 text-[13px] leading-snug text-ink-2">
          {['Search Console > Indexing > Pages > Export (top right) > Download CSV.', 'Unzip the download and upload Table.csv. Chart.csv, or the URL list of one reason, also work.'].map((x, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-accent-soft font-display text-[11px] font-semibold text-accent-text" aria-hidden>
                {i + 1}
              </span>
              <span className="pt-px">{x}</span>
            </li>
          ))}
        </ol>
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="peer sr-only" id="pages-csv" onChange={(ev) => void onFile(ev.target.files?.[0])} />
        {file || v.pagesCsv ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line p-3">
            <div className="flex min-w-0 items-center gap-3">
              <IconTile size="md" tone="good">
                <FileSpreadsheet />
              </IconTile>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{file?.name ?? 'Pages export'}</p>
                <p className="text-xs text-ink-3">
                  {file ? `${fmtBytes(file.size)} · ` : ''}
                  {detected ? `${detected.kind} · ${detected.rows} rows` : ''}
                </p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={clearFile} icon={<X className="size-4" />}>
              Remove
            </Button>
          </div>
        ) : (
          <label
            htmlFor="pages-csv"
            className="group/drop flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong px-4 py-7 text-center transition-colors duration-150 ease-brand hover:border-accent hover:bg-accent-soft/40 peer-focus-visible:border-accent peer-focus-visible:shadow-[var(--ring)]"
          >
            <IconTile size="md" className="mb-1 transition-colors duration-200 ease-brand group-hover/drop:bg-accent group-hover/drop:text-accent-ink">
              <Upload />
            </IconTile>
            <span className="text-sm font-medium text-ink">Choose the CSV file</span>
            <span className="text-xs text-ink-3">Up to 400 KB · read in your browser</span>
          </label>
        )}
        {(fileError || errMsg(e.pagesCsv)) && <p className="text-[13px] text-critical-text">{fileError ?? errMsg(e.pagesCsv)}</p>}
        <TextAreaField label="Notes" optional reg={form.register('notes')} error={errMsg(e.notes)} rows={3} max={1000} value={v.notes} placeholder="Anything else worth recording this month" />
        <EmailCopyField reg={form.register('emailCopy')} />
      </FormCard>
    </ToolShell>
  );
}
