// TR28-D H19 (tester report 2026-11-28, devaicon.com): the business profile accepted the city Sharjah, the country Pakistan and a UAE phone
// number; the LocalBusiness schema then printed "Sharjah, PK". Anonymised from the production row (seo_profiles, devaicon.com: city Sharjah,
// country_code PK, phone +971, two offices: Sharjah and Multan). The profile is one office: city, region, country and phone of one place.
import { describe, expect, it } from 'vitest';
import { profileInput, profileFieldsChecked } from './schemas';
import { phoneCountries, placeCountries, profileLocationProblems } from './profile';

const base = { mode: 'profile' as const, siteId: '00000000-0000-4000-8000-000000000001', businessName: 'Example Software', author: { name: 'A. Writer' } };
const devaiconCase = { ...base, address: { street: 'Office 1, Example Tower', city: 'Sharjah', region: '', postalCode: '', country: 'Pakistan' as const }, phone: '+971 6 000 0000' };

describe('TR28-D H19: the business profile is one office', () => {
  it('the production case (Sharjah + Pakistan + a UAE phone) is refused on the city and on the phone', () => {
    // fail-before: profileInput accepted it and the engine stored it
    const r = profileInput.safeParse(devaiconCase);
    expect(r.success).toBe(false);
    const paths = (r.error?.issues ?? []).map((i) => i.path.join('.'));
    expect(paths).toContain('address.city');
    expect(paths).toContain('phone');
    expect(r.error!.issues.find((i) => i.path.join('.') === 'address.city')!.message).toMatch(/^Sharjah is in United Arab Emirates, not Pakistan\./);
    expect(r.error!.issues.find((i) => i.path.join('.') === 'phone')!.message).toMatch(/^This is a United Arab Emirates number, and the address is in Pakistan\./);
  });
  it('the form checks the same', () => {
    expect(profileFieldsChecked.safeParse(devaiconCase).success).toBe(false);
  });
  it('either office on its own is accepted', () => {
    expect(profileInput.safeParse({ ...devaiconCase, address: { ...devaiconCase.address, country: 'United Arab Emirates' } }).success).toBe(true);
    expect(profileInput.safeParse({ ...devaiconCase, address: { ...devaiconCase.address, city: 'Multan' }, phone: '+92 61 000 0000' }).success).toBe(true);
  });
  it('techand.ai (Dubai, Dubai, UAE, +971) is accepted', () => {
    expect(profileLocationProblems({ address: { city: 'Dubai', region: 'Dubai', country: 'United Arab Emirates' }, phone: '+971 4 000 0000' })).toEqual([]);
  });
  it('places and numbers it does not know are never judged', () => {
    expect(profileLocationProblems({ address: { city: 'Smalltown', region: 'Punjab', country: 'Pakistan' }, phone: '061 000 0000' })).toEqual([]);
    expect(profileLocationProblems({ address: { city: '', region: '', country: '' }, phone: '+44 20 0000 0000' })).toEqual([]);
  });
  it('with no country, the city decides', () => {
    expect(profileLocationProblems({ address: { city: 'Sharjah', region: '', country: '' }, phone: '+92 61 000 0000' }).map((p) => p.path.join('.'))).toEqual(['phone']);
  });
  it('a region in another country is refused', () => {
    expect(profileLocationProblems({ address: { city: 'Multan', region: 'Dubai', country: 'Pakistan' }, phone: '' }).map((p) => p.path.join('.'))).toEqual(['address.region']);
  });
  it('calling codes and places', () => {
    expect(phoneCountries('+971 50 000 0000')).toEqual(['AE']);
    expect(phoneCountries('0092 61 000')).toEqual(['PK']);
    expect(phoneCountries('+1 212 000 0000')).toEqual(['US', 'CA']);
    expect(phoneCountries('04 000 0000')).toEqual([]);
    expect(placeCountries('Sharjah')).toEqual(['AE']);
    expect(placeCountries('GCC')).toEqual([]);
  });
});
