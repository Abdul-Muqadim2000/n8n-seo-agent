import { isAutoReportSite } from './backlinks';
import { registrableDomain } from './domain';
import { plural } from './format';

// Uploaded link lists (v4.10, n8n/seo-agent/BACKLINKS_SPEC.md §3.2): the Search Console Links report exports ("Latest links", "More sample
// links", "Top linking sites") and the backlink CSVs of other tools (Ahrefs Webmaster Tools is free for a verified site; Semrush, Moz,
// Majestic exports work too). The Search Console API has no links; an upload is the only way to bring Google's own sample in.
// Columns are found by their content, not their names (Search Console names them in the account's language): the linking-page column holds
// URLs on other sites, the target column URLs on this site, a date column dates, a site column bare domains. The Backlink Monitor merges the
// latest upload of each kind into its ledger and checks the pages itself.

export type LinkImportTool = 'ahrefs' | 'semrush' | 'moz' | 'majestic' | 'csv';
export type LinkImportKind = 'gsc_latest' | 'gsc_sample' | 'gsc_sites' | LinkImportTool;
/** the link type the export gives (follow / nofollow / ugc / sponsored); '' when the file does not say. Our own check of the page wins. */
export type LinkImportRel = 'follow' | 'nofollow' | 'ugc' | 'sponsored' | '';
export interface LinkImportRowInput {
  ref_domain: string;
  from_url: string;
  to_url: string;
  anchor: string;
  links: number;
  last_crawled: string;
  /** launch gaps B1 (2026-12-16): Ahrefs Domain rating of the linking site when the export has it, else 0 */
  dr: number;
  rel: LinkImportRel;
}
/** lines left out, by reason */
export interface LinkImportSetAside {
  /** the linking page is not a web address */
  badUrl: number;
  /** a page of the site itself */
  ownSite: number;
  /** a site checker, WHOIS or "website worth" page (made for every website, nobody chose to link) */
  spam: number;
  /** the tool itself marks the link as lost */
  lost: number;
  /** more than LINK_IMPORT_PAGES_PER_DOMAIN pages of one site, or over LINK_IMPORT_MAX_ROWS */
  overLimit: number;
}
export interface LinkImportResult {
  source: LinkImportKind;
  /** the tool or report in a word or two ("Ahrefs", "Search Console") */
  tool: string;
  /** a plain-language name of what was recognised */
  label: string;
  rows: LinkImportRowInput[];
  /** lines read (without the header) */
  total: number;
  /** linking sites in the kept rows */
  domains: number;
  /** every line left out: duplicates + every set-aside reason */
  skipped: number;
  /** the same linking page (or site) more than once in the file */
  duplicates: number;
  setAside: LinkImportSetAside;
  /** kept rows that carry a Domain rating / a link type from the file */
  withDr: number;
  withRel: number;
}

export const LINK_IMPORT_MAX_ROWS = 20000;
/** the monitor checks a few pages per linking site; more add nothing but load */
export const LINK_IMPORT_PAGES_PER_DOMAIN = 5;
/** an upload older than this is a reminder to export again (the tools keep finding links; the file does not) */
export const IMPORT_FRESH_DAYS = 30;

const TOOL_NAME: Record<string, string> = { ahrefs: 'Ahrefs', semrush: 'Semrush', moz: 'Moz', majestic: 'Majestic', csv: 'Backlink file', gsc: 'Search Console' };
/** uploads of one tool share a slot; the three Search Console reports are one tool */
export const importGroup = (source: string): string => (String(source || '').startsWith('gsc') ? 'gsc' : String(source || 'csv'));
/**
 * launch-gaps review L2: before the per-tool slots (B1, 2026-12-16) EVERY upload was stored as `csv` and the next upload replaced it. An upload
 * of a named tool now also removes `csv` rows imported before this date (they were that one shared slot), and a `csv` slot older than a
 * named tool's newest upload is never a "fresh export" reminder (no upload of a named tool could ever clear it).
 */
