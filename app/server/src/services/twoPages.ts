// CR23 (client report 2026-11-23, techand.ai, PLAN D5): what a written page was meant to do (the live page it improves, the address it was
// planned at), for the "I published it" form (Content data) and the publish check's start body. The rule is shared
// (`draftAddressesOf`, search-duplicates.ts); this module only reads the content log row and its ladder row.

import { and, eq } from 'drizzle-orm';
import {
  draftAddressesOf,
  INDEXING_MERGE_KEY,
  isCopyAddress,
  ladderRowOf,
  n8nSiteId,
  publishAddressWarningFor,
  samePageUrl,
  slugOfUrl,
  type ContentLogRow,
  type DraftAddresses,
  type IndexPageRow,
  type LadderRow,
  type PageWatchRow,
  type Warning,
} from '@seo/shared';
import { db, schema } from '../db';
import { badRequest } from '../lib/errors';
import { rows, siteRows } from '../n8n/client';
import { settlePatterns } from './settleInputs';
import { mergeDoneOf } from './siteTasks';

/** Every content-log row's planned addresses, from rows already read (pure). */
export function draftAddressesFor(logs: readonly ContentLogRow[], ladders: readonly LadderRow[]): (row: ContentLogRow) => DraftAddresses {
  return (row) => draftAddressesOf(row, ladderRowOf(row, ladders));
}

/**
 * The fields the publish check's start body carries (appended after the form's keys, like `draft_title`): `improves_url` (the live page
 * the written page improves) and `planned_url` (a ladder page's planned address) or `planned_slug`. Read from the content log by the draft's
 * request id (else its keyword), never from the browser. Empty when nothing is known or the rows cannot be read.
 */
export async function publishedDraftAddresses(domain: string, requestId: string, keyword: string): Promise<Record<string, string>> {
  return (await publishedDraftContext(domain, requestId, keyword)).addresses;
}

/** What publishedDraftContext read: the addresses sent to the engine, and the draft row's own recorded address (Re-check). */
export interface PublishedDraftContext {
  addresses: Record<string, string>;
  /** CR26 fix round (REVIEW_APP M2): the address the draft's row is already recorded published at ('' = not published yet) */
  recordedUrl: string;
}

/** The draft's content-log row and its addresses (one read; the engine never gets `recordedUrl`). */
export async function publishedDraftContext(domain: string, requestId: string, keyword: string): Promise<PublishedDraftContext> {
  const none = { addresses: {}, recordedUrl: '' };
  const id = /^[A-Za-z0-9:_.-]{1,120}$/.test(requestId || '') ? requestId : '';
  const kw = String(keyword || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!id && !kw) return none;
  const logs = await siteRows<ContentLogRow>('contentLog', domain, { ...(id ? { extra: [{ columnName: 'request_id', condition: 'eq', value: id }] } : {}), sortBy: 'started_at:desc', max: id ? 20 : 1000 });
  const row = logs.find((l) => (id ? String(l.request_id) === id : String(l.keyword).trim().toLowerCase().replace(/\s+/g, ' ') === kw) && !/^published$/i.test(String(l.status))) ?? logs.find((l) => (id ? String(l.request_id) === id : String(l.keyword).trim().toLowerCase().replace(/\s+/g, ' ') === kw));
  if (!row) return none;
  const ladders = row.ladder_id ? await siteRows<LadderRow>('ladders', domain, { extra: [{ columnName: 'ladder_id', condition: 'eq', value: String(row.ladder_id) }], max: 200 }).catch(() => [] as LadderRow[]) : [];
  const a = draftAddressesOf(row, ladderRowOf(row, ladders));
  return {
    addresses: {
      ...(a.improvesUrl ? { improves_url: a.improvesUrl } : {}),
      ...(a.plannedUrl ? { planned_url: a.plannedUrl } : a.plannedSlug ? { planned_slug: a.plannedSlug } : {}),
    },
    recordedUrl: /^published$/i.test(String(row.status)) ? String(row.published_url ?? '').trim() : '',
  };
}

/** Where we know a page moved permanently (each source optional): our ladder moves (`moved_from` -> `target_url`), the merge step's pairs
 *  our own daily check found redirected (CR23 K4), the engine's Page Watch (`moved_to`) and Index coverage (a 301 / 308 and its final address). */
export interface KnownMoves {
  ladders?: readonly Pick<LadderRow, 'moved_from' | 'target_url'>[];
  done?: readonly { from: string; to: string }[];
  pageWatch?: readonly Pick<PageWatchRow, 'url' | 'moved_to'>[];
  index?: readonly Pick<IndexPageRow, 'url' | 'http_status' | 'final_url'>[];
}

/** `from` moved permanently to `to`, by any source we have (host-agnostic). Pure. */
export function movedTo(from: string, to: string, m: KnownMoves): boolean {
  const S = (v: unknown) => String(v ?? '').trim();
  if (!S(from) || !S(to) || samePageUrl(from, to)) return false;
  const pair = (a: unknown, b: unknown) => !!S(a) && !!S(b) && samePageUrl(S(a), from) && samePageUrl(S(b), to);
  return (
    (m.ladders ?? []).some((r) => pair(r.moved_from, r.target_url)) ||
    (m.done ?? []).some((p) => pair(p.from, p.to)) ||
    (m.pageWatch ?? []).some((r) => pair(r.url, r.moved_to)) ||
    (m.index ?? []).some((r) => [301, 308].includes(Number(r.http_status)) && pair(r.url, r.final_url))
  );
}

