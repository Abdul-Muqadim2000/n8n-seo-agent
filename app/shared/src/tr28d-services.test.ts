// TR28-D H9 (tester report 2026-11-28): '"What do you sell" split at commas and truncated, though help says commas are kept'. The stored lists
// of both production sites ARE split and cut (devaicon 5 entries, techand 8, e.g. "and ongoing managed IT support. Every solution is built
// around your business nee"): they were saved before F-07 (2026-11-12). The same paragraphs typed or pasted today are never split or cut:
// each stays one entry and is refused with a message, and the form names the stored sentence-like entries so the client can replace them.
import { describe, expect, it } from 'vitest';
import { serviceEntryError, serviceLooksLikeSentence, splitListEntries } from './list-entries';

const DEVAICON = 'We provide custom AI solutions, automation, software development, cloud and Microsoft enterprise systems, and ongoing managed IT support. Every solution is built around your business needs.';
const TECHAND = 'Microsoft Dynamics 365 consulting and implementation in the UAE and GCC: Business Central, Finance & Operations, CRM and Project Operations. We also do NAV, GP and AX migrations, post-go-live and managed support, Copilot Studio AI agents, Power Platform and Power BI, and UAE e-invoicing (Peppol) and VAT compliance.';
const STORED_DEVAICON = ['We provide custom AI solutions', 'automation', 'software development', 'cloud and Microsoft enterprise systems', 'and ongoing managed IT support. Every solution is built around your business nee'];

describe('TR28-D H9: "What do you sell?" keeps commas and never cuts', () => {
  it('the paragraphs behind the stored fragments stay one entry each, uncut, and are refused with a message', () => {
    for (const p of [DEVAICON, TECHAND]) {
      expect(splitListEntries(p, 'phrases')).toEqual([p]);
      expect(serviceEntryError(p)).toMatch(/^At most 120 characters|^This reads like a sentence/);
    }
  });
  it('a list of short names is still split (the help says so)', () => {
    expect(splitListEntries('ERP, CRM, payroll', 'phrases')).toEqual(['ERP', 'CRM', 'payroll']);
    expect(splitListEntries('Microsoft Dynamics 365 Business Central, implementation', 'phrases')).toEqual(['Microsoft Dynamics 365 Business Central, implementation']);
  });
  it('the form names the stored fragments that read like sentences', () => {
    expect(STORED_DEVAICON.filter(serviceLooksLikeSentence)).toEqual([STORED_DEVAICON[0], STORED_DEVAICON[4]]);
  });
});