export const LEGACY_CSV_BEFORE = '2026-12-16T00:00:00.000Z';
/** a named tool's upload (Ahrefs, Semrush, Moz, Majestic): not the generic file, not Search Console */
export const isNamedToolSource = (source: string): boolean => !['csv', 'gsc'].includes(importGroup(source));
/** "Ahrefs", "Search Console", "Backlink file" (older uploads stored as `csv`) */
export const importToolName = (source: string): string => TOOL_NAME[importGroup(source)] ?? 'Backlink file';

/**
 * Launch gaps B1 (2026-12-16): the bytes of an uploaded file as text. Ahrefs and Excel save "CSV" as UTF-16 (often tab separated), with or
 * without a byte order mark; other tools save UTF-8 with a BOM, or Windows-1252. Read with `File.arrayBuffer()`, never `File.text()` (which
 * assumes UTF-8 and turned a UTF-16 export into a column of unreadable characters).
 */
export function decodeImportBytes(input: Uint8Array | ArrayBuffer): string {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  const le = (x: Uint8Array) => new TextDecoder('utf-16le').decode(x);
  // big-endian: swap each pair and read it as little-endian (no ICU table needed)
  const be = (x: Uint8Array) => {
    const y = new Uint8Array(x.length - (x.length % 2));
    for (let i = 0; i + 1 < x.length; i += 2) {
      y[i] = x[i + 1]!;
      y[i + 1] = x[i]!;
    }
    return le(y);
  };
  let text: string;
  if (b[0] === 0xff && b[1] === 0xfe) text = le(b.subarray(2));
  else if (b[0] === 0xfe && b[1] === 0xff) text = be(b.subarray(2));
  else if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) text = new TextDecoder('utf-8').decode(b.subarray(3));
  else {
    // no mark: plain-ASCII text in UTF-16 has a zero byte in every pair (after the letter in little-endian, before it in big-endian)
    const n = Math.min(b.length, 4096) & ~1;
    let even = 0;
    let odd = 0;
    for (let i = 0; i < n; i += 2) {
      if (b[i] === 0) even++;
      if (b[i + 1] === 0) odd++;
    }
    const pairs = n / 2;
    if (pairs >= 2 && odd > pairs * 0.3 && even < pairs * 0.05) text = le(b);
    else if (pairs >= 2 && even > pairs * 0.3 && odd < pairs * 0.05) text = be(b);
    else {
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(b);
      } catch {
        try {
          text = new TextDecoder('windows-1252').decode(b);
        } catch {
          text = new TextDecoder('utf-8').decode(b);
        }
      }
    }
  }
  return text.replace(/^\uFEFF/, '');
}

/** RFC 4180 CSV with the delimiter detected (comma, semicolon or tab), a BOM and CRLF tolerated. */
export function parseCsv(text: string): string[][] {
  let src = text.replace(/^\uFEFF/, '');
  // Excel's "sep=;" first line names the delimiter (launch gaps B1)
  const sep = src.match(/^sep=(.)\r?\n/i);
  if (sep) src = src.slice(sep[0].length);
  // R-A21: the delimiter is guessed from the first line that has one (an export can start with a title line holding none)
  const head = src.split(/\r?\n/, 6);
  const first = head.find((l) => [',', ';', '\t'].some((d) => l.includes(d))) ?? head[0] ?? '';
  const delim = sep ? sep[1]! : [',', ';', '\t'].map((d) => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const out: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === delim) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((c) => c.trim() !== '')) out.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) out.push(row);
  return out;
}

const URL_RE = /^https?:\/\/[^\s/]+/i;
const DOMAIN_RE = /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i;
const hostOf = (u: string) => (u.match(/^https?:\/\/(?:[^@/?#]*@)?([^/?#:]+)/i)?.[1] ?? '').toLowerCase().replace(/^www\./, '');
const sameSite = (host: string, domain: string) => !!host && (host === domain || host.endsWith('.' + domain));
const MONTHS: Record<string, string> = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };

/** A date in the forms the exports use ("2026-09-28", "Sep 28, 2026", "28 Sep 2026", "28/09/2026") as YYYY-MM-DD, else ''. */
export function importDate(v: string): string {
  const s = v.trim();
  // R-A5 (review 2026-10-23): every reading is checked against the calendar ('10/22/2026' read day-first is not a day: '')
  const real = (d: string) => {
    const [y, mo, da] = d.split('-').map(Number);
    return mo! >= 1 && mo! <= 12 && da! >= 1 && da! <= new Date(Date.UTC(y!, mo!, 0)).getUTCDate() ? d : '';
  };
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return real(`${m[1]}-${m[2]}-${m[3]}`);
  m = s.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/);
  if (m && MONTHS[m[1]!.toLowerCase()]) return real(`${m[3]}-${MONTHS[m[1]!.toLowerCase()]}-${m[2]!.padStart(2, '0')}`);
  m = s.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]*\.? (\d{4})$/);
  if (m && MONTHS[m[2]!.toLowerCase()]) return real(`${m[3]}-${MONTHS[m[2]!.toLowerCase()]}-${m[1]!.padStart(2, '0')}`);
  m = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/);
  if (m) return real(`${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`);
  return '';
}

