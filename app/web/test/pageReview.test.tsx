import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { deliveryOf, renderMarkdown, type PageReviewView, type ReviewStage } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { TooltipProvider } from '@/components/ui/overlay';
import { ReviewBody } from '@/components/reports/review/ReviewPanels';
import { Compare } from '@/components/reports/review/PageEditor';
import {
  answeredCount,
  blocksToMarkdown,
  byPerson,
  choicesFor,
  contextLines,
  currentChoice,
  diffCounts,
  editableBlocks,
  groupQuestions,
  historyPush,
  historyStart,
  historyUndo,
  moveBlock,
  setHeadingLevel,
} from '@/components/reports/review/model';
import { ReviewLine } from '@/pages/site/_components/review-status';
import { factRows } from '@/components/site/StoredFacts';
import { makeCan, OrgContext } from '@/lib/context';
import { ThemeProvider } from '@/lib/theme';
import type { Me, Org } from '@seo/shared';
import { renderReport, report, text } from './renderReport';

// H3 (2026-10-28): the review of a written page on the web: the delivered status in plain words, the ranked questions (top three first,
// stored facts never asked), the final version, the approval, the editor's helpers and the content board line. Fixtures are anonymised.

vi.mock('@/components/reports/article', async (orig) => ({ ...(await orig<typeof import('@/components/reports/article')>()), ArticleViewer: () => null }));

const q = (id: string, rank: number, extra: Partial<PageReviewView['questions'][number]> = {}): PageReviewView['questions'][number] => ({
  id,
  rank,
  impact: 0.9 - rank / 100,
  kind: 'process',
  category: 'service',
  fact_key: `service.${id}`,
  source: 'claim',
  question: `Is this true for Nova&? Statement ${rank}`,
  why: 'Nothing on file says it, so the page does not claim it.',
  original: `Nova& runs a workshop before every project (${rank}).`,
  neutral: rank === 2 ? '' : `A workshop before a project helps (${rank}).`,
  in_page: rank === 2 ? 'left_out' : 'neutral',
  section: 'How a project starts',
  answer_type: 'choice',
  prefill: rank === 1 ? 'We start every project with a discovery workshop.' : '',
  prefill_source: rank === 1 ? 'https://www.novaand-demo.com/whatwedo' : '',
  use_for_future_pages: true,
  stored: null,
  ...extra,
});

const baseView = (over: Partial<PageReviewView> = {}): PageReviewView => {
  const questions = [q('q1', 1), q('q2', 2), q('q3', 3), q('q4', 4, { prefill: 'We run a workshop with every new client.', prefill_source: 'your business facts' }), q('q5', 5, { source: 'brief', answer_type: 'text', question: 'Is there a client result you are happy to publish?', original: '', neutral: '', in_page: 'left_out' }), q('q6', 6, { stored: { decision: 'yes', text: 'Offices in Ajman.', question: 'Where are your offices?', category: 'detail', at: '2026-10-20T00:00:00Z', by: null, reportId: null } })];
  return {
    reportId: 'rep-1',
    siteId: 'site-1',
    keyword: 'erp software uae',
    delivery: deliveryOf({ qa_delivery_status: 'ready_with_questions', qa_client_questions: questions, qa_grade: { score: 91, first_draft_review: 62 } }),
    questions,
    answers: { q1: { questionId: 'q1', factKey: 'service.q1', decision: 'yes', text: '', at: '2026-10-28T00:00:00Z', by: 'u1' } },
    delivered: { markdown: '# ERP software in the UAE\n\nIntro text.\n\n## How a project starts\n\nA workshop before a project helps.\n', title: 'ERP software in the UAE', metaDescription: '', slug: 'erp-software-uae' },
    clientVersion: null,
    finalize: { status: 'none', runId: null, reportId: null, error: null, startedAt: null, quote: { credits: 2, usd: 0.1 }, needed: true, reason: '' },
    approval: null,
    publish: { status: 'not_published', url: null, at: null },
    stage: 'questions',
    isFinal: false,
    finalOf: null,
    people: { 'u1': 'Owner' },
    ...over,
  };
};

