// UX review 2026-11-28 (UX_REVIEW_TRIAGE.md): the switches for the structural parts of the UI clean-up, so each can be turned off
// without a code change. No new flag service: a build-time default (a VITE_ variable on Vercel, which needs a redeploy of the same
// commit, about a minute) and a per-browser override for support and QA (`localStorage['alv.flags']`, e.g. {"advancedNav":false}),
// which needs nothing at all.
//
//  - `simplify` (default ON): explanations collapsed behind "Details", "how it works" panels shown once then as a "?" link, long lists
//    showing the first items then "Show all". Off = every one of them renders open, exactly as before.
//  - `advancedNav` (default OFF until the owner decides, UX_REVIEW_TRIAGE.md "Decisions"): the per-person Advanced switch that moves
//    the expert pages (Crawlers, Indexing, Technical findings, Runs, Reports) out of the main sidebar into one "Advanced" group. Off =
//    the sidebar exactly as before and no switch shown.
//  - `advancedDefault`: what the Advanced switch starts at for a person who never touched it: 'off' (simple sidebar), 'on' (every
//    page, as today), or 'new-off' (simple for accounts created on or after `VITE_UX_ADVANCED_SINCE`, every page for older ones).

export type AdvancedDefault = 'off' | 'on' | 'new-off';

export interface UxFlags {
  simplify: boolean;
  advancedNav: boolean;
  advancedDefault: AdvancedDefault;
  /** ISO date: accounts created on or after it count as new for `advancedDefault: 'new-off'` */
  advancedSince: string;
}

const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};

const bool = (v: string | undefined, fallback: boolean): boolean => {
  if (v == null || v === '') return fallback;
  return !/^(0|false|off|no)$/i.test(v.trim());
};

const advDefault = (v: string | undefined): AdvancedDefault => (v === 'off' || v === 'on' || v === 'new-off' ? v : 'new-off');

export const FLAG_DEFAULTS: UxFlags = {
  simplify: bool(env.VITE_UX_SIMPLIFY, true),
  advancedNav: bool(env.VITE_UX_ADVANCED_NAV, false),
  advancedDefault: advDefault(env.VITE_UX_ADVANCED_DEFAULT),
  advancedSince: env.VITE_UX_ADVANCED_SINCE || '2026-11-29',
};

const OVERRIDE_KEY = 'alv.flags';

function overrides(): Partial<UxFlags> {
  try {
    if (typeof window === 'undefined') return {};
    const raw = window.localStorage.getItem(OVERRIDE_KEY);
    if (!raw) return {};
    const o = JSON.parse(raw) as Record<string, unknown>;
    const out: Partial<UxFlags> = {};
    if (typeof o.simplify === 'boolean') out.simplify = o.simplify;
    if (typeof o.advancedNav === 'boolean') out.advancedNav = o.advancedNav;
    if (o.advancedDefault === 'off' || o.advancedDefault === 'on' || o.advancedDefault === 'new-off') out.advancedDefault = o.advancedDefault;
    if (typeof o.advancedSince === 'string') out.advancedSince = o.advancedSince;
    return out;
  } catch {
    return {};
  }
}

/** The flags as they apply in this browser now (build default + local override). Read at render time; cheap. */
export function uxFlags(): UxFlags {
  return { ...FLAG_DEFAULTS, ...overrides() };
}

/** Shorthand for the most used switch. */
export const simplifyOn = (): boolean => uxFlags().simplify;
