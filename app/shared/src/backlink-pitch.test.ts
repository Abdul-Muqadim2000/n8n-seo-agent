import { describe, expect, it } from 'vitest';
import { backlinkPitchOf, pitchExcerpt } from './backlink-pitch';
import type { LinkStatusRow } from './link-status';
import type { LinkOutreachRow } from './outreach';
import { pitchOnly, pitchRequestSchema } from './schemas';

// R3-P2 (backlinks round 3, contract 9 PITCH ON DEMAND; items 3 and 5): the Backlinks rows read what the Link Builder made of a mention or a
// gap site, and "Make a pitch" sends the one prospect in the engine's own shape.

const row = (d: string, type: string, state: LinkStatusRow['state'], reason = ''): LinkStatusRow => ({ key: `${d}|${type}`, prospectDomain: d, type, site: d, state, reason, reasonCode: '', hidden: false, wonAt: '' });
const out = (d: string, type: string, o: Partial<LinkOutreachRow> = {}) => ({ prospect_domain: d, type, status: 'drafted', target_url: 'https://acme.test/erp', sequence_json: '', fit_reason: '', ...o }) as unknown as LinkOutreachRow;
const SEQ = JSON.stringify([{ step: 0, subject: 'Thank you for naming Acme', body: 'Hello, thank you for naming Acme in "ERP tools for 2026". Our page on ERP setups would help your readers. ' + 'More words here. '.repeat(20) + '{{sender}}' }]);

describe('backlinkPitchOf', () => {
  it('a written pitch: its opening lines (no template field), the subject and our page', () => {
    const p = backlinkPitchOf([row('news.example', 'mention', 'to_review')], [out('www.news.example', 'mention', { sequence_json: SEQ })], 'news.example', 'mention');
    expect(p.state).toBe('draft');
    expect(p.subject).toBe('Thank you for naming Acme');
    expect(p.excerpt).toMatch(/^Hello, thank you for naming Acme/);
    expect(p.excerpt).toMatch(/\(more in the draft\)$/);
    expect(p.excerpt).not.toMatch(/\{\{/);
    expect(p.targetUrl).toBe('https://acme.test/erp');
  });
  it('nothing found yet means "Make a pitch"; another type of the same site does not count', () => {
    expect(backlinkPitchOf([], [], 'news.example', 'gap').state).toBe('none');
    expect(backlinkPitchOf([row('news.example', 'mention', 'to_review')], [], 'news.example', 'gap').state).toBe('none');
    expect(backlinkPitchOf([row('news.example', 'gap', 'found')], [], 'news.example', 'gap').state).toBe('none');
  });
  it('left out says why; a draft without text is still being written; no contact says so', () => {
    const left = backlinkPitchOf([row('farm.example', 'gap', 'left_out', 'sells posts or links')], [], 'farm.example', 'gap');
    expect(left).toMatchObject({ state: 'refused', reason: 'sells posts or links' });
    expect(backlinkPitchOf([row('a.example', 'gap', 'to_review')], [out('a.example', 'gap')], 'a.example', 'gap').state).toBe('queued');
    expect(backlinkPitchOf([row('b.example', 'gap', 'needs_contact')], [], 'b.example', 'gap')).toMatchObject({ state: 'queued', reason: 'No e-mail address on their site yet.' });
    expect(backlinkPitchOf([row('c.example', 'mention', 'sent')], [], 'c.example', 'mention').state).toBe('talks');
    expect(backlinkPitchOf([row('d.example', 'gap', 'todo')], [], 'd.example', 'gap').state).toBe('todo');
  });
  it('pitchExcerpt is safe on empty or broken JSON', () => {
    expect(pitchExcerpt('')).toEqual({ subject: '', excerpt: '' });
    expect(pitchExcerpt('{not json')).toEqual({ subject: '', excerpt: '' });
  });
});

describe('pitchRequestSchema / pitchOnly', () => {
  it('cleans the domain and lowercases the type; the engine shape is snake_case with empty strings for what was not given', () => {
    const r = pitchRequestSchema.parse({ prospectDomain: 'https://www.News-Daily.com/path', type: 'Mention', pageUrl: 'https://news-daily.com/erp' });
    expect(pitchOnly(r)).toEqual({ prospect_domain: 'news-daily.com', type: 'mention', page_url: 'https://news-daily.com/erp', target_url: '' });
  });
  it('refuses a non-domain, a strange type and a non-web address', () => {
    expect(pitchRequestSchema.safeParse({ prospectDomain: 'nothing', type: 'gap' }).success).toBe(false);
    expect(pitchRequestSchema.safeParse({ prospectDomain: 'a-site.com', type: 'gap site' }).success).toBe(false);
    expect(pitchRequestSchema.safeParse({ prospectDomain: 'a-site.com', type: 'gap', pageUrl: 'javascript:alert(1)' }).success).toBe(false);
    expect(pitchOnly(pitchRequestSchema.parse({ prospectDomain: 'a-site.com', type: 'lost', pageUrl: '', targetUrl: '' }))).toEqual({ prospect_domain: 'a-site.com', type: 'lost', page_url: '', target_url: '' });   // a Lost row with no address
    expect(pitchRequestSchema.safeParse({ prospectDomain: 'a-site.com', type: 'data_report' }).success && pitchRequestSchema.safeParse({ prospectDomain: 'a-site.com', type: 'tool' }).success).toBe(true);
  });
});
