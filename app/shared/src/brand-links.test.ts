import { describe, expect, it } from 'vitest';
import {
  brandCopyOf, cleanPressTopics, listingNeedsProfile, pitchUsesProfile, deadlineInfo, expertAlertOf, isBrandLink, listingRelText, openExpertRequests, profileRowProblems, profileUrlProblem, replyByOf,
} from './brand-links';
import { alertSourceLabel } from './alerts';
import { relLabel } from './rel-label';
import { LINK_KINDS } from './backlinks';
import { profileFields } from './schemas';

// R3-P5 (backlinks upgrade round 3, items 7 + 11): brand links, the profile gate and journalist requests with deadlines.
const now = new Date('2026-12-11T09:00:00Z');

describe('brand links', () => {
  it('labels links dofollow / nofollow (contract 11)', () => {
    expect(relLabel('followed')).toBe('dofollow');
    expect(relLabel('nofollow')).toBe('nofollow');
    expect(relLabel('nofollow ugc')).toBe('ugc');
    expect(relLabel('')).toBe('not checked');
    expect(listingRelText({ status: 'linked', rel: 'nofollow' })).toBe('nofollow');
    expect(listingRelText({ status: 'missing', rel: 'followed' })).toBe('usually dofollow');
    expect(listingRelText({ status: 'missing', rel: 'none' })).toBe('usually no link');
    expect(listingRelText({ status: 'missing', rel: 'website' })).toBe('usually dofollow');
  });
  it('counts the moved profiles as brand links by category or id', () => {
    expect(isBrandLink({ id: 'github', category: 'brand' })).toBe(true);
    expect(isBrandLink({ id: 'g2', category: 'review' })).toBe(true);
    expect(isBrandLink({ id: 'clutch', category: 'directory' })).toBe(false);
  });
  it('refuses a profile address that is not a link on the platform', () => {
    expect(profileUrlProblem('github.com/acme', 'acme.com')).toMatch(/full address/);
    expect(profileUrlProblem('https://www.acme.com/about', 'acme.com')).toMatch(/your own website/);
    expect(profileUrlProblem('https://github.com/acme/tool', 'acme.com')).toBe('');
    expect(profileUrlProblem('', 'acme.com')).toBe('');
  });
  it('offers no text to copy while the business profile disagrees with itself (devaicon: Sharjah, Pakistan, UAE phone)', () => {
    const bad = { city: 'Sharjah', region: '', country_code: 'PK', phone: '+971 50 123 4567', author_bio: 'We build AI.', tagline: 'AI for business', description: 'Long text', business_name: 'Devaicon' };
    expect(profileRowProblems(bad).length).toBeGreaterThan(0);
    const held = brandCopyOf(bad);
    expect(held.held).toBe(true);
    expect(held.bio).toBe('');
    expect(held.tagline).toBe('');
    expect(held.description).toBe('');
    const ok = brandCopyOf({ ...bad, city: 'Sharjah', country_code: 'AE' });
    expect(ok.held).toBe(false);
    expect(ok.bio).toBe('We build AI.');
    expect(ok.tagline).toBe('AI for business');
  });
  it('holds only a pitch that quotes the profile (address, city, country, phone) and the listings that show it', () => {
    const r = { street_address: '12 Al Majaz Street', city: 'Sharjah', country_code: 'PK', phone: '+971 50 123 4567' };
    expect(pitchUsesProfile('Our office in Sharjah can help.', r)).toBe('city');
    expect(pitchUsesProfile('We work with schools in Pakistan.', r)).toBe('country');
    expect(pitchUsesProfile('Visit 12 Al Majaz Street.', r)).toBe('address');
    expect(pitchUsesProfile('Call 050 123 4567.', r)).toBe('phone');
    expect(pitchUsesProfile('Our guide covers AI automation for schools.', r)).toBe('');
    expect(listingNeedsProfile({ category: 'local' })).toBe(true);
    expect(listingNeedsProfile({ category: 'brand' })).toBe(false);
  });
  it('limits the tagline to 80 and the description to 300 characters in the profile form', () => {
    expect(profileFields.safeParse({ tagline: 'x'.repeat(81) }).success).toBe(false);
    expect(profileFields.safeParse({ description: 'x'.repeat(301) }).success).toBe(false);
    expect(profileFields.safeParse({ tagline: 'x'.repeat(80), description: 'x'.repeat(300) }).success).toBe(true);
  });
  it('calls the group "Brand links" and says they help trust and AI answers, not rankings', () => {
    const info = Object.values(LINK_KINDS).find((x) => x.label === 'Brand links');
    expect(info).toBeTruthy();
    expect(JSON.stringify(LINK_KINDS)).not.toMatch(/Listings and profiles/);
  });
});

describe('journalist requests', () => {
  it('turns a deadline into a countdown', () => {
    expect(deadlineInfo('2026-12-14', now)).toMatchObject({ daysLeft: 3, label: '3 days left', passed: false, soon: false });
    expect(deadlineInfo('2026-12-12', now)).toMatchObject({ label: 'Deadline tomorrow', soon: true });
    expect(deadlineInfo('2026-12-11', now)).toMatchObject({ label: 'Deadline today', soon: true });
    expect(deadlineInfo('2026-12-01', now)).toMatchObject({ passed: true });
    expect(deadlineInfo('end of next week', now)).toMatchObject({ date: '', label: 'Deadline: end of next week' });
    expect(deadlineInfo('', now)).toBeNull();
  });
  it('lists open requests nearest deadline first and drops past ones', () => {
    const list = openExpertRequests([
      { type: 'press', status: 'drafted', deadline: '2026-12-20', prospectDomain: 'a.com' },
      { type: 'digest', status: 'ready', deadline: '2026-12-12', prospectDomain: 'b.com' },
      { type: 'press', status: 'drafted', deadline: '2026-12-01', prospectDomain: 'c.com' },
      { type: 'press', status: 'not_fit', deadline: '', prospectDomain: 'd.com' },
      { type: 'resource', status: 'drafted', deadline: '', prospectDomain: 'e.com' },
    ], now);
    expect(list.map((x) => x.prospectDomain)).toEqual(['b.com', 'a.com']);
  });
  it('reads the Bluesky reply mark from the checks', () => {
    expect(replyByOf('{"reply_by":"bluesky"}')).toBe('bluesky');
    expect(replyByOf('{}')).toBe('');
    expect(replyByOf('not json')).toBe('');
  });
  it('raises one alert per request, high when the deadline is close', () => {
    const a = expertAlertOf({ prospect_domain: 'Bsky.App', type: 'press', title: '', url: '', request: 'Looking for AI experts in the UAE', deadline: '2026-12-12', reply_by: 'bluesky', posted: '' }, now);
    expect(a.key).toBe('expert:press:bsky.app');
    expect(a.severity).toBe('high');
    expect(a.summary).toMatch(/reply on Bluesky/);
    expect(a.subject).not.toMatch(/[—“”…]/);
    expect(alertSourceLabel('expert_request')).toMatch(/journalist request/);
  });
  it('cleans the topic watch list', () => {
    expect(cleanPressTopics(['  AI ', 'ai', 'Software  Development', '', 'x'.repeat(50)])).toEqual(['ai', 'software development', 'x'.repeat(40)]);
    expect(cleanPressTopics(Array.from({ length: 12 }, (_, i) => `t${i}`)).length).toBe(8);
  });
});
