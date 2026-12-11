// Report of the weekly Link Builder (callback stage `link_builder`, v4.13, n8n/seo-agent/LINK_BUILDER_SPEC.md): pitches drafted for approval,
// journalist requests (on Bluesky and from the digests in your own mailbox), podcast shows that take guests, the kinds of page that earn
// links in your market, listings to add, redirects for old URLs that 404, and what won links did. The work happens on the Link building page.
import { ArrowRight, BarChart3, ClipboardList, CornerDownRight, Handshake, Lightbulb, Mail, Mic } from 'lucide-react';
import { BRAND_LINKS_WHY, isBrandLink, OPPORTUNITY_LABEL, impactLines, titleCase, type ReportDetail } from '@seo/shared';
import { useOrgCtx } from '@/lib/context';
import { paths } from '@/lib/paths';
import { Badge, StatusBadge, type Tone } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button';
import { Callout } from '@/components/ui/feedback';
import { ExternalLink } from '@/components/ui/misc';
import { CountUp, HeroStat, Stagger } from '@/components/insight';
import { Block, Empty, CreditsCard, num, obj, objs, shortUrl, str } from './kit';
import { ReportHero } from './visuals';

const LISTING: Record<string, { label: string; tone: Tone }> = {
  linked: { label: 'Linked', tone: 'good' },
  listed: { label: 'Listed, no link seen', tone: 'accent' },
  missing: { label: 'Not listed', tone: 'warning' },
  submitted: { label: 'Submitted', tone: 'accent' },
  unknown: { label: 'Can\'t check automatically', tone: 'neutral' },
  ignored: { label: 'Not relevant', tone: 'neutral' },
};
const VERDICT: Record<string, { label: string; tone: Tone }> = {
  likely_helped: { label: 'Likely helped', tone: 'good' },
  possibly_helped: { label: 'Possibly helped', tone: 'accent' },
  no_effect_yet: { label: 'No measurable effect yet', tone: 'neutral' },
  too_early: { label: 'Too early', tone: 'neutral' },
  cant_tell: { label: 'Can\'t tell', tone: 'neutral' },
};
const tag = (t: { label: string; tone: Tone }) => (t.tone === 'neutral' ? <Badge>{t.label}</Badge> : <StatusBadge tone={t.tone}>{t.label}</StatusBadge>);

