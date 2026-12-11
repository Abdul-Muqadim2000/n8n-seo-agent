/**
 * TR28-F H17 (tester report 2026-11-28, devaicon.com): ONE redirect plan per website.
 *
 * Several places tell a client to redirect one address to another: the merge step on the Pipeline (`indexing:merge`, from the one
 * consolidation), the "broken page with links" steps (`redirect:<path>`) and Index coverage's per-page advice for a page whose improved
 * version went live at another address. Each was right on its own reading, but nobody compared them: on devaicon.com the Pipeline said
 * "redirect /x-2 to /x" while Indexing said "redirect /x to /x-2" (a stale engine reading of an improvement published at a copy address).
 * Following both makes a redirect loop on the live website.
 *
 * Every piece of redirect advice now passes this plan, in the order of authority (the Pipeline's merge step first, then the broken-page
 * steps, then Index coverage's advice). A piece of advice is never given when:
 *  - it points an address at itself (bare and www, a trailing slash are one page);
 *  - the address already has other advice (one address, one target);
 *  - following it with the redirects the website already serves and the advice already given comes back to the address (a loop,
 *    the opposite pair included).
 * A redirect into an address that itself redirects is advised straight to the end of the chain (`to` is the end, `via` the address the
 * source named), so the client never builds a chain. Pure.
 */
import { improveStateOf, INDEX_CAUSE_INFO, indexPath, samePageUrl } from './indexing';
import type { IndexPageRow } from './tables';

/** Where a piece of redirect advice comes from, in order of authority (the first wins a conflict). */
export type RedirectSource = 'merge' | 'reclaim' | 'index_moved' | 'wayback';
/** R3-P1 (backlinks round 3): `wayback` = an old address of ours the Link Builder found in the Wayback Machine that now answers 404 (its
 *  closest-page guess is the weakest evidence, so it comes last) */
export const REDIRECT_SOURCE_ORDER: readonly RedirectSource[] = ['merge', 'reclaim', 'index_moved', 'wayback'];

export interface RedirectAdvice {
  from: string;
  to: string;
  source: RedirectSource;
}
export type RedirectRefusal = 'self' | 'conflict' | 'loop';
export interface RedirectPlan {
  /** the advice given, `to` = the end of any chain, `via` = the address the source named when it differs */
  advised: (RedirectAdvice & { via?: string })[];
  /** `against`: the advice or served redirect it clashes with; `served`: that one is a redirect the website answers today */
  refused: (RedirectAdvice & { reason: RedirectRefusal; against?: string; served?: boolean })[];
}

