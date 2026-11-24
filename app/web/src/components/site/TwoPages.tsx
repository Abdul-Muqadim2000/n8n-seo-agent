// CR23 (client report 2026-11-23, techand.ai): "two pages for one search" beside the page it concerns (the ladder climb panel, the Content
// page), with the same step the Pipeline lists (`indexing:merge`): what concerns this page, "Show me how" and "I've done it, check now".
// The words come from the shared rule (twoPagesFor, search-duplicates.ts); nothing is decided here.
import { Copy } from 'lucide-react';
import { twoPagesFor } from '@seo/shared';
import { GuideButton } from '@/components/guide';
import { ButtonLink } from '@/components/ui/button';
import { useOrgCtx, useSiteCtx } from '@/lib/context';
import { paths } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { siteTaskAnchor, SiteTaskCheckButton, useSiteTasks } from './SiteTasks';

/** Nothing unless an open merge step lists this address. `compact`: the Content page card (smaller text, no step link). */
export function TwoPagesNote({ url, compact = false, className }: { url: string | null | undefined; compact?: boolean; className?: string }) {
  const { org } = useOrgCtx();
  const { site } = useSiteCtx();
  const tasks = useSiteTasks(!!url);
  const note = url ? twoPagesFor(url, tasks.data) : null;
  if (!note) return null;
  return (
    <div className={cn('space-y-2 rounded-lg border border-warning/40 bg-warning-soft/50 px-3 py-2.5', className)} data-testid="two-pages-note">
      <p className={cn('flex items-center gap-1.5 font-medium text-ink', compact ? 'text-xs' : 'text-[13px]')}>
        <Copy className="size-3.5 shrink-0 text-warning-text" aria-hidden />
        Two pages for one search
      </p>
      {note.lines.map((l) => (
        <p key={l} className={cn('leading-snug text-ink-2 [overflow-wrap:anywhere]', compact ? 'text-xs' : 'text-[13px]')}>
          {l}
        </p>
      ))}
      <p className={cn('leading-snug text-ink-3', compact ? 'text-xs' : 'text-[12px]')}>We open both addresses every day and tick the step off once they are one page again.</p>
      <div className="flex flex-wrap items-center gap-2">
        <GuideButton id={note.guide} vars={note.guideVars} />
        <SiteTaskCheckButton taskKey={note.taskKey} />
        {!compact && (
          <ButtonLink to={`${paths.site(org.id, site.id, 'pipeline')}#${siteTaskAnchor(note.taskKey)}`} size="sm" variant="ghost">
            Open the step
          </ButtonLink>
        )}
      </div>
    </div>
  );
}
