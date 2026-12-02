/**
 * LT-TR-F2 / LT-TR-F1 (launch test 2026-12-01, devaicon.com): a weekly report is a snapshot, but Search & traffic showed its alerts and its
 * steps as this week's. The report of 27 Nov 01:19 UTC said "Page not indexed: /services/ai-app-development-companies (Crawled - currently
 * not indexed)" while Google's inspection of 28 Nov said "Submitted and indexed" (Indexing: in Google 28 Nov; Rankings: #10), and it said
 * "Link to /services/ai-app-development-companies-2 ... Google does not know this URL yet" for an address that now redirects to the main page
 * (the redirect plan). Each line of a stored report is read against the newest reading of the page it names: a line a newer reading settles
 * keeps its text and says what changed since (`sinceReport`), so no screen gives it as a step to take today. Pure.
 */
import { dayText } from './ladders';
import { samePageUrl } from './indexing';
import type { IndexPageRow } from './tables';

/** The engine joins a report's alerts with " | " and stores at most 500 characters, so the last one can be cut. */
const ENGINE_ALERTS_MAX = 500;

/** A stored report's alerts, one per line; a last alert cut by the 500-character store is left out (`cut`). Pure. */
export function engineAlertsOf(raw: string | null | undefined): { items: string[]; cut: boolean } {
  const text = String(raw ?? '');
  const items = text
    .split(/\s+\|\s+|\n+/)
    .map((x) => x.trim())
    .filter(Boolean);
  const last = items[items.length - 1] ?? '';
  const cut = text.length >= ENGINE_ALERTS_MAX && items.length > 0 && !/[).!?]$/.test(last);
  return { items: cut ? items.slice(0, -1) : items, cut };
}

/** Words of a line about a page not being in Google, or about getting Google to read it. */
const NOT_IN_GOOGLE = /not indexed|not in google|unknown to google|does not know this url|request indexing|discovered - currently|crawled - currently/i;
const URL_RE = /https?:\/\/[^\s)"'<>|,]+/i;

const pathOf = (u: string): string => (u.match(/^https?:\/\/[^/?#]+(\/[^?#]*)?/i)?.[1] ?? '') || '/';

/**
 * What a newer reading of the page a report line names says since the report ('' = nothing settles it): the address redirects now (our own
 * fetch: Index coverage's final address), or the page is in Google now (Google's inspection after the report, or a sighting in Google's own
 * results after Google's last read: the rows given here already carry withResultsSightings). The page is the first address in the line. Pure.
 */
export function sinceReport(line: string, reportAt: string, pages: readonly Partial<IndexPageRow>[]): string {
  const url = (String(line ?? '').match(URL_RE)?.[0] ?? '').replace(/[.;:]+$/, '');
  if (!url) return '';
  const row = pages.find((p) => samePageUrl(String(p.url ?? ''), url));
  if (!row) return '';
  const fin = String(row.final_url ?? '').trim();
  if (fin && !samePageUrl(fin, url)) return `Since this report, ${pathOf(url)} redirects to ${pathOf(fin)}.`;
  if (String(row.state ?? '') !== 'indexed' || !NOT_IN_GOOGLE.test(line)) return '';
  const byResults = String(row.evidence ?? '') === 'results';
  const at = String(row.inspect_at ?? '');
  if (!byResults && !(at && at > String(reportAt ?? ''))) return '';
  // review (LT): H18 (owner decision 4) keeps a page seen in Google's results after Google's last read as in Google, so the line is settled
  // either way; only a sighting AFTER the report may say "since this report", an earlier one says its own day
  const seenAt = String(row.sighted_at ?? '');
  if (byResults && seenAt && !(seenAt > String(reportAt ?? ''))) return `Google's results showed ${pathOf(url)} on ${dayText(seenAt)}, after Google's last read of it, so it is in Google.`;
  return byResults ? `Since this report, Google's results show ${pathOf(url)}, so it is in Google.` : `Since this report, Google's check of ${dayText(at)} says ${pathOf(url)} is in Google.`;
}
