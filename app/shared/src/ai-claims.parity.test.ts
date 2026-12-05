import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AIC, aiAccuracyCard, aiClaimAlertNow, aiClaimCadence, aiClaimSheet, aiClaimStatus, aiClaimsOf, type AiClaim, type AiClaimEnd } from './ai-claims';
import { deriveSiteTasks, siteTaskPayload, type SiteTaskInputs, type StoredSiteTask } from './site-tasks';

// CR1201-CLAIM (client report 2026-12-01, devaicon.com issues 2 and 4): ONE judge of a claim AI makes about the client. The app's module
// (ai-claims.generated.js, written by build_v4.py through ai_claims_app.py) must be the engine's kit (n8n/seo-agent/v5/code/_ai_claims.js)
// byte for byte and decide every labelled case of n8n/seo-agent/harness/accuracy/ai_claims.json as the kit does and as labelled.

const here = dirname(fileURLToPath(import.meta.url));
const ENGINE = join(here, '../../../n8n/seo-agent');
const KIT_SRC = readFileSync(join(ENGINE, 'v5/code/_ai_claims.js'), 'utf8').replace(/\n+$/, '');
const GENERATED = readFileSync(join(here, 'ai-claims.generated.js'), 'utf8');
const KIT = new Function(KIT_SRC + '\nreturn AIC;')() as typeof AIC;
const LAB = JSON.parse(readFileSync(join(ENGINE, 'harness/accuracy/ai_claims.json'), 'utf8')) as {
  sheets: Record<string, Record<string, unknown>>;
  cases: { id: string; sheet: string; claim: string; correct: string; keep: boolean; verdict?: string; markers?: string[] }[];
};

// the production case, anonymised (ClientD): the facts on file today and the two claims of execution 19149 as the stored report has them
const FACTS = {
  domain: 'client-d.example',
  brandNames: ['ClientD', 'client-d.example'],
  services: ['automation', 'software development', 'custom AI solutions', 'managed IT support', 'Open edX services', 'Open edX hosting'],
  businessFacts:
    'Offices in Sharjah (UAE) and Multan (Pakistan)\nA journey of 5 years with 100+ projects and 20+ tech partnerships\nISO 27001 certified\nAWS partner\nClientD provides Open edX services: development and customization, hosting, and upgrades',
};
const Q = 'What is ClientD (client-d.example) and what services does it offer?';
const ACT_18 = { action: 'Correct what AI says: ClientD has 18+ years of expertise, 550+ projects', why: 'Claude states this; the fact on file is "A journey of 5 years with 100+ projects". State the right fact plainly on the About and service pages, in the Organization schema and on the profiles AI reads (Google Business Profile, LinkedIn, directories).', receivedAt: '2026-11-27T01:10:00.000Z' };
const ACT_EDX = { action: 'Correct what AI says: ClientD offers Open edX services', why: 'Claude states this; the fact on file is "Services listed do not include Open edX". State the right fact plainly on the About and service pages, in the Organization schema and on the profiles AI reads (Google Business Profile, LinkedIn, directories).', receivedAt: '2026-11-27T01:10:00.000Z' };
const NOW = Date.parse('2026-12-02T10:00:00Z');
// the step's words name the next ask only while it is ahead: the tests run on the day of the client report
beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(NOW); });
afterAll(() => { vi.useRealTimers(); });

