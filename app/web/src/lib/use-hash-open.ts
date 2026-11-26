// CR26-W (client report 2026-11-26, I3): a fold opens itself when the address points inside it. Links such as
// `pipeline#monitoring` or `pipeline#site-task-<key>` must land on what they name even when it sits in a closed part of the page.
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';

/** The element id the address points to ('' when none). */
export function hashId(hash: string): string {
  if (!hash || hash === '#') return '';
  try {
    return decodeURIComponent(hash.replace(/^#/, ''));
  } catch {
    return hash.replace(/^#/, '');
  }
}

/**
 * Open state of a fold: open from the first render when the address's #id is one of its own (`contains`), and opened again on every later
 * change of the address that points inside it. The person can still close it.
 */
export function useOpenOnHash(contains: (id: string) => boolean, defaultOpen = false): [boolean, (open: boolean) => void] {
  const { hash } = useLocation();
  const id = hashId(hash);
  const hit = !!id && contains(id);
  const [open, setOpen] = useState(defaultOpen || hit);
  useEffect(() => {
    if (hit) setOpen(true);
  }, [hit, id]);
  return [open, setOpen];
}
