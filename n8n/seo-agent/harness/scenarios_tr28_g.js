// TR28G1-TR28G5 (tester report 2026-11-28, agent G, build section 220): link building and backlinks on the production rows of
// techand.ai and devaicon.com (public page addresses, titles and page text only; no personal data, contact addresses replaced).
//   G1 H15 an HTML entity never reaches a pitch: the link text, our page titles and the drafted e-mails are decoded once
//   G2 M34 one rule for a link address (http://b, a trailing %22) and a readable topic in "no page of yours covers their topic"
//   G3 M31 a short brand phrase or an OCR scan is no mention; a resource page lists other sites; a jobs page is a job listing
//   G4 L22 a first-line quote is a sentence, never a menu; one contact per address
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, guard, reset, begin } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const V5 = path.join(__dirname, '..', 'v5', 'code'); const rd = (f) => fs.readFileSync(path.join(V5, f), 'utf8');
  const KIT = new Function(rd('_competitors.js') + '\n' + rd('_link_kit.js') + '\n' + rd('_rivals.js').replace('/*__COMPETITORS__*/', '') + '\n' + rd('_outreach_kit.js').replace('/*__RIVALS__*/', '') + '\nreturn { OK, LK };')();
  const { OK, LK } = KIT;

  await guard('TR28G1 entities', async () => {
    reset(); const SN = 'TR28G1 (H15) the link text and the drafted e-mails carry no HTML entity'; begin(SN); const check = mkCheck(SN);
    // techand pitch rows 267 / 269 / 351: anchor_text "... UAE Buyer&#x27;s Guide" from the page's raw <title> (seo_pages)
    const a = OK.anchorText('title', { url: 'https://www.techand.ai/insights/is-microsoft-dynamics-365-an-erp-system', title: 'Is Microsoft Dynamics 365 an ERP System? UAE Buyer&#x27;s Guide | Tech&' }, 'Tech&', 'techand.ai');
    check('the link text is decoded', a.text === "Is Microsoft Dynamics 365 an ERP System? UAE Buyer's Guide", J(a));
    check('LK.ent decodes named, decimal and hex once', LK.ent('Buyer&apos;s &amp;#39; &#8217;') === "Buyer's &#39; ’", LK.ent('Buyer&apos;s &amp;#39; &#8217;'));
    check('LB Draft QA cleans with the decoder', /const clean = \(t, n\) => LK\.ent\(t\)/.test(rd('LB_Draft_QA.js')), 'clean');
    check('LB Plan decodes our page titles', (rd('LB_Plan.js').match(/LK\.text\(r\.title \|\| r\.h1/g) || []).length === 1, 'LB_Plan');
    check('a stored link text is decoded when the row is saved again', /anchor_text: o\.anchor_text != null \? LK\.ent\(o\.anchor_text\)/.test(rd('LB_Assemble.js')), 'LB_Assemble');
  });

  await guard('TR28G2 addresses', async () => {
    reset(); const SN = 'TR28G2 (M34) one rule for a link address; the topic a person reads is words'; begin(SN); const check = mkCheck(SN);
    check('http://b (aus.edu row 242) is no address', OK.webUrl('http://b') === false, 'b');
    check('https://automatem (row 433) is no address', OK.webUrl('https://automatem') === false, 'automatem');
    check('a trailing %22 (wallpostmedia.com row 416) is a typo, not a dead page', OK.webUrl('https://www.intwo.cloud/services/modern-datacenter/cloud-migration/%22') === false, '%22');
    check('a real dead page stays', OK.webUrl('https://www.drcsystems.com/mooc-development/') && OK.webUrl('https://support.qatar.carmatec.com/support/home') && OK.webUrl('http://example.co.uk:8080?x=1'), 'real');
    check('cleanHref strips the stray quote', OK.cleanHref('https://a.example/x/%22') === 'https://a.example/x/', OK.cleanHref('https://a.example/x/%22'));
    const t1 = OK.topicPhrase('hpe.edx.dev.drcsystems.com https: hpe edx dev drcsystems com');
    check('row 373: no address, no "https:"', !/https|\.com|\//.test(t1), t1);
    check('row 433: "https://automatem https: automatem" gives no quote', OK.topicPhrase('https://automatem https: automatem') === '', OK.topicPhrase('https://automatem https: automatem'));
    check('row 401: our own row note is never their topic', OK.topicPhrase('cited for 1 question(s) on 2 engine(s) cited for 1 question(s) on 2 engine(s)') === '', OK.topicPhrase('cited for 1 question(s) on 2 engine(s)'));
    check('a real topic stays', OK.topicPhrase('Open edX hosting for universities') === 'Open edX hosting for universities', OK.topicPhrase('Open edX hosting for universities'));
    const lb = rd('LB_Second_Requests.js'), lp = rd('LB_Page_Requests.js');
    check('the outbound links and the broken-link index read the same rule', /OK\.webUrl\(href\)/.test(lb) && /!OK\.webUrl\(it\.url_to\)/.test(lp), 'wiring');
  });

  await guard('TR28G3 prospects', async () => {
    reset(); const SN = 'TR28G3 (M31) no mention from a phrase or a scan; a resource page lists sites; a jobs page is a job listing'; begin(SN); const check = mkCheck(SN);
    const ocr = ' Brafil; paU ik MANOBL CALADa, da Ordam da Sam Lidboa x66g. foL Lcngletus, cui hunc idebeimif, apponitmore confueto: Onvra- MONIS BB VASCONCBLLOS (Jefuitae Lu- deVaicon- Notiiiaf curiofat';
    check('archive.org OCR "deVaicon-" (prospect 205) is not devaicon', OK.brandIn(ocr, ['devaicon.com', 'Devaicon'], 'devaicon.com') === '', OK.brandIn(ocr, ['devaicon.com', 'Devaicon'], 'devaicon.com'));
    const conf = '4th Edition International Canada Tech& AI Innovation Conference-ICTAIC 2027, 2626 Dewdney Ave E, Regina, 7 October to 11 October | AllEvents Open Menu';
    check('allevents.in "Canada Tech& AI" (prospect 328, pitch 388) is not techand.ai', OK.brandIn(conf, ['Tech&', 'techand'], 'techand.ai') === '', OK.brandIn(conf, ['Tech&', 'techand'], 'techand.ai'));
    check('a real mention by name stays', OK.brandIn('Partners in the region include Devaicon, which builds Open edX platforms.', ['Devaicon'], 'devaicon.com') === 'Devaicon', 'name');
    check('a short name beside the domain names you', OK.brandIn('Tech& (techand.ai) is a Dynamics partner in Dubai.', ['Tech&'], 'techand.ai') === 'techand.ai', 'domain');
    check('DEVAICON in capitals is the name', OK.brandIn('DEVAICON (devaicon.com) AI Visibility Score', ['Devaicon'], 'x.example') === 'Devaicon', 'caps');
    const notRes = ['Final Results and CEO Succession - (VLG) | London Stock Exchange', 'Is Trifast a Sleeper Stock Investors Should Be Watching in 2026?', 'Energy, Water and Sustainable Environment Research Center (EWSERC) | American University of Sharjah', 'Electra Announces Key Leadership Appointments to Drive Operational Excellence and Transformation'];
    check('news, a research centre and stock results do not call themselves resource pages', notRes.every(t => !OK.RESOURCE_RE.test(t)), notRes.filter(t => OK.RESOURCE_RE.test(t)).join(' | '));
    check('a resource / useful links page does', OK.RESOURCE_RE.test('Useful links for Open edX operators') && OK.RESOURCE_RE.test('ERP resources for UAE SMEs'), 'res');
    check('LB Assemble applies the resource gate', /r\.type === 'resource' && html && !OK\.isResourcePage\(/.test(rd('LB_Assemble.js')), 'gate');
    check('a page that says it is a resource list, or links out to many sites, is one', OK.isResourcePage('Machine learning consulting for hospitals', 'https://x.example/ml', 'a resource list for hospital buyers', 2, false) && OK.isResourcePage('Some page', 'https://x.example/p', '', 12, false) && !OK.isResourcePage('Final Results and CEO Succession - (VLG) | London Stock Exchange', 'https://www.londonstockexchange.com/en/news/article/VLG/final-results-and-ceo-succession/17809160', 'Final results for the year', 3, false), 'isResourcePage');
    check('michaelpage.com /jobs/ "Fmcg ... jobs | Michael Page" (row 405) is a job listing', LK.isJobBoard('https://www.michaelpage.com/jobs/fmcg-fast-moving-consumer-goods', 'Fmcg Fast Moving Consumer Goods jobs | Michael Page'), 'job');
    check('a jobs path with an ordinary title stays (a news page about jobs)', !LK.isJobBoard('https://news.example/jobs/uae-tech-hiring-report', 'UAE tech market report 2026'), 'news');
    check('the Backlink Monitor reads the same name rule', /OK\.brandIn\(v\.context, brandNames, p\.domain\)/.test(rd('Parse_Backlinks.js')), 'Parse_Backlinks');
  });

  await guard('TR28G4 quotes and contacts', async () => {
    reset(); const SN = 'TR28G4 (L22) a quote is a sentence; one contact per address'; begin(SN); const check = mkCheck(SN);
    const menu1 = 'CBS Brochure – pdf Quick links ERP Software Dubai UAE HRMS Software Dubai Property Management ERP Dubai Contracting ERP Dubai ERP for Manufacturing Industry ERP for Trading Company in UAE CRM Software Dubai ERP Software.';
    const menu2 = 'Corporate Tax Calculator Calculate the new UAE corporate tax regime with ease Finance Tools Empower your finance team with tools, templates and calculators Vendor Directory Compare software vendors based on what UAE businesses need.';
    check('coralme.com menu (row 279) is no quote', !OK.proseQuote(menu1), menu1);
    check('alaan.com menu (row 399) is no quote', !OK.proseQuote(menu2), menu2);
    check('a written sentence (row 262) is', OK.proseQuote('The UAE is rolling out a Peppol-based e-invoicing system for B2B and B2G transactions, run through accredited service providers.'), 'sentence');
    check('LB Assemble picks quotes through it', /OK\.proseQuote\(s\)/.test(rd('LB_Assemble.js')), 'wiring');
    const same = [{ email: 'info@prospect.example', kind: 'general', own: true, w: 1 }, { email: 'info@prospect.example', kind: 'general', own: true, w: 1 }, { email: 'INFO@prospect.example', kind: 'person', own: true, w: 2 }];
    const r = OK.rankContacts(same);
    check('three reads of one address (theadroit.in row 262) are one contact', r.length === 1 && r[0].kind === 'person', J(r));
  });
};
