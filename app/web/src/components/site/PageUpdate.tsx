// CR26 (client report 2026-11-26, devaicon.com issue I1, PLAN O3): a page run that improves a live page is shown everywhere as a NEW VERSION
// of that page, never as a new page: the Content card, the report and its meta panel say "New version of <path>" and "Replace that page's text;
// keep its address". The words come from the shared rule (page-update.ts); nothing is decided here.
import { RefreshCw } from 'lucide-react';
import { RUNG_HELP, twoPagesFor, UPDATE_STEP, updateCardLines, updateHeadline, updateWhy, type ContentItem, type PageUpdate } from '@seo/shared';
import { InfoTip } from '@/components/insight';
import { Callout } from '@/components/ui/feedback';
import { cn } from '@/lib/utils';
import { useSiteTasks } from './SiteTasks';

/** The Content card's lines for a new version of a live page (nothing for a new page). The step is left out when an open merge step lists
 *  the address it went live at: that step (TwoPagesNote, under it) says it with its check. */
export function UpdateNote({ item, live, className }: { item: Pick<ContentItem, 'improvesUrl' | 'existingPageUrl' | 'publishedUrl' | 'moved' | 'ownPageFromHome'>; live: boolean; className?: string }) {
  const l = updateCardLines({ ...item, live });
  const tasks = useSiteTasks(!!l && live && !!item.publishedUrl);
  if (!l) return null;
  const listed = live && !!item.publishedUrl && !!twoPagesFor(item.publishedUrl, tasks.data);
  const step = listed ? '' : l.step;
  return (
    <div className={cn('space-y-0.5 [overflow-wrap:anywhere]', className)} data-testid="update-note">
      <p className="flex items-center gap-1.5 font-medium text-ink">
        <RefreshCw className="size-3 shrink-0 text-accent-text" aria-hidden />
        {l.headline}
      </p>
      {l.fact && <p className={l.tone === 'warning' ? 'text-warning-text' : 'text-ink-2'}>{l.fact}</p>}
      {step && <p className="text-ink-2">{step}</p>}
    </div>
  );
}

/** The report's callout: this run is a new version of a live page (what to do, what not to do, what the page said before). */
export function UpdateBanner({ update, className }: { update: PageUpdate; className?: string }) {
  return (
    <Callout tone="info" title={updateHeadline(update)} className={className}>
      <p data-testid="update-banner">
        {`${UPDATE_STEP} ${updateWhy(update)}`}
      </p>
      {(update.previousTitle || update.previousH1 || update.ownerSearch) && (
        <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
          {update.previousTitle && <li>{`Its title until now: "${update.previousTitle}"`}</li>}
          {update.previousH1 && update.previousH1 !== update.previousTitle && <li>{`Its main heading until now: "${update.previousH1}"`}</li>}
          {update.ownerSearch && <li>{`The search it is your page for, which the new title and main heading keep: "${update.ownerSearch}"`}</li>}
        </ul>
      )}
    </Callout>
  );
}

/** "Rung 2" with a plain explanation beside it: a rung is a group of pages, not one page. */
export function RungTip({ className }: { className?: string }) {
  return (
    <InfoTip label="What a rung is" className={className}>
      {RUNG_HELP}
    </InfoTip>
  );
}
