// BL-D: the link-building funnel (found to live, per opportunity type, from the one shared rule linkFunnel) with the one reason it stops,
// and the "Do it yourself" list: profiles to claim and forms to fill on other sites, no e-mail involved; each one is marked Done or Not for us.
import { toast } from 'sonner';
import { Filter, ListChecks } from 'lucide-react';
import { FUNNEL_LABEL, FUNNEL_STAGES, type FunnelCounts, type LinkBuildingData, type LinkTodoItem } from '@seo/shared';
import { toastError } from '@/lib/api';
import { useMarkTodo } from '@/lib/queries';
import { InsightItem } from '@/components/insight';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/feedback';
import { ExternalLink } from '@/components/ui/misc';
import { DataTable, type Column } from '@/components/ui/table';
import { Panel, useSitePage } from '../kit';
import { typeLabel } from './common';

type Row = { key: string; label: string; counts: FunnelCounts; bold?: boolean };

export function Funnel({ d }: { d: LinkBuildingData }) {
  const f = d.funnel;
  if (!f || !f.total.found) return null;
  const rows: Row[] = [{ key: 'all', label: 'All opportunities', counts: f.total, bold: true }, ...f.byType.map((t) => ({ key: t.type, label: typeLabel(t.type), counts: t.counts }))];
  const cols: Column<Row>[] = [
    { key: 'type', header: 'Opportunity', cell: (r) => <span className={r.bold ? 'font-medium text-ink' : 'text-ink'}>{r.label}</span> },
    ...FUNNEL_STAGES.map((st): Column<Row> => ({ key: st, header: FUNNEL_LABEL[st], align: 'right', sortValue: (r) => r.counts[st], cell: (r) => (st === 'live' && f.liveChecked === false ? (r.counts.live > 0 ? <span className="tabular">{r.counts.live} <span className="text-xs text-ink-3">(ledger not read)</span></span> : <span className="text-ink-3">not checked</span>) : <span className={`tabular ${r.bold ? 'font-medium' : ''}`}>{r.counts[st]}</span>) })),
  ];
  return (
    <section id="funnel" className="scroll-mt-20">
      <Panel title="From found to a live link" icon={<Filter />} description="Each column counts the sites that got that far, so the numbers only shrink to the right." info="A link is live when our own check found it on their page, it passes value and the page can be indexed." flush>
        <div className="border-t border-line px-5 py-3">
          {f.block && <Callout tone="info" title={`Stops at: ${FUNNEL_LABEL[f.block.stage]}`}>{f.block.text}</Callout>}
        </div>
        <DataTable rows={rows} rowKey={(r) => r.key} columns={cols} dense />
      </Panel>
    </section>
  );
}

export function DoItYourself({ d }: { d: LinkBuildingData }) {
  const items = d.todo ?? [];
  if (!items.length) return null;
  return (
    <section id="todo" className="scroll-mt-20">
      <Panel title="Do it yourself" icon={<ListChecks />} description={`${items.length} ${items.length === 1 ? 'site takes' : 'sites take'} a profile or a form, not an e-mail`} info="Nothing is submitted for you. Do the steps on their site, then press Done. Your link counts once our backlink check finds it." flush>
        <ul className="divide-y divide-line border-t border-line">
          {items.map((x) => <TodoRow key={`${x.prospectDomain}|${x.type}`} x={x} />)}
        </ul>
      </Panel>
    </section>
  );
}

/** FX-A (review R-5): one step, with Done and Not for us (members and up); the step leaves the list once marked */
function TodoRow({ x }: { x: LinkTodoItem }) {
  const { org, site, can } = useSitePage();
  const mark = useMarkTodo(org.id, site.id);
  const member = can('member');
  const go = (action: 'done' | 'not_for_us') =>
    mark.mutate({ prospectDomain: x.prospectDomain, type: x.type, action }, { onSuccess: () => toast.success(`${x.prospectDomain}: ${action === 'done' ? 'marked done' : 'marked not for us'}`), onError: (e) => toastError(e) });
  const busy = (a: string) => mark.isPending && mark.variables?.action === a;
  return (
    <InsightItem
      tone="blue"
      icon={<ListChecks />}
      actionPosition="side"
      title={<ExternalLink href={x.url}>{x.title}</ExternalLink>}
      description={
        <span className="block space-y-1">
          {x.why && <span className="block [overflow-wrap:anywhere]">{x.why}</span>}
          <ol className="list-decimal space-y-0.5 pl-5">
            {x.steps.map((st, i) => <li key={i}>{st}</li>)}
          </ol>
        </span>
      }
      action={
        member ? (
          <>
            <Button size="sm" variant="secondary" loading={busy('done')} disabled={mark.isPending} onClick={() => go('done')}>
              Done
            </Button>
            <Button size="sm" variant="ghost" loading={busy('not_for_us')} disabled={mark.isPending} onClick={() => go('not_for_us')}>
              Not for us
            </Button>
          </>
        ) : undefined
      }
    />
  );
}
