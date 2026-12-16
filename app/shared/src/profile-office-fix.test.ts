// Launch gaps 2026-12-16 (A1, item 1): "Fix it" proposes the one consistent office of a mixed business profile, never an invented address.
import { describe, expect, it } from 'vitest';
import { officeChangeText, profileLocationProblems, profileOfficeFix } from './profile';

describe('profileOfficeFix: one office in one click', () => {
  it('Sharjah + Pakistan + a UAE phone becomes the UAE (the city decides)', () => {
    const f = profileOfficeFix({ address: { city: 'Sharjah', region: '', country: 'Pakistan' }, phone: '+971 6 000 0000' });
    expect(f).not.toBeNull();
    expect(f!.iso).toBe('AE');
    expect(f!.basis).toBe('city');
    expect(f!.changes).toEqual([{ field: 'address.country', label: 'Country', from: 'Pakistan', to: 'United Arab Emirates' }]);
    expect(f!.remaining).toEqual([]);
    expect(officeChangeText(f!.changes[0]!)).toBe('Country: Pakistan becomes United Arab Emirates');
  });

  it('the stored ISO code (country_code PK) reads the same', () => {
    expect(profileOfficeFix({ address: { city: 'Sharjah', country: 'PK' }, phone: '+971 6 000 0000' })?.iso).toBe('AE');
  });

  it('a profile that agrees with itself has nothing to fix', () => {
    expect(profileOfficeFix({ address: { city: 'Dubai', region: 'Dubai', country: 'United Arab Emirates' }, phone: '+971 4 000 0000' })).toBeNull();
    expect(profileOfficeFix(null)).toBeNull();
  });

  it('with an unknown city the phone decides', () => {
    // a city the gazetteer does not know and a region of another country: the phone's country, the region cleared, nothing invented
    const f = profileOfficeFix({ address: { city: 'Smalltown', region: 'Dubai', country: 'Pakistan' }, phone: '+92 61 000 0000' });
    expect(f?.basis).toBe('phone');
    expect(f?.iso).toBe('PK');
    expect(f?.changes.map((c) => c.field)).toEqual(['address.region']);
    expect(officeChangeText(f!.changes[0]!)).toMatch(/^Region or state: Dubai is cleared/);
  });

  // REVIEW_APP L1 (2026-12-16): the stored country is never replaced unless the phone points at the new one too
  it('the stored country and the phone agree and the city disagrees: nothing is proposed (the city name may be another place)', () => {
    expect(profileLocationProblems({ address: { city: 'Multan', country: 'United Arab Emirates' }, phone: '+971 4 000 0000' })).toHaveLength(1);
    expect(profileOfficeFix({ address: { city: 'Multan', country: 'United Arab Emirates' }, phone: '+971 4 000 0000' })).toBeNull();
    // Dublin, Ohio with the country United States: never "becomes Ireland", with a +1 phone or a local one
    expect(profileOfficeFix({ address: { city: 'Dublin', region: '', country: 'United States' }, phone: '+1 614 000 0000' })).toBeNull();
    expect(profileOfficeFix({ address: { city: 'Dublin', region: '', country: 'United States' }, phone: '614 000 0000' })).toBeNull();
  });

  it('a stored country with no phone to support the city: nothing is proposed', () => {
    expect(profileOfficeFix({ address: { city: 'Sharjah', country: 'Pakistan' }, phone: '' })).toBeNull();
  });

  it('a service area in another country stays a service area, not the office', () => {
    const p = { address: { city: 'Sharjah', region: '', country: 'Pakistan' }, phone: '+971 6 000 0000', serviceAreas: ['Multan', 'Lahore'] };
    const f = profileOfficeFix(p);
    expect(f?.iso).toBe('AE');
    expect(f?.changes.some((c) => (c.field as string) === 'serviceAreas')).toBe(false);
    expect(p.serviceAreas).toEqual(['Multan', 'Lahore']);
  });

  it('nothing to decide from (unknown city, local phone) proposes nothing', () => {
    expect(profileLocationProblems({ address: { city: 'Smalltown', region: 'Dubai', country: 'Pakistan' }, phone: '061 000 0000' })).toHaveLength(1);
    expect(profileOfficeFix({ address: { city: 'Smalltown', region: 'Dubai', country: 'Pakistan' }, phone: '061 000 0000' })).toBeNull();
  });

  it('only the phone is wrong: the country already matches the city, so there is no one-click fix', () => {
    expect(profileOfficeFix({ address: { city: 'Dubai', country: 'United Arab Emirates' }, phone: '+92 61 000 0000' })).toBeNull();
  });

  it('no country set: the city sets it, and the phone of another country stays a remaining step', () => {
    const f = profileOfficeFix({ address: { city: 'Sharjah', country: '' }, phone: '+92 61 000 0000' });
    expect(f?.changes).toEqual([{ field: 'address.country', label: 'Country', from: '', to: 'United Arab Emirates' }]);
    expect(officeChangeText(f!.changes[0]!)).toBe('Country: not set becomes United Arab Emirates');
    expect(f?.remaining).toHaveLength(1);
  });
});
