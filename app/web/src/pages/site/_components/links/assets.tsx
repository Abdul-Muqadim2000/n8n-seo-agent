// R3-P6 (backlinks round 3, items 6 and 8): the month's link assets on Link building. The data report: about five charts from the website's
// own records (each with its sample size and method), the page draft, the press summary and pitch lines that each quote one number; the
// person approves it, sends it to their CMS as a draft (never live) and adds the address it went live at, then pitches can quote it.
// The free tool plan: one search people use to work out a cost, a page outline and a one-file calculator draft whose every rate is a
// [bracketed] value the owner fills, and the sites likely to link to a good tool. Nothing here is published or sent by itself.
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Calculator, FileBarChart2, Send } from 'lucide-react';
import { linkAssetCan, linkAssetMarkdownToHtml, type LinkAssetDataset, type LinkAssetView } from '@seo/shared';
import { toastError } from '@/lib/api';
import { useCmsConnections, useLinkAssetAction, useLinkAssetCmsDraft, useLinkAssetPublished, useLinkAssets, usePitchOnDemand } from '@/lib/queries';
import { fmtDate } from '@/lib/utils';
import { BarsChart, ChartCard, ShareBars, TimeSeriesChart } from '@/components/charts';
import { Collapsible } from '@/components/insight';
import { StatusBadge, type Tone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/feedback';
import { Checkbox, Input, Select } from '@/components/ui/field';
import { CopyButton, ExternalLink } from '@/components/ui/misc';
import { Panel, useSitePage } from '../kit';

const TONE: Record<LinkAssetView['status'], Tone> = { draft: 'accent', needs_edit: 'warning', approved: 'good', published: 'good', dismissed: 'neutral', skipped: 'neutral', failed: 'warning' };
const pct = (v: number) => `${Math.round(v * 10) / 10}%`;
const num = (v: number) => new Intl.NumberFormat('en').format(Math.round(v));

function DatasetChart({ d }: { d: LinkAssetDataset }) {
  const table = { columns: [{ key: 'label', label: d.chart === 'line' ? 'Reading' : 'Group' }, { key: 'value', label: d.unit === '%' ? 'Share' : 'Impressions', align: 'right' as const, format: (v: unknown) => (d.unit === '%' ? pct(Number(v)) : num(Number(v))) },
    { key: 'n', label: 'Sample', align: 'right' as const, format: (v: unknown, r: Record<string, unknown>) => (r.k != null && v != null ? `${r.k} of ${v}` : v != null ? String(v) : '') }], rows: d.rows as unknown as Record<string, unknown>[] };
  return (
    <ChartCard title={d.title} description={d.nLabel} table={table} footer={<p className="px-5 pb-4 text-xs leading-snug text-ink-3">{d.method}</p>}>
      <div className="px-5 pb-3 pt-2">
        {d.chart === 'share' ? (
          <ShareBars items={d.rows.map((r) => ({ label: r.label, value: r.value, ...(r.n != null && r.k != null ? { sub: `${r.k} of ${r.n}` } : {}) }))} valueFormat={pct} highlight="You" />
        ) : d.chart === 'line' ? (
          <TimeSeriesChart data={d.rows as unknown as Record<string, unknown>[]} xKey="label" series={[{ key: 'value', label: 'Impressions', format: num }]} height={200} area />
        ) : (
          <BarsChart data={d.rows as unknown as Record<string, unknown>[]} categoryKey="label" series={[{ key: 'value', label: d.unit === '%' ? 'Share' : 'Count', format: d.unit === '%' ? pct : num }]} horizontal height={Math.max(140, d.rows.length * 34)} valueFormat={d.unit === '%' ? pct : num} />
        )}
      </div>
    </ChartCard>
  );
}

/** Approve (a held draft asks the person to say they read the reasons), dismiss, bring back; the address it went live at. */
function Decide({ v }: { v: LinkAssetView }) {
  const { org, site, can } = useSitePage();
  const act = useLinkAssetAction(org.id, site.id);
  const pub = useLinkAssetPublished(org.id, site.id);
  const [read, setRead] = useState(false);
  const [url, setUrl] = useState(v.publishedUrl);
  const c = linkAssetCan(v);
  if (!can('member')) return null;
  const run = (action: 'approve' | 'dismiss' | 'reopen') =>
    act.mutate({ key: v.key, action, ...(action === 'approve' && c.approveNeedsConfirm ? { confirmReviewed: read } : {}) }, { onSuccess: () => toast.success(action === 'approve' ? 'Approved' : action === 'dismiss' ? 'Dismissed' : 'Back for review'), onError: (e) => toastError(e) });
  return (
    <div className="mt-4 space-y-3 border-t border-line pt-4">
      {c.approveNeedsConfirm && <Checkbox label="I read the reasons above and checked the text" checked={read} onChange={(e) => setRead(e.currentTarget.checked)} />}
      <div className="flex flex-wrap gap-2">
        {c.approve && <Button size="sm" onClick={() => run('approve')} loading={act.isPending} disabled={c.approveNeedsConfirm && !read}>Approve</Button>}
        {c.dismiss && <Button size="sm" variant="ghost" onClick={() => run('dismiss')} disabled={act.isPending}>Dismiss</Button>}
        {c.reopen && <Button size="sm" variant="secondary" onClick={() => run('reopen')} loading={act.isPending}>Bring it back</Button>}
      </div>
      {c.setPublishedUrl && (
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); pub.mutate({ key: v.key, url }, { onSuccess: () => toast.success('Address saved. Pitches can now point to it.'), onError: (er) => toastError(er) }); }}>
          <Input className="w-full max-w-md" placeholder={`https://${site.domain}/your-page`} value={url} onChange={(e) => setUrl(e.currentTarget.value)} aria-label="Address where it is live" />
          <Button size="sm" variant="secondary" type="submit" loading={pub.isPending} disabled={!url.trim()}>{v.publishedUrl ? 'Update address' : 'It is live at this address'}</Button>
        </form>
      )}
    </div>
  );
}

