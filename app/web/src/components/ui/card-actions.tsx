// UX review 2026-11-28 (UX-2): one primary action per item. The item's next step is the one filled button; the other actions are quiet
// text links (the first `maxInline`) and the rest sit in a "More actions" menu, so the main action stands out and nothing is lost.
// With the `simplify` switch off (lib/flags.ts) every secondary action is a text link in the row, none in a menu.
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import * as M from '@radix-ui/react-dropdown-menu';
import { MoreHorizontal } from 'lucide-react';
import { simplifyOn } from '@/lib/flags';
import { cn } from '@/lib/utils';
import { buttonClass } from './button';

export interface CardAction {
  key?: string;
  label: string;
  /** a button action (opens a dialog, starts something) */
  onSelect?: () => void;
  /** an in-app address (react-router) */
  to?: string;
  /** router state passed with `to` (e.g. where "Back" should go) */
  state?: unknown;
  /** an outside address (opens in a new tab) */
  href?: string;
  icon?: ReactNode;
  danger?: boolean;
}

const LINK = 'inline-flex items-center gap-1 rounded-sm text-xs font-medium text-accent-text transition-colors duration-150 ease-brand hover:underline';
const LINK_DANGER = 'inline-flex items-center gap-1 rounded-sm text-xs font-medium text-critical-text transition-colors duration-150 ease-brand hover:underline';
const ITEM =
  'group flex w-full cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm outline-none transition-colors duration-100 focus-visible:shadow-none! data-[disabled]:pointer-events-none data-[disabled]:opacity-50';

function InlineAction({ a }: { a: CardAction }) {
  const cls = a.danger ? LINK_DANGER : LINK;
  const body = (
    <>
      {a.icon && <span className="[&_svg]:size-3.5" aria-hidden>{a.icon}</span>}
      {a.label}
    </>
  );
  if (a.to)
    return (
      <Link to={a.to} state={a.state} className={cls}>
        {body}
      </Link>
    );
  if (a.href)
    return (
      <a href={a.href} target="_blank" rel="noopener noreferrer" className={cls}>
        {body}
      </a>
    );
  return (
    <button type="button" onClick={a.onSelect} className={cls}>
      {body}
    </button>
  );
}

function MenuAction({ a }: { a: CardAction }) {
  const cls = cn(ITEM, a.danger ? 'text-critical-text data-[highlighted]:bg-critical-soft' : 'text-ink data-[highlighted]:bg-accent-soft');
  const icon = a.icon && <span className={cn('shrink-0 [&_svg]:size-4', a.danger ? 'text-critical-text' : 'text-ink-3 group-data-[highlighted]:text-accent-text')} aria-hidden>{a.icon}</span>;
  if (a.to)
    return (
      <M.Item asChild>
        <Link to={a.to} state={a.state} className={cls}>
          {icon}
          {a.label}
        </Link>
      </M.Item>
    );
  if (a.href)
    return (
      <M.Item asChild>
        <a href={a.href} target="_blank" rel="noopener noreferrer" className={cls}>
          {icon}
          {a.label}
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </M.Item>
    );
  return (
    <M.Item onSelect={a.onSelect} className={cls}>
      {icon}
      {a.label}
    </M.Item>
  );
}

/**
 * The action row of a card: secondary links on the left, then `extra` (e.g. a DownloadMenu), the "More actions" menu and the one primary
 * button on the right. `item` names the card for the menu's accessible name ("More actions for <item>").
 */
export function CardActions({ primary, secondary = [], item, maxInline = 1, extra, className }: { primary?: ReactNode; secondary?: readonly (CardAction | false | null | undefined)[]; item: string; maxInline?: number; extra?: ReactNode; className?: string }) {
  const list = secondary.filter((a): a is CardAction => !!a);
  const simple = simplifyOn();
  const inline = simple ? list.slice(0, maxInline) : list;
  const more = simple ? list.slice(maxInline) : [];
  if (!primary && !list.length && !extra) return null;
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-2', className)} data-card-actions>
      <span className="inline-flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        {inline.map((a, i) => (
          <InlineAction key={a.key ?? `${a.label}-${i}`} a={a} />
        ))}
      </span>
      <span className="ml-auto inline-flex flex-wrap items-center justify-end gap-1.5">
        {extra}
        {more.length > 0 && (
          <M.Root>
            <M.Trigger asChild>
              <button type="button" className={buttonClass('ghost', 'sm', 'w-8 px-0')} aria-label={`More actions for ${item}`}>
                <MoreHorizontal className="size-4" aria-hidden />
              </button>
            </M.Trigger>
            <M.Portal>
              <M.Content
                align="end"
                sideOffset={6}
                collisionPadding={16}
                className="z-50 min-w-[200px] origin-[var(--radix-dropdown-menu-content-transform-origin)] rounded-xl border border-line bg-surface p-1 shadow-overlay outline-none focus-visible:shadow-overlay! data-[state=open]:animate-scale-in dark:bg-surface-2"
              >
                {more.map((a, i) => (
                  <MenuAction key={a.key ?? `${a.label}-${i}`} a={a} />
                ))}
              </M.Content>
            </M.Portal>
          </M.Root>
        )}
        {primary}
      </span>
    </div>
  );
}
