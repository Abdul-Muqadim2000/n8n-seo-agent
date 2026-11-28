// TR28D1 (tester report 2026-11-28, agent D, build section 217, H16): devaicon.com's services as the site model holds them on production
// (seo_sites.declared_services: five fragments of one sentence cut before F-07; then services_json, where "Open edX Services" is the 21st).
// The outreach writer's facts carried the first 8 and it refused every Open edX prospect ("no Open edX service in the facts"); the Answer
// Analyst's sheet carried the first 20 and its prompt called a service missing from the list wrong. Now both carry all 30, and the prompt
// says a missing service is unknown.
module.exports = async (ctx) => {
  const { H, run, mock, guard, reset, begin } = ctx;
  const fs = require('fs');
  const path = require('path');
  const check = (label, ok, detail) => { H.results.push({ scenario: 'TR28D1', node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  await guard('TR28D1 every service reaches the outreach writer and the AI answer check', async () => {
    reset(); begin('TR28D1 every service reaches the outreach writer and the AI answer check');
    const SERVICES = ['We provide custom AI solutions', 'automation', 'software development', 'cloud and Microsoft enterprise systems', 'and ongoing managed IT support. Every solution is built around your business nee',
      'Dynamics 365', 'Microsoft Fabric', 'Power Platform', 'Artificial Intelligence & Machine Learning', 'Data Science & Analytics', 'Natural Language Processing (NLP)', 'Computer Vision', 'AR & VR Solutions',
      'Custom Software Development', 'Website & Portal Development', 'Mobile App Development', 'Managed Services', 'Infrastructure & Enterprise Systems', 'Consulting & Transformation',
      'Application & Software Development', 'Open edX Services', 'Intelligent Systems & Data'];
    const SID = 'site_devaicon-com', DOM = 'devaicon.com';
    mock('LB Plan', [{ json: { site_id: SID, domain: DOM, brand: 'Devaicon', brand_known: true, home: 'https://devaicon.com/', topics: ['ai automation'], services: SERVICES, competitors: [], pages: [], profile: { author_name: 'Sara Example', author_job_title: 'Head of Delivery' } } }]);
    mock('LB Assemble', [{ json: { site_id: SID, domain: DOM, jobs: [{ prospect_domain: 'lms-compare.example', type: 'resource', page_url: 'https://lms-compare.example/open-edx-vs-moodle', page_title: 'Open edX vs Moodle', evidence: 'a comparison', checks_json: '{}', contacts_json: '[]', target_url: 'https://devaicon.com/capabilities/open-edx-services', anchor_text: 'Open edX Services' }] } }]);
    const W = (await run('LB Writer Input', [{ json: {} }]))[0].json;
    // fails before section 217: 'What it sells:' carried the first 8 (the fragments and Dynamics 365 ... Power Platform)
    check('the writer\'s facts name "Open edX Services" (the 21st service)', /What it sells: .*Open edX Services/.test(W.facts), W.facts);
    const pr = fs.readFileSync(path.join(__dirname, '..', 'v5', 'prompts', 'answer_analyst.txt'), 'utf8');
    check('the Answer Analyst: a service missing from the facts is unknown, never wrong', !/services it does not list/.test(pr) && /simply missing from the facts is unknown, never wrong/.test(pr), '');
    const ap = fs.readFileSync(path.join(process.env.CODE_DIR || path.join(__dirname, 'code_v4'), 'AI_Plan.js'), 'utf8');
    check('the analyst sheet carries 30 services', ap.includes('services: SM.services(site_model).slice(0, 30), business_facts:'), '');
  });
};