describe('the app runs the engine\'s claim judge', () => {
  it('ai-claims.generated.js is _ai_claims.js unchanged (rebuild with python3 build_v4.py when this fails)', () => {
    expect(GENERATED.includes(KIT_SRC)).toBe(true);
  });
  it('every labelled case: the kit and the app decide alike, and as labelled (precision and recall 1 on the set)', () => {
    let tp = 0, fp = 0, fn = 0;
    for (const c of LAB.cases) {
      const a = AIC.judge({ claim: c.claim, correct: c.correct }, AIC.sheet(LAB.sheets[c.sheet]));
      const k = KIT.judge({ claim: c.claim, correct: c.correct }, KIT.sheet(LAB.sheets[c.sheet]));
      expect([c.id, a.verdict, a.markers.map((m) => m.text)]).toEqual([c.id, k.verdict, k.markers.map((m) => m.text)]);
      expect([c.id, a.keep]).toEqual([c.id, c.keep]);
      if (c.verdict) expect([c.id, a.verdict]).toEqual([c.id, c.verdict]);
      if (c.markers) expect([c.id, a.markers.map((m) => m.text.toLowerCase())]).toEqual([c.id, c.markers]);
      if (a.keep && c.keep) tp++;
      else if (a.keep) fp++;
      else if (c.keep) fn++;
    }
    expect({ fp, fn }).toEqual({ fp: 0, fn: 0 });
    expect(tp).toBeGreaterThan(15);
  });
});

describe('issue 4: a true claim is never "what AI gets wrong"', () => {
  const sheet = aiClaimSheet(FACTS);
  it('the Open edX card disappears with the facts on file (and would with the old facts too: "do not include" is unknown, not wrong)', () => {
    expect(aiAccuracyCard(ACT_EDX, sheet, [], { domain: FACTS.domain, businessName: 'ClientD' }, NOW)).toBeNull();
    expect(aiAccuracyCard(ACT_EDX, aiClaimSheet({ ...FACTS, services: [], businessFacts: '' }), [], { domain: FACTS.domain }, NOW)).toBeNull();
  });
  it('the 18+ card stays: a fact on file differs; it reads the monthly question, never "weekly"', () => {
    const c = aiAccuracyCard(ACT_18, sheet, [], { domain: FACTS.domain, businessName: 'ClientD' }, NOW)!;
    expect(c.title).toBe('Correct what AI says: ClientD has 18+ years of expertise, 550+ projects');
    expect(c.detail).toContain('Your facts say "A journey of 5 years with 100+ projects"');
    expect(c.detail).not.toMatch(/weekly/i);
  });
  it('the stored perception issues of the row of 27 Nov: only the 18+ claim is kept, with its markers and the monthly cadence', () => {
    const kept = aiClaimsOf([{ text: 'ClientD has 18+ years of expertise, 550+ projects → A journey of 5 years with 100+ projects', engines: ['Claude'], questions: [Q], new: true }, { text: 'ClientD offers Open edX services → Services listed do not include Open edX', engines: ['Claude'], questions: [Q], new: true }], sheet, { checkedAt: '2026-11-27T01:03:00.000Z', businessName: 'ClientD', domain: FACTS.domain });
    expect(kept.map((k) => [k.claim, k.markers.map((m) => m.text), k.cadence, k.nextAsk])).toEqual([['ClientD has 18+ years of expertise, 550+ projects', ['18+ years', '550+ projects'], 'monthly', '2026-12-04']]);
  });
  it('cadence of an old claim: Claude or the brand question is monthly, another engine on a buyer question weekly', () => {
    expect(aiClaimCadence({ engines: ['Claude'], questions: ['Which ERP partners work in Dubai?'] })).toBe('monthly');
    expect(aiClaimCadence({ engines: ['ChatGPT'], questions: [Q], businessName: 'ClientD' })).toBe('monthly');
    expect(aiClaimCadence({ engines: ['ChatGPT'], questions: ['Which ERP partners work in Dubai?'] })).toBe('weekly');
  });
});

