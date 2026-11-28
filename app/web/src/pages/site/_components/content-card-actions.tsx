// UX review 2026-11-28 (UX-2): the action row of a Content card with ONE filled button, chosen by where the page stands (the state
// itself comes from content-status.ts, unchanged): needs a fix -> "See what to edit"; waiting to publish -> "I published it"; live ->
// "Open the page". The page's files sit behind one Download menu; the report is a text link; the rest (Re-check, Unpublish, "I published
// it" beside a fix) is in the "More actions" menu. Nothing is removed: every control of the old row is still one click or two away.
import { ExternalLink as ExternalIcon, RefreshCw, Send, Undo2 } from 'lucide-react';
import type { ContentItem, Report } from '@seo/shared';
import { buttonClass, ButtonLink } from '@/components/ui/button';
import { CardActions, type CardAction } from '@/components/ui/card-actions';
import { paths } from '@/lib/paths';
import { publishPrefill } from './content-status';
import { FileLinks } from './reports';
import { useSitePage } from './kit';

/** Router state a report link carries so the report page offers "Back to Content" (ReportPage reads it). */
export interface BackState {
  back: { to: string; label: string };
}

export type ContentPrimary = 'edit' | 'published' | 'open' | 'recheck' | 'report' | null;

/**
 * Which control is the card's one primary button. Pure, so the choice is tested per state. `fix` / `live` are content-status.ts's
 * needsFixItem / isLiveItem for the item.
 */
export function contentPrimary(s: { live: boolean; fix: boolean; hasReport: boolean; hasUrl: boolean; member: boolean }): ContentPrimary {
  if (s.live) return s.hasUrl ? 'open' : s.member ? 'recheck' : s.hasReport ? 'report' : null;
  if (s.fix) return s.hasReport ? 'edit' : s.member ? 'published' : null;
  return s.member ? 'published' : s.hasReport ? 'report' : null;
}

export function ContentCardActions({ item, report, live, fix, onUnpublish }: { item: ContentItem; report?: Report; live: boolean; fix: boolean; onUnpublish: (i: ContentItem) => void }) {
  const { org, can, tool, page } = useSitePage();
  const member = can('member');
  const back: BackState = { back: { to: page('content'), label: 'Back to Content' } };
  const reportTo = report ? paths.report(org.id, report.id) : null;
  const publishedTo = tool('published', publishPrefill(item));
  const which = contentPrimary({ live, fix, hasReport: !!report, hasUrl: !!item.publishedUrl, member });

  const primary =
    which === 'open' ? (
      <a href={item.publishedUrl} target="_blank" rel="noopener noreferrer" className={buttonClass('primary', 'sm')}>
        <ExternalIcon className="size-3.5" aria-hidden />
        Open the page
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    ) : which === 'edit' && reportTo ? (
      <ButtonLink to={reportTo} state={back} size="sm">
        See what to edit
      </ButtonLink>
    ) : which === 'published' ? (
      <ButtonLink to={publishedTo} size="sm">
        I published it
      </ButtonLink>
    ) : which === 'recheck' ? (
      <ButtonLink to={publishedTo} size="sm">
        Re-check page
      </ButtonLink>
    ) : which === 'report' && reportTo ? (
      <ButtonLink to={reportTo} state={back} size="sm">
        Open the report
      </ButtonLink>
    ) : null;

  const secondary: (CardAction | false)[] = [
    // the report link, unless the primary button already goes there
    !!reportTo && which !== 'edit' && which !== 'report' && { key: 'report', label: 'Report', to: reportTo, state: back },
    fix && member && which !== 'published' && { key: 'published', label: 'I published it', to: publishedTo, icon: <Send /> },
    live && member && which !== 'recheck' && { key: 'recheck', label: 'Re-check page', to: publishedTo, icon: <RefreshCw /> },
    live && can('admin') && { key: 'unpublish', label: 'Unpublish', onSelect: () => onUnpublish(item), icon: <Undo2 />, danger: true },
  ];

  return (
    <CardActions
      className="mt-3"
      item={item.keyword}
      primary={primary}
      secondary={secondary}
      extra={report ? <FileLinks orgId={org.id} files={report.files} context={`the page for ${item.keyword}`} /> : undefined}
    />
  );
}