const org = { id: 'org-test', name: 'Test Co', slug: 'test-co', role: 'owner' } as unknown as Org;
const me = { user: { id: 'u1', email: 'owner@example.org', name: 'Owner' }, orgs: [], platformAdmin: false } as unknown as Me;
const render = (el: React.ReactNode, role: 'owner' | 'viewer' = 'owner') =>
  renderToString(
    <ThemeProvider>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } })}>
        <TooltipProvider>
          <GuideProvider>
            <MemoryRouter>
              <OrgContext.Provider value={{ me, org, role, sites: [], can: makeCan(role) }}>{el}</OrgContext.Provider>
            </MemoryRouter>
          </GuideProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
const page = { id: 'rep-1', siteId: 'site-1', siteDomain: 'novaand-demo.com', stage: 'content', status: 'completed', title: 'Page', summary: {}, receivedAt: '2026-10-28T00:00:00Z', scheduled: false, files: [], runId: null, payload: {} } as never;
const NO_TELLS = /[\u2014\u2013\u201C\u201D\u2018\u2019\u2026]/;

describe('review helpers', () => {
  it('groups the open questions: the top three, the optional rest, the stored ones apart', () => {
    const g = groupQuestions(baseView().questions);
    expect(g.top.map((x) => x.id)).toEqual(['q1', 'q2', 'q3']);
    expect(g.optional.map((x) => x.id)).toEqual(['q4', 'q5']);
    expect(g.stored.map((x) => x.id)).toEqual(['q6']);
    expect(answeredCount(baseView())).toEqual({ answered: 1, total: 5 });
    expect(answeredCount(baseView({ answers: { q1: { questionId: 'q1', factKey: 'k', decision: 'skip', text: '', at: '', by: null } } })).answered).toBe(0);
  });

  it('says what the page says now, and offers "Leave it general" on every question', () => {
    expect(contextLines(q('a', 1)).nowLabel).toMatch(/instead for now/);
    expect(contextLines(q('b', 2)).nowLabel).toBe('The page leaves this out for now');
    expect(contextLines(q('c', 3, { in_page: 'cta' })).nowLabel).toMatch(/invitation/);
    expect(choicesFor({ answer_type: 'choice' })).toEqual(['yes', 'edit', 'general', 'remove', 'skip']);
    expect(choicesFor({ answer_type: 'text' })).toEqual(['answer', 'general', 'skip']);
    expect(currentChoice(q('t', 5, { answer_type: 'text', prefill: 'Ten projects' }), undefined)).toEqual({ decision: null, text: 'Ten projects' });
    expect(currentChoice(q('e', 1), { questionId: 'e', factKey: 'k', decision: 'edit', text: 'Mine', at: '', by: null })).toEqual({ decision: 'edit', text: 'Mine' });
  });

  it('editor: blocks round-trip, heading levels, moves, undo, comparison counts', () => {
    const md = '# Title\n\nFirst paragraph\nstill first.\n\n## Section\n\n- a\n- b\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n';
    const blocks = editableBlocks(md);
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'paragraph', 'heading', 'list', 'table']);
    expect(blocksToMarkdown(blocks)).toBe(md);
    expect(setHeadingLevel('## Section', 3)).toBe('### Section');
    expect(setHeadingLevel('Plain', 9)).toBe('#### Plain');
    expect(moveBlock(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveBlock(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
    let h = historyStart('one');
    h = historyPush(h, 'two');
    h = historyPush(h, 'two');
    expect(h.past).toEqual(['one']);
    expect(historyUndo(h).present).toBe('one');
    expect(diffCounts(md, md.replace('First paragraph', 'Changed paragraph') + '\nNew block.\n')).toMatchObject({ changed: 1, added: 1, removed: 0 });
  });

  it('stored facts are listed newest first', () => {
    const rows = factRows({ a: { decision: 'yes', text: 'A', question: 'qa', category: 'detail', at: '2026-10-01', by: null, reportId: null }, b: { decision: 'general', text: '', question: 'qb', category: 'detail', at: '2026-10-20', by: null, reportId: null } });
    expect(rows.map((r) => r.key)).toEqual(['b', 'a']);
  });
});

describe('review screens', () => {
  it('questions: the top three highlighted, the rest optional, stored facts not asked, suggestions to accept', () => {
    const t = text(render(<ReviewBody view={baseView()} report={page} />));
    expect(t).toContain('Questions only you can answer');
    expect(t).toContain('These 3 matter most');
    expect(t).toContain('Optional: 2 more questions');
    expect(t).toMatch(/Answered in your business details \( ?1 ?\)/);
    expect(t).toMatch(/Accept all suggestions \( ?1 ?\)/);
    expect(t).toContain('Leave it general');
    expect(t).toContain('Your website says');
    expect(t).toContain('Our suggestion');
    expect(t).toContain('1 of 5 answered');
    expect(t).toContain('Make the final version');
    expect(t).toContain('2 credits');
    expect(t).toContain('Approve and publish');
    expect(t).not.toMatch(NO_TELLS);
  });

  it('W05-C: a page whose suggestions all need the client\'s own words still offers one click (left general, the final version still possible) and says why the words are needed', () => {
    const qs = [q('q2', 2), q('q5', 5, { source: 'brief', answer_type: 'text', question: 'Is there a client result you are happy to publish?', original: '', neutral: '', in_page: 'left_out', prefill: 'We moved a distributor to Business Central in 14 weeks.', prefill_source: 'your business facts' })];
    const t = text(render(<ReviewBody view={baseView({ questions: qs, answers: {} })} report={page} />));
    expect(t).toMatch(/Leave the open questions general \( ?2 ?\)/);
    expect(t).not.toContain('Accept all suggestions');
    expect(t).toContain('left general on this page by that button');
    expect(t).toContain('We need this in your own words');
    expect(t).not.toMatch(NO_TELLS);
  });

  it('prod 2026-11-03 (devaicon.com): a save says what the edit fixed, and what is left from our version is advice', () => {
    const fixedOnly = {
      status: 'ready' as const, blocking: [], fixed: [{ code: 'review', text: '"Regional banks tend to report four symptoms:"' }],
      advisory: [{ code: 'delivered', text: 'Also in the version we delivered: Primary keyword missing from H1' }], checkedAt: '2026-11-03T10:00:00Z', ran: true, note: '',
    };
    const ok = text(render(<ReviewBody view={baseView({ questions: [], answers: {}, clientVersion: { markdown: '# A\n\nText.\n', savedAt: '2026-11-03T10:00:00Z', savedBy: 'u1', check: fixedOnly } })} report={page} />));
    expect(ok).toContain('Your edit fixed the problem we flagged');
    expect(ok).toContain('No longer on the page: "Regional banks tend to report four symptoms:"');
    expect(ok).toContain('Your version passed the check');
    expect(ok).toContain('Advice, nothing here stops you publishing');
    const still = { ...fixedOnly, status: 'not_ready' as const, fixed: [], blocking: [{ code: 'review', text: 'Still on the page: A second read of the page found a problem at "x": no source.' }] };
    const no = text(render(<ReviewBody view={baseView({ questions: [], answers: {}, clientVersion: { markdown: '# A\n\nText.\n', savedAt: '2026-11-03T10:00:00Z', savedBy: 'u1', check: still } })} report={page} />));
    expect(no).toContain('1 point stops your version from being published');
    expect(no).toContain('Still on the page:');
    expect(no).not.toContain('Your edit fixed');
    for (const s of [ok, no]) expect(s).not.toMatch(NO_TELLS);
  });

  it('a viewer sees the questions but cannot answer, approve or start the final version', () => {
    const html = render(<ReviewBody view={baseView()} report={page} />, 'viewer');
    expect(html).toMatch(/<fieldset[^>]*disabled/);
    expect(text(html)).not.toContain('Accept all suggestions');
  });

  it('finalising, done, failed and the final version itself', () => {
    expect(text(render(<ReviewBody view={baseView({ finalize: { ...baseView().finalize, status: 'running' }, stage: 'finalising' })} report={page} />))).toContain('Making the final version');
    const done = text(render(<ReviewBody view={baseView({ finalize: { ...baseView().finalize, status: 'done', reportId: 'rep-2', needed: false } })} report={page} />));
    expect(done).toContain('Open the final version');
    expect(done).toContain('Approve the final version and publish');
    expect(text(render(<ReviewBody view={baseView({ finalize: { ...baseView().finalize, status: 'failed', error: 'The engine did not answer.' } })} report={page} />))).toContain('Try again');
    const finalDone = { ...baseView().finalize, status: 'done' as const, reportId: 'rep-1', needed: false, reason: 'Nothing changed since the last final version: answer a question or edit the page first.' };
    const fin = text(render(<ReviewBody view={baseView({ isFinal: true, finalOf: 'rep-0', questions: [], finalize: finalDone })} report={page} />));
    expect(fin).toContain('This is the final version of your page');
    expect(fin).not.toContain('Make the final version');
    expect(fin).not.toContain('Make it again');
  });

  it('prod 2026-11-03 (devaicon.com): an edit made on the final version itself can be applied from that page', () => {
    const edited = { ...baseView().finalize, status: 'done' as const, reportId: 'rep-1', needed: true, reason: '' };
    const t = text(render(<ReviewBody view={baseView({ isFinal: true, finalOf: 'rep-0', questions: [], finalize: edited })} report={page} />));
    expect(t).toContain('You changed this version after it was made.');
    expect(t).toContain('Make it again with my edits and answers');
    expect(t).toContain('2 credits');
    expect(t).not.toContain('Open the final version');
    // an older final version points to the newest one
    const older = text(render(<ReviewBody view={baseView({ isFinal: true, finalOf: 'rep-0', questions: [], reportId: 'rep-old', finalize: { ...edited, reportId: 'rep-1' } })} report={page} />));
    expect(older).toContain('Open the newest final version');
    // the first version keeps its link and offers the same
    const first = text(render(<ReviewBody view={baseView({ finalize: { ...edited, reportId: 'rep-2' } })} report={page} />));
    expect(first).toContain('Open the final version');
    expect(first).toContain('Make it again with my edits and answers');
    for (const s of [t, older, first]) expect(s).not.toMatch(NO_TELLS);
  });

  it('not ready: approval waits and says why', () => {
    const v = baseView({ delivery: deliveryOf({ qa_delivery_status: 'not_ready', qa_blocking: [{ code: 'duplicate_page', text: 'This website already has a page for the same search: https://www.novaand-demo.com/erp', action: 'publish it as an update' }] }), stage: 'not_ready' });
    const t = text(render(<ReviewBody view={v} report={page} />));
    expect(t).toContain('Approval opens once nothing stops the page');
    expect(t).toContain('Not ready');
  });

  it('approved: the stage and the publishing options', () => {
    const t = text(render(<ReviewBody view={baseView({ approval: { approvedAt: '2026-10-28T10:00:00Z', approvedBy: 'Owner', reportId: 'rep-1' }, stage: 'approved' })} report={page} />));
    expect(t).toContain('Approved');
    expect(t).not.toContain('Approve and publish</button>');
  });

  it('who approved and who saved the client version are named, never shown as an internal id', () => {
    const uid = '7f3c2a10-5b1e-4c9d-8e2f-0a1b2c3d4e5f';
    const gone = '00000000-1111-4222-8333-444444444444';
    const t = text(
      render(
        <ReviewBody
          view={baseView({
            approval: { approvedAt: '2026-10-28T10:00:00Z', approvedBy: uid, reportId: 'rep-1' },
            clientVersion: { markdown: '# A\n\nText.\n', savedAt: '2026-10-28T09:00:00Z', savedBy: gone, check: null },
            people: { [uid]: 'Sara Haddad', [gone]: 'a team member' },
            stage: 'approved',
          })}
          report={page}
        />,
      ),
    );
    expect(t).toContain('by Sara Haddad');
    expect(t).toMatch(/Your version, saved .* by a team member\./);
    expect(t).not.toContain(uid);
    expect(t).not.toContain(gone);
    // an id the server did not name still never reaches the screen
    expect(byPerson({ people: {} }, uid)).toBe(' by a team member');
    expect(byPerson({ people: { [uid]: 'Sara Haddad' } }, null)).toBe('');
  });

  it('the editor preview shows https images and a labelled box for any other image (no blocked request, no script)', () => {
    const md = '# Page\n\n![Hero](images/erp-hero.webp)\n\n![Team](https://cdn.novaand-demo.com/team.jpg)\n\n![Old](http://novaand-demo.com/old.png)\n\n![x](javascript:alert(1)) <img src=x onerror=alert(1)>\n';
    const html = renderMarkdown(md, { preview: true });
    expect(html).toContain('<img src="https://cdn.novaand-demo.com/team.jpg" alt="Team"');
    expect(html).not.toMatch(/<img[^>]+src="(?!https:)/);
    expect(html).toContain('<span class="img-ph-label">Image to upload</span><span class="img-ph-name">erp-hero.webp</span>');
    expect(html).toContain('Image not shown (not a secure https address)');
    expect(html).not.toMatch(/javascript:|onerror|<script/i);
    // the final version's HTML keeps the page's own image paths
    expect(renderMarkdown(md)).toContain('<img src="images/erp-hero.webp"');
  });

  it('the comparison names each change in words, not colour only', () => {
    const t = text(renderToString(<Compare before={'# A\n\nOld text.\n'} after={'# A\n\nNew text.\n\nAdded text.\n'} />));
    expect(t).toContain('Changed');
    expect(t).toContain('Before:');
    expect(t).toContain('Now:');
  });

  it('content board line: stage, answered count, grade, link to the questions', () => {
    const stages: ReviewStage[] = ['questions', 'live_verified'];
    const html = render(<ReviewLine review={{ reportId: 'rep-1', stage: stages[0]!, label: '', questions: 4, answered: 1, grade: 88 }} orgId="org-test" />);
    expect(text(html)).toContain('Ready, stronger with your input');
    expect(text(html)).toContain('1 of 4 questions answered');
    expect(text(html)).toContain('grade 88/100');
    expect(html).toContain('/o/org-test/reports/rep-1#questions');
    expect(text(render(<ReviewLine review={{ reportId: 'rep-1', stage: stages[1]!, label: '', questions: 0, answered: 0, grade: null }} orgId="org-test" />))).toContain('Live, checked');
  });
});

describe('page report with the delivered status', () => {
  const md = '# ERP software in the UAE\n\nIntro.\n';
  it('leads with the status in plain words and the grade of the delivered page', () => {
    const t = text(
      renderReport(
        report('content', {
          keyword: 'erp software uae',
          html: '<article><h1>ERP software in the UAE</h1><p>Intro.</p></article>',
          markdown: md,
          meta: { title: 'ERP software in the UAE', slug: 'erp-software-uae', content_score: 91 },
          qa_delivery_status: 'ready_with_questions',
          qa_client_questions: [q('q1', 1), q('q2', 2)],
          qa_grade: { score: 91, first_draft_review: 62 },
          qa_publishable: true,
        }),
      ),
    );
    expect(t).toContain('Ready, and stronger with your input (2 questions)');
    expect(t).toContain('Grade of the page you receive');
    expect(t).toContain('The first draft, before any fix, was rated 62/100');
    expect(t).toContain('Answer 2 questions');
    expect(t).not.toContain('needs your edits before you publish it');
  });

  it('not ready: the reason, what we did and what you do', () => {
    const t = text(
      renderReport(
        report('content', {
          keyword: 'erp software uae',
          html: '<article><h1>x</h1></article>',
          markdown: md,
          meta: {},
          qa_delivery_status: 'not_ready',
          qa_blocking: [{ code: 'duplicate_page', text: 'This website already has a page for the same search: https://www.novaand-demo.com/erp', action: 'publish it as an update' }],
          qa_not_ready: true,
        }),
      ),
    );
    expect(t).toContain('Not ready: this website already has a page for the same search');
    expect(t).toContain('What you do: publish it as an update of your existing page');
  });

  it('an older report keeps the finish-by-hand path', () => {
    const t = text(renderReport(report('content', { keyword: 'erp software uae', html: '<article><h1>x</h1></article>', markdown: md, meta: {}, qa_not_ready: true, qa_reasons: ['A bracket left in the text'] })));
    expect(t).toContain('needs your edits before you publish it');
    expect(t).not.toContain('Grade of the page you receive');
  });
});

// Client reports 2026-11-11: a final version graded before our checks improved (10 November) may be made again once, free; the report page
// and the Content card say so in plain words.
describe('a final version graded with our older checks', () => {
  const REASON = 'Our checks improved on 10 November: make the final version again for an up-to-date grade';
  const frozen = deliveryOf({ qa_delivery_status: 'not_ready', qa_grade: { score: 59 }, qa_blocking: [{ code: 'review', text: 'A second read of the page found a problem at "Our work runs in three phases:"' }] });
  const recheck = { ...baseView().finalize, status: 'done' as const, reportId: 'rep-1', needed: true, reason: REASON, quote: { credits: 0, usd: 0 }, recheck: { reason: REASON, free: true } };
  it('the final version itself offers the free re-make, with the reason, and never a price', () => {
    const t = text(render(<ReviewBody view={baseView({ isFinal: true, finalOf: 'rep-0', questions: [], answers: {}, delivery: frozen, stage: 'not_ready', finalize: recheck })} report={page} />));
    expect(t).toContain('Our checks improved');
    expect(t).toContain(`${REASON}. This re-make is free: no credits are used.`);
    expect(t).toContain('The final version was graded with our older checks.');
    expect(t).toContain('Make it again with the improved checks');
    expect(t).toContain('Free this time');
    expect(t).not.toContain('You changed this version after it was made.');
    expect(t).not.toMatch(NO_TELLS);
  });
  it('the delivered page with no final version offers it on its main button', () => {
    const t = text(render(<ReviewBody view={baseView({ questions: [], answers: {}, delivery: frozen, stage: 'not_ready', finalize: { ...recheck, status: 'none', reportId: null } })} report={page} />));
    expect(t).toContain('Make the final version');
    expect(t).toContain('Free this time');
    expect(t).not.toContain(`Free this time · ${REASON}`);
  });
  it('the Content card says it with a link to make it again', () => {
    const html = render(<ReviewLine review={{ reportId: 'rep-1', stage: 'not_ready', label: '', questions: 0, answered: 0, grade: 59, recheck: true }} orgId="org-test" />);
    expect(text(html)).toContain(`${REASON}. It is free this time.`);
    expect(text(html)).toContain('Make the final version again (free)');
    expect(html).toContain('#final-version');
    expect(text(render(<ReviewLine review={{ reportId: 'rep-1', stage: 'not_ready', label: '', questions: 0, answered: 0, grade: 59 }} orgId="org-test" />))).not.toContain('Our checks improved');
  });
});
