// CR23 (client report 2026-11-23, techand.ai, PLAN D5): what a written page was meant to do (the live page it improves, the address it was
// planned at), for the "I published it" form (Content data) and the publish check's start body. The rule is shared
// (`draftAddressesOf`, search-duplicates.ts); this module only reads the content log row and its ladder row.

import { draftAddressesOf, ladderRowOf, publishAddressWarning, type ContentLogRow, type DraftAddresses, type LadderRow, type Warning } from '@seo/shared';
import { badRequest } from '../lib/errors';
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

/**
 * CR26 (client report 2026-11-26, devaicon.com, PLAN O4): the server's half of the "I published it" rule (publishAddressWarning, shared):
 *  - a new version of a live page sent at a COPY of that page (-2, -copy, -old ...) is refused, whatever the request says (no override;
 *    production content log 73 was marked published at /services/ai-app-development-companies-2 with one tick);
 *  - sent at any other address, the start waits for one of two explicit choices: Accept = "Put it on <page>" (the address is changed),
 *    or the acknowledged `page.new_instead` = "Keep it as a separate page" (recorded on the run and in the audit log; the run then tells the
 *    engine it was confirmed, so the check records it and the Pipeline lists the step that makes the two pages one).
 * `addresses`: what publishedDraftAddresses read (the content log, never the browser). Pure.
 */
export function publishedAddressRule(input: { keyword: string; publishedUrl: string }, addresses: Record<string, string>): Warning[] {
  const improves = addresses.improves_url ?? '';
  if (!improves) return [];
  const w = publishAddressWarning({ typed: input.publishedUrl, improvesUrl: improves, keyword: input.keyword });
  if (!w) return [];
  if (w.kind === 'copy') throw badRequest(w.text, { publishedUrl: w.title }, 'publish_copy_address');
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

/** The rule on a published run's input, reading its draft's addresses (none when the rows cannot be read: the engine's own check decides). */
export async function publishedAddressWarnings(domain: string, input: { keyword: string; publishedUrl: string; contentRequestId?: string }): Promise<Warning[]> {
  const addresses = await publishedDraftAddresses(domain, input.contentRequestId ?? '', input.keyword).catch(() => ({}) as Record<string, string>);
  return publishedAddressRule(input, addresses);
}
