// B3 (launch gaps 2026-12-16, backlinks spec feature 5): competitors' links on the Backlinks page, and the week's new competitor links on the
// Backlinks and Alerts pages. The rows come from DataForSEO's link index (never Ahrefs; no DR is shown for a competitor's link), grouped by
// how the competitor most likely got the link, with filters, a CSV file of every column and "Make a pitch" (the Link Builder reads that
// one site and writes a pitch for review; nothing is sent from here). Rules live in @seo/shared competitor-links.ts.
import { useMemo, useState } from 'react';
import { BellRing, Download, Swords } from 'lucide-react';
import {
  COMP_LINK_METHODS,
  COMP_LINK_METHOD_LABEL,
  COMP_LINKS_SOURCE_NOTE,
  competitorLinksCsv,
  filterCompetitorLinks,
  groupCompetitorLinks,
  type CompetitorLink,
  type CompetitorLinksView,
  type CompLinkAlert,
  type CompLinkMethod,
} from '@seo/shared';
import { downloadText, fmtDate } from '@/lib/utils';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/feedback';
import { Select } from '@/components/ui/field';
import { ExternalLink } from '@/components/ui/misc';
import { DataTable, type Column } from '@/components/ui/table';
import { InsightItem } from '@/components/insight';
import { Chips, FilterChips, Panel, RelBadge, SectionHeading, useSitePage } from '../kit';
import { plural, urlPath } from '../format';
import { PitchPart } from './pitch';

type Scope = 'all' | 'shared' | 'notUs';

