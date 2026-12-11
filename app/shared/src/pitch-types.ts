/**
 * Review of backlinks round 3 (R3-1, R3-13): which opportunity types a pitch is written for, and which of them the automatic mode may send.
 * A leaf module (no imports), so the request schema and the sender read one list.
 *
 * R3-13: "Make a pitch" (contract 9) asks the Link Builder to draft ONE pitch. A journalist request (`press`, `digest`), a broken page of
 * ours (`reclaim`) and a redirect to add (`redirect`) are never drafted that way (the engine's LB Page Requests skips them), so asking for
 * one would start a run that writes nothing.
 */
export const PITCH_TYPES = ['lost', 'mention', 'list', 'comp_new', 'gap', 'ai_source', 'resource', 'broken', 'manual', 'podcast', 'data_report', 'tool'] as const;
export type PitchType = (typeof PITCH_TYPES)[number];
export const isPitchType = (t: unknown): t is PitchType => (PITCH_TYPES as readonly string[]).includes(String(t ?? ''));
export const PITCH_TYPE_REFUSED = 'A pitch on demand is written for a site that mentions you, links to competitors, lost a link to you, lists or cites pages like yours, or could use your data report or free tool. Pick one of those.';

/**
 * R3-1: the types the automatic mode may approve and send by itself (the pitch types from before round 3). Never a journalist answer
 * (`press`, `digest`), never the round-3 types a person should read first (`gap`: links to competitors, `mention`, `lost`: "you removed
 * our link", `data_report`, `tool`). Everything else waits for a person to press Approve.
 */
export const AUTO_SEND_TYPES = ['list', 'comp_new', 'ai_source', 'resource', 'broken', 'manual', 'podcast'] as const;
export const autoSendType = (t: unknown): boolean => (AUTO_SEND_TYPES as readonly string[]).includes(String(t ?? ''));

/** R3-1 / R3-2: the request id of a "Make a pitch" run (the engine stores it on the rows that run writes) */
export const PITCH_REQUEST_PREFIX = 'app-pitch-';
export const isPitchRequestId = (id: unknown): boolean => String(id ?? '').startsWith(PITCH_REQUEST_PREFIX);

/** the key of one prospect and type, as the pitch requests are matched to the engine's rows */
export const pitchKey = (prospectDomain: unknown, type: unknown): string => `${String(prospectDomain ?? '').trim().toLowerCase()}|${String(type ?? '').trim().toLowerCase()}`;
/**
 * R3-1: why the automatic mode leaves a drafted row for a person ('' = it may approve it, the other checks aside): a type outside the
 * allow-list, or a pitch a person asked for with "Make a pitch" (the run's request id on the row, or a request recorded for that site and
 * type: a later run that rewrites the row keeps it the person's own).
 */
export function autoSendHold(r: { type?: unknown; request_id?: unknown; prospect_domain?: unknown }, pitched: ReadonlySet<string> = new Set()): '' | 'type' | 'asked' {
  if (!autoSendType(r.type)) return 'type';
  if (isPitchRequestId(r.request_id) || pitched.has(pitchKey(r.prospect_domain, r.type))) return 'asked';
  return '';
}
