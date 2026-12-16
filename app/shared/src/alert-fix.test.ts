import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ALERT_FIXES, GENERIC_ALERT_FIX, OLD_ALERT_DAYS, alertAgeDays, alertAgeLabel, alertClosesItself, alertCode, alertFix, alertIsOld } from './alert-fix';
import { guideById } from './guides';
import { eventLines, eventsFor, slackMessage, teamsMessage, type CallbackFacts, type EventEnvelope } from './integrations';

// Launch gaps 2026-12-16 (A2): every alert says what to do. The page watch's own kit (engine v5/code/_page_watch.js) writes the rows the
// app reads, so the test runs the kit's lifecycle on one change of every code and checks the app recognises each row it writes.

const here = dirname(fileURLToPath(import.meta.url));
const PW = new Function(readFileSync(join(here, '../../../n8n/seo-agent/v5/code/_page_watch.js'), 'utf8') + '\nreturn PW;')() as {
  CODES: Record<string, { severity: string; label: string }>;
  lifecycle: (o: Record<string, unknown>) => { rows: { subject: string; message_id: string; source: string; kind: string; severity: string; status: string }[] };
};

/** One alert row of the page watch for a change of this code, exactly as the engine writes it. */
const watchRow = (code: string) => {
  const c = PW.CODES[code]!;
  const { rows } = PW.lifecycle({ site_id: 'site_example-com', domain: 'example.com', now: '2026-12-01T05:45:00.000Z', changes: [{ code, severity: c.severity, label: c.label, text: 'x', url: 'https://example.com/pricing' }] });
  return rows[0]!;
};

const HOUSE = /[–—‘’“”…!]|seamless|leverage|unlock|delve|robust/i;

describe('what to do about each alert', () => {
  it('every page watch code has a step, and the app reads the code back from the row the engine writes', () => {
    for (const code of Object.keys(PW.CODES)) {
      expect(ALERT_FIXES[code], code).toBeDefined();
      const r = watchRow(code);
      expect(alertCode({ source: r.source, kind: r.kind, subject: r.subject, id: r.message_id }), `${code}: ${r.subject}`).toBe(code);
    }
  });

  it('reads the code from the message id when the subject is not the watch label (rows from before the label)', () => {
    expect(alertCode({ source: 'page_watch', subject: 'Something else', id: 'watch:site_example-com:noindex_added:abcd1234:2026-11-10' })).toBe('noindex_added');
    expect(alertCode({ source: 'page_watch', subject: 'Fixed: Missing H1', id: 'watch:site_example-com:recheck:abcd1234:2026-11-10' })).toBe('recheck');
  });

  it('a redirect that got worse is read from its newest label, not from the code of the day it opened', () => {
    const r = watchRow('page_redirect_bad');
    expect(alertCode({ source: 'page_watch', subject: r.subject, id: 'watch:site_example-com:page_redirects:abcd1234:2026-11-01' })).toBe('page_redirect_bad');
  });

  it('covers Search Console e-mails and check-ins by kind, and journalist requests by source', () => {
    for (const kind of ['manual_action', 'security', 'coverage', 'cwv', 'rich_results', 'sitemap', 'crawl', 'access']) {
      const f = alertFix({ source: 'mail', kind, subject: 'Search Console' });
      expect(f.known, kind).toBe(true);
      expect(f.closes, kind).toBe('you');
    }
    expect(alertFix({ source: 'checkin', kind: 'manual_action' }).guide).toBe('search-console-manual-action');
    expect(alertFix({ source: 'checkin', kind: 'security' }).guide).toBe('search-console-security-issue');
    expect(alertFix({ source: 'expert_request', kind: 'expert_request' }).code).toBe('expert_request');
  });

  it('an alert it does not know gets the safe general line, never a made-up step', () => {
    for (const a of [{}, { source: 'mail', kind: 'other' }, { source: 'mail', kind: 'summary' }, { source: 'page_watch', subject: 'Something new: example.com/x' }, { kind: 'brand_new_kind' }]) {
      const f = alertFix(a);
      expect(f).toEqual({ code: '', text: GENERIC_ALERT_FIX, guide: null, closes: 'you', known: false });
    }
  });

  it('every step is one plain sentence or two in the house style, and every guide exists', () => {
    for (const [code, f] of Object.entries(ALERT_FIXES)) {
      expect(f.text.length, code).toBeGreaterThan(20);
      expect(f.text, code).not.toMatch(HOUSE);
      expect(f.text, code).toMatch(/\.$/);
      if (f.guide) expect(guideById(f.guide), `${code} to ${f.guide}`).toBeDefined();
    }
    expect(GENERIC_ALERT_FIX).not.toMatch(HOUSE);
  });

  it('good news is "nothing to do"; the page watch closes its own conditions; e-mails and events are closed by a person', () => {
    for (const code of ['page_moved', 'page_locale', 'page_back', 'noindex_removed', 'canonical_fixed', 'robots_back']) expect(ALERT_FIXES[code]!.closes, code).toBe('none');
    for (const code of ['page_gone', 'noindex_added', 'robots_blocked', 'page_redirect_bad', 'canonical_moved', 'robots_unreachable']) {
      const r = watchRow(code);
      expect(alertClosesItself({ source: r.source, kind: r.kind, subject: r.subject, id: r.message_id }), code).toBe(true);
    }
    for (const code of ['title_changed', 'robots_changed']) {
      const r = watchRow(code);
      expect(alertClosesItself({ source: r.source, kind: r.kind, subject: r.subject, id: r.message_id }), code).toBe(false);
    }
    expect(alertClosesItself({ source: 'mail', kind: 'manual_action' })).toBe(false);
    expect(alertClosesItself({ source: 'checkin', kind: 'security' })).toBe(false);
    // a webhook's index drop has a step but is no page watch row: nothing in the app closes or marks it
    expect(alertClosesItself({ code: 'index_dropped' })).toBe(false);
  });

  // REVIEW_APP M6 (2026-12-16): a page watch row with a code the app does not know is the watch's, never "Mark as fixed"
  it('an unknown page watch code is closed by the watch; the explicit person-closed codes and good news stay as they are', () => {
    expect(alertClosesItself({ source: 'page_watch', kind: 'page_watch', subject: 'Something new the engine reports', id: 'watch:example.com:brand_new_code:/x' })).toBe(true);
    expect(alertClosesItself({ id: 'watch:example.com:another_new_code:/y' })).toBe(true);
    for (const code of ['move_undone', 'title_changed', 'robots_changed', 'page_back']) {
      const r = watchRow(code);
      expect(alertClosesItself({ source: r.source, kind: r.kind, subject: r.subject, id: r.message_id }), code).toBe(false);
    }
    expect(alertClosesItself({ source: 'page_watch', id: 'watch:example.com:move_undone:0a1b2c3d:2026-12-01' })).toBe(false);
    // not a page watch row: unknown stays the person's
    expect(alertClosesItself({ source: 'mail', subject: 'Something new' })).toBe(false);
  });
});