/** The key of a page: host without www., no scheme, no trailing slash, no fragment (the rule of `samePageUrl`). */
export function redirectKey(u: string): string {
  const x = String(u ?? '').trim().replace(/#.*$/, '');
  const m = x.match(/^https?:\/\/(?:www\.)?([^/?#]+)(\/[^?#]*)?(\?[^#]*)?$/i);
  if (!m) return x.toLowerCase();
  let path = m[2] ?? '/';
  while (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
  return `${m[1].toLowerCase()}${path}${m[3] ?? ''}`;
}

const MAX_HOPS = 20;

/**
 * The plan of one website. `advice` in any order (sorted by authority here, stable inside one source); `served`: the redirects the website
 * answers today (our own readings: Index coverage's final address, the merge step's pairs our daily check found done, Page Watch moves).
 */
export function redirectPlan(advice: readonly RedirectAdvice[], served: readonly { from: string; to: string }[] = []): RedirectPlan {
  const live = new Map<string, string>();
  for (const s of served) {
    const a = redirectKey(s.from), b = redirectKey(s.to);
    if (a && b && a !== b && !live.has(a)) live.set(a, s.to);
  }
  const given = new Map<string, string>();
  // the advice wins over what the site serves today (the client is asked to change it); otherwise what the site serves
  const next = (k: string): string | undefined => given.get(k) ?? live.get(k);
  const endOf = (u: string): { end: string; loops: boolean } => {
    let cur = u;
    const seen = new Set<string>([redirectKey(u)]);
    for (let i = 0; i < MAX_HOPS; i++) {
      const n = next(redirectKey(cur));
      if (!n) return { end: cur, loops: false };
      const k = redirectKey(n);
      if (seen.has(k)) return { end: cur, loops: true };
      seen.add(k);
      cur = n;
    }
    return { end: cur, loops: true };
  };
  const rank = (s: RedirectSource) => REDIRECT_SOURCE_ORDER.indexOf(s);
  const ordered = advice
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => String(a.from ?? '').trim() && String(a.to ?? '').trim())
    .sort((x, y) => rank(x.a.source) - rank(y.a.source) || x.i - y.i)
    .map(({ a }) => a);
  const accepted: RedirectAdvice[] = [];
  const refused: RedirectPlan['refused'] = [];
  for (const a of ordered) {
    const f = redirectKey(a.from), t = redirectKey(a.to);
    if (f === t) {
      refused.push({ ...a, reason: 'self' });
      continue;
    }
    const had = given.get(f);
    if (had !== undefined) {
      if (redirectKey(had) !== t) refused.push({ ...a, reason: 'conflict', against: had });
      continue;   // the same advice twice is one piece of advice
    }
    // would the new hop come back to `from`? (the opposite pair, or a longer cycle through served redirects and other advice)
    let cur = a.to, loops = false;
    const seen = new Set<string>([t]);
    for (let i = 0; i < MAX_HOPS; i++) {
      if (redirectKey(cur) === f) {
        loops = true;
        break;
      }
      const n = next(redirectKey(cur));
      if (!n || seen.has(redirectKey(n))) break;
      seen.add(redirectKey(n));
      cur = n;
    }
    if (loops) {
      const back = given.get(t) ?? live.get(t) ?? '';
      refused.push({ ...a, reason: 'loop', ...(back ? { against: back, served: !given.has(t) } : {}) });
      continue;
    }
    given.set(f, a.to);
    accepted.push(a);
  }
  const advised = accepted.map((a) => {
    const { end } = endOf(a.to);
    return samePageUrl(end, a.to) ? { ...a } : { ...a, to: end, via: a.to };
  });
  return { advised, refused };
}

/** The plan advises `from` -> `to` (or `to` lies on the advised chain). */
export function planAdvises(plan: RedirectPlan, from: string, to: string): boolean {
  return plan.advised.some((a) => samePageUrl(a.from, from) && (samePageUrl(a.to, to) || (!!a.via && samePageUrl(a.via, to))));
}

/** Why the plan did not give `from` -> `to`, null when it did (or never saw it). */
export function planRefusal(plan: RedirectPlan, from: string, to: string): RedirectPlan['refused'][number] | null {
  return plan.refused.find((r) => samePageUrl(r.from, from) && samePageUrl(r.to, to)) ?? null;
}

/** The redirects a website serves today, from the readings the app has (each optional). Pure. */
export function servedRedirectsOf(o: {
  /** Index coverage rows: our newest read of the address ended on another page */
  index?: readonly { url?: unknown; final_url?: unknown }[];
  /** the merge step's pairs our daily check found redirected */
  done?: readonly { from: string; to: string }[];
  /** Page Watch moves */
  pageWatch?: readonly { url?: unknown; moved_to?: unknown }[];
}): { from: string; to: string }[] {
  const S = (v: unknown) => String(v ?? '').trim();
  const out: { from: string; to: string }[] = [];
  for (const r of o.index ?? []) if (S(r.final_url) && !samePageUrl(S(r.final_url), S(r.url))) out.push({ from: S(r.url), to: S(r.final_url) });
  for (const p of o.done ?? []) if (S(p.from) && S(p.to)) out.push({ from: p.from, to: p.to });
  for (const r of o.pageWatch ?? []) if (S(r.moved_to) && !samePageUrl(S(r.moved_to), S(r.url))) out.push({ from: S(r.url), to: S(r.moved_to) });
  return out;
}

/** The words for a page whose own redirect advice the plan refused because another step already decides the pair. */
export function refusedRedirectNote(r: Pick<RedirectPlan['refused'][number], 'from' | 'to' | 'reason' | 'against' | 'served'>): string {
  const from = indexPath(r.from), to = indexPath(r.to);
  if (r.reason === 'loop' && r.served) return `Keep this address. ${to} already redirects to it, so a redirect from here to ${to} would send visitors and Google in a circle.`;
  if (r.reason === 'loop') return `Keep this address. Your Pipeline step asks you to redirect ${to} here, so do not redirect this page to ${to}: the two redirects would send visitors and Google in a circle.`;
  if (r.reason === 'conflict' && r.against) return `Your Pipeline step already says where ${from} should go: ${indexPath(r.against)}. Follow that step only.`;
  return '';
}

/** Index coverage's own redirect advice: each page whose improved version went live at another address ('moved'). */
export function indexMovedAdviceOf(rows: readonly Partial<IndexPageRow>[]): RedirectAdvice[] {
  return rows.filter((r) => improveStateOf(r) === 'moved').map((r) => ({ from: String(r.url ?? '').trim(), to: String(r.improved_to ?? '').trim(), source: 'index_moved' as const }));
}

const MOVED_NOTE = /went live at .*Redirect this address/i;
/**
 * Index coverage rows after the plan: a page whose "redirect this page to its improved version" the plan refused is not that page any more
 * (no improvement elsewhere, the cause's own action, a note that agrees with the Pipeline step). Rows are copied only when they change.
 */
export function withRedirectPlan<R extends Partial<IndexPageRow>>(rows: readonly R[], plan: RedirectPlan): R[] {
  return rows.map((r) => {
    if (improveStateOf(r) !== 'moved') return r;
    const no = planRefusal(plan, String(r.url ?? ''), String(r.improved_to ?? ''));
    if (!no) return r;
    const cause = String(r.cause ?? '');
    const own = (INDEX_CAUSE_INFO as Record<string, { action?: string } | undefined>)[cause]?.action;
    const note = String(r.note ?? '');
    return {
      ...r,
      improved_at: '',
      improved_to: '',
      ...(own && String(r.action ?? '') === 'site_fix' ? { action: own } : {}),
      note: MOVED_NOTE.test(note) || !note.trim() ? `${refusedRedirectNote(no)} ${cause && (INDEX_CAUSE_INFO as Record<string, { meaning?: string } | undefined>)[cause]?.meaning ? (INDEX_CAUSE_INFO as Record<string, { meaning: string }>)[cause].meaning : ''}`.trim() : note,
    };
  });
}