/** the week's new competitor links (one line each: "carmatec.com got a new link from X (directory or list)") */
export function CompetitorNewLinks({ alerts, checkedAt, newCount, more }: { alerts: CompLinkAlert[]; checkedAt: string; newCount: number; more?: boolean }) {
  const { page } = useSitePage();
  if (!alerts.length) return null;
  const left = Math.max(0, newCount - alerts.length);
  return (
    <Panel
      title="Your competitors got new links"
      icon={<BellRing />}
      iconTone="warning"
      description={`Found by the check of ${fmtDate(checkedAt)} in DataForSEO's link index: sites new to a competitor that do not link to you yet.`}
      actions={more ? <ButtonLink size="sm" variant="ghost" to={page('backlinks') + '#competitor-links'}>See competitors' links</ButtonLink> : undefined}
      flush
    >
      <ul className="divide-y divide-line border-t border-line">
        {alerts.map((a) => (
          <InsightItem
            key={`${a.competitor}-${a.refDomain}`}
            tone="warning"
            meta={<Badge>{a.methodLabel}</Badge>}
            title={a.text}
            description={
              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                {a.sourceUrl && <ExternalLink href={a.sourceUrl} className="max-w-full truncate">{urlPath(a.sourceUrl) || a.sourceUrl}</ExternalLink>}
                <span className="text-ink-3">DataForSEO rank {a.rank || '-'}</span>
              </span>
            }
          />
        ))}
      </ul>
      {left > 0 && <p className="border-t border-line px-4 py-2 text-xs text-ink-3">{plural(left, 'more new site')} in the list below.</p>}
    </Panel>
  );
}

const csvName = (domain: string) => `competitor-links-${domain.replace(/[^a-z0-9.-]+/gi, '-')}-${new Date().toISOString().slice(0, 10)}.csv`;

export function CompetitorLinksSection({ v }: { v: CompetitorLinksView }) {
  const { site, can, page } = useSitePage();
  const [competitor, setCompetitor] = useState('');
  const [method, setMethod] = useState<CompLinkMethod | ''>('');
  const [scope, setScope] = useState<Scope>('notUs');
  const shown = useMemo(() => filterCompetitorLinks(v.links, { competitor, method, shared: scope === 'shared', notUs: scope !== 'all' }), [v.links, competitor, method, scope]);
  const groups = useMemo(() => groupCompetitorLinks(shown), [shown]);
  const sites = new Set(v.links.map((x) => x.refDomain)).size;
  const notUs = new Set(v.links.filter((x) => !x.linksToUs).map((x) => x.refDomain)).size;
  const shared = new Set(v.links.filter((x) => x.sharedN >= 2 && !x.linksToUs).map((x) => x.refDomain)).size;
  const failed = (v.latest?.read ?? []).filter((r) => !r.ok);

  return (
    <section id="competitor-links">
      <SectionHeading
        icon={<Swords />}
        title="Competitors' links"
        description={v.links.length ? `${plural(sites, 'site')} link to ${plural(v.competitors.length, 'competitor')} you track: ${notUs} of them not to you, ${shared} to two or more of them and not to you.` : 'The sites that link to your competitors, grouped by how they got the link.'}
        info={COMP_LINKS_SOURCE_NOTE}
        actions={
          v.links.length ? (
            <Button size="sm" variant="secondary" icon={<Download className="size-3.5" />} onClick={() => downloadText(csvName(site.domain), competitorLinksCsv(shown), 'text/csv')}>
              Download CSV
            </Button>
          ) : undefined
        }
      />
      {v.latest && v.latest.alerts.length > 0 && (
        <div className="mb-4">
          <CompetitorNewLinks alerts={v.latest.alerts} checkedAt={v.latest.checkedAt} newCount={v.latest.newCount} />
        </div>
      )}
      <Card className="px-4 pb-4">
        {!v.links.length ? (
          <EmptyState
            className="py-8"
            icon={<Swords className="size-5" />}
            title="No competitor links read yet"
            description={v.competitors.length ? "The monthly full backlink check reads your competitors' strongest linking sites from DataForSEO's link index; the weekly check adds the new ones." : 'Add the competitors you want to follow (up to 5 are read). The monthly full backlink check then reads their strongest linking sites.'}
            action={
              !v.competitors.length && can('admin') ? (
                <ButtonLink to={page('settings/tracking')} variant="secondary">
                  Choose competitors
                </ButtonLink>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="flex flex-col gap-3 border-b border-line px-1 pt-4 pb-3 lg:flex-row lg:items-center lg:justify-between">
              <FilterChips<Scope>
                label="Which sites"
                value={scope}
                onChange={setScope}
                options={[
                  { value: 'notUs', label: 'Not linking to you', count: notUs },
                  { value: 'shared', label: 'Two or more competitors, not you', count: shared },
                  { value: 'all', label: 'All', count: sites },
                ]}
              />
              <div className="flex flex-wrap gap-2">
                <Select aria-label="Competitor" value={competitor} onChange={(e) => setCompetitor(e.target.value)} className="w-auto min-w-[11rem]">
                  <option value="">Every competitor</option>
                  {v.competitors.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
                <Select aria-label="How they got it" value={method} onChange={(e) => setMethod(e.target.value as CompLinkMethod | '')} className="w-auto min-w-[11rem]">
                  <option value="">Every kind of link</option>
                  {COMP_LINK_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {COMP_LINK_METHOD_LABEL[m]}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            {groups.length ? (
              <div className="divide-y divide-line">
                {groups.map((g) => (
                  <div key={g.method} className="pt-4 pb-2">
                    <div className="mb-1 flex flex-wrap items-baseline gap-2 px-1">
                      <h3 className="font-display text-sm font-semibold text-ink">{g.label}</h3>
                      <span className="text-xs text-ink-3">{plural(g.links.length, 'link')}</span>
                    </div>
                    <p className="mb-2 px-1 text-xs text-ink-3">{g.hint}</p>
                    <CompLinkTable rows={g.links} />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState className="py-8" title="Nothing matches these filters" description="Try every competitor, every kind of link or all sites." />
            )}
          </>
        )}
        {failed.length > 0 && (
          <p className="mt-3 text-xs text-ink-3">
            Not read this time: {failed.map((r) => r.competitor).join(', ')}. The next check tries again; their earlier rows stay listed until they are 40 days old.
          </p>
        )}
        {v.links.length > 0 && <p className="mt-3 text-xs text-ink-3">{COMP_LINKS_SOURCE_NOTE}</p>}
      </Card>
    </section>
  );
}

function CompLinkTable({ rows }: { rows: CompetitorLink[] }) {
  const columns: Column<CompetitorLink>[] = [
    {
      key: 'site',
      header: 'Linking site',
      sortValue: (x) => x.refDomain,
      cell: (x) => (
        <div className="min-w-[12rem] max-w-[24rem]">
          <div className="flex flex-wrap items-center gap-1.5">
            <ExternalLink href={x.sourceUrl || `https://${x.refDomain}`} className="font-medium">{x.refDomain}</ExternalLink>
            {x.isNew && <StatusBadge tone="accent">New this week</StatusBadge>}
            {x.linksToUs && <StatusBadge tone="good">Links to you</StatusBadge>}
          </div>
          {x.sourceUrl && <p className="truncate text-xs text-ink-3" title={x.sourceTitle || x.sourceUrl}>Their page: {x.sourceTitle || urlPath(x.sourceUrl)}</p>}
          {x.methodWhy && <p className="text-xs text-ink-3">Why this group: {x.methodWhy}</p>}
          {!x.linksToUs && <PitchPart pitch={x.pitch} domain={x.refDomain} type={x.pitchType} pageUrl={x.sourceUrl || undefined} compact />}
        </div>
      ),
    },
    {
      key: 'to',
      header: 'Links to',
      sortValue: (x) => x.sharedN,
      cell: (x) => (
        <div className="min-w-[9rem] max-w-[16rem]">
          <Chips items={x.competitors} max={3} />
          {x.targetUrl && <p className="mt-0.5 truncate text-xs text-ink-3" title={x.targetUrl}>{x.competitor}{urlPath(x.targetUrl) || '/'}</p>}
          {x.anchor && <p className="truncate text-xs text-ink-3" title={x.anchor}>Link text: {x.anchor}</p>}
        </div>
      ),
    },
    { key: 'rank', header: 'Rank', align: 'right', sortValue: (x) => x.rank, cell: (x) => x.rank || '-' },
    { key: 'spam', header: 'Spam', align: 'right', hideOnMobile: true, sortValue: (x) => x.spamScore, cell: (x) => x.spamScore },
    { key: 'rel', header: 'Link', hideOnMobile: true, sortValue: (x) => x.rel, cell: (x) => <RelBadge rel={x.rel} /> },
    { key: 'seen', header: 'First seen', hideOnMobile: true, sortValue: (x) => x.firstSeen, cell: (x) => <span className="text-xs text-ink-3">{x.firstSeen ? fmtDate(x.firstSeen) : '-'}</span> },
  ];
  return <DataTable rows={rows} columns={columns} rowKey={(x) => `${x.competitor}|${x.refDomain}`} initialSort={{ key: 'rank', dir: 'desc' }} dense pageSize={10} empty="No links in this group." />;
}