/**
 * MKT I3 (2026-10-27, mismatch audit): the hosts of the file's own "linked TO" column (target, URL to, destination, linked page), whoever's
 * website they are. parseLinkImport keeps a row with an empty target when that column is another website's, so a file exported for
 * another site would credit its links to this one; the server warns before loading it. [] when the file has no such column.
 */
export function importTargetHosts(text: string): string[] {
  const grid = parseCsv(text);
  if (grid.length < 2) return [];
  const i = grid[0]!.findIndex((h) => /target|url to|to url|destination|linked page/.test(h.trim().toLowerCase()));
  if (i < 0) return [];
  return grid
    .slice(1, 501)
    .map((r) => hostOf((r[i] ?? '').trim()))
    .filter(Boolean);
}

/** a header as words: "SourceURL" -> "source url", "Domain Rating (DR)" -> "domain rating dr", "FlagNoFollow" -> "flag no follow" */
const headerWords = (h: string) =>
  h
    .replace(/^﻿/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Which tool wrote the file, from its header names (the exports name their columns in English). '' = Search Console or unknown. */
export function importToolOf(headers: readonly string[]): LinkImportTool | '' {
  const k = new Set(headers.map(headerWords));
  const has = (...names: string[]) => names.some((x) => k.has(x));
  if (has('referring page url', 'referring page title') || (has('domain rating', 'dr') && has('ur', 'url rating')) || (has('domain rating') && has('dofollow ref domains', 'links to target'))) return 'ahrefs';
  if (has('trust flow', 'citation flow', 'source trust flow', 'source citation flow', 'flag no follow', 'first indexed date', 'target trust flow')) return 'majestic';
  if (has('page ascore', 'domain ascore', 'ascore', 'page as', 'domain as')) return 'semrush';
  if (has('domain authority', 'page authority', 'da', 'pa', 'linking domains to domain')) return 'moz';
  if (has('domain rating', 'dr')) return 'ahrefs';
  return '';
}

const TRUE_RE = /^(true|yes|y|1|\+|x|nofollow|no follow|ugc|sponsored)$/i;
const FALSE_RE = /^(false|no|n|0|-)$/i;

/** whether a "Lost" cell says the tool saw the link go (a date or a yes; text such as "Not lost" or "-" is not) */
const lostCell = (v: string) => {
  const t = v.trim();
  return !!t && !FALSE_RE.test(t) && (TRUE_RE.test(t) || !!importDate(t) || /^\d{4}-\d{2}-\d{2}/.test(t));
};

/**
 * Reads an uploaded link list for `domain` (the site's bare domain). Throws an Error with a message for the person when the file is not a
 * list of links to the site (e.g. the "Top linked pages" table, which lists only your own pages).
 * Launch gaps B1 (2026-12-16): the tool is named from the headers (Ahrefs, Semrush, Moz, Majestic; Search Console by its tables), its
 * Domain rating and link type (Nofollow / UGC / Sponsored / Type columns) are kept, links it marks lost are set aside, and every line left
 * out is counted by reason.
 */
export function parseLinkImport(text: string, domain: string): LinkImportResult {
  const site = domain.toLowerCase().replace(/^www\./, '');
  const grid = parseCsv(text);
  if (grid.length < 2) throw new Error('The file has no rows. Export the table as CSV (Search Console: Links > Export external links > Latest links > Download CSV; Ahrefs: Backlinks > Export).');
  const header = grid[0]!.map((h) => h.trim());
  const body = grid.slice(1);
  const toolOf = importToolOf(header);
  const cols = header.map((h, i) => {
    const vals = body.slice(0, 500).map((r) => (r[i] ?? '').trim()).filter(Boolean);
    const n = vals.length || 1;
    const urls = vals.filter((v) => URL_RE.test(v));
    return {
      i,
      h: h.toLowerCase(),
      k: headerWords(h),
      url: urls.length / n,
      own: urls.length ? urls.filter((u) => sameSite(hostOf(u), site)).length / urls.length : 0,
      date: vals.filter((v) => importDate(v)).length / n,
      dom: vals.filter((v) => DOMAIN_RE.test(v.replace(/^www\./i, ''))).length / n,
      num: vals.filter((v) => /^[\d.,\s]+$/.test(v)).length / n,
    };
  });
  type Col = (typeof cols)[number];
  const named = (re: RegExp, c: Col) => re.test(c.h) || re.test(c.k);
  const byName = (re: RegExp, ok: (c: Col) => boolean) => cols.find((c) => named(re, c) && ok(c));
  const exact = (re: RegExp) => cols.find((c) => re.test(c.k));
  const linking =
    byName(/linking page|referring page|source url|url from|from url|backlink url|referring url|linking url|^url$|^page url$/, (c) => c.url >= 0.5 && c.own < 0.5) ??
    [...cols].filter((c) => c.url >= 0.6 && c.own < 0.5).sort((a, b) => b.url - a.url)[0];
  const target = byName(/target|url to|to url|destination|linked page/, (c) => c.url >= 0.5 && c.own >= 0.5) ?? cols.find((c) => c !== linking && c.url >= 0.6 && c.own >= 0.6);
  const anchorCol = cols.find((c) => named(/anchor|link text|linking text/, c) && !/context/.test(c.k));
  // the newest sighting first (Ahrefs and Semrush have both "First seen" and "Last seen")
  const dateCol =
    [/last seen|last crawled|last checked|last found/, /^date$|crawled|date/, /first seen|first indexed|first found/].map((re) => byName(re, (c) => c.date >= 0.5 && !/lost/.test(c.k))).find(Boolean) ??
    cols.find((c) => c.date >= 0.8 && !/lost/.test(c.k));
  // Ahrefs' own authority score of the linking site (never another tool's: Moz DA, Semrush AS and Majestic TF are other scales)
  const drCol = toolOf === 'ahrefs' || !toolOf ? exact(/^(domain rating|dr|domain rating dr)$/) : undefined;
  const nofollowCol = exact(/^(nofollow|no follow|flag no follow|is nofollow)$/);
  const ugcCol = exact(/^(ugc|flag ugc|is ugc)$/);
  const sponsoredCol = exact(/^(sponsored|flag sponsored|is sponsored)$/);
  const typeCol = exact(/^(link type|rel|link rel|follow|follow type|type|link attributes|attributes|link attribute)$/);
  const lostCol = exact(/^(lost|lost link|date lost|lost date|flag deleted|deleted)$/);
  const cell = (r: string[], c: Col | undefined) => (c ? (r[c.i] ?? '').trim() : '');
  const relOf = (r: string[]): LinkImportRel => {
    if (TRUE_RE.test(cell(r, sponsoredCol))) return 'sponsored';
    if (TRUE_RE.test(cell(r, ugcCol))) return 'ugc';
    if (TRUE_RE.test(cell(r, nofollowCol))) return 'nofollow';
    const t = cell(r, typeCol).toLowerCase();
    if (/sponsored/.test(t)) return 'sponsored';
    if (/\bugc\b/.test(t)) return 'ugc';
    if (/no[ -]?follow/.test(t)) return 'nofollow';
    if (/^(do[ -]?)?follow$/.test(t)) return 'follow';
    if (nofollowCol && FALSE_RE.test(cell(r, nofollowCol))) return 'follow';
    return '';
  };
  const drOf = (r: string[]) => {
    const v = Number(cell(r, drCol).replace(',', '.'));
    return Number.isFinite(v) && v > 0 && v <= 100 ? Math.round(v * 10) / 10 : 0;
  };
  const spamLike = (host: string, fromUrl: string) => isAutoReportSite({ refDomain: host, kind: 'web', fromUrl, linkType: '', verify: '', sources: ['import'], spamScore: 0, visits: 0 });
  const setAside: LinkImportSetAside = { badUrl: 0, ownSite: 0, spam: 0, lost: 0, overLimit: 0 };
  const rowsOut: LinkImportRowInput[] = [];
  let source: LinkImportKind;
  let label: string;
  if (linking) {
    const tool = !!toolOf || !!anchorCol || !!target || cols.some((c) => /domain rating|\bdr\b|authority|trust flow|nofollow|first seen/.test(c.h));
    source = toolOf || (tool ? 'csv' : dateCol ? 'gsc_latest' : 'gsc_sample');
    label = source === 'gsc_latest' ? 'Search Console "Latest links"' : source === 'gsc_sample' ? 'Search Console "More sample links"' : source === 'csv' ? 'a backlink export' : `${importToolName(source)} backlinks export`;
    for (const r of body) {
      const from = (r[linking.i] ?? '').trim();
      const host = hostOf(from);
      if (!URL_RE.test(from) || !host) {
        setAside.badUrl++;
        continue;
      }
      if (sameSite(host, site)) {
        setAside.ownSite++;
        continue;
      }
      if (lostCol && lostCell(cell(r, lostCol))) {
        setAside.lost++;
        continue;
      }
      if (spamLike(host, from)) {
        setAside.spam++;
        continue;
      }
      const to = target ? (r[target.i] ?? '').trim() : '';
      rowsOut.push({ ref_domain: host, from_url: from.slice(0, 500), to_url: sameSite(hostOf(to), site) ? to.slice(0, 500) : '', anchor: anchorCol ? (r[anchorCol.i] ?? '').trim().slice(0, 160) : '', links: 0, last_crawled: dateCol ? importDate(r[dateCol.i] ?? '') : '', dr: drOf(r), rel: relOf(r) });
    }
  } else {
    const siteCol = byName(/site|domain|referring domain|root domain/, (c) => c.dom >= 0.5) ?? cols.find((c) => c.dom >= 0.7);
    if (!siteCol) {
      const ownPages = cols.find((c) => c.url >= 0.6 && c.own >= 0.6);
      throw new Error(
        ownPages
          ? 'This table lists your own pages ("Top linked pages"), not the sites that link to you. Export "Latest links", "More sample links" or "Top linking sites" instead.'
          : 'No column of linking pages or linking sites was found. Upload a CSV with the pages (URLs) that link to ' + site + '.',
      );
    }
    source = toolOf || 'gsc_sites';
    label = toolOf ? `${importToolName(toolOf)} export of linking sites` : 'Search Console "Top linking sites"';
    // the count of links: a column named for it first (a tool's authority column is numeric too)
    const countCol =
      cols.find((c) => c !== siteCol && c !== drCol && c.num >= 0.8 && /links to target|^backlinks$|linking pages|^links$|external links|total links|backlinks to/.test(c.k)) ??
      cols.find((c) => c !== siteCol && c !== drCol && c.num >= 0.8 && !/rating|authority|ascore|flow|score|rank|traffic|^dr$|^ur$|^da$|^pa$/.test(c.k));
    for (const r of body) {
      const d = (r[siteCol.i] ?? '').trim().toLowerCase().replace(/^www\./, '');
      if (!DOMAIN_RE.test(d)) {
        setAside.badUrl++;
        continue;
      }
      if (sameSite(d, site)) {
        setAside.ownSite++;
        continue;
      }
      if (lostCol && lostCell(cell(r, lostCol))) {
        setAside.lost++;
        continue;
      }
      if (spamLike(d, '')) {
        setAside.spam++;
        continue;
      }
      rowsOut.push({ ref_domain: d, from_url: '', to_url: '', anchor: '', links: countCol ? Number(String(r[countCol.i] ?? '').replace(/[^\d.]/g, '')) || 0 : 0, last_crawled: dateCol ? importDate(r[dateCol.i] ?? '') : '', dr: drOf(r), rel: '' });
    }
  }
  // a few pages per linking site, newest first; at most LINK_IMPORT_MAX_ROWS
  const perDomain = new Map<string, number>();
  const kept: LinkImportRowInput[] = [];
  const seen = new Set<string>();
  let duplicates = 0;
  for (const r of [...rowsOut].sort((a, b) => b.last_crawled.localeCompare(a.last_crawled))) {
    const key = r.from_url || r.ref_domain;
    if (seen.has(key)) {
      duplicates++;
      continue;
    }
    seen.add(key);
    const n = perDomain.get(r.ref_domain) ?? 0;
    if (n >= LINK_IMPORT_PAGES_PER_DOMAIN || kept.length >= LINK_IMPORT_MAX_ROWS) {
      setAside.overLimit++;
      continue;
    }
    perDomain.set(r.ref_domain, n + 1);
    kept.push(r);
  }
  if (!kept.length) throw new Error('No link to ' + site + ' from another site was found in the file.');
  const skipped = duplicates + Object.values(setAside).reduce((a, b) => a + b, 0);
  return {
    source,
    tool: importToolName(source),
    label,
    rows: kept,
    total: body.length,
    domains: perDomain.size,
    skipped,
    duplicates,
    setAside,
    withDr: kept.filter((r) => r.dr > 0).length,
    withRel: kept.filter((r) => r.rel).length,
  };
}

/** What the upload adds to the link list the monitor already keeps (the ledger), by linking website (registrable domain). */
export interface ImportAgainstLedger {
  /** linking websites the list does not have yet */
  newDomains: number;
  /** linking websites already in the list */
  knownDomains: number;
  /** of the known ones, how many each source had already reported (a website reported by two sources counts in both) */
  knownBySource: Record<string, number>;
}
export function importAgainstLedger(rows: readonly { ref_domain: string }[], ledger: readonly { ref_domain?: unknown; sources?: unknown }[]): ImportAgainstLedger {
  const key = (h: unknown) => registrableDomain(String(h ?? '').toLowerCase().replace(/^www\./, ''));
  const known = new Map<string, string[]>();
  for (const r of ledger) {
    const k = key(r.ref_domain);
    if (!k) continue;
    const src = String(r.sources ?? '').split(',').map((x) => x.trim()).filter(Boolean);
    known.set(k, [...new Set([...(known.get(k) ?? []), ...src])]);
  }
  const sites = new Set(rows.map((r) => key(r.ref_domain)).filter(Boolean));
  const out: ImportAgainstLedger = { newDomains: 0, knownDomains: 0, knownBySource: {} };
  for (const k of sites) {
    const src = known.get(k);
    if (!src) {
      out.newDomains++;
      continue;
    }
    out.knownDomains++;
    for (const x of src) out.knownBySource[x] = (out.knownBySource[x] ?? 0) + 1;
  }
  return out;
}

/** One upload older than IMPORT_FRESH_DAYS: the newest upload of its tool (the three Search Console reports count as one). */
export interface StaleImport {
  group: string;
  name: string;
  importedAt: string;
  days: number;
}
/**
 * Launch gaps B1 (2026-12-16): the tools whose newest upload is older than IMPORT_FRESH_DAYS, oldest first. Only tools the company has
 * uploaded before are named (nothing for a site that never uploaded). The Backlinks page and the recommendations share it.
 */
export function staleImports(imports: readonly { source: string; importedAt: string }[], now: number = Date.now()): StaleImport[] {
  const latest = new Map<string, string>();
  for (const i of imports) {
    const g = importGroup(i.source);
    if (String(i.importedAt || '') > (latest.get(g) ?? '')) latest.set(g, String(i.importedAt));
  }
  const newestNamed = [...latest].filter(([g]) => isNamedToolSource(g)).reduce((m, [, at]) => (at > m ? at : m), '');
  return [...latest]
    .filter(([group, importedAt]) => !(group === 'csv' && newestNamed && importedAt < newestNamed))   // L2: an old shared slot a named tool's upload replaced
    .map(([group, importedAt]) => ({ group, name: importToolName(group), importedAt, days: Math.floor((now - Date.parse(importedAt)) / 864e5) }))
    .filter((x) => Number.isFinite(x.days) && x.days > IMPORT_FRESH_DAYS)
    .sort((a, b) => b.days - a.days);
}

/** The reminder's words, the same on the Backlinks page and in the recommendations. */
export function freshExportText(stale: readonly StaleImport[]): { title: string; detail: string } | null {
  if (!stale.length) return null;
  const names = stale.map((x) => x.name);
  const list = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  const ages = stale.map((x) => `${x.name}: ${x.days} days`).join(', ');
  return {
    title: `Upload a fresh export from ${list}`,
    detail:
      stale.length === 1
        ? `Your last ${stale[0]!.name} upload is ${stale[0]!.days} days old, so links found since then are not in your list. Export the same report again and upload it on the Backlinks page: it replaces the old file and the next check reads it.`
        : `Your last uploads are more than ${IMPORT_FRESH_DAYS} days old (${ages}), so links found since then are not in your list. Export the same reports again and upload them on the Backlinks page: each replaces its old file and the next check reads them.`,
  };
}

/** the ledger's source keys in words (the Backlinks page uses the same names) */
const LEDGER_SOURCE_NAME: Record<string, string> = { dfs: 'DataForSEO', bing: 'Bing', gsc: 'Search Console', ga4: 'GA4 visits', cc: 'Common Crawl', wiki: 'Wikipedia', hn: 'Hacker News', news: 'News', web: 'Web search', import: 'an earlier upload' };

/**
 * Launch gaps B1 (2026-12-16): what an upload did, in short plain sentences for the upload dialog: rows read and links saved, new and
 * known linking websites (known ones by the source that had them), duplicates, every reason a row was set aside, and what the file kept.
 */
export function importSummaryLines(r: {
  tool?: string; label: string; rows: number; domains: number; total: number; duplicates?: number;
  setAside?: Partial<LinkImportSetAside>; newDomains?: number | null; knownDomains?: number | null; knownBySource?: Record<string, number>;
  withDr?: number; withRel?: number; detailsSaved?: boolean;
}): string[] {
  const out: string[] = [];
  out.push(`${plural(r.total, 'row')} read from your ${r.tool && r.tool !== 'Backlink file' ? r.tool + ' file' : 'file'}: ${plural(r.rows, 'link')} from ${plural(r.domains, 'linking website')} saved. They join your list on the next backlink check, where we open each page ourselves.`);
  if (r.newDomains != null && r.knownDomains != null) {
    const by = Object.entries(r.knownBySource ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${LEDGER_SOURCE_NAME[k] ?? k} ${n}`);
    out.push(`${plural(r.newDomains, 'linking website')} ${r.newDomains === 1 ? 'is' : 'are'} new to your list; ${plural(r.knownDomains, 'website')} ${r.knownDomains === 1 ? 'was' : 'were'} already in it${by.length ? ` (found before by ${by.join(', ')})` : ''}.`);
  }
  if (r.duplicates) out.push(`${plural(r.duplicates, 'row')} appeared twice in the file and ${r.duplicates === 1 ? 'was' : 'were'} counted once.`);
  const a = r.setAside ?? {};
  const why = [
    a.ownSite ? `${plural(a.ownSite, 'page')} of your own website` : '',
    a.lost ? `${plural(a.lost, 'link')} the tool itself marks as lost` : '',
    a.spam ? `${plural(a.spam, 'site report or WHOIS page')} (made for every website; Google ignores them)` : '',
    a.badUrl ? `${plural(a.badUrl, 'row')} without a web address` : '',
    a.overLimit ? `${plural(a.overLimit, 'more page')} from websites already listed 5 times (we check up to 5 pages per website)` : '',
  ].filter(Boolean);
  if (why.length) out.push(`Set aside: ${why.join('; ')}.`);
  if (r.detailsSaved && (r.withDr || r.withRel))
    out.push(`Kept from the file: ${[r.withDr ? `Domain rating on ${plural(r.withDr, 'link')}` : '', r.withRel ? `the link type (follow, nofollow, ugc, sponsored) on ${plural(r.withRel, 'link')}` : ''].filter(Boolean).join(' and ')}. Our own check of each page has the last word on the link type.`);
  return out;
}