function CmsDraft({ v }: { v: LinkAssetView }) {
  const { org, site, can } = useSitePage();
  const conns = useCmsConnections(org.id, site.id);
  const send = useLinkAssetCmsDraft(org.id, site.id);
  const list = conns.data?.items ?? [];
  const [id, setId] = useState('');
  if (!linkAssetCan(v).sendCmsDraft || !can('member')) return null;
  const chosen = id || list[0]?.id || '';
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {list.length ? (
        <>
          {list.length > 1 && (
            <Select value={chosen} onChange={(e) => setId(e.currentTarget.value)} aria-label="CMS connection" className="w-56">
              {list.map((c) => <option key={c.id} value={c.id}>{c.label || c.kind}</option>)}
            </Select>
          )}
          <Button size="sm" variant="secondary" icon={<Send className="size-4" />} loading={send.isPending}
            onClick={() => send.mutate({ key: v.key, connectionId: chosen }, { onSuccess: (r) => (r.ok ? toast.success(r.message) : toast.error(r.message)), onError: (e) => toastError(e) })}>
            Send to {list.find((c) => c.id === chosen)?.label || 'your CMS'} as a draft
          </Button>
        </>
      ) : (
        <p className="text-sm text-ink-3">Connect your CMS in Website settings, Publishing, to send this report there as a draft. Or copy the text below.</p>
      )}
      {v.cms && <p className="text-xs text-ink-3">Sent as a draft to {v.cms.connectionLabel} on {fmtDate(v.cms.sentAt)}{v.cms.remoteUrl ? <> · <ExternalLink href={v.cms.remoteUrl}>open the draft</ExternalLink></> : null}</p>}
    </div>
  );
}

