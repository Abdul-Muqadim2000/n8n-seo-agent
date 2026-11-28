// UX review 2026-11-28 (UX-5): the per-person "Show advanced pages" switch behind the `advancedNav` flag (lib/flags.ts). With the
// switch off, the expert pages leave their spots in the sidebar for one folded "Advanced" group per section, one click away; their
// routes and deep links are unchanged. Flag off = the sidebar exactly as before and no switch anywhere.
import { useCallback } from 'react';
import { uxFlags, type UxFlags } from './flags';
import { useMe } from './queries';
import { useUserPref } from './user-prefs';

/** The website pages (path segment under /o/:orgId/sites/:siteId/) that go to the Advanced group in the simple sidebar. */
export const ADVANCED_SITE_PAGES: readonly string[] = ['indexing', 'crawlers'];
/** The company pages (path segment under /o/:orgId/) that go to the company's Advanced group in the simple sidebar. */
export const ADVANCED_COMPANY_PAGES: readonly string[] = ['runs', 'reports'];

/**
 * Whether this person sees every page (true) or the simple sidebar (false). `pref` is the person's own choice (undefined: never
 * touched it); without one, `advancedDefault` decides: 'on' every page, 'off' simple, 'new-off' simple for accounts created on or after
 * `advancedSince` and every page for older ones (an unknown or unreadable creation date counts as older: nothing moves on them).
 */
export function resolveAdvanced(pref: boolean | undefined | null, flags: Pick<UxFlags, 'advancedDefault' | 'advancedSince'>, createdAt: string | null | undefined): boolean {
  if (typeof pref === 'boolean') return pref;
  if (flags.advancedDefault === 'on') return true;
  if (flags.advancedDefault === 'off') return false;
  const created = createdAt ? Date.parse(createdAt) : NaN;
  const since = Date.parse(flags.advancedSince);
  if (Number.isNaN(created) || Number.isNaN(since)) return true;
  return created < since;
}

export interface AdvancedNav {
  /** the `advancedNav` flag is on in this browser (the switch is shown) */
  enabled: boolean;
  /** this person sees every page in the main menu (always true when the flag is off) */
  advanced: boolean;
  /** the simple sidebar applies: flag on and the person's switch off */
  simple: boolean;
  setAdvanced: (v: boolean) => void;
}

export function useAdvancedNav(): AdvancedNav {
  const me = useMe();
  const [pref, setPref] = useUserPref<boolean | undefined>('advanced', undefined);
  const flags = uxFlags();
  const enabled = flags.advancedNav;
  const advanced = !enabled || resolveAdvanced(pref, flags, me.data?.user.createdAt);
  const setAdvanced = useCallback((v: boolean) => setPref(v), [setPref]);
  return { enabled, advanced, simple: enabled && !advanced, setAdvanced };
}