/** The moves of `from` we know (each read on its own; an unreadable source is none). */
export async function knownMovesOf(site: { id?: string | null; domain: string }, from: string): Promise<KnownMoves> {
  const d = site.domain;
  const [ladders, pageWatch, index, done] = await Promise.all([
    siteRows<LadderRow>('ladders', d, { max: 1000 }).catch(() => [] as LadderRow[]),
    siteRows<PageWatchRow>('pageWatch', d, { max: 200 }).catch(() => [] as PageWatchRow[]),
    Promise.all(settlePatterns(from).map((value) => rows<IndexPageRow>('indexPages', { filters: [{ columnName: 'site_id', condition: 'eq', value: n8nSiteId(d) }, { columnName: 'url', condition: 'ilike', value }], max: 50 })))
      .then((xs) => xs.flat())
      .catch(() => [] as IndexPageRow[]),
    site.id
      ? db.select({ taskKey: schema.siteTasks.taskKey, lastCheck: schema.siteTasks.lastCheck }).from(schema.siteTasks).where(and(eq(schema.siteTasks.siteId, site.id), eq(schema.siteTasks.taskKey, INDEXING_MERGE_KEY))).then(mergeDoneOf).catch(() => [])
      : Promise.resolve([] as { from: string; to: string }[]),
  ]);
  return { ladders, pageWatch, index, done };
}

/**
 * CR26 (client report 2026-11-26, devaicon.com, PLAN O4): the server's half of the "I published it" rule (publishAddressWarning, shared):
 *  - a new version of a live page sent at a COPY of that page (-2, -copy, -old ...) is refused, whatever the request says (no override;
 *    production content log 73 was marked published at /services/ai-app-development-companies-2 with one tick);
 *  - sent at any other address, the start waits for one of two explicit choices: Accept = "Put it on <page>" (the address is changed),
 *    or the acknowledged `page.new_instead` = "Keep it as a separate page" (recorded on the run and in the audit log; the run then tells the
 *    engine it was confirmed, so the check records it as a page of its own: both pages stay and no redirect step is asked for the pair,
 *    now or later; CR26 final round, owner decision L9).
 * CR26 fix round (REVIEW_APP M2): two cases are not "another address":
 *  - `ctx.moved`: the page moved there with a permanent (301) redirect (our move, the merge step done, the engine's Page Watch / Index coverage):
 *    it IS the page now (devaicon.com's four 2026-11-10 moves to /services/; the engine accepts them too);
 *  - `ctx.recordedUrl`: "Re-check" of the address the draft is already recorded published at. The check runs (it only reads the live page);
 *    at a copy the engine refuses to record it and says the copy step (runs.ts never sends a confirmation for a copy), so a copy stays
 *    unmarkable while the client can still re-check it.
 * `addresses`: what publishedDraftContext read (the content log, never the browser). Pure.
 */
export function publishedAddressRule(input: { keyword: string; publishedUrl: string }, addresses: Record<string, string>, ctx: { recordedUrl?: string; moved?: boolean } = {}): Warning[] {
  const improves = addresses.improves_url ?? '';
  if (!improves) return [];
  // the run's planned slug decides the copy refusal's words (the cards' one rule): a version keeping its page's search goes on the page
  const plannedSlug = addresses.planned_slug || (addresses.planned_url ? slugOfUrl(addresses.planned_url) : '');
  // CR26 final round (REVIEW_VERIFY N2): the form asks the same function with what it knows (the recorded address, the moves on its items)
  const w = publishAddressWarningFor({ typed: input.publishedUrl, improvesUrl: improves, keyword: input.keyword, plannedSlug, recordedUrl: ctx.recordedUrl, moved: ctx.moved });
  if (!w) return [];
  // the steps ride the message too: an API / MCP caller reads only the message (CR26 integration)
  if (w.kind === 'copy') throw badRequest([w.text, ...(w.steps ?? []).map((x, i) => `${i + 1}. ${x}`)].join(' '), { publishedUrl: w.title }, 'publish_copy_address');
  if (w.kind !== 'improves' || !w.choices) return [];
  return [
    {
      id: w.choices.separate.ackId,
      code: 'page.new_instead',
      severity: 'money',
      tone: 'warning',
      title: w.title,
      body: w.text,
      message: `${w.title}. ${w.text}`,
      short: 'A second page for one search',
      confirm: w.choices.separate.label,
      accept: { label: w.choices.putOn.label, change: { kind: 'fields', set: { publishedUrl: w.choices.putOn.url, confirmMismatch: false } } },
    },
  ];
}

/** A copy of the page this draft improves: never confirmed to the engine (runs.ts drops `confirm_mismatch`). Pure. */
export const publishedAtCopy = (publishedUrl: string, addresses: Record<string, string>): boolean => !!addresses.improves_url && isCopyAddress(publishedUrl, addresses.improves_url);

/** The rule on a published run's input, reading its draft's addresses (none when the rows cannot be read: the engine's own check decides). */
export async function publishedAddressWarnings(site: { id?: string | null; domain: string }, input: { keyword: string; publishedUrl: string; contentRequestId?: string }): Promise<Warning[]> {
  const c = await publishedDraftContext(site.domain, input.contentRequestId ?? '', input.keyword).catch(() => ({ addresses: {}, recordedUrl: '' }) as PublishedDraftContext);
  const improves = c.addresses.improves_url ?? '';
  const elsewhere = !!improves && !samePageUrl(improves, input.publishedUrl) && !isCopyAddress(input.publishedUrl, improves);
  const moved = elsewhere && !(c.recordedUrl && samePageUrl(c.recordedUrl, input.publishedUrl)) ? movedTo(improves, input.publishedUrl, await knownMovesOf(site, improves)) : false;
  return publishedAddressRule(input, c.addresses, { recordedUrl: c.recordedUrl, moved });
}