export function LinkBuilderReport({ report }: { report: ReportDetail }) {
  const { org } = useOrgCtx();
  const p = report.payload;
  const s = obj(p.summary);
  const drafted = objs(p.drafted);
  const listings = objs(p.listings);
  // R3-P5 (item 11): brand links (profiles people and AI assistants read) are their own group
  const brandRows = listings.filter((l) => isBrandLink({ id: str(l.listing_id) || str(l.id), category: str(l.category) }));
  const otherRows = listings.filter((l) => !brandRows.includes(l));
  const redirects = objs(p.redirects);
  const impact = objs(p.impact);
  const podcasts = objs(p.podcasts);   // L5
  const ideas = objs(p.asset_ideas);   // L6
  const free = p.free_only === true;
  const n = (k: string) => num(s[k]) ?? 0;
  const pitches = num(s.drafted) ?? drafted.length;
  const missing = num(s.listings_missing) ?? listings.filter((l) => str(l.status) === 'missing').length;
  const page = report.siteId ? paths.site(org.id, report.siteId, 'links') : null;

  return (
    <Stagger className="space-y-5">
      <ReportHero
        report={report}
        eyebrow={free ? 'Free check' : undefined}
        title={pitches ? `${pitches} new ${pitches === 1 ? 'pitch' : 'pitches'} ready for your approval` : free ? 'Link opportunities found (free check, no pitches drafted)' : 'Link opportunities this week'}
        description="Nothing is sent for you: every pitch waits for approval on the Link building page and goes out from your own mailbox. Listings are never submitted automatically."
        actions={
          page ? (
            <ButtonLink to={page} icon={<Handshake className="size-4" />}>
              Open Link building
            </ButtonLink>
          ) : undefined
        }
        stats={
          <>
            <HeroStat label="New pitches this run" value={<CountUp value={pitches} />} hint={[pitches ? 'waiting for your approval' : 'pitches from earlier weeks wait on the Link building page', n('needs_contact') ? `${n('needs_contact')} sites without an e-mail address` : ''].filter(Boolean).join(' · ')} />
            <HeroStat label="Journalist requests" value={<CountUp value={n('press') + n('digests')} />} hint={n('digests') ? `${n('digests')} from the digests in your mailbox` : 'on your topics'} />
            <HeroStat label="Not listed yet" value={<CountUp value={missing} />} hint={n('listings_linked') ? `${n('listings_linked')} linked already` : 'places to add yourself'} />
            <HeroStat label="Redirects to add" value={<CountUp value={num(s.redirects) ?? redirects.length} />} hint="old URLs that 404" />
          </>
        }
      />
      {str(s.writer_error) && <Callout tone="warning" title="Some pitches were not written">{str(s.writer_error)}</Callout>}
      {n('not_fit') > 0 && (
        <p className="text-[13px] text-ink-3">
          {n('not_fit')} {n('not_fit') === 1 ? 'site was' : 'sites were'} checked and left out (selling links, off topic, contacted recently or no page that answers).
        </p>
      )}

      <Block title="Pitches drafted this week" icon={<Mail />} description="Read, edit and approve them on the Link building page" flush>
        {drafted.length ? (
          <ul className="divide-y divide-line text-[13px]">
            {drafted.map((d, i) => (
              <li key={i} className="flex flex-col gap-1 px-5 py-2.5 sm:flex-row sm:items-center sm:gap-3">
                <span className="font-medium text-ink">{str(d.prospect_domain)}</span>
                <Badge className="h-5 w-fit px-1.5 font-normal">{OPPORTUNITY_LABEL[str(d.type)] ?? titleCase(str(d.type) || 'other')}</Badge>
                {str(d.target_url) && (
                  <span className="flex min-w-0 items-center gap-1 text-ink-3 sm:ml-auto">
                    <ArrowRight className="size-3.5 shrink-0" aria-hidden />
                    <ExternalLink href={str(d.target_url)}>{shortUrl(str(d.target_url))}</ExternalLink>
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="px-5 py-4">
            <Empty>{free ? 'The free check drafts no e-mails.' : 'No new pitches this week.'}</Empty>
          </div>
        )}
      </Block>

      {podcasts.length > 0 && (
        <Block title="Podcast shows that take guests" icon={<Mic />} description="Shows on your topics that say they take guests and publish a contact on their own website" info="A guest appearance earns a link from the show's own page. Only you can accept an invitation: the pitch offers you as a guest and waits for your approval." flush>
          <ul className="divide-y divide-line text-[13px]">
            {podcasts.map((s2, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                <span className="min-w-0 text-ink [overflow-wrap:anywhere]">{str(s2.show) || str(s2.prospect_domain)}</span>
                {str(s2.page_url) ? <ExternalLink href={str(s2.page_url)}>{shortUrl(str(s2.page_url))}</ExternalLink> : null}
              </li>
            ))}
          </ul>
        </Block>
      )}

      {ideas.length > 0 && (
        <Block
          title={ideas.some((i) => i.proven !== false) ? 'Assets that earn links in your market' : 'Page ideas to earn links'}
          icon={<Lightbulb />}
          description="Page ideas for earning links; the ones your competitors have earned links with come with the pages that prove it"
          info={ideas.some((i) => i.proven !== false) ? 'Read from the pages of your competitors that have the most websites linking to them. Making one of these is real work, and no asset is a promise of links. It is the best-evidenced bet in your market.' : 'Proposed from your own services. No competitor page has shown that these earn links, so treat them as ideas to try, not proven bets. Making one is real work, and no asset is a promise of links.'}
          flush
        >
          <ul className="divide-y divide-line text-[13px]">
            {ideas.map((it, i) => (
              <li key={i} className="flex flex-col gap-1 px-5 py-2.5">
                <span className="font-medium text-ink">{str(it.idea)}</span>
                <span className="text-ink-3">{str(it.how)}</span>
                {it.proven === false && <span className="text-xs font-medium text-ink-3">Not yet proven in your market</span>}
                <span className="text-xs text-ink-3">{str(it.basis)}</span>
                <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  {it.proven !== false && objs(it.examples).map((x, j) => (
                    <span key={j} className="flex min-w-0 items-center gap-1">
                      <ExternalLink href={str(x.url)}>{str(x.title) ? str(x.title).slice(0, 60) : shortUrl(str(x.url))}</ExternalLink>
                      <span className="tabular text-ink-3">{num(x.rds) ?? 0}</span>
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {str(p.profile_step) && (
        <Callout tone="warning" title="Fix your business profile first">
          {str(p.profile_step)}
        </Callout>
      )}

      {brandRows.length > 0 && (
        <Block title="Brand links" icon={<ClipboardList />} description={BRAND_LINKS_WHY} flush>
          <ul className="divide-y divide-line text-[13px]">
            {brandRows.slice(0, 25).map((l, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                <span className="text-ink">{str(l.name) || str(l.listing_id)}</span>
                {tag(LISTING[str(l.status)] ?? { label: titleCase(str(l.status) || 'unknown'), tone: 'neutral' })}
              </li>
            ))}
          </ul>
        </Block>
      )}

      {otherRows.length > 0 && (
        <Block title="Links you can add yourself" icon={<ClipboardList />} description="Directories and lists worth being on; we check every week whether your listing is live" flush>
          <ul className="divide-y divide-line text-[13px]">
            {otherRows.slice(0, 25).map((l, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                <span className="text-ink">{str(l.name) || str(l.listing_id)}</span>
                {tag(LISTING[str(l.status)] ?? { label: titleCase(str(l.status) || 'unknown'), tone: 'neutral' })}
              </li>
            ))}
          </ul>
        </Block>
      )}

      {redirects.length > 0 && (
        <Block title="Redirects to add" icon={<CornerDownRight />} description="Old URLs of yours that now answer 404: a 301 keeps the value of the links pointing at them" flush>
          <ul className="divide-y divide-line text-[13px]">
            {redirects.map((r, i) => (
              <li key={i} className="flex flex-col gap-1 px-5 py-2.5 sm:flex-row sm:items-center sm:gap-2">
                <code className="min-w-0 font-mono text-xs text-ink-2 [overflow-wrap:anywhere]">{str(r.from)}</code>
                <ArrowRight className="hidden size-3.5 shrink-0 text-ink-3 sm:block" aria-hidden />
                {str(r.to) ? <ExternalLink href={str(r.to)}>{shortUrl(str(r.to))}</ExternalLink> : <span className="text-ink-3">no close page found</span>}
              </li>
            ))}
          </ul>
        </Block>
      )}

      {impact.length > 0 && (
        <Block
          title="What your links did"
          icon={<BarChart3 />}
          description="The page each new link points to, against your pages without a new link (links that appeared since we started watching, whoever placed them)"
          info="Impressions, clicks and position of the page in the 28 days before the link and the 28 days after, against your other pages. We say &quot;likely helped&quot; only when impressions rose and nothing else changed on the page; never &quot;caused&quot;."
          flush
        >
          <ul className="divide-y divide-line text-[13px]">
            {impact.map((r, i) => (
              <li key={i} className="flex flex-col gap-1 px-5 py-2.5 sm:flex-row sm:items-center sm:gap-3">
                <span className="min-w-0 text-ink [overflow-wrap:anywhere]">
                  {str(r.ref_domain)} to {str(r.target_url) ? shortUrl(str(r.target_url)) : 'your page'}
                  {str(r.basis) === 'search_console' && (
                    <span className="block text-xs text-ink-3 tabular">
                      {impactLines({ baseImpressions: num(r.base_impressions), impressions: num(r.impressions), baseClicks: num(r.base_clicks), clicks: num(r.clicks), basePosition: num(r.base_position), position: num(r.position), basis: 'search_console', windowDays: num(r.impressions) == null ? 0 : 28 })
                        .map((x) => `${x.label} ${x.before} before, ${x.after} after`)
                        .join(' · ')}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-2 sm:ml-auto">
                  <span className="text-xs text-ink-3">{num(r.weeks) ?? 0} weeks</span>
                  {tag(VERDICT[str(r.verdict)] ?? { label: titleCase(str(r.verdict) || 'unknown'), tone: 'neutral' })}
                </span>
              </li>
            ))}
          </ul>
        </Block>
      )}
      <CreditsCard p={p} />
    </Stagger>
  );
}
