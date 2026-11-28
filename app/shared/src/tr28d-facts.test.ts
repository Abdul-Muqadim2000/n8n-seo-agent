// TR28-D H11 / M37 (tester report 2026-11-28): "the same question asked 5-6 times despite never ask again; devaicon keeps both '5 years' and
// '18+ years' as facts; page sentences, headings or button text saved as Confirmed answers". Anonymised from production (sites.fact_answers of
// devaicon.com and techand.ai, read 2026-11-28; report payloads 9afd093d, 2777b7fd, db5694a2, f4525c55): the keys, questions, decisions,
// dates and suggestions are the real ones, the business is "Acme".
import { describe, expect, it } from 'vitest';
import { factsForEngine, openQuestions, pageChromeLike, questionsOf, storedFactFor, supersededFactKeys, type FactAnswers } from './page-review';

const fa = (at: string, decision: 'yes' | 'edit' | 'answer' | 'general' | 'remove', text: string, question: string, category = 'proof') => ({ at, by: null, decision, text, question, category, reportId: null });
// the six answers devaicon gave to one question, in order (keys as the engine made them)
const FACTS: FactAnswers = {
  'proof.facts_list_both_years_delivery_projects': fa('2026-10-30T02:34:00Z', 'answer', '18+ years of delivery, 550+ projects', "Your facts list both '18+ years of delivery, 550+ projects' and 'a journey of 5 years with 100+ projects'. Which should this page use, and how should the two be explained?"),
  'credential.form_says_years_projects_site_says': fa('2026-11-02T10:20:00Z', 'answer', '5 years and 100+ projects', 'Your form says 18+ years and 550+ projects, but the site says 5 years and 100+ projects. Which figure should this page publish?', 'credential'),
  'credential.facts_list_both_years_projects_years': fa('2026-11-02T12:04:00Z', 'answer', '5 years, 100+ projects', "Your facts list both '5 years, 100+ projects' and '18+ years of delivery, 550+ projects'. Which figure is correct for this page, and what does the 18+ years cover?", 'credential'),
  'credential.site_shows_both_years_projects_years': fa('2026-11-05T08:06:00Z', 'answer', '5 years, 100+ projects', "Your site shows both '5 years, 100+ projects' and '18+ years, 550+ projects'. Which figures are correct for this page, and what does each refer to?", 'credential'),
  'proof.site_shows_both_years_projects_years': fa('2026-11-10T09:05:00Z', 'answer', '5 years, 100+ projects', "Your site shows both '5 years, 100+ projects' and '18+ years of delivery, 550+ projects'. Which is correct for Acme, and what does the larger figure cover?"),
  'service.review_acme_security_practices': fa('2026-10-30T02:34:00Z', 'yes', "You can review Acme's security practices.", 'Is this true for Acme? The page says: "You can review Acme\'s security practices."', 'service'),
};

describe('TR28-D H11: one question, one answer', () => {
  it('the sixth asking (another category, other words) is answered from the stored answers, not asked again', () => {
    // the question of 2026-11-27 (report dc4edf9f), key detail.site_shows_both_years_projects_years: fail-before it was open
    const q = questionsOf({ qa_client_questions: [{ id: 'q1', fact_key: 'detail.site_shows_both_years_projects_years', source: 'brief', category: 'detail', question: "Your site shows both '5 years, 100+ projects' and '18+ years of delivery, 550+ projects'. Which figure should this page use, and what does the second one refer to?" }] });
    expect(openQuestions(q, {}, FACTS)).toEqual([]);
    expect(storedFactFor(q[0]!, FACTS)?.text).toBe('5 years, 100+ projects');
  });
  it('the same figures asked in new words (no shared key words) are the same question', () => {
    const q = questionsOf({ qa_client_questions: [{ id: 'q1', fact_key: 'proof.which_experience_figure_publish', source: 'brief', category: 'proof', question: 'Your pages say 18+ years with 550+ projects but also 5 years with 100+ projects: which one is right?' }] });
    expect(openQuestions(q, {}, FACTS)).toEqual([]);
  });
  it('only the newest answer is sent as a fact: "18+ years" (replaced on 2 November) no longer stands beside "5 years"', () => {
    // fail-before: business_facts_kv carried both
    const kv = factsForEngine(FACTS).business_facts_kv;
    expect(Object.values(kv)).not.toContain('18+ years of delivery, 550+ projects');
    expect(Object.entries(kv)).toEqual([
      ['proof.site_shows_both_years_projects_years', '5 years, 100+ projects'],
      ['service.review_acme_security_practices', "You can review Acme's security practices."],
    ]);
    // every key stays decided: the engine never asks any of them again
    expect(factsForEngine(FACTS).stored_fact_keys).toHaveLength(6);
    expect([...supersededFactKeys(FACTS)].sort()).toHaveLength(4);
  });
  it('"Leave it general" never drops a fact; an unrelated question is still asked', () => {
    const f: FactAnswers = { ...FACTS, 'detail.site_shows_both_years_projects_years': fa('2026-11-27T11:27:00Z', 'general', '', "Your site shows both '5 years, 100+ projects' and '18+ years'. Which one?", 'detail') };
    expect(factsForEngine(f).business_facts_kv['proof.site_shows_both_years_projects_years']).toBe('5 years, 100+ projects');
    const other = questionsOf({ qa_client_questions: [{ id: 'q9', fact_key: 'proof.share_uae_automation_project_result', source: 'brief', category: 'proof', question: 'Can you share one UAE automation project with a measurable result?' }] });
    expect(openQuestions(other, {}, FACTS)).toHaveLength(1);
  });
  it('the engine\'s fallback keys never match each other', () => {
    const q = questionsOf({ qa_client_questions: [{ id: 'q1', source: 'brief', category: 'detail', question: 'What does the first call cover?' }] });
    expect(q[0]!.fact_key).toBe('detail.q1');
    expect(openQuestions(q, {}, { 'proof.q1': fa('2026-11-01T00:00:00Z', 'answer', 'x', 'Another question') })).toHaveLength(1);
  });
});

