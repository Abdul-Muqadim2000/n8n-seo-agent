// CR23-F (client report 2026-11-23, techand.ai; INV_1 T4 / G5): the "Coming up" plan of 17 Nov said the 19 Nov run would improve
// /dynamics-365-crm-uae for the AI question "best crm service provider uae". The run wrote two other pages and the item vanished: it was in none
// of the run's pages, suggestions, refusals or set-asides, because the weekly AI settle (an hour before the run) had moved its question to
// another page and marked it "already answered". The client saw a promise disappear without a word, for the third time on that page.
//
// planDropped: every item the plan said would be written ON ITS OWN that the run did not write, with the reason in the client's words. The run's
// own report says most of it (a page held for a change already made this week, a search refused, a profile still missing); an item that left
// the run's lists entirely is explained from its AI question's state (read at the moment the run's report arrived), else in plain general words.
// Approved items have their own line (approvedNotWritten), skipped ones are the client's choice, and a paused run says why in its own banner.
import { aiPagePath, aiTargetView, type AiTargetLike } from './ai-target-status';
import { itemKey } from './cycles';

export type PlanDroppedReason = 'held' | 'refused' | 'ai_question' | 'profile' | 'not_offered';

/** One plan item the run did not write, and why (customer words, no ids, no internal codes). */
export interface PlanDroppedLine {
  keyword: string;
  itemKey: string;
  source: string;
  reason: PlanDroppedReason;
  message: string;
}

/** A preview item as stored (engine spelling, CyclePreviewItem). */
export interface PlanDroppedItem {
  item_key?: string;
  keyword: string;
  source?: string;
  auto?: boolean;
  held?: string;
  target_id?: string;
  ai_target?: { target_id?: string; question?: string } | null;
}

/** An AI question as the engine stores it (seo_ai_targets, engine spelling). */
export interface PlanDroppedTarget {
  target_id?: string;
  status?: string;
  kind?: string;
  keyword?: string;
  question?: string;
  page_url?: string;
  reason?: string;
  reason_code?: string | null;
  reason_args?: unknown;
  origin?: string | null;
}

const S = (v: unknown) => (v == null ? '' : String(v)).trim();
const objs = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : []);
const keyOf = (x: { item_key?: unknown; keyword?: unknown }) => S(x.item_key) || itemKey(S(x.keyword));

/** The last clause of an engine "why" ("...; another page ... already rewrites https://x/y, so it waits") as words: addresses as paths, no ids. */
export function planReasonClause(why: unknown): string {
  const parts = S(why).split(/;\s+/).map((x) => x.trim()).filter(Boolean);
  let t = parts.length > 1 ? parts[parts.length - 1] : '';
  t = t.replace(/https?:\/\/[^\s,;)"]+/gi, (u) => aiPagePath(u.replace(/[.,]+$/, '')));
  t = t.replace(/\b(?:cad|ait|lad|req)_[A-Za-z0-9_.-]+/g, '').replace(/[—–]/g, ',').replace(/…/g, '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  return t.replace(/\s{2,}/g, ' ').replace(/[.;:,\s]+$/, '').trim();
}

/**
 * (pure) The plan's automatic items the run did not write, each with its reason. `report` is the run's content_cadence payload (null: the
 * run's word has not arrived, nothing is said); `targets` the website's AI questions as they stood when that report arrived; `decided` the
 * item keys the client approved or skipped (each has its own line). A run that paused (pile-up, a paused website) says why in its banner.
 */
export function planDropped(o: {
  items: readonly PlanDroppedItem[];
  report: Record<string, unknown> | null | undefined;
  targets?: readonly PlanDroppedTarget[];
  decided?: ReadonlySet<string>;
}): PlanDroppedLine[] {
  const p = o.report;
  if (!p || S(p.paused_reason)) return [];
  const written = new Set(objs(p.pages).map(keyOf));
  const sug = new Map(objs(p.suggestions).map((x) => [keyOf(x), x] as const));
  const refused = new Map([...objs(p.refused), ...objs(p.set_aside)].map((x) => [keyOf(x), x] as const));
  const heldProfile = new Set(objs(p.held_for_profile).map(keyOf));
  const anw = new Set(objs(p.approved_not_written).map(keyOf));
  const out: PlanDroppedLine[] = [];
  const seen = new Set<string>();
  for (const it of o.items) {
    const k = keyOf(it);
    if (!k || seen.has(k) || it.auto !== true || it.held === 'profile' || written.has(k) || anw.has(k) || o.decided?.has(k)) continue;
    seen.add(k);
    const q = `"${S(it.keyword)}"`;
    const line = (reason: PlanDroppedReason, why: string): PlanDroppedLine => ({ keyword: S(it.keyword), itemKey: k, source: S(it.source), reason, message: `${q} was in the plan but the run did not write it: ${why}.` });
    if (heldProfile.has(k)) {
      out.push(line('profile', 'no page is written until your author profile and business facts are on file'));
      continue;
    }
    const s = sug.get(k);
    if (s) {
      const c = planReasonClause(s.why);
      out.push(line('held', c ? `${c}. It is offered as a suggestion instead` : 'it waits this week and is offered as a suggestion instead'));
      continue;
    }
    const r = refused.get(k);
    if (r) {
      const d = S(r.detail || r.note).replace(/[.;:,\s]+$/, '');
      out.push(line('refused', `it is not a search this website should target${d ? ` (${d.replace(/[—–]/g, ',')})` : ''}`));
      continue;
    }
    const tid = S(it.ai_target?.target_id) || S(it.target_id);
    const t = tid ? (o.targets ?? []).find((x) => S(x.target_id) === tid) : undefined;
    if (t && S(t.status) !== 'queued') {
      const like: AiTargetLike = { status: S(t.status), kind: S(t.kind), keyword: S(t.keyword), question: S(t.question), pageUrl: S(t.page_url), reason: S(t.reason), reasonCode: S(t.reason_code), reasonArgs: t.reason_args, origin: t.origin ?? null };
      const v = aiTargetView(like);
      const sentence = v.sentence.replace(/[.\s]+$/, '');
      out.push(line('ai_question', `the AI question it was for changed before the run${sentence ? `. ${sentence}` : ''}`));
      continue;
    }
    out.push(line('not_offered', 'it was no longer among the pages to write when the run planned (its page or its search changed since the plan was made)'));
  }
  return out;
}