describe('how long an alert is open', () => {
  const now = new Date('2026-12-16T10:00:00Z');
  it('counts whole days, and says nothing under a day or without a date', () => {
    expect(alertAgeDays('2026-11-30T05:45:00Z', now)).toBe(16);
    expect(alertAgeLabel('2026-11-30T05:45:00Z', now)).toBe('open for 16 days');
    expect(alertAgeLabel('2026-12-15T09:00:00Z', now)).toBe('open for 1 day');
    expect(alertAgeLabel('2026-12-16T08:00:00Z', now)).toBeNull();
    expect(alertAgeLabel('', now)).toBeNull();
  });
  it(`calls out a critical or high alert open for ${OLD_ALERT_DAYS} days or more, not a low one`, () => {
    expect(alertIsOld({ severity: 'critical', receivedAt: '2026-11-30T05:45:00Z' }, now)).toBe(true);
    expect(alertIsOld({ severity: 'high', receivedAt: '2026-12-09T09:00:00Z' }, now)).toBe(true);
    expect(alertIsOld({ severity: 'high', receivedAt: '2026-12-12T09:00:00Z' }, now)).toBe(false);
    expect(alertIsOld({ severity: 'low', receivedAt: '2026-10-01T00:00:00Z' }, now)).toBe(false);
  });
});

describe('the step in Slack, Teams and webhooks', () => {
  const report = { id: 'r', title: 't', stage: 'console_alert', status: 'alert', receivedAt: '2026-12-01', scheduled: true, runId: null, websiteId: 's', url: 'https://app.example.com/r' };
  const facts = (o: Partial<CallbackFacts>): CallbackFacts => ({ stage: 'console_alert', status: 'alert', payload: {}, report, runBefore: null, runAfter: null, ...o });
  const env = (data: Record<string, unknown>): EventEnvelope => ({ id: 'e', type: 'alert.raised', createdAt: '2026-12-01T06:00:00Z', company: { id: 'o', name: 'Northwind' }, website: { id: 's', domain: 'northwind.example' }, data });

  it('a Search Console manual action carries its step and guide', () => {
    const e = eventsFor(facts({ payload: { kind: 'manual_action', severity: 'critical', subject: 'Manual action on northwind.example', source: 'mail' } })).find((x) => x.type === 'alert.raised')!;
    const a = (e.data.alerts as { fix?: string; guide?: string }[])[0]!;
    expect(a.fix).toBe(ALERT_FIXES.manual_action!.text);
    expect(a.guide).toBe('search-console-manual-action');
    const { lines } = eventLines({ ...env(e.data) });
    expect(lines[0]).toBe(`Critical: Manual action on northwind.example. What to do: ${ALERT_FIXES.manual_action!.text}`);
  });

  it('a page watch change carries the step of its code; good news and unknown lines carry none', () => {
    const e = eventsFor(facts({ stage: 'page_watch', status: 'complete', payload: { alerts: [{ code: 'noindex_added', severity: 'critical', text: 'The page tells search engines not to index it' }, { code: 'title_changed', severity: 'low', text: 'The title changed' }, { severity: 'high', text: 'Something we do not know' }] } })).find((x) => x.type === 'alert.raised')!;
    const list = e.data.alerts as { fix?: string }[];
    expect(list[0]!.fix).toBe(ALERT_FIXES.noindex_added!.text);
    expect(list[1]!.fix).toBe(ALERT_FIXES.title_changed!.text);
    expect(list[2]!.fix).toBeUndefined();
  });

  it('a page that dropped out of Google points at the Indexing page', () => {
    const e = eventsFor(facts({ stage: 'index_coverage', status: 'complete', payload: { summary: { dropped: [{ url: 'https://northwind.example/a' }] } } })).find((x) => x.type === 'alert.raised')!;
    expect((e.data.alerts as { fix?: string }[])[0]!.fix).toBe(ALERT_FIXES.index_dropped!.text);
  });

  it('Slack and Teams show the step on the alert line', () => {
    const data = { alerts: [{ level: 'high', text: 'Page gone: northwind.example/pricing', fix: ALERT_FIXES.page_gone!.text }], report: { url: 'https://app.example.com/r' } };
    expect(JSON.stringify(slackMessage(env(data)))).toContain('What to do: Bring the page back');
    expect(JSON.stringify(teamsMessage(env(data)))).toContain('What to do: Bring the page back');
  });
});