/** Contract 9: a pitch for one known site, quoting the published asset; it then waits on the board for approval, like every pitch. */
function PitchButton({ domain, pageUrl, type, target }: { domain: string; pageUrl: string; type: 'data_report' | 'tool'; target: string }) {
  const { org, site, can } = useSitePage();
  const pitch = usePitchOnDemand(org.id, site.id);
  const [done, setDone] = useState(false);
  if (!can('member')) return null;
  return (
    <Button size="sm" variant="ghost" disabled={done} loading={pitch.isPending}
      onClick={() => pitch.mutate({ prospectDomain: domain, type, ...(pageUrl ? { pageUrl } : {}), targetUrl: target }, { onSuccess: () => { setDone(true); toast.success('Pitch drafted. It waits in Ready to send for your approval.'); }, onError: (e) => toastError(e) })}>
      {done ? 'Pitch drafted' : 'Make a pitch'}
    </Button>
  );
}

function Header({ v }: { v: LinkAssetView }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge tone={TONE[v.status]}>{v.statusLabel}</StatusBadge>
      <span className="text-sm text-ink-3">{v.monthLabel}</span>
      {v.approvedBy && v.approvedAt && <span className="text-xs text-ink-3">Approved by {v.approvedBy} on {fmtDate(v.approvedAt)}</span>}
      {v.publishedUrl && <ExternalLink href={v.publishedUrl} className="text-xs">{v.publishedUrl.replace(/^https?:\/\//, '')}</ExternalLink>}
    </div>
  );
}

export function DataReport({ v }: { v: LinkAssetView }) {
  const html = useMemo(() => linkAssetMarkdownToHtml(v.pageMd), [v.pageMd]);
  const pageOf = useMemo(() => new Map(v.prospects.map((p) => [p.domain, p.pageUrl])), [v.prospects]);
  const quiet = v.status === 'skipped' || v.status === 'failed';
  return (
    <Panel icon={<FileBarChart2 />} title={v.title || 'Your data report'} description="A short report from your own data: what AI assistants say when buyers ask about your kind of service, and how people search for it. Sites that cover your field link to numbers like these.">
      <div id="data-report" className="space-y-4 px-5 pb-5">
        <Header v={v} />
        {quiet && <Callout tone="info">{v.reason}</Callout>}
        {v.status === 'needs_edit' && v.reason && <Callout tone="warning" title="Check this before you approve">{v.reason}</Callout>}
        {!quiet && (
          <>
            <div className="grid gap-4 lg:grid-cols-2">{v.datasets.map((d) => <DatasetChart key={d.id} d={d} />)}</div>
            <p className="text-xs leading-snug text-ink-3">{v.method}</p>
            <Collapsible label="Read the page draft" openLabel="Hide the page draft" contentClassName="pt-2">
              <div className="prose-app max-w-none text-sm text-ink-2" dangerouslySetInnerHTML={{ __html: html }} />
              <CopyButton text={v.pageMd} label="Copy the page text" className="mt-2" />
            </Collapsible>
            {v.pressSummary && (
              <div className="rounded-lg border border-line bg-surface-2 p-3">
                <p className="text-xs font-medium text-ink-3">Press summary</p>
                <p className="mt-1 text-sm text-ink">{v.pressSummary}</p>
                <CopyButton text={v.pressSummary} label="Copy" className="mt-2" />
              </div>
            )}
            {v.pitches.length > 0 && (
              <div>
                <p className="text-sm font-medium text-ink">Pitch lines, one number each</p>
                {!v.publishedUrl && <p className="mt-1 text-xs text-ink-3">Publish the report on your website and add its address first. Pitches then point to it.</p>}
                <ul className="mt-2 space-y-3">
                  {v.pitches.map((p) => (
                    <li key={p.figure} className="rounded-lg border border-line p-3">
                      <p className="text-sm text-ink">{p.hook}</p>
                      <p className="mt-1 text-xs text-ink-3">{p.value}: {p.says}</p>
                      {p.for.length > 0 && (
                        <ul className="mt-2 flex flex-wrap gap-2">
                          {p.for.map((d) => (
                            <li key={d} className="flex items-center gap-1 rounded-md bg-surface-2 px-2 py-1 text-xs text-ink-2">
                              {d}
                              {linkAssetCan(v).pitch && <PitchButton domain={d} pageUrl={pageOf.get(d) ?? ''} type="data_report" target={v.publishedUrl} />}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <CmsDraft v={v} />
          </>
        )}
        {!quiet && <Decide v={v} />}
      </div>
    </Panel>
  );
}

export function ToolPlan({ v }: { v: LinkAssetView }) {
  const t = v.tool;
  const quiet = v.status === 'skipped' || v.status === 'failed' || !t;
  return (
    <Panel icon={<Calculator />} title={t?.toolName || 'Free tool plan'} description="One free tool people use to work out a cost. A good one earns links from sites that list useful tools. We plan one at a time.">
      <div id="free-tool" className="space-y-4 px-5 pb-5">
        <Header v={v} />
        {quiet && <Callout tone="info">{v.reason || 'No tool plan this month.'}</Callout>}
        {v.status === 'needs_edit' && v.reason && <Callout tone="warning" title="Check this before you approve">{v.reason}</Callout>}
        {!quiet && t && (
          <>
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-xs text-ink-3">Search</dt><dd className="text-ink">{t.keyword}</dd></div>
              <div><dt className="text-xs text-ink-3">Monthly searches</dt><dd className="font-mono text-ink">{num(t.volume)}</dd></div>
              <div><dt className="text-xs text-ink-3">For</dt><dd className="text-ink">{t.service || 'what you sell'}</dd></div>
            </dl>
            {t.intro && <p className="text-sm text-ink-2">{t.intro}</p>}
            {t.outline.length > 0 && (
              <div><p className="text-sm font-medium text-ink">Page outline</p><ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm text-ink-2">{t.outline.map((o) => <li key={o}>{o}</li>)}</ol></div>
            )}
            {t.assumptions.length > 0 && (
              <div>
                <p className="text-sm font-medium text-ink">Values you fill in</p>
                <p className="text-xs text-ink-3">The tool uses no rate of its own. Replace each bracket with your own figure before it goes live.</p>
                <ul className="mt-1 space-y-0.5 text-sm text-ink-2">{t.assumptions.map((a) => <li key={a.bracket}>{a.name}: <span className="font-mono">{a.bracket}</span></li>)}</ul>
              </div>
            )}
            {t.codeHtml && (
              <Collapsible label="See the code draft (one HTML file)" openLabel="Hide the code" contentClassName="pt-2">
                <pre className="max-h-80 overflow-auto rounded-lg bg-surface-2 p-3 text-xs text-ink-2"><code>{t.codeHtml}</code></pre>
                <CopyButton text={t.codeHtml} label="Copy the code" className="mt-2" />
              </Collapsible>
            )}
            <div>
              <p className="text-sm font-medium text-ink">Sites likely to link to it</p>
              {t.linksNote && <p className="text-xs text-ink-3">{t.linksNote}</p>}
              {!v.publishedUrl && t.linkers.length > 0 && <p className="text-xs text-ink-3">Build the tool, add its address here, then pitch these sites.</p>}
              <ul className="mt-2 divide-y divide-line text-sm">
                {t.linkers.slice(0, 15).map((l) => (
                  <li key={l.domain} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                    <span className="min-w-0"><span className="text-ink">{l.domain}</span> <span className="text-xs text-ink-3">{l.via}</span></span>
                    {linkAssetCan(v).pitch && <PitchButton domain={l.domain} pageUrl={l.url} type="tool" target={v.publishedUrl} />}
                  </li>
                ))}
              </ul>
              {t.cost.requests > 0 && <p className="mt-1 text-xs text-ink-3">Reading who links to the pages that rank for this search: {t.cost.requests} reads.</p>}
            </div>
          </>
        )}
        {!quiet && <Decide v={v} />}
      </div>
    </Panel>
  );
}

/** Both cards, under the board; nothing shows until the first monthly run has written a row. */
export function LinkAssets() {
  const { org, site } = useSitePage();
  const q = useLinkAssets(org.id, site.id);
  if (!q.data || (!q.data.report && !q.data.tool)) return null;
  return (
    <>
      {q.data.report && <DataReport v={q.data.report} />}
      {q.data.tool && <ToolPlan v={q.data.tool} />}
    </>
  );
}
