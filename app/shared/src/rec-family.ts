// CR26-W (client report 2026-11-26, I3 "all features in the same scenario, messy"): recommendations of one family shown as one row.
//
// A family is one kind of step for many things: "Get featured on <site>" for seven sites, "Publish <keyword>" for three pages, "Improve
// the page for <search>" for two searches. The Recommendations page and the Overview show the first of a family in full and fold the rest
// under it ("6 more like this"), so a long tail of one low step never buries the rest of the list.
//
// The family is read from the id alone, so a new rule or a new card key (one card per host, per page) still groups by itself:
//   engine:<source>:<type>:<anything>  ->  engine:<source>:<type>      (the weekly reports' own actions, e.g. engine:ai_visibility:pr:*)
//   <area>:<type>:<anything>           ->  <area>:<type>                (search:striking:*, bl:lost:*, content:publish:*, ix:quality:* ...)
//   tech:<finding> and one-part ids    ->  no family                     (each audit finding and each setup step is its own row)
// A High item is never folded: it always keeps a row of its own, even inside a family.
// Pure: no I/O, used by the web app (and safe for the server).

/** The family an id belongs to, or '' when the item is a row of its own. */
export function recFamilyKey(id: string): string {
  const parts = String(id ?? '').split(':');
  if (parts[0] === 'engine') return parts.length >= 4 && parts[1] && parts[2] ? parts.slice(0, 3).join(':') : '';
  // an audit finding's key names the finding itself (tech:missing-h1, tech:page:/x): every finding is a different fix
  if (parts[0] === 'tech') return '';
  return parts.length >= 3 && parts[0] && parts[1] ? parts.slice(0, 2).join(':') : '';
}

/** One row of the list: the first item of a family (or an item on its own) and the items folded under it. */
export interface RecFamilyRow<T> {
  /** the family key, or the item's own id when it is on its own */
  key: string;
  lead: T;
  more: T[];
}

/**
 * The list as rows, in the caller's order (queue order): each family takes the place of its first item; later items of the same family
 * fold under it. High items always get a row of their own. A family of one is a plain row.
 */
export function foldRecFamilies<T extends { id: string; priority?: string }>(recs: readonly T[]): RecFamilyRow<T>[] {
  const rows: RecFamilyRow<T>[] = [];
  const at = new Map<string, number>();
  for (const r of recs) {
    const fam = r.priority === 'high' ? '' : recFamilyKey(r.id);
    const i = fam ? at.get(fam) : undefined;
    if (i != null) {
      rows[i].more.push(r);
      continue;
    }
    if (fam) at.set(fam, rows.length);
    rows.push({ key: fam || r.id, lead: r, more: [] });
  }
  return rows;
}

/** How many items a list of rows holds (leads and folded ones). */
export const recRowsCount = <T>(rows: readonly RecFamilyRow<T>[]): number => rows.reduce((n, r) => n + 1 + r.more.length, 0);

/**
 * The words that tell a family's items apart, for the fold's one line: "Get featured on a.com", "Get featured on b.ai" -> ["a.com",
 * "b.ai"]. The words every title starts with are dropped; when nothing is shared (or a title would be left empty), the titles stay whole.
 */
export function recFamilyNames(titles: readonly string[]): string[] {
  const words = titles.map((t) => String(t ?? '').trim().split(/\s+/).filter(Boolean));
  if (words.length < 2) return titles.map((t) => String(t ?? '').trim());
  let n = 0;
  while (words.every((w) => w.length > n + 1 && w[n].toLowerCase() === words[0][n].toLowerCase())) n++;
  return words.map((w) => w.slice(n).join(' '));
}

