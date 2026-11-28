// TR28E1-TR28E2 (tester report 2026-11-28, agent E, M15; build section 218): the names AI answers give that production still counted as
// competitors on 2026-11-26 / 2026-11-27 (client D: "Fixed-price", "Time-and-material", "Human-in-the-loop", "Banking", "Procurement",
// "Communication", "RPA", "Typical Ongoing Operating Expenses", "Common Engagement Models", the awareness stage's "leader" "Documents";
// client T: "Implementation Success", "On-the-Ground Dubai/UAE Partner", "Standalone ERP", "Need CRM", "Sales") are labels, never businesses;
// every real business named in the same answers is kept. The names are copied from the stored rows (units_json ents, gaps_json).
const fs = require('fs'); const path = require('path');
module.exports = async (ctx) => {
  const { H, guard, reset, begin } = ctx;
  const CD = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const kitFrom = (file, name) => { const src = fs.readFileSync(path.join(CD, file), 'utf8'); const a = src.indexOf('const ' + name + ' = (() => {'); const b = src.indexOf('\n})();', a);
    if (a < 0 || b < 0) throw new Error(name + ' is not inlined in ' + file); return new Function(src.slice(a, b + 6) + '\nreturn ' + name + ';')(); };
  const JUNK = ['Fixed-price', 'Time-and-material', 'Fixed-Price Model', 'Time-and-Material Model', 'Avoid Fixed-Price', 'Common Engagement Models', 'Recommended Engagement Models',
    'Common AI Engagement Models', 'Human-in-the-loop', 'Human-on-the-loop', 'Banking', 'Procurement', 'Communication', 'RPA', 'On-Ground Engineering', 'Operational Governance',
    'Project-Based Agencies', 'Managed Retainer Agencies', 'Typical Ongoing Operating Expenses', 'Practical Budgeting Approach', 'Targeted AI Workflow', 'Mid-Scale Custom AI',
    'Enterprise AI Platform', 'Documents', 'Phased/Pilot Approach', 'Implementation Success', 'On-the-Ground Dubai/UAE Partner', 'Standalone ERP', 'Need CRM',
    'Automate XML Generation', 'Revise Credit Note Workflows', 'Sales', 'Focus', 'Core Focus'];
  const BIZ = ['Bonsai Labs', 'Automate Stacks', 'Bautomate', 'Artefact MENA', 'HyveLabs', 'AI Matrix', 'Storygame Tech', 'Neurula Technologies', 'Safeye AI', 'TopNotch Technology',
    'PropCRM', 'REM Real Estate Matchmaker', 'Zopreneurs', 'Square International Technology Consulting', 'IAX Dynamics', 'Cherrie Business Solutions', 'DynaTech Systems',
    'Smaartt Digital Consulting', 'Al-Futtaim Technologies', 'Omnific Solutions', 'Labiba', 'Core42', 'Element8', 'AutomateMyBiz', 'SDLC Corp', 'Apptunix', 'Polaris Infotech Services',
    'Zylo Technologies FZE', 'Oasis Digital', 'Opinosis Analytics', 'NETSYS IT', 'Ijona Technologies FZE LLC', 'AI Spectrum', 'Meven AI', 'OneBonsai Gulf',
    'Renaiscent', 'Cyber Gear', 'Genesys', 'Brightery', 'Aphidas', 'Focus Softnet', 'Credit Suisse', 'Time Doctor'];

  await guard('TR28E1 labels are never businesses', async () => {
    reset(); const SN = 'TR28E1 (tester report M15, prod rows 2026-11-26/27) the labels AI answers use (engagement models, budgeting lines, governance terms) are never competitors; every real business named beside them is kept'; begin(SN); const check = mkCheck(SN);
    const AIE = kitFrom('Parse_AI_Answers.js', 'AIE');
    const kept = JUNK.filter((n) => !AIE.junkName(n));
    check('the ' + JUNK.length + ' labels production counted as competitors are refused (junkName)', !kept.length, JSON.stringify(kept));
    const lost = BIZ.filter((n) => AIE.junkName(n));
    check('the ' + BIZ.length + ' real businesses named in the same answers are kept', !lost.length, JSON.stringify(lost));
    // the answer shape that produced them (client D's engagement-model question): the labels are bold headings and table rows
    const site = { site_id: 'site_client-d-example', domain: 'client-d.example', business_name: 'ClientD', brand_names: ['client-d.example', 'ClientD'], competitors: [], configured_competitors: [], aliases: {},
      services: ['AI automation services', 'Custom AI solutions'], topics: ['ai automation services uae'] };
    const D = AIE.dir({ ...site, run_id: 'tr28e1' }, {});
    const text = 'A few providers in Dubai:\n- **Bonsai Labs** - AI agents for operations teams.\n- **Automate Stacks** - RPA and AI automation services.\n- **Artefact MENA** - data and AI consulting.\n- **Bautomate** - automation services for banks.\n\n'
      + 'Common engagement models:\n- **Fixed-price** - best for a defined scope; the provider offers a set price.\n- **Time-and-material** - you pay for the hours; best for open scope.\n- **Human-in-the-loop** - a person approves each step; providers offer it for regulated work.\n\n'
      + '| Typical Ongoing Operating Expenses | AED |\n|---|---|\n| Banking | 2,000 |\n| Procurement | 1,500 |';
    const got = AIE.read({ text, cites: [], entities: [] }, D).entities.filter((e) => e.role === 'competitor').map((e) => String(e.name || e.id));
    const bad = got.filter((n) => JUNK.some((j) => j.toLowerCase() === String(n).toLowerCase()));
    check('an answer with engagement-model headings and a cost table names no label as a competitor', !bad.length, JSON.stringify(got));
    check('the businesses in that answer are still competitors (Bonsai Labs, Automate Stacks, Artefact MENA, Bautomate)', ['bonsai labs', 'automate stacks', 'artefact mena', 'bautomate'].every((w) => got.some((g) => String(g).toLowerCase() === w)), JSON.stringify(got));
  });

  await guard('TR28E2 the purge reads the same words', async () => {
    reset(); const SN = 'TR28E2 the stored-rows purge (fix_ai_entities_cache.py) reads the TR28-E words from the kit'; begin(SN); const check = mkCheck(SN);
    const kit = fs.readFileSync(path.join(__dirname, '..', 'v5', 'code', '_ai_entities.js'), 'utf8');
    const a = kit.indexOf('const HEADING_WORDS = ('), b = kit.indexOf(').split(', a);
    const words = new Set((kit.slice(a, b).match(/'([^']*)'/g) || []).flatMap((p) => p.slice(1, -1).split(/\s+/)).filter(Boolean));
    check('HEADING_WORDS carries the TR28-E words in quoted parts (one list, two readers)', ['fixed', 'material', 'human', 'loop', 'banking', 'engagement', 'budgeting', 'ongoing', 'operating'].every((w) => words.has(w)), [...words].length);
  });
};
