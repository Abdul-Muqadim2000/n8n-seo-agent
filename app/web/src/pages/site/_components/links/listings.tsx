// Link building, what the person does on their own: listings to add (nothing is submitted for you), redirects for old URLs that 404,
// and what won links did for their pages (against a control; never "caused").
import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { ArrowRight, BadgeCheck, BarChart3, ClipboardList, CornerDownRight, ExternalLink as ExternalIcon, Undo2 } from 'lucide-react';
import { BRAND_LINKS_TITLE, BRAND_LINKS_WHY, impactLines, isBrandLink, listingNeedsProfile, listingRelText, PROFILE_FIRST, profileUrlProblem, type LinkBuildingData, type RedirectToAdd } from '@seo/shared';
import { errorMessage, toastError } from '@/lib/api';
import { useListingStatus } from '@/lib/queries';
import { fmtDate } from '@/lib/utils';
import { Collapsible, InsightItem, type IconTileTone } from '@/components/insight';
import { Badge, StatusBadge, type Tone } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { Callout, EmptyState } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/field';
import { Dialog } from '@/components/ui/overlay';
import { CopyButton, ExternalLink } from '@/components/ui/misc';
import { Link } from 'react-router';
import { paths } from '@/lib/paths';
import { Chips, Panel, RelBadge, useSitePage } from '../kit';
import { urlPath } from '../format';
import { verdictOf } from './common';

type Listing = LinkBuildingData['listings'][number];

const LISTING: Record<string, { label: string; tone: Tone; tile: IconTileTone }> = {
  linked: { label: 'Linked', tone: 'good', tile: 'good' },
  listed: { label: 'Listed, no link seen', tone: 'accent', tile: 'blue' },
  missing: { label: 'Not listed', tone: 'warning', tile: 'warning' },
  submitted: { label: 'Submitted', tone: 'accent', tile: 'blue' },
  unknown: { label: 'Can\'t check automatically', tone: 'neutral', tile: 'neutral' },
  ignored: { label: 'Not relevant', tone: 'neutral', tile: 'neutral' },
};
const listingOf = (s: string) => LISTING[s] ?? LISTING.unknown!;
/** what a status means, under the listing */
const LISTING_NOTE: Record<string, string> = {
  unknown: 'Can\'t check automatically: the site blocks bots, so check it yourself.',
  listed: 'You are listed, but we did not see a link to your website: add it to your profile.',
  submitted: 'We look for your listing every week and mark it linked once it is live.',
  linked: 'Your profile links to your website.',
};
const ORDER: Record<string, number> = { missing: 0, unknown: 1, listed: 2, submitted: 3, linked: 4, ignored: 5 };

export function Listings({ d }: { d: LinkBuildingData }) {
  // KI (review UX N7, pass 2): "How to get listed" links here as #listings; the section appears after its data, so scroll to it then
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#listings') document.getElementById('listings')?.scrollIntoView({ block: 'start' });
  }, []);
  // R3-P5 (item 11): profiles of the business on platforms people and AI assistants read are their own group, "Brand links", with their own count
  const brand = d.listings.filter((l) => isBrandLink(l));
  const other = d.listings.filter((l) => !isBrandLink(l));
  return (
    <section id="listings" className="scroll-mt-20 space-y-6">
      <BrandLinks d={d} list={brand} />
      <ListingPanel
        held={!!d.brandCopy?.held}
        list={other}
        title="Links you can add yourself"
        emptyTitle="No listings checked yet"
        emptyText="The weekly run checks the directories and platforms that matter for your business (and whether your competitors are on them), then lists here where you can add yourself."
        idle="Directories and lists worth being on"
        info="Platforms forbid bots and Google names automated link creation as spam, so nothing is submitted for you: you submit, we check every week whether your listing is live and links to you."
      />
    </section>
  );
}

