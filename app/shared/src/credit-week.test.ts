// Launch gaps 2026-12-16 (A1, item 3): the next 7 days of scheduled charges against the credits available, and the first run not covered.
import { describe, expect, it } from 'vitest';
import { shortfallNotice, upcomingCharges, weekShortfall } from './credit-forecast';

const now = new Date('2026-12-16T12:00:00Z');
const site = (domain: string, cycles: { at: string; monthly: boolean }[], rows: { id: string; label: string; credits: number }[]) => ({ domain, cycles, rows });

describe('upcomingCharges', () => {
  it('weekly rows charge a week share at each cycle in the window; the audit only in a monthly cycle; the pulse daily', () => {
    const c = upcomingCharges(
      [
        site('a.com', [{ at: '2026-12-18T02:00:00Z', monthly: true }, { at: '2026-12-25T02:00:00Z', monthly: false }], [
          { id: 'site_report', label: 'Weekly site report', credits: 43.3 },
          { id: 'audit', label: 'Technical audit', credits: 20 },
          { id: 'ai_pulse', label: 'Daily AI pulse', credits: 30 },
          { id: 'research', label: 'Research refresh', credits: 90 },
          { id: 'blog_posts', label: 'Pages', credits: 0 },
        ]),
      ],
      now,
    );
    expect(c.filter((x) => x.row === 'site_report')).toEqual([{ domain: 'a.com', row: 'site_report', label: 'Weekly site report', at: '2026-12-18T02:00:00Z', credits: 10 }]);
    expect(c.filter((x) => x.row === 'audit').map((x) => x.credits)).toEqual([20]);
    expect(c.filter((x) => x.row === 'ai_pulse')).toHaveLength(7);
    expect(c.filter((x) => x.row === 'ai_pulse')[0]!.credits).toBe(1);
    expect(c.some((x) => x.row === 'research' || x.row === 'blog_posts')).toBe(false);
    // soonest first
    expect(c.map((x) => x.at)).toEqual([...c.map((x) => x.at)].sort());
  });
  it('a cycle past or beyond 7 days is not counted', () => {
    const c = upcomingCharges([site('a.com', [{ at: '2026-12-15T02:00:00Z', monthly: true }, { at: '2026-12-24T02:00:00Z', monthly: true }], [{ id: 'backlinks', label: 'Backlinks', credits: 43.3 }])], now);
    expect(c).toEqual([]);
  });
});

describe('weekShortfall', () => {
  const charges = upcomingCharges(
    [
      site('a.com', [{ at: '2026-12-17T02:00:00Z', monthly: false }], [{ id: 'site_report', label: 'Weekly site report', credits: 216.5 }]),
      site('b.com', [{ at: '2026-12-19T02:00:00Z', monthly: false }], [{ id: 'ai_visibility', label: 'AI visibility', credits: 433 }]),
    ],
    now,
  );
  it('names the first run the credits do not cover, with what the runs before it use', () => {
    const s = weekShortfall(charges, 80);
    expect(s.needed).toBe(150);
    expect(s.short).toBe(true);
    expect(s.first?.domain).toBe('b.com');
    expect(s.first?.credits).toBe(100);
    expect(s.usedBefore).toBe(50);
  });
  it('the first run itself when even it is not covered', () => {
    expect(weekShortfall(charges, 10).first?.domain).toBe('a.com');
  });
  it('enough credits: no shortfall', () => {
    const s = weekShortfall(charges, 150);
    expect(s.short).toBe(false);
    expect(s.first).toBeNull();
  });
});

describe('shortfallNotice', () => {
  it('names the site, the run, the date, the credits needed and what is left', () => {
    const charges = upcomingCharges([site('b.com', [{ at: '2026-12-19T02:00:00Z', monthly: false }], [{ id: 'ai_visibility', label: 'AI visibility check', credits: 433 }])], now);
    const n = shortfallNotice(weekShortfall(charges, 40), () => 'Saturday 19 December');
    expect(n.subject).toBe('Your credits do not cover the next 7 days of scheduled work');
    expect(n.lines[0]).toBe("Your websites' scheduled work for the next 7 days needs about 100 credits, and you have 40 credits available.");
    expect(n.lines[1]).toBe('The first run your credits do not cover: AI visibility check for b.com on Saturday 19 December. It needs about 100 credits, and about 40 credits will be left by then.');
    expect(n.lines.join(' ')).not.toMatch(/[\u2014\u2018\u2019\u201c\u201d]/);
  });
});
