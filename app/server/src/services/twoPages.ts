// CR23 (client report 2026-11-23, techand.ai, PLAN D5): what a written page was meant to do (the live page it improves, the address it was
// planned at), for the "I published it" form (Content data) and the publish check's start body. The rule is shared
// (`draftAddressesOf`, search-duplicates.ts); this module only reads the content log row and its ladder row.

import { draftAddressesOf, ladderRowOf, type ContentLogRow, type DraftAddresses, type LadderRow } from '@seo/shared';
import { siteRows } from '../n8n/client';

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
  const id = /^[A-Za-z0-9:_.-]{1,120}$/.test(requestId || '') ? requestId : '';
  const kw = String(keyword || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!id && !kw) return {};
  const logs = await siteRows<ContentLogRow>('contentLog', domain, { ...(id ? { extra: [{ columnName: 'request_id', condition: 'eq', value: id }] } : {}), sortBy: 'started_at:desc', max: id ? 20 : 1000 });
  const row = logs.find((l) => (id ? String(l.request_id) === id : String(l.keyword).trim().toLowerCase().replace(/\s+/g, ' ') === kw) && !/^published$/i.test(String(l.status))) ?? logs.find((l) => (id ? String(l.request_id) === id : String(l.keyword).trim().toLowerCase().replace(/\s+/g, ' ') === kw));
  if (!row) return {};
  const ladders = row.ladder_id ? await siteRows<LadderRow>('ladders', domain, { extra: [{ columnName: 'ladder_id', condition: 'eq', value: String(row.ladder_id) }], max: 200 }).catch(() => [] as LadderRow[]) : [];
  const a = draftAddressesOf(row, ladderRowOf(row, ladders));
  return {
    ...(a.improvesUrl ? { improves_url: a.improvesUrl } : {}),
    ...(a.plannedUrl ? { planned_url: a.plannedUrl } : a.plannedSlug ? { planned_slug: a.plannedSlug } : {}),
  };
}
