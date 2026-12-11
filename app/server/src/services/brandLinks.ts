// R3-P5 (backlinks upgrade round 3, 2026-12-11; owner items 7 + 11): the app's writes to the engine's tables for brand links and expert
// requests. Each is small, additive and never loses the caller's work: a write that fails is logged by the caller and retried by the next save.
//  - savePressTopics: the topic watch list for journalist requests, as seo_cache `lbtopics:<site>` (kind linkbld: the Link Builder reads it)
//  - saveProfileBrandTexts: the tagline and the description a person copies into brand profiles, straight onto the engine's profile row
//    (seo_profiles tagline / description). They are not sent in the profile run: the main workflow's profile step does not know them.
//  - afterLinkBuilderCallback: one alert per new journalist request on the website's topics (seo_console_alerts, source expert_request),
//    keyed by the request so a second run never raises it twice.
import { EXPERT_ALERT_SOURCE, expertAlertOf, n8nSiteId, type ExpertRequestNew } from '@seo/shared';
import type { SiteRow } from '../db/schema';
import { upsertRow } from '../n8n/client';

export async function savePressTopics(domain: string, topics: string[]): Promise<void> {
  const sid = n8nSiteId(domain);
  await upsertRow('cache', [{ columnName: 'key', condition: 'eq', value: `lbtopics:${sid}` }],
    { key: `lbtopics:${sid}`, kind: 'linkbld', site_id: sid, value: JSON.stringify(topics), updated_at: new Date().toISOString() });
}

export async function saveProfileBrandTexts(domain: string, texts: { tagline?: string; description?: string }): Promise<boolean> {
  if (texts.tagline === undefined && texts.description === undefined) return false;
  const sid = n8nSiteId(domain);
  await upsertRow('profiles', [{ columnName: 'site_id', condition: 'eq', value: sid }],
    { site_id: sid, domain, ...(texts.tagline !== undefined ? { tagline: texts.tagline.slice(0, 80) } : {}), ...(texts.description !== undefined ? { description: texts.description.slice(0, 300) } : {}) });
  return true;
}

/** the new requests of a Link Builder callback (`expert_requests_new`), only well-formed ones */
export function newExpertRequests(payload: Record<string, unknown>): ExpertRequestNew[] {
  const list = Array.isArray(payload.expert_requests_new) ? (payload.expert_requests_new as Record<string, unknown>[]) : [];
  return list.filter((x) => x && typeof x === 'object' && String(x.prospect_domain ?? '').trim()).slice(0, 10).map((x) => ({
    prospect_domain: String(x.prospect_domain), type: String(x.type ?? 'press'), title: String(x.title ?? ''), url: String(x.url ?? ''), request: String(x.request ?? ''),
    deadline: String(x.deadline ?? ''), deadline_text: String(x.deadline_text ?? ''), reply_by: String(x.reply_by ?? ''), posted: String(x.posted ?? '') }));
}

export async function afterLinkBuilderCallback(site: Pick<SiteRow, 'domain'>, payload: Record<string, unknown>, now = new Date()): Promise<number> {
  const sid = n8nSiteId(site.domain); let n = 0;
  for (const x of newExpertRequests(payload)) {
    const a = expertAlertOf(x, now);
    await upsertRow('consoleAlerts', [{ columnName: 'site_id', condition: 'eq', value: sid }, { columnName: 'message_id', condition: 'eq', value: a.key }],
      { site_id: sid, domain: site.domain, kind: 'expert_request', severity: a.severity, subject: a.subject, summary: a.summary, received_at: now.toISOString(), message_id: a.key, status: 'open', source: EXPERT_ALERT_SOURCE, condition_key: a.key });
    n++;
  }
  return n;
}
