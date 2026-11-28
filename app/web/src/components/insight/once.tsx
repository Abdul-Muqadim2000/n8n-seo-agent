// UX review 2026-11-28, UX-3 (progressive disclosure): explanations one step away.
//  - OnceExplainer: a "how it works" panel shown open the first time a person sees it; "Got it" folds it for that person into a small
//    "How <x> works" link that opens it again. The dismissal is a per-person UI preference (lib/user-prefs.ts), read on the first
//    render, so a folded panel never flashes open and nothing shifts.
//  - DetailsDisclosure: the "Why / How / How we check it" kind of text behind one "Details" toggle.
// Both follow `simplifyOn()` (lib/flags.ts): when it is off they render exactly as before (open, no toggle, no "Got it").
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CircleHelp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { IconTile } from '@/components/ui/icon-tile';
import { simplifyOn } from '@/lib/flags';
import { useUserPref } from '@/lib/user-prefs';
import { cn } from '@/lib/utils';
import { Collapsible, CollapsePanel } from './disclosure';

/** The preference key of one explainer (exported for tests and for a "show the explainers again" control later). */
export const explainerPref = (id: string) => `explainer.${id}`;

export function OnceExplainer({
  id,
  title,
  summary,
  icon,
  children,
  linkLabel,
  headingAs: H = 'h2',
  className,
}: {
  /** stable id of this explainer: its dismissal is remembered under `explainer.<id>` */
  id: string;
  /** e.g. "How a keyword ladder works" */
  title: string;
  /** one line under the title */
  summary?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  /** the folded link's text (defaults to the title) */
  linkLabel?: string;
  headingAs?: 'h2' | 'h3';
  className?: string;
}) {
  const simplify = simplifyOn();
  const [dismissed, setDismissed] = useUserPref<boolean>(explainerPref(id), false);
  const [again, setAgain] = useState(false);
  const panelId = useId();
  const headId = useId();
  const linkRef = useRef<HTMLButtonElement>(null);
  const focusLink = useRef(false);
  const folded = simplify && dismissed === true;

  // "Got it" removes the button that had focus: hand focus to the link that replaces it
  useEffect(() => {
    if (folded && !again && focusLink.current) {
      focusLink.current = false;
      linkRef.current?.focus();
    }
  }, [folded, again]);

  const gotIt = () => {
    focusLink.current = true;
    setAgain(false);
    setDismissed(true);
  };

  const panel = (
    <section aria-labelledby={headId} className="min-w-0 rounded-xl border border-line bg-surface px-4 py-4 shadow-card sm:px-5" data-explainer={id}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {icon && <IconTile size="sm">{icon}</IconTile>}
          <div className="min-w-0">
            <H id={headId} className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
              {title}
            </H>
            {summary && <p className="mt-0.5 text-[13px] leading-snug text-ink-3">{summary}</p>}
          </div>
        </div>
        {simplify && (
          <Button size="sm" variant="ghost" className="shrink-0" aria-label={`Got it, hide ${title.charAt(0).toLowerCase()}${title.slice(1)}`} onClick={gotIt}>
            Got it
          </Button>
        )}
      </div>
      <div className="mt-3 min-w-0">{children}</div>
    </section>
  );

  if (!folded) return <div className={cn('min-w-0', className)}>{panel}</div>;
  return (
    <div className={cn('min-w-0', className)}>
      <button
        ref={linkRef}
        type="button"
        aria-expanded={again}
        aria-controls={panelId}
        onClick={() => setAgain(!again)}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-1 text-left text-[13px] font-medium text-accent-text transition-colors duration-150 ease-brand hover:text-accent-hover dark:hover:text-ink"
        data-explainer-link={id}
      >
        <CircleHelp className="size-4 shrink-0" aria-hidden />
        {linkLabel ?? title}
      </button>
      <CollapsePanel open={again} id={panelId}>
        <div className="pt-2">{panel}</div>
      </CollapsePanel>
    </div>
  );
}

/**
 * Text that explains (why, how, how we check it) behind one "Details" toggle, collapsed by default. With simplify off the children
 * render as they are, with no toggle (the screen as before).
 */
export function DetailsDisclosure({
  children,
  label = 'Details',
  openLabel = 'Hide details',
  className,
  contentClassName,
}: {
  children: ReactNode;
  label?: ReactNode;
  openLabel?: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  if (!simplifyOn()) return <>{children}</>;
  return (
    <Collapsible label={label} openLabel={openLabel} className={className} contentClassName={contentClassName}>
      {children}
    </Collapsible>
  );
}

/**
 * A text's first sentence and the rest, for a one-line summary with the rest behind "Details". Presentation only: the words are
 * not changed, only where they show. A sentence ends at ". ", "! " or "? " followed by a capital or a digit (so "e.g. a", "1.5"
 * and "devaicon.com" do not split); a first sentence under 20 characters is not split off.
 */
export function splitFirstSentence(text: string | null | undefined): { first: string; rest: string } {
  const s = (text ?? '').trim();
  // never after an abbreviation or a lone letter / digit ("e.g. Google", "approx. 40", "No. 1", "vs. Ahrefs", "1. Open")
  const m = /^([\s\S]{20,}?(?<!\b(?:e\.g|i\.e|vs|etc|approx|No|Dr|Mr|Ms|Inc|Ltd|[A-Za-z0-9]))[.!?])\s+(?=[A-Z0-9"(])/.exec(s);
  if (!m) return { first: s, rest: '' };
  return { first: m[1], rest: s.slice(m[0].length).trim() };
}

/** "<what to do>. How we check it: <how>." split at the check part (the AI ranking steps), for the check part behind "Details". */
export function splitHowWeCheck(text: string | null | undefined): { what: string; check: string } {
  const s = (text ?? '').trim();
  const i = s.indexOf(' How we check it: ');
  if (i <= 0) return { what: s, check: '' };
  return { what: s.slice(0, i).trim(), check: s.slice(i + 1).trim() };
}