describe('issue 2: the claim follows its step on the website', () => {
  const sheet = aiClaimSheet(FACTS);
  const issue = { text: 'ClientD has 18+ years of expertise, 550+ projects → A journey of 5 years with 100+ projects', engines: ['Claude'], questions: [Q] };
  const reading = (checkedAt: string, issues: Record<string, unknown>[], ended: Record<string, AiClaimEnd> = {}): SiteTaskInputs => ({
    domain: FACTS.domain, indexnow: null, access: null, reclaim: null,
    aiClaims: { checkedAt, claims: aiClaimsOf(issues, sheet, { checkedAt, businessName: 'ClientD', domain: FACTS.domain }), ended, listed: issues.map((x) => AIC.key(AIC.split(String(x.text)).claim)) },
  });
  const key = AIC.key('ClientD has 18+ years of expertise, 550+ projects');
  const row = (over: Partial<StoredSiteTask>): StoredSiteTask => ({ key, kind: 'ai_claim', payload: {}, lastCheck: null, doneAt: null, skippedAt: null, skippedBy: null, createdAt: '2026-12-02T08:00:00.000Z', ...over });
  const card = (tasks: ReturnType<typeof deriveSiteTasks>) => aiAccuracyCard(ACT_18, sheet, tasks, { domain: FACTS.domain, businessName: 'ClientD' }, NOW)!;

  it('a new step: we look for the words; the card carries the check button', () => {
    const tasks = deriveSiteTasks(reading('2026-11-27T01:03:00.000Z', [issue]), []);
    const t = tasks.find((x) => x.key === key)!;
    expect(t.kind).toBe('ai_claim');
    expect(t.state).toBe('todo');
    expect(t.values.map((v) => v.value)).toEqual(['18+ years', '550+ projects', 'A journey of 5 years with 100+ projects']);
    expect(t.aiClaim?.phase).toBe('check');
    expect(card(tasks).taskKey).toBe(key);
  });
  it('still on the website: the card says where', () => {
    const msg = 'Your website still says "18+ years" on /about-clientd. AI assistants read it there. Change it on that page.';
    const tasks = deriveSiteTasks(reading('2026-11-27T01:03:00.000Z', [issue]), [row({ lastCheck: { at: '2026-12-02T09:00:00.000Z', ok: false, by: 'daily', message: msg } })]);
    const c = card(tasks);
    expect(c.phase).toBe('on_site');
    expect(c.detail).toContain(msg);
  });
  it('no longer on the website: waiting for the AI, with the date Claude is asked again (4 Dec), never a to-do', () => {
    const tasks = deriveSiteTasks(reading('2026-11-27T01:03:00.000Z', [issue]), [row({ lastCheck: { at: '2026-12-02T09:00:00.000Z', ok: true, by: 'daily', message: 'None of the 3 pages we read says it any more.' }, payload: { cleanSince: '2026-12-02T09:00:00.000Z' } })]);
    const t = tasks.find((x) => x.key === key)!;
    expect(t.state).toBe('done');
    expect(t.waitingForAi).toBe(true);
    expect(card(tasks).detail).toContain('Your website no longer says it (checked 2 Dec). AI answers change after the assistants read your site again. Claude is asked this question once a month, next on 4 Dec.');
  });
  it('AI still says it two weeks after the website changed: the other places AI reads', () => {
    const later = { ...issue, seen_at: '2026-12-31T01:03:00.000Z', cadence: 'monthly' };
    const tasks = deriveSiteTasks(reading('2026-12-31T01:03:00.000Z', [later]), [row({ lastCheck: { at: '2027-01-01T09:00:00.000Z', ok: true, by: 'daily', message: 'None of the 3 pages we read says it any more.' }, payload: { cleanSince: '2026-12-02T09:00:00.000Z' } })]);
    const t = tasks.find((x) => x.key === key)!;
    expect(t.aiStillSays).toBe(true);
    expect(t.aiClaim?.text).toContain('Google Business Profile, LinkedIn and the business directories');
  });
  it('Claude answered the question again without it (the engine recorded it): the step ends, saying so', () => {
    const tasks = deriveSiteTasks(reading('2026-12-04T01:03:00.000Z', [], { [key]: 'answered' }), [row({ lastCheck: { at: '2026-12-02T09:00:00.000Z', ok: false, by: 'daily', message: 'still there' }, payload: { claim: 'ClientD has 18+ years of expertise, 550+ projects', correct: 'A journey of 5 years with 100+ projects', engines: ['Claude'], cadence: 'monthly', markers: [{ kind: 'number', n: '18', text: '18+ years', noun: 'year' }] } })]);
    const t = tasks.find((x) => x.key === key)!;
    expect(t.state).toBe('done');
    expect(t.waitingForAi).toBeUndefined();
    expect(t.aiClaim?.phase).toBe('gone');
    expect(t.aiClaim?.text).toBe('Claude answered this question again and no longer says it.');
  });
  it('review M2: a reading that does not list it and records no reason ends nothing (a not-checked week, an older engine): the step keeps its state', () => {
    const tasks = deriveSiteTasks(reading('2026-12-04T01:03:00.000Z', []), [row({ lastCheck: { at: '2026-12-02T09:00:00.000Z', ok: false, by: 'daily', message: 'still there' }, payload: { claim: 'x', correct: 'y', markers: [{ kind: 'text', n: '', text: 'x' }] } })]);
    expect(tasks.find((x) => x.key === key)!.state).toBe('todo');
  });
  it('review M4: a claim the reading still lists but our judge drops with today\'s facts ends with that reason, never "no longer says it"', () => {
    const edx = { text: 'ClientD offers Open edX services → Services listed do not include Open edX', engines: ['Claude'], questions: [Q] };
    const k2 = AIC.key('ClientD offers Open edX services');
    const tasks = deriveSiteTasks(reading('2026-12-04T01:03:00.000Z', [edx]), [row({ key: k2, payload: { claim: 'ClientD offers Open edX services', correct: 'x', engines: ['Claude'], markers: [{ kind: 'text', n: '', text: 'open edx' }] } })]);
    const t = tasks.find((x) => x.key === k2)!;
    expect(t.state).toBe('done');
    expect(t.aiClaim?.text).toBe('Your facts on file now say it or do not cover it, so it is not counted as wrong.');
  });
  it('review M2 / M6 / round 2 N-L5: a retired question, a removed engine or two months without a newer answer end it with that reason', () => {
    for (const [why, text] of [['retired', 'The question that produced it is no longer on your list of AI questions, so we stopped following it.'], ['engine_removed', 'None of the AI assistants that said it is asked that question any more, so we stopped following it.'], ['expired', 'We could not read a newer answer to this question for two months, so we stopped following it.']] as const) {
      const tasks = deriveSiteTasks(reading('2026-12-04T01:03:00.000Z', [], { [key]: why }), [row({ payload: { claim: 'c', correct: 'd', engines: ['Claude'], markers: [{ kind: 'text', n: '', text: 'c' }] } })]);
      expect(tasks.find((x) => x.key === key)!.aiClaim?.text).toBe(text);
    }
  });
  it('round 2 N-H1: an ending is durable: the next week without a reading keeps it ended; only a newer answer that says it again reopens it', () => {
    const base = { lastCheck: { at: '2026-12-02T09:00:00.000Z', ok: false, by: 'daily' as const, message: 'Your website still says "18+ years" on /about.' }, payload: { claim: 'ClientD has 18+ years of expertise, 550+ projects', correct: 'A journey of 5 years with 100+ projects', engines: ['Claude'], cadence: 'monthly', markers: [{ kind: 'number', n: '18', noun: 'year', text: '18+ years' }] } };
    // 4 Dec: the engine closes it (answered); the server writes the ending on the row (payload.gone / endedAt, lastCheck = that reading)
    const t1 = deriveSiteTasks(reading('2026-12-04T01:03:00.000Z', [], { [key]: 'answered' }), [row(base)]).find((x) => x.key === key)!;
    expect(t1.state).toBe('done');
    const stored = row({ ...base, payload: { ...base.payload, gone: 'answered', endedAt: '2026-12-04T01:03:00.000Z' }, lastCheck: { at: '2026-12-04T01:03:00.000Z', ok: true, by: 'monthly', message: 'Claude answered this question again and no longer says it.' } });
    // 11 Dec: the next weekly reading does not mention it: still ended (it reopened before round 2)
    const t2 = deriveSiteTasks(reading('2026-12-11T01:03:00.000Z', []), [stored]).find((x) => x.key === key)!;
    expect([t2.state, t2.aiClaim?.phase]).toEqual(['done', 'gone']);
    // an older answer listed again (seen before the ending) does not reopen it
    const t3 = deriveSiteTasks(reading('2026-12-11T01:03:00.000Z', [{ ...issue, seen_at: '2026-11-27T01:04:44.026Z' }]), [stored]).find((x) => x.key === key)!;
    expect(t3.state).toBe('done');
    // a NEWER answer says it again (1 Jan): reopened, to do
    const t4 = deriveSiteTasks(reading('2027-01-01T01:03:00.000Z', [{ ...issue, seen_at: '2027-01-01T01:03:00.000Z' }]), [stored]).find((x) => x.key === key)!;
    expect(t4.state).toBe('todo');
  });
  it('review round 3 (N3-M3): a reopened claim says the AI said it again, never "your website no longer says it", and keeps when the pages were first clean', () => {
    const ended = row({ payload: { claim: 'ClientD has 18+ years of expertise, 550+ projects', correct: 'A journey of 5 years with 100+ projects', engines: ['Claude'], cadence: 'monthly', cleanSince: '2026-11-28T09:00:00.000Z', gone: 'answered', endedAt: '2026-12-04T01:03:00.000Z', markers: [{ kind: 'number', n: '18', noun: 'year', text: '18+ years' }] },
      lastCheck: { at: '2026-12-04T01:03:00.000Z', ok: true, by: 'monthly', message: 'Claude answered this question again and no longer says it.' } });
    const again = reading('2026-12-18T01:03:00.000Z', [{ ...issue, seen_at: '2026-12-18T01:03:00.000Z' }]);
    const t1 = deriveSiteTasks(again, [ended]).find((x) => x.key === key)!;
    expect(t1.state).toBe('todo');
    // the server writes the reopen: the new payload (cleanSince kept) and the "said it again" reading, not done
    const p = siteTaskPayload(again, [ended], key)!.payload;
    expect(p.cleanSince).toBe('2026-11-28T09:00:00.000Z');
    expect(p.gone).toBeUndefined();
    const reopened = row({ payload: p, lastCheck: t1.lastCheck, doneAt: null });
    const t2 = deriveSiteTasks(again, [reopened]).find((x) => x.key === key)!;
    expect(t2.state).toBe('todo');
    expect(t2.aiClaim?.text).toMatch(/^Claude said it again on 18 Dec\. We look for "18\+ years"/);
    expect(t2.aiClaim?.text).not.toMatch(/no longer says it/);
  });
  it('alerts are never hidden silently: a standing claim keeps its alert, a claim the facts cover becomes an info line, an unplaceable one stays as stored', () => {
    expect(aiClaimAlertNow('AI states something wrong about you (Claude): ClientD has 18+ years of expertise, 550+ projects → A journey of 5 years with 100+ projects', sheet)).toBeNull();
    expect(aiClaimAlertNow('AI states something wrong about you (Claude): ClientD offers Open edX services → Services listed do not include Open edX', sheet)).toEqual({ level: 'info', text: 'No longer counted as wrong: AI said "ClientD offers Open edX services". Nothing in your facts on file says otherwise.' });
    expect(aiClaimAlertNow('AI states something wrong about you (ChatGPT, Gemini): x', sheet)).toBeNull();
    expect(aiClaimAlertNow('wafeq.com gained 12 points', sheet)).toBeNull();
  });
  it('the status words are plain (no em dash, curly quote or ellipsis)', () => {
    const c: AiClaim = { key, text: issue.text, claim: 'ClientD has 18+ years', correct: '5 years', engines: ['Claude'], questions: [Q], seenAt: '2026-11-27T01:03:00.000Z', cadence: 'monthly', nextAsk: '2026-12-04', markers: [{ kind: 'number', n: '18', text: '18+ years' }], pages: [] };
    for (const s of [null, { state: 'todo' as const, lastCheck: null }, { state: 'done' as const, lastCheck: { at: '2026-12-02T09:00:00Z', ok: true, by: 'daily', message: '' }, cleanSince: '2026-12-02T09:00:00Z' }]) expect(aiClaimStatus(c, s, NOW).text).not.toMatch(/[—“”…]/);
  });
});
