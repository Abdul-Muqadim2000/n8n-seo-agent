import { describe, expect, it } from 'vitest';
import { hostSplitIsReal } from './site-health';

// TR28-F H12 (techand.ai, site tracker reports 2026-11-05 .. 2026-11-26, anonymised host): the stored `host_split` of a working bare-to-www
// redirect (Google's canonical = the site's own www host) and the real split of exec 634 (Google keeps the bare host).
const stale = { pages: [{ url: 'https://client-t.example/power-platform-analytics-uae', indexed: false, coverage: 'Page with redirect', google_canonical: 'https://www.client-t.example/power-platform-analytics-uae' }], google_host: 'www.client-t.example', site_host: 'www.client-t.example', google_home: 'https://www.client-t.example', site_home: 'https://www.client-t.example', checked: 12 };
describe('TR28-F H12: a host split names two different hosts', () => {
  it('the stored split of a working redirect (the same host twice) is not real', () => expect(hostSplitIsReal(stale)).toBe(false));
  it('a real split (Google keeps the bare host while the site names www) is', () =>
    expect(hostSplitIsReal({ ...stale, google_host: 'client-t.example', google_home: 'https://client-t.example' })).toBe(true));
  it('nothing stored is no split', () => expect(hostSplitIsReal(null)).toBe(false));
});
