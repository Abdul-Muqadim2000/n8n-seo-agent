import { useEffect, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAdvancedNav } from '@/lib/nav-advanced';
import { Switch } from '../ui/tabs';
import { CollapsePanel } from '../insight/disclosure';

/** Whether an Advanced group was left open (`alv.nav.<id>`); null when never set or storage is not available. */
function readOpen(id: string): boolean | null {
  try {
    const v = window.localStorage.getItem(`alv.nav.${id}`);
    return v == null ? null : v === '1';
  } catch {
    return null;
  }
}
function writeOpen(id: string, open: boolean) {
  try {
    window.localStorage.setItem(`alv.nav.${id}`, open ? '1' : '0');
  } catch {
    // private window or blocked storage: the group still opens and closes, it is just not remembered
  }
}

/**
 * UX-5 (UX review 2026-11-28): the folded "Advanced" group of the simple sidebar. It holds the expert pages one click away, opens by
 * itself when the current page is one of them, remembers its state per browser like the other groups, and ends with the person's
 * switch to put these pages back in the main menu. `children` are the sidebar's own nav items; `count` is a "needs you" number of
 * the pages inside (shown on the header so a folded group never hides one).
 */
export function AdvancedNavGroup({ id, pages, active, count, children }: { id: string; pages: string[]; active: boolean; count?: number; children: ReactNode }) {
  const { setAdvanced } = useAdvancedNav();
  const [open, setOpen] = useState<boolean>(() => active || readOpen(id) === true);
  useEffect(() => {
    if (active) setOpen(true);
  }, [active]);
  const panel = `nav-group-${id}`;
  return (
    <li className="pt-1" data-nav-group={id} data-open={open ? 'true' : 'false'}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => {
          const next = !open;
          setOpen(next);
          writeOpen(id, next);
        }}
        title={open ? undefined : pages.join(', ')}
        className="group flex w-full items-center gap-3 rounded-md px-3 py-1.5 text-left text-sm text-ink-2 transition-colors duration-150 ease-brand hover:bg-surface-2 hover:text-ink short:py-[3px]"
      >
        <ChevronRight className={cn('size-4 shrink-0 text-ink-3 transition-transform duration-200 ease-brand group-hover:text-ink-2', open && 'rotate-90')} aria-hidden />
        <span className="min-w-0 flex-1 truncate font-medium">Advanced</span>
        {!!count && (
          <span className="shrink-0 rounded-full bg-accent-soft px-1.5 py-px text-[11px] leading-4 font-semibold text-accent-text">
            {count}
            <span className="sr-only"> need you</span>
          </span>
        )}
      </button>
      <CollapsePanel open={open} id={panel}>
        <ul className="space-y-px pt-px">
          {children}
          <li className="flex items-center justify-between gap-3 px-3 py-1.5 text-xs text-ink-3">
            <span aria-hidden>Show these in the main menu</span>
            <Switch checked={false} onCheckedChange={(v) => setAdvanced(v)} label="Show these in the main menu" />
          </li>
        </ul>
      </CollapsePanel>
    </li>
  );
}
