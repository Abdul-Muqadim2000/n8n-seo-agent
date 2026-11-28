// TR28-K M20 (tester report 2026-11-28, both sites): "grades contradict each other: final 95+ vs score 64; 'cites no source' with Sources 12/15".
// Anonymised production cases (records by id only): reports 5c1d0570 / 23bb2786 (devaicon, page + its final version), page review 1655a721
// (devaicon live page grade, parts as stored on 2026-11-27).
import { describe, expect, it } from 'vitest';
import { liveGradeView, type PageLiveGrade } from './live-grade';
import { generatedRowView } from './page-review';

describe('TR28-K M20: the Score column names its measure', () => {
  // report 5c1d0570 (page run) and 23bb2786 (its final version): the same row pair the tester saw as "64" next to "grade 95+"
  const page = { title: 'Page: agentic ai development in uae', summary: { qa: 'Quality check passed', page: 'Service Page', score: 64, hasPage: true, keyword: 'agentic ai development in uae', verdict: 'GO_WITH_CHANGES', ladderRung: 4 } };
  const final = { title: 'Final version: "agentic ai development in uae"', summary: { ...page.summary, grade: 98, delivery: 'ready', finalVersion: true } };

  it("a page report's number is the search's opportunity score, said as one (never a bare number beside a grade)", () => {
    const v = generatedRowView(page);
    expect(v.score).toBe(64);
    expect(v.scoreText).toBe('opportunity 64');
    expect(v.scoreTitle).toMatch(/opportunity score of the search/i);
    expect(v.scoreTitle).toMatch(/not a grade of the page/i);
  });
  it("a final version's number is the grade of its text", () => {
    const v = generatedRowView(final);
    expect(v.scoreText).toBe('grade 95+');
    expect(v.scoreTitle).toMatch(/grade of the text of this final version/i);
  });
  it('no number, no text', () => {
    expect(generatedRowView({ title: 'Page: x', summary: { verdict: 'NOT_CHECKED' } }).scoreText).toBe('');
  });
});

describe('TR28-K M20: "cites no outside source" says why the part still has 12 of 15', () => {
  // page review 1655a721: the client's live page (7% of our text) cites nothing; the version we delivered had sources 15 of 15
  const stored = {
    score: 89, status: 'ready', label: 'Ready', blocking: [], advisory_count: 3, url: 'https://example-client.test/services/software-development-in-dubai', title: 'T', words: 2001,
    published_report_id: 'r1', checked_at: '2026-11-27T12:43:35.585Z',
    parts: [
      { dim: 'coverage', fix: 'Cover the topics the pages that rank cover (the missing terms are in the advice)', max: 15, label: 'topic coverage', points: 12, reasons: ['The page uses 78% of the topic terms the pages that rank use'] },
      { dim: 'sources', fix: 'Cite an official body, a research house, major press or vendor documentation', max: 15, label: 'sources', points: 12, reasons: ['The page cites no outside source'] },
    ],
  } as unknown as PageLiveGrade;

  it('the stored reason is read with what it means for the points', () => {
    const src = (liveGradeView(stored, null)?.parts ?? []).find((p) => p.dim === 'sources')!;
    expect(src.points).toBe(12);
    expect(src.reasons).toEqual(['The page cites no outside source and states no figure that needs one, so there was nothing to check: this part gets 12 of 15, never full marks']);
  });
  it('every other reason is unchanged', () => {
    const cov = (liveGradeView(stored, null)?.parts ?? []).find((p) => p.dim === 'coverage')!;
    expect(cov.reasons).toEqual(['The page uses 78% of the topic terms the pages that rank use']);
  });
  it('the plain words rule holds (no em dash, no curly quotes)', () => {
    const src = (liveGradeView(stored, null)?.parts ?? []).find((p) => p.dim === 'sources')!;
    expect(src.reasons.join(' ')).not.toMatch(/[—–“”‘’…]/);
  });
});
