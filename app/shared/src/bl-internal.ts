/**
 * R3-P3 (backlinks spec item 1, 2026-12-11): internal links from the pages other websites link to.
 *
 * The Backlink Monitor (v5/code/_bl_internal.js, node "BL Internal Links") ranks the client's pages by the real linking sites that land on
 * them (live, checked on the page, one per referring site; link farms, junk, the home page and pages that do not open left out) and, for the
 * top pages, suggests 3-5 links from that page to the pages that sell, chosen with the one topic rule (_link_pick.js LP.pick). The snapshot
 * keeps them in `values_json.internal` ({ at, pages }). Each suggested page becomes a site task `bl_internal:<path>` and a Recommendations
 * card `bl:internal:<path>`, done when our own check finds at least one of the suggested links on the page.
 */

export interface BacklinkedLink {
  /** the page to link to (full address) */
  target: string;
  targetTitle: string;
  /** the link text: the target page's title without the business name */
  anchor: string;
  /** a short sentence to add with the link */
  sentence: string;
}

export interface BacklinkedPage {
  url: string;
  path: string;
  title: string;
  /** distinct websites with a live, checked link to this page */
  domains: number;
  /** of them, how many links are dofollow */
  dofollow: number;
  links: BacklinkedLink[];
}

/** The engine's reading: when it was made and the pages with suggestions (null: no reading yet). */
export interface BacklinkedPagesReading {
  at: string;
  pages: BacklinkedPage[];
}

/** At most this many pages get a step and a card (the engine sends at most 3). */
export const BL_INTERNAL_PAGES_MAX = 3;
/** The step is done when our check finds at least this many of the suggested links on the page. */
export const BL_INTERNAL_MIN_FOUND = 1;
/** At most this many links per page (the engine suggests 3-5). */
export const BL_INTERNAL_LINKS_MAX = 5;

type P = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const isUrl = (u: string) => /^https?:\/\/[^/]+/i.test(u);

/** The path of an address: lower-case, no query or fragment, no trailing slash ('/' for the home page). */
export function blInternalPath(url: string): string {
  const raw = str(url).trim();
  const cut = raw.search(/[?#]/);
  const u = cut >= 0 ? raw.slice(0, cut) : raw;
  let path = (u.match(/^https?:\/\/[^/]+(\/.*)?$/i)?.[1] ?? (u.startsWith('/') ? u : '/')).toLowerCase();
  while (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
  return path || '/';
}

/** The site task key of a backlinked page. */
export const blInternalTaskKey = (url: string): string => `bl_internal:${blInternalPath(url)}`;
/** The Recommendations card id of a backlinked page (contract 13). */
export const blInternalRecId = (url: string): string => `bl:internal:${blInternalPath(url)}`;

/** The snapshot's `internal` value (engine snake_case or already parsed) as a reading; null when there is none. Pure. */
export function backlinkedPagesOf(v: unknown): BacklinkedPagesReading | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as P;
  const pages = (Array.isArray(o.pages) ? (o.pages as P[]) : [])
    .map((p): BacklinkedPage => ({
      url: str(p?.url),
      path: str(p?.path) || blInternalPath(str(p?.url)),
      title: str(p?.title),
      domains: num(p?.domains),
      dofollow: num(p?.dofollow),
      links: (Array.isArray(p?.links) ? (p.links as P[]) : [])
        .map((l) => ({ target: str(l?.target), targetTitle: str(l?.target_title ?? l?.targetTitle), anchor: str(l?.anchor), sentence: str(l?.sentence) }))
        .filter((l) => isUrl(l.target) && l.anchor)
        .slice(0, BL_INTERNAL_LINKS_MAX),
    }))
    .filter((p) => isUrl(p.url) && blInternalPath(p.url) !== '/' && p.domains > 0)
    .slice(0, BL_INTERNAL_PAGES_MAX);
  return { at: str(o.at), pages };
}

/** "3 websites link here (2 dofollow)": the count in words. */
export function backlinkedCountText(p: Pick<BacklinkedPage, 'domains' | 'dofollow'>): string {
  const n = p.domains;
  return `${n} website${n === 1 ? '' : 's'} link${n === 1 ? 's' : ''} here${p.dofollow ? ` (${p.dofollow} dofollow)` : ''}`;
}

/** The newest snapshot's suggestions, the snapshots oldest first (a run that could not make them stores null: the one before stands). Pure. */
export function backlinkedPagesOfSnapshots(snaps: readonly { values_json?: unknown }[]): BacklinkedPagesReading | null {
  for (let i = snaps.length - 1; i >= 0; i--) {
    const raw = snaps[i]?.values_json;
    let v: unknown = raw;
    if (typeof raw === 'string') {
      try {
        v = JSON.parse(raw);
      } catch {
        v = null;
      }
    }
    const internal = v && typeof v === 'object' ? (v as P).internal : null;
    if (internal && typeof internal === 'object') return backlinkedPagesOf(internal);
  }
  return null;
}
