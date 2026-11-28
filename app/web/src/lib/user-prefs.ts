// UX review 2026-11-28: small per-person UI preferences (an explainer dismissed, the Advanced switch), kept in this browser and keyed
// by the signed-in person's id, so two people sharing a browser keep their own. Presentation only: nothing is sent to the server, no
// schema change. A preference that must follow a person across devices needs a server field (post-launch, UX_REVIEW_TRIAGE.md).
import { useCallback, useEffect, useState } from 'react';
import { useMe } from './queries';

const PREFIX = 'alv.pref';
const EVENT = 'alv:pref';

export const prefKey = (userId: string | null | undefined, key: string): string => `${PREFIX}.${userId || 'anon'}.${key}`;

export function readPref<T>(userId: string | null | undefined, key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined') return fallback;
    const raw = window.localStorage.getItem(prefKey(userId, key));
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writePref<T>(userId: string | null | undefined, key: string, value: T | undefined): void {
  try {
    if (typeof window === 'undefined') return;
    const k = prefKey(userId, key);
    if (value === undefined) window.localStorage.removeItem(k);
    else window.localStorage.setItem(k, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent(EVENT, { detail: k }));
  } catch {
    // storage blocked (private window, quota): the preference just does not persist
  }
}

/**
 * One preference of the signed-in person, shared live between every component that reads it (a dismissal in one place updates the
 * others). Before /api/me has answered the fallback is used, so a server render and the first client render match.
 */
export function useUserPref<T>(key: string, fallback: T): [T, (v: T | undefined) => void, string | null] {
  const me = useMe();
  const userId = me.data?.user.id ?? null;
  // read synchronously on the first client render (the signed-in app has /api/me cached by then), so a dismissed panel never
  // flashes open and nothing shifts; a server render has no window and uses the fallback
  const [value, setValue] = useState<T>(() => readPref(userId, key, fallback));
  useEffect(() => {
    setValue(readPref(userId, key, fallback));
    const k = prefKey(userId, key);
    const on = (e: Event) => {
      const d = (e as CustomEvent<string>).detail;
      if (d === k) setValue(readPref(userId, key, fallback));
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === k) setValue(readPref(userId, key, fallback));
    };
    window.addEventListener(EVENT, on);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVENT, on);
      window.removeEventListener('storage', onStorage);
    };
    // fallback is a value the caller passes inline; reading it again on every render would loop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, key]);
  const set = useCallback((v: T | undefined) => writePref(userId, key, v), [userId, key]);
  return [value, set, userId];
}
