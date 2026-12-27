// UX-8 (2026-11-28): a long list shows its first items and a "Show all N" button. With the simplify flag off it renders every item, as before.
// The items past the limit are NOT rendered until the list is opened (a lighter page and nothing hidden-but-focusable); the toggle is
// there on the first paint, so nothing pushes the page down late. Focus stays on the toggle, which stays after the list.
import { useId, useState, type ReactNode } from 'react';
import { DisclosureButton } from '@/components/insight/disclosure';
import { simplifyOn } from '@/lib/flags';
import { cn } from '@/lib/utils';

export function ShowAllList<T>({
  items,
  render,
  limit = 5,
  noun,
  className,
  toggleClassName,
  as: Wrap = 'div',
  reveal = '',
}: {
  items: readonly T[];
  render: (item: T, index: number) => ReactNode;
  limit?: number;
  /** optional word after the count: "Show all 48 suggestions" */
  noun?: string;
  className?: string;
  toggleClassName?: string;
  /** the wrapper element: `ul` when every item renders an `li` */
  as?: 'div' | 'ul';
  /** not empty: a link leads to an item past the limit, so the list opens (again, when the value changes) */
  reveal?: string;
}) {
  const [open, setOpen] = useState(!!reveal);
  // set while rendering, not after: an item past the limit must not leave the page for a moment
  const [seen, setSeen] = useState(reveal);
  if (seen !== reveal) {
    setSeen(reveal);
    if (reveal) setOpen(true);
  }
  const id = useId();
  const simple = simplifyOn();
  const long = simple && items.length > limit;
  const shown = long && !open ? items.slice(0, limit) : items;
  return (
    <>
      <Wrap id={id} className={className}>
        {shown.map((it, i) => render(it, i))}
      </Wrap>
      {long && (
        <DisclosureButton
          open={open}
          onToggle={() => setOpen((o) => !o)}
          controls={id}
          label={`Show all ${items.length}${noun ? ` ${noun}` : ''}`}
          openLabel="Show fewer"
          className={cn('mt-2', toggleClassName)}
        />
      )}
    </>
  );
}