describe('TR28 review M3: two different questions never replace each other', () => {
  it('the same figures about different things are two questions (fail-before: the offices answer replaced the years answer)', () => {
    const f: FactAnswers = {
      'proof.which_experience_figure_publish': fa('2026-11-01T10:00:00Z', 'answer', '5 years, 100 projects', "Your site shows both '5 years' and '100 projects'. Which one should we publish?"),
      'detail.which_team_figure_publish': fa('2026-11-20T10:00:00Z', 'answer', '5 offices, 100 staff', "Your pages say 5 offices but also 100 staff in one place. Which figure should we use?", 'detail'),
    };
    expect([...supersededFactKeys(f)]).toEqual([]);
    expect(Object.keys(factsForEngine(f).business_facts_kv).sort()).toEqual(['detail.which_team_figure_publish', 'proof.which_experience_figure_publish']);
  });
  it('a two-word topic in another category is another question', () => {
    const f: FactAnswers = {
      'proof.team_size': fa('2026-11-01T10:00:00Z', 'answer', '40 people', 'How many people work at Acme?'),
      'service.team_size': fa('2026-11-20T10:00:00Z', 'answer', 'A dedicated team per client', 'Does each client get its own team?', 'service'),
    };
    expect([...supersededFactKeys(f)]).toEqual([]);
  });
});

describe('TR28-D M37: a heading or a button of the website is never offered as an answer', () => {
  // the suggestions the client took as answers on production, then real sentences that stay
  const CHROME = ['Start a Project', 'Plan Your Dynamics 365 CRM Project', 'Keep Your CRM Running After Go-Live', 'Deep UAE & GCC knowledge', 'Post-Go-Live Support Fixes, updates and user support', 'Acme Capabilities', 'AI & Automation', 'Dynamics 365 8 min read', 'Does Microsoft Dynamics have ERP?', 'Book a consultation and we will test your shortlist against these criteria'];
  const FACTUAL = ['We use them where a platform fits the process better than a fresh build.', '18+ years of delivery, 550+ projects', 'Acme is ISO 27001 certified and an AWS partner, with a 95% client satisfaction rate and a Net Promoter Score of 81.8.', '20+ years of industry experience across banking, public sector, retail, hospitality, manufacturing and more.'];
  it('page chrome is recognised, facts are not', () => {
    expect(CHROME.filter((t) => !pageChromeLike(t))).toEqual([]);
    expect(FACTUAL.filter((t) => pageChromeLike(t))).toEqual([]);
  });
  it('a question whose suggestion is a heading shows no suggestion (fail-before: "Use this answer" stored "Start a Project")', () => {
    const q = questionsOf({ qa_client_questions: [{ id: 'q3', fact_key: 'proof.first_engagement_start_example_free_consultation', source: 'brief', category: 'proof', question: 'How does a first engagement start (for example a free consultation)?', prefill: 'Start a Project', prefill_source: 'https://acme.example/' }] });
    expect(q[0]!.prefill).toBe('');
    expect(q[0]!.prefill_source).toBe('');
  });
  it('a real sentence stays a suggestion', () => {
    const q = questionsOf({ qa_client_questions: [{ id: 'q4', fact_key: 'service.use_platforms_where_platform_fits_process', source: 'claim', category: 'service', question: 'Is this true?', original: 'We use platforms where a platform fits.', prefill: FACTUAL[0], prefill_source: 'your website' }] });
    expect(q[0]!.prefill).toBe(FACTUAL[0]);
  });
});