function BrandLinks({ d, list }: { d: LinkBuildingData; list: Listing[] }) {
  const c = d.brandCopy;
  return (
    <div id="brand-links" className="scroll-mt-20">
      <ListingPanel
        list={list}
        title={BRAND_LINKS_TITLE}
        icon={<BadgeCheck />}
        emptyTitle="No brand links checked yet"
        emptyText="The weekly run checks the platforms where people and AI assistants look up a business, then lists here where you can add a profile."
        idle="Profiles of your business on platforms people and AI assistants read"
        info={`${BRAND_LINKS_WHY} Nothing is submitted for you: you add the profile, give us its address, and we check every week that it links to your website.`}
        top={c ? <BrandCopyBox c={c} /> : null}
        brand
      />
    </div>
  );
}

/** The texts to copy into a profile (Business profile), or the step to fix the profile first while it disagrees with itself. */
function BrandCopyBox({ c }: { c: NonNullable<LinkBuildingData['brandCopy']> }) {
  const { org, site } = useSitePage();
  const settings = paths.site(org.id, site.id, 'settings/profile');
  if (c.held)
    return (
      <div className="border-t border-line px-5 py-4">
        <Callout tone="warning" title={PROFILE_FIRST}>
          <span className="block">{c.problems[0]}</span>
          <span className="block">Until it agrees, we offer no text for your profiles and hold your pitches.</span>
          <Link to={settings} className="mt-1 inline-block font-medium text-accent underline-offset-2 hover:underline">Open the business profile</Link>
        </Callout>
      </div>
    );
  const items = [
    { label: 'Tagline', text: c.tagline, max: 80 },
    { label: 'Description', text: c.description, max: 300 },
    { label: 'Bio', text: c.bio, max: 0 },
  ];
  const any = items.some((x) => x.text);
  return (
    <div className="space-y-2 border-t border-line px-5 py-4">
      <p className="text-[13px] font-medium text-ink">Use the same words on every profile</p>
      {any ? (
        <ul className="space-y-2">
          {items.filter((x) => x.text).map((x) => (
            <li key={x.label} className="flex items-start gap-3 rounded-lg border border-line px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-ink-3">{x.label}{x.max ? ` · ${x.text.length} of ${x.max} characters` : ''}</p>
                <p className="text-[13px] text-ink-2 [overflow-wrap:anywhere]">{x.text}</p>
              </div>
              <CopyButton text={x.text} ariaLabel={`Copy the ${x.label.toLowerCase()}`} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-ink-2">
          Add a tagline and a short description to your business profile, and they appear here to copy. <Link to={settings} className="font-medium text-accent underline-offset-2 hover:underline">Open the business profile</Link>
        </p>
      )}
    </div>
  );
}

function ListingPanel({ list, title, icon, emptyTitle, emptyText, idle, info, top, brand, held }: { list: Listing[]; title: string; icon?: ReactNode; emptyTitle: string; emptyText: string; idle: string; info: string; top?: ReactNode; brand?: boolean; held?: boolean }) {
  const todo = list.filter((l) => l.status !== 'linked' && l.status !== 'ignored').sort((a, b) => (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) || a.priority - b.priority);
  const done = list.filter((l) => l.status === 'linked');
  const ignored = list.filter((l) => l.status === 'ignored');
  return (
    <Panel
      title={title}
      icon={icon ?? <ClipboardList />}
      description={list.length ? `${todo.filter((l) => l.status === 'missing').length} not listed yet · ${done.length} linked` : idle}
      info={info}
      flush
    >
      {top}
      {list.length ? (
        <>
          {todo.length > 0 ? (
            <ul className="divide-y divide-line border-t border-line">
              {todo.map((l, i) => (
                <ListingRow key={`${l.id || l.name}|${i}`} l={l} brand={brand} held={held} />
              ))}
            </ul>
          ) : (
            <p className="border-t border-line px-5 py-4 text-[13px] text-ink-2">Nothing left to add: you are on every one we track.</p>
          )}
          {(done.length > 0 || ignored.length > 0) && (
            <div className="border-t border-line px-5 py-3">
              <Collapsible label={`${done.length} linked${ignored.length ? ` · ${ignored.length} not relevant` : ''}`} openLabel="Hide" contentClassName="pt-2">
                <ul className="-mx-5 divide-y divide-line">
                  {[...done, ...ignored].map((l, i) => (
                    <ListingRow key={`${l.id || l.name}|${i}`} l={l} brand={brand} held={held} />
                  ))}
                </ul>
              </Collapsible>
            </div>
          )}
        </>
      ) : (
        <EmptyState className="border-t border-line py-8" icon={<ClipboardList className="size-5" />} title={emptyTitle} description={emptyText} />
      )}
    </Panel>
  );
}

/** "Named in AI answers": the share before the profile was marked listed and the first reading 4 or more weeks after it was linked. */
function namedText(l: Listing): string {
  const pct = (v: number) => `${Math.round(v * 10) / 10}%`;
  if (l.namedBefore != null && l.namedAfter != null) return `Named in AI answers: ${pct(l.namedBefore)} before this profile, ${pct(l.namedAfter)} four weeks after it linked to you. Many things move this share, so read it as a sign, not a cause.`;
  if (l.namedBefore != null) return `Named in AI answers: ${pct(l.namedBefore)} before this profile. We read it again four weeks after the profile links to you.`;
  return '';
}

function ListingRow({ l, brand, held }: { l: Listing; brand?: boolean; held?: boolean }) {
  const { org, site, can } = useSitePage();
  const set = useListingStatus(org.id, site.id);
  const [asking, setAsking] = useState(false);
  const rel = listingRelText(l);
  const named = brand ? namedText(l) : '';
  const waits = !!held && listingNeedsProfile(l) && l.status !== 'linked' && l.status !== 'ignored';   // R3-P5 (rules): this listing shows your address and phone
  const member = can('member');
  const st = listingOf(l.status);
  const mark = (status: 'submitted' | 'listed' | 'ignored' | 'missing', done: string) =>
    set.mutate({ listingId: l.id, status }, { onSuccess: () => toast.success(`${l.name}: ${done}`), onError: (e) => toastError(e) });
  const busy = (s: string) => set.isPending && set.variables?.status === s;
  const open = l.status === 'missing' || l.status === 'unknown';
  return (
    <InsightItem
      tone={st.tile}
      icon={l.status === 'linked' ? undefined : <ClipboardList />}
      actionPosition="side"
      meta={
        <>
          {st.tone === 'neutral' ? <Badge>{st.label}</Badge> : <StatusBadge tone={st.tone}>{st.label}</StatusBadge>}
          {l.category && <Badge className="h-5 px-1.5 font-normal">{l.category}</Badge>}
          {l.status === 'linked' ? <RelBadge rel={l.rel} /> : rel && <Badge className="h-5 px-1.5 font-normal">{rel}</Badge>}
        </>
      }
      title={l.profileUrl ? <ExternalLink href={l.profileUrl}>{l.name}</ExternalLink> : l.name}
      description={
        <span className="block space-y-0.5">
          {l.why && <span className="block [overflow-wrap:anywhere]">{l.why}</span>}
          {LISTING_NOTE[l.status] && <span className="block">{LISTING_NOTE[l.status]}</span>}
          {l.competitors.length > 0 && (
            <span className="flex flex-wrap items-center gap-1.5">
              Competitors there: <Chips items={l.competitors} max={3} />
            </span>
          )}
          {l.submittedAt && l.status === 'submitted' && <span className="block">Submitted {fmtDate(l.submittedAt)}</span>}
          {l.note && <span className="block">Note: {l.note}</span>}
          {named && <span className="block">{named}</span>}
          {waits && <span className="block text-warning-text">{PROFILE_FIRST} This listing shows your address and phone.</span>}
        </span>
      }
      action={
        <>
          {l.submitUrl && !waits && l.status !== 'linked' && l.status !== 'ignored' && (
            <a href={l.submitUrl} target="_blank" rel="noopener noreferrer" className={buttonClass(open ? 'secondary' : 'ghost', 'sm')}>
              <ExternalIcon className="size-3.5" aria-hidden />
              Open submission page
            </a>
          )}
          {member && open && (
            <Button size="sm" variant="secondary" loading={busy('submitted')} onClick={() => mark('submitted', 'marked submitted')}>
              I've submitted
            </Button>
          )}
          {member && (open || l.status === 'submitted') && (
            <Button size="sm" variant="ghost" loading={busy('listed')} onClick={() => setAsking(true)}>
              I'm listed
            </Button>
          )}
          {asking && <ListedDialog l={l} onClose={() => setAsking(false)} />}
          {member && l.status !== 'linked' && l.status !== 'ignored' && (
            <Button size="sm" variant="ghost" loading={busy('ignored')} onClick={() => mark('ignored', 'marked not relevant')}>
              Not relevant
            </Button>
          )}
          {member && l.status === 'ignored' && (
            <Button size="sm" variant="ghost" icon={<Undo2 className="size-3.5" />} loading={busy('missing')} onClick={() => mark('missing', 'back on the list')}>
              Show again
            </Button>
          )}
        </>
      }
    />
  );
}

/** "I'm listed" asks the profile address: the Link Builder reads it on its next run and marks it linked when the link is there. */
function ListedDialog({ l, onClose }: { l: Listing; onClose: () => void }) {
  const { org, site } = useSitePage();
  const set = useListingStatus(org.id, site.id);
  const [url, setUrl] = useState(l.profileUrl);
  const [error, setError] = useState('');
  const why = profileUrlProblem(url, site.domain);
  const save = () =>
    set.mutate(
      { listingId: l.id, status: 'listed', ...(url.trim() ? { profileUrl: url.trim() } : {}) },
      {
        onSuccess: () => {
          toast.success(`${l.name}: marked listed`);
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Your profile on ${l.name}`}
      description="Give us the address of your profile. We read it on every run and mark it linked once it links to your website."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={set.isPending} disabled={!!why} onClick={save}>
            Mark as listed
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Profile address" hint="For example https://github.com/your-company" error={why || undefined}>
          {(f) => <Input {...f} type="url" value={url} maxLength={500} placeholder="https://" onChange={(e) => setUrl(e.target.value)} />}
        </Field>
        {error && <Callout tone="critical">{error}</Callout>}
      </div>
    </Dialog>
  );
}

/** R3-P1 (item 2): the one "Redirects to add" list (the backlink check's broken addresses that sites link to, then the old addresses
 *  found in the Wayback Machine), each with the 301 rule to give a developer. Shown on Link building and on the Backlinks Lost tab. */
export function Redirects({ items }: { items: readonly RedirectToAdd[] }) {
  const list = items.map((r) => r.rule).join('\n');
  return (
    <section id="redirects" className="scroll-mt-20">
      <Panel
        title="Redirects to add"
        icon={<CornerDownRight />}
        description={items.length ? `${items.length} old ${items.length === 1 ? 'address of yours answers' : 'addresses of yours answer'} "page not found"` : 'Old addresses of yours that now answer "page not found"'}
        info="Old addresses of your site that now answer 404: some still have links from other sites, others we found in the Wayback Machine. A permanent (301) redirect to the closest live page keeps the value of the links that point at them."
        actions={items.length > 1 ? <CopyButton text={list} label="Copy the list" /> : undefined}
        flush
      >
        {items.length ? (
          <ul className="divide-y divide-line border-t border-line">
            {items.map((r, i) => (
              <li key={`${r.from}|${r.to}|${i}`} className="px-5 py-3 text-[13px]">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
                  <code className="min-w-0 font-mono text-xs text-ink-2 [overflow-wrap:anywhere]">{r.from}</code>
                  <ArrowRight className="hidden size-3.5 shrink-0 text-ink-3 sm:block" aria-hidden />
                  <span className="text-xs text-ink-3 sm:hidden">redirect to</span>
                  {r.to ? <ExternalLink href={r.to}>{urlPath(r.to)}</ExternalLink> : <span className="text-ink-3">no close page found</span>}
                  <Badge tone={r.source === 'reclaim' ? 'warning' : 'neutral'} className="sm:ml-auto">{r.source === 'reclaim' ? 'Linked from other sites' : 'Old address'}</Badge>
                </div>
                {r.reason && <p className="mt-1 text-xs text-ink-3 [overflow-wrap:anywhere]">{r.reason}</p>}
                <div className="mt-1.5 flex items-center gap-2">
                  <code className="min-w-0 rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink-2 [overflow-wrap:anywhere]">{r.rule}</code>
                  <CopyButton text={r.rule} label="Copy" />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState className="border-t border-line py-8" icon={<CornerDownRight className="size-5" />} title="No redirects needed" description="None of your old addresses that we know of answers 404. The weekly run checks again." />
        )}
      </Panel>
    </section>
  );
}

const pos = (v: number | null) => (v == null ? '-' : v.toFixed(1).replace(/\.0$/, ''));
/** "+2.4 places" (positions: a fall in the number is a gain) */
const places = (v: number | null) => (v == null ? null : `${v < 0 ? '+' : v > 0 ? '−' : '±'}${Math.abs(v).toFixed(1).replace(/\.0$/, '')} ${Math.abs(v) === 1 ? 'place' : 'places'}`);

export function Impact({ d }: { d: LinkBuildingData }) {
  return (
    <section id="impact" className="scroll-mt-20">
      <Panel
        title="What your new links did"
        icon={<BarChart3 />}
        description={d.impact.length ? `${d.impact.length} new ${d.impact.length === 1 ? 'link' : 'links'} followed in Search Console: links that appeared since we started watching, whoever placed them. A link from a pitch counts under Links won.` : 'The position of the page each new link points to'}
        info="From the day our check first found the link live, we compare the page's Search Console impressions, clicks and position in the 28 days before and the 28 days after. We say &quot;likely helped&quot; only when impressions rose, no other new link or page change reached the page in those weeks, and your other pages did not rise as much. Never &quot;caused&quot;: rankings have many causes."
        flush
      >
        {d.impact.length ? (
          <ul className="divide-y divide-line border-t border-line">
            {d.impact.map((r, i) => {
              const v = verdictOf(r.verdict);
              const tile: IconTileTone = v.tone === 'good' ? 'good' : v.tone === 'accent' ? 'blue' : 'neutral';
              return (
                <InsightItem
                  key={`${r.refDomain}|${r.targetUrl}|${r.t0}|${i}`}
                  tone={tile}
                  icon={<BarChart3 />}
                  actionPosition="side"
                  meta={
                    <>
                      {v.tone === 'neutral' ? <Badge>{v.label}</Badge> : <StatusBadge tone={v.tone}>{v.label}</StatusBadge>}
                      <RelBadge rel={r.rel} />
                      <span className="text-xs text-ink-3">
                        {r.weeks} {r.weeks === 1 ? 'week' : 'weeks'} since {fmtDate(r.t0)}
                      </span>
                    </>
                  }
                  title={
                    <>
                      {r.refDomain} <span className="font-normal text-ink-3">to</span> {r.targetUrl ? <ExternalLink href={r.targetUrl}>{urlPath(r.targetUrl)}</ExternalLink> : 'your page'}
                    </>
                  }
                  description={
                    <span className="block space-y-0.5">
                      {r.basis === 'search_console' ? (
                        <span className="block tabular">
                          {impactLines(r).map((x) => `${x.label} ${x.before} before, ${x.after} after`).join(' · ')}
                          {r.windowDays ? '' : ' (the 28 days after are not over yet)'}
                        </span>
                      ) : (
                        <span className="block">
                          Position {pos(r.basePosition)} to {pos(r.position)}
                          {r.keyword ? ` for "${r.keyword}"` : ''}
                          {places(r.effect) ? ` · ${places(r.effect)} beyond your other pages` : ''}
                        </span>
                      )}
                      {r.note && <span className="block [overflow-wrap:anywhere]">{r.note}</span>}
                    </span>
                  }
                  detail={
                    r.pageChange != null || r.controlChange != null ? (
                      <>
                        This page moved {pos(r.pageChange)} positions; your other pages without a new link moved {pos(r.controlChange)} in the same weeks (the control). The difference, {pos(r.effect)}, is what the link
                        may have done. A negative number is a gain (a smaller position is higher).
                        {r.fromUrl && (
                          <>
                            {' '}
                            The link: <ExternalLink href={r.fromUrl}>{urlPath(r.fromUrl)}</ExternalLink>
                          </>
                        )}
                      </>
                    ) : undefined
                  }
                />
              );
            })}
          </ul>
        ) : (
          <EmptyState className="border-t border-line py-8" icon={<BarChart3 className="size-5" />} title="No new links to measure yet" description="Once a link is live, we follow the position of the page it points to for 16 weeks against your other pages. The first read comes six weeks after the link went live." />
        )}
      </Panel>
    </section>
  );
}
