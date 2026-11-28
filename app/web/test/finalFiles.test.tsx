import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReportFile } from '@seo/shared';
import { renderReport, report, text } from './renderReport';

// W0-G (2026-10-29, page-quality PLAN Fix 7): the final version of a page shows its own downloads as cards, as the first draft does: the
// page as Word, PDF, HTML and Markdown, its meta.json and the images; a PDF card only when the engine rendered one. Anonymised fixture.

// UX-2 (2026-11-28): with the `simplify` switch on the cards become one Download menu; off, the cards render as before (both are checked)
const flags = vi.hoisted(() => ({ simplify: false }));
vi.mock('@/lib/flags', async (orig) => ({ ...(await orig<typeof import('@/lib/flags')>()), simplifyOn: () => flags.simplify }));

vi.mock('@/components/reports/article', async (orig) => ({ ...(await orig<typeof import('@/components/reports/article')>()), ArticleViewer: () => null }));

const words = Array.from({ length: 80 }, (_, i) => `word${i}`).join(' ');
const MD = `# MS 365 ERP for UAE businesses\n\nBefore we recommend a product, we run business discovery. ${words}\n`;
const f = (id: string, field: string, kind: ReportFile['kind'], fileName: string, mimeType: string, size: number): ReportFile => ({ id, field, kind, fileName, mimeType, size });
const FILES: ReportFile[] = [
  f('h', 'html', 'html', 'ms-365-erp-uae.html', 'text/html; charset=utf-8', 4200),
  f('m', 'markdown', 'md', 'ms-365-erp-uae.md', 'text/markdown; charset=utf-8', 3100),
  f('j', 'meta', 'json', 'ms-365-erp-uae.meta.json', 'application/json', 900),
  f('p', 'pdf', 'pdf', 'ms-365-erp-uae-final.pdf', 'application/pdf', 182000),
  f('w', 'file', 'doc', 'ms-365-erp-uae-final.doc', 'application/msword', 26000),
  f('i1', 'images[0]', 'image', 'ms-365-erp-uae-hero.webp', 'image/webp', 61000),
  f('i2', 'images[1]', 'image', 'ms-365-erp-uae-choose.webp', 'image/webp', 48000),
];
const final = {
  keyword: 'ms 365 erp',
  markdown: MD,
  html: `<article><h1>MS 365 ERP</h1><p>${words}</p></article>`,
  meta: { title: 'MS 365 ERP in the UAE', slug: 'ms-365-erp-uae', page_type: 'Service Page' },
  qa_delivery_status: 'ready',
  qa_grade: { score: 95, of: 100 },
  qa_blocking: [],
  qa_advisory: [],
  qa_client_questions: [],
  finalized_from: 'rep-0',
};

describe('the final version\'s downloads', () => {
  beforeEach(() => {
    flags.simplify = false;
  });
  it('lists the Word file, the PDF, the HTML, the Markdown, the meta.json and the images as download cards', () => {
    const t = text(renderReport(report('content', final, { files: FILES, status: 'completed' })));
    expect(t).toContain('Downloads');
    for (const name of FILES.map((x) => x.fileName)) expect(t).toContain(name);
    expect(t).toMatch(/\bPDF\b/);
    expect(t).toMatch(/\bWord\b/);
  });
  it('shows no PDF card when the engine could not render one', () => {
    const t = text(renderReport(report('content', final, { files: FILES.filter((x) => x.kind !== 'pdf'), status: 'completed' })));
    expect(t).toContain('ms-365-erp-uae-final.doc');
    expect(t).not.toContain('.pdf');
  });
  it('with the simplify switch on: one Download menu naming the formats, no PDF named when there is none', () => {
    flags.simplify = true;
    const html = renderReport(report('content', final, { files: FILES, status: 'completed' }));
    const section = html.match(/<section[^>]*data-testid="report-downloads"[\s\S]*?<\/section>/)?.[0] ?? '';
    expect(section).toContain('aria-haspopup="menu"');
    expect(section).toContain('aria-label="Download the report (7 files)"');
    expect(text(section)).toMatch(/\bPDF\b/);
    expect(text(section)).toMatch(/\bWord\b/);
    expect(text(section)).toContain('Markdown');
    const noPdf = renderReport(report('content', final, { files: FILES.filter((x) => x.kind !== 'pdf'), status: 'completed' }));
    const s2 = noPdf.match(/<section[^>]*data-testid="report-downloads"[\s\S]*?<\/section>/)?.[0] ?? '';
    expect(text(s2)).not.toMatch(/\bPDF\b/);
    expect(noPdf).not.toContain('.pdf');
  });
});
