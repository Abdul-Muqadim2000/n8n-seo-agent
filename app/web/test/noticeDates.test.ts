import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// AUDIT E-5 follow-up (2026-12-12): the run notices show times in the website's zone. A date-only value (the settle date "until
// 2027-01-15") is a calendar day: read as the viewer's midnight and shown in a zone west of the viewer it became the day before.
const before = process.env.TZ;
beforeAll(() => { process.env.TZ = 'Asia/Karachi'; });   // a viewer east of the website
afterAll(() => { if (before === undefined) delete process.env.TZ; else process.env.TZ = before; });

describe('notice dates in the website zone', () => {
  it('keeps a date-only value on its own day', async () => {
    const { noticeFormat } = await import('../src/pages/tools/_components/kit');
    const f = noticeFormat('America/New_York');
    expect(f.day('2027-01-15')).toMatch(/15/);
    expect(f.day('2027-01-15')).not.toMatch(/14/);
  }, 30000);   // the first import of the page kit takes about 4.5 s on its own
  it('still moves a timestamp into the website zone', async () => {
    const { noticeFormat } = await import('../src/pages/tools/_components/kit');
    const f = noticeFormat('America/New_York');
    // 03:00 UTC on the 15th is still the 14th in New York
    expect(f.day('2027-01-15T03:00:00Z')).toMatch(/14/);
    expect(f.when('2027-01-15T03:00:00Z')).toMatch(/22:00.*\(America\/New_York\)/);
  }, 30000);
});
