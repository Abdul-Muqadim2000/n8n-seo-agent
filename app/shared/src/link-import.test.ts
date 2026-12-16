import { describe, expect, it } from 'vitest';
import { IMPORT_FRESH_DAYS, LINK_IMPORT_PAGES_PER_DOMAIN, decodeImportBytes, freshExportText, importAgainstLedger, importDate, importSummaryLines, importToolName, importToolOf, parseCsv, parseLinkImport, staleImports } from './link-import';

describe('parseCsv', () => {
  it('reads quotes, escaped quotes, CRLF and a BOM', () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"']]);
  });
  it('detects semicolons and tabs', () => {
    expect(parseCsv('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
  });
});

describe('importDate', () => {
  it('reads the forms Search Console and other tools export', () => {
    expect(importDate('2026-09-28')).toBe('2026-09-28');
    expect(importDate('Sep 28, 2026')).toBe('2026-09-28');
    expect(importDate('28 Sep 2026')).toBe('2026-09-28');
    expect(importDate('28/09/2026')).toBe('2026-09-28');
    expect(importDate('soon')).toBe('');
  });
});

describe('parseLinkImport', () => {
  it('Search Console "Latest links": linking page + last crawled; own pages dropped', () => {
    const csv = 'Linking page,Last crawled\nhttps://peppol.org/members/full-members-list/,2026-09-28\nhttps://www.partnerdir.ae/uae/techand,2026-09-21\nhttps://techand.ai/blog/x,2026-09-20\n';
    const r = parseLinkImport(csv, 'techand.ai');
    expect(r.source).toBe('gsc_latest');
    expect(r.rows.map((x) => x.ref_domain)).toEqual(['peppol.org', 'partnerdir.ae']);
    expect(r.rows[0]!.last_crawled).toBe('2026-09-28');
    expect(r.skipped).toBe(1);
    expect(r.domains).toBe(2);
  });
  it('works with headers in another language (found by content)', () => {
    const csv = 'Página de enlace,Último rastreo\nhttps://blog.example.es/erp,28 Sep 2026\n';
    const r = parseLinkImport(csv, 'techand.ai');
    expect(r.source).toBe('gsc_latest');
    expect(r.rows[0]).toMatchObject({ ref_domain: 'blog.example.es', last_crawled: '2026-09-28' });
  });
  it('"More sample links": a single URL column', () => {
    const r = parseLinkImport('Linking page\nhttps://a.example.com/1\nhttps://b.example.org/2\n', 'techand.ai');
    expect(r.source).toBe('gsc_sample');
    expect(r.rows).toHaveLength(2);
  });
  it('"Top linking sites": domains with counts', () => {
    const r = parseLinkImport('Site,Linking pages,Target pages\npeppol.org,3,1\nwww.zawya.com,1,1\ntechand.ai,9,9\n', 'techand.ai');
    expect(r.source).toBe('gsc_sites');
    expect(r.rows.map((x) => [x.ref_domain, x.links])).toEqual([['peppol.org', 3], ['zawya.com', 1]]);
  });
  it('another tool export (Ahrefs Webmaster Tools style): linking page, target, anchor', () => {
    const csv = '"Referring page title","Referring page URL","Domain rating","Target URL","Anchor"\n"Peppol members","https://peppol.org/members/","72","https://techand.ai/","techand.ai"\n';
    const r = parseLinkImport(csv, 'techand.ai');
    expect(r.source).toBe('ahrefs');
    expect(r.tool).toBe('Ahrefs');
    expect(r.rows[0]).toMatchObject({ ref_domain: 'peppol.org', to_url: 'https://techand.ai/', anchor: 'techand.ai', dr: 72 });
  });
  it(`keeps at most ${LINK_IMPORT_PAGES_PER_DOMAIN} pages per linking site, newest first, no duplicates`, () => {
    const lines = Array.from({ length: 9 }, (_, i) => `https://big.example.com/p${i},2026-09-${String(10 + i).padStart(2, '0')}`);
    const r = parseLinkImport('Linking page,Last crawled\n' + lines.join('\n') + '\n' + lines[0], 'techand.ai');
    expect(r.rows).toHaveLength(LINK_IMPORT_PAGES_PER_DOMAIN);
    expect(r.rows[0]!.from_url).toBe('https://big.example.com/p8');
    expect(r.skipped).toBe(5);
    expect([r.duplicates, r.setAside.overLimit]).toEqual([1, 4]);
  });
  it('refuses the "Top linked pages" table (own pages only) with a clear message', () => {
    expect(() => parseLinkImport('Target page,Incoming links\nhttps://techand.ai/,5\nhttps://techand.ai/a,2\n', 'techand.ai')).toThrow(/your own pages/);
  });
  it('refuses a file without links to the site', () => {
    expect(() => parseLinkImport('Name,Count\nfoo,1\n', 'techand.ai')).toThrow(/No column/);
    expect(() => parseLinkImport('only a header\n', 'techand.ai')).toThrow(/no rows/);
  });
});

// ---------- launch gaps B1 (2026-12-16): encodings, the tools by their headers, DR and link type, the counts, the reminder ----------
const utf16le = (t: string, bom = true) => {
  const out = new Uint8Array((bom ? 2 : 0) + t.length * 2);
  let o = 0;
  if (bom) (out[o++] = 0xff), (out[o++] = 0xfe);
  for (let i = 0; i < t.length; i++) (out[o++] = t.charCodeAt(i) & 0xff), (out[o++] = t.charCodeAt(i) >> 8);
  return out;
};
const utf16be = (t: string, bom = true) => {
  const le = utf16le(t, false);
  const out = new Uint8Array((bom ? 2 : 0) + le.length);
  let o = 0;
  if (bom) (out[o++] = 0xfe), (out[o++] = 0xff);
  for (let i = 0; i < le.length; i += 2) (out[o++] = le[i + 1]!), (out[o++] = le[i]!);
  return out;
};
// the columns of an Ahrefs Site Explorer "Backlinks" export (tab separated, UTF-16 when saved "for Excel")
const AHREFS_HEAD = ['Referring page title', 'Referring page URL', 'Language', 'Platform', 'Referring page HTTP code', 'Domain rating', 'UR', 'Domain traffic', 'Referring domains', 'Linked domains', 'External links', 'Page traffic', 'Keywords', 'Target URL', 'Left context', 'Anchor', 'Right context', 'Type', 'Content', 'Nofollow', 'UGC', 'Sponsored', 'Rendered', 'Raw', 'Lost status', 'Drop reason', 'Discovered status', 'First seen', 'Last seen', 'Lost', 'Links in group'];
const ahrefsRow = (o: { title: string; url: string; dr: string; target: string; anchor: string; nofollow?: string; ugc?: string; sponsored?: string; first?: string; last?: string; lost?: string }) =>
  [o.title, o.url, 'en', 'cms', '200', o.dr, '12', '1500', '80', '40', '55', '0', '3', o.target, 'see', o.anchor, 'for more', 'text', 'content', o.nofollow ?? 'false', o.ugc ?? 'false', o.sponsored ?? 'false', 'false', 'true', '', '', '', o.first ?? '2026-08-01 10:00:00', o.last ?? '2026-12-01 08:00:00', o.lost ?? '', '1'];
const ahrefsTsv = () =>
  [
    AHREFS_HEAD,
    ahrefsRow({ title: 'Peppol members', url: 'https://peppol.org/members/', dr: '72', target: 'https://techand.ai/', anchor: 'Techand' }),
    ahrefsRow({ title: 'UAE ERP list', url: 'https://erplist.ae/uae', dr: '31', target: 'https://techand.ai/erp', anchor: 'ERP partner', nofollow: 'true' }),
    ahrefsRow({ title: 'Forum', url: 'https://forum.example.com/t/1', dr: '45', target: 'https://techand.ai/', anchor: 'link', ugc: 'true' }),
    ahrefsRow({ title: 'Sponsor', url: 'https://news.example.net/p', dr: '60', target: 'https://techand.ai/', anchor: 'sponsor', sponsored: 'true' }),
    ahrefsRow({ title: 'Gone', url: 'https://old.example.org/a', dr: '20', target: 'https://techand.ai/', anchor: 'old', lost: '2026-11-20 09:00:00' }),
    ahrefsRow({ title: 'Site report', url: 'https://www.hypestat.com/info/techand.ai', dr: '70', target: 'https://techand.ai/', anchor: 'techand.ai' }),
    ahrefsRow({ title: 'Own', url: 'https://techand.ai/blog/x', dr: '5', target: 'https://techand.ai/', anchor: 'home' }),
    ahrefsRow({ title: 'Peppol members', url: 'https://peppol.org/members/', dr: '72', target: 'https://techand.ai/', anchor: 'Techand' }),
    ahrefsRow({ title: 'Not a page', url: 'n/a', dr: '1', target: 'https://techand.ai/', anchor: 'x' }),
  ]
    .map((r) => r.join('\t'))
    .join('\r\n') + '\r\n';

describe('decodeImportBytes', () => {
  const text = 'Linking page\tLast crawled\nhttps://peppol.org/x\t2026-09-28\n';
  it('UTF-16 little-endian and big-endian, with or without a byte order mark', () => {
    expect(decodeImportBytes(utf16le(text))).toBe(text);
    expect(decodeImportBytes(utf16le(text, false))).toBe(text);
    expect(decodeImportBytes(utf16be(text))).toBe(text);
    expect(decodeImportBytes(utf16be(text, false))).toBe(text);
  });
  it('UTF-8 with a byte order mark, plain UTF-8 and Windows-1252', () => {
    const u8 = new TextEncoder().encode('Página,b\n');
    expect(decodeImportBytes(new Uint8Array([0xef, 0xbb, 0xbf, ...u8]))).toBe('Página,b\n');
    expect(decodeImportBytes(u8.buffer as ArrayBuffer)).toBe('Página,b\n');
    expect(decodeImportBytes(new Uint8Array([0x50, 0xe1, 0x67, 0x2c, 0x62]))).toBe('Pág,b');
  });
  it('an Ahrefs export saved as UTF-16, tab separated, reads end to end', () => {
    const r = parseLinkImport(decodeImportBytes(utf16le(ahrefsTsv())), 'techand.ai');
    expect(r.source).toBe('ahrefs');
    expect(r.rows.map((x) => x.ref_domain).sort()).toEqual(['erplist.ae', 'forum.example.com', 'news.example.net', 'peppol.org']);
  });
});

describe('parseCsv: Excel "sep=" line', () => {
  it('uses the named delimiter and drops the line', () => {
    expect(parseCsv('sep=;\na;b,c\n1;2,3\n')).toEqual([['a', 'b,c'], ['1', '2,3']]);
  });
});

describe('importToolOf: the tool from its header names', () => {
  it('Ahrefs, Semrush, Moz, Majestic, and nothing for Search Console', () => {
    expect(importToolOf(AHREFS_HEAD)).toBe('ahrefs');
    expect(importToolOf(['Page ascore', 'Source title', 'Source url', 'Target url', 'Anchor', 'Nofollow', 'First seen', 'Last seen'])).toBe('semrush');
    expect(importToolOf(['URL', 'Title', 'Anchor Text', 'Domain Authority', 'Page Authority', 'Spam Score', 'Target URL', 'Link Type'])).toBe('moz');
    expect(importToolOf(['SourceURL', 'TargetURL', 'AnchorText', 'FlagNoFollow', 'SourceTrustFlow', 'SourceCitationFlow', 'FirstIndexedDate', 'LastSeenDate', 'DateLost'])).toBe('majestic');
    expect(importToolOf(['Linking page', 'Last crawled'])).toBe('');
    expect(importToolName('gsc_latest')).toBe('Search Console');
    expect(importToolName('csv')).toBe('Backlink file');
  });
});

describe('parseLinkImport: the tools', () => {
  it('Ahrefs: DR and link type kept, lost / own / report pages / bad addresses / duplicates counted apart', () => {
    const r = parseLinkImport(ahrefsTsv(), 'techand.ai');
    expect([r.source, r.tool, r.label]).toEqual(['ahrefs', 'Ahrefs', 'Ahrefs backlinks export']);
    const by = Object.fromEntries(r.rows.map((x) => [x.ref_domain, x]));
    expect(by['peppol.org']).toMatchObject({ dr: 72, rel: 'follow', to_url: 'https://techand.ai/', anchor: 'Techand', last_crawled: '2026-12-01' });
    expect(by['erplist.ae']!.rel).toBe('nofollow');
    expect(by['forum.example.com']!.rel).toBe('ugc');
    expect(by['news.example.net']!.rel).toBe('sponsored');
    expect(r.total).toBe(9);
    expect(r.setAside).toEqual({ badUrl: 1, ownSite: 1, spam: 1, lost: 1, overLimit: 0 });
    expect(r.duplicates).toBe(1);
    expect(r.skipped).toBe(5);
    expect([r.withDr, r.withRel, r.domains]).toEqual([4, 4, 4]);
  });
  it('Semrush: nofollow / sponsored / ugc columns, no DR (its Authority Score is another scale)', () => {
    const csv = 'Page ascore,Source title,Source url,Target url,Anchor,External links,Internal links,Nofollow,Sponsored,Ugc,Text,Frame,Form,Image,Sitewide,First seen,Last seen,New link,Lost link\n' +
      '40,Guide,https://blog.example.com/guide,https://techand.ai/erp,erp guide,10,20,false,false,false,true,false,false,false,false,2026-05-01,2026-12-01,false,false\n' +
      '22,Paid,https://ads.example.org/p,https://techand.ai/,techand,5,5,false,true,false,true,false,false,false,false,2026-05-01,2026-12-01,false,false\n' +
      '22,Lost,https://lost.example.org/p,https://techand.ai/,techand,5,5,false,false,false,true,false,false,false,false,2026-05-01,2026-09-01,false,true\n';
    const r = parseLinkImport(csv, 'techand.ai');
    expect([r.source, r.tool]).toEqual(['semrush', 'Semrush']);
    expect(r.rows.map((x) => [x.ref_domain, x.rel, x.dr])).toEqual([['blog.example.com', 'follow', 0], ['ads.example.org', 'sponsored', 0]]);
    expect(r.setAside.lost).toBe(1);
  });
  it('Moz: "Link Type" words', () => {
    const csv = 'URL,Title,Anchor Text,Spam Score,Domain Authority,Page Authority,Target URL,Link Type\nhttps://a.example.com/x,A,erp,1,40,30,https://techand.ai/,No Follow\nhttps://b.example.com/y,B,erp,1,40,30,https://techand.ai/,Follow\n';
    const r = parseLinkImport(csv, 'techand.ai');
    expect(r.source).toBe('moz');
    expect(r.rows.map((x) => x.rel).sort()).toEqual(['follow', 'nofollow']);
  });
  it('Majestic: joined header names, FlagNoFollow, DateLost', () => {
    const csv = 'SourceURL,TargetURL,AnchorText,FlagNoFollow,SourceTrustFlow,SourceCitationFlow,FirstIndexedDate,LastSeenDate,DateLost\n' +
      'https://a.example.com/x,https://techand.ai/,erp,-,20,30,2026-01-02,2026-12-01,\nhttps://b.example.com/y,https://techand.ai/,erp,+,20,30,2026-01-02,2026-12-01,\nhttps://c.example.com/z,https://techand.ai/,erp,-,20,30,2026-01-02,2026-10-01,2026-10-15\n';
    const r = parseLinkImport(csv, 'techand.ai');
    expect(r.source).toBe('majestic');
    expect(r.rows.map((x) => [x.ref_domain, x.rel, x.last_crawled])).toEqual([['a.example.com', 'follow', '2026-12-01'], ['b.example.com', 'nofollow', '2026-12-01']]);
    expect(r.setAside.lost).toBe(1);
  });
  it('Ahrefs "Referring domains": the count of links, not the DR column', () => {
    const csv = 'Domain,Domain rating,Dofollow ref. domains,Dofollow linked domains,Links to target,New links,Lost links,First seen,Lost\npeppol.org,72,900,300,4,0,0,2025-02-01,\nold.example.org,20,10,5,1,0,1,2025-02-01,2026-11-01\n';
    const r = parseLinkImport(csv, 'techand.ai');
    expect([r.source, r.label]).toEqual(['ahrefs', 'Ahrefs export of linking sites']);
    expect(r.rows.map((x) => [x.ref_domain, x.links, x.dr])).toEqual([['peppol.org', 4, 72]]);
    expect(r.setAside.lost).toBe(1);
  });
  it('an unknown tool stays a backlink file', () => {
    const r = parseLinkImport('From,To,Anchor\nhttps://a.example.com/1,https://techand.ai/,x\n', 'techand.ai');
    expect([r.source, r.tool]).toEqual(['csv', 'Backlink file']);
  });
});

describe('staleImports / freshExportText', () => {
  const now = Date.parse('2026-12-16T00:00:00Z');
  it('the newest upload of each tool; Search Console reports are one tool; only older than the limit', () => {
    const imports = [
      { source: 'ahrefs', importedAt: '2026-10-01T00:00:00Z' },
      { source: 'gsc_latest', importedAt: '2026-09-01T00:00:00Z' },
      { source: 'gsc_sites', importedAt: '2026-12-10T00:00:00Z' },
      { source: 'semrush', importedAt: '2026-12-01T00:00:00Z' },
    ];
    expect(staleImports(imports, now)).toEqual([{ group: 'ahrefs', name: 'Ahrefs', importedAt: '2026-10-01T00:00:00Z', days: 76 }]);
    expect(staleImports([], now)).toEqual([]);
    // launch-gaps review L2: a `csv` slot older than a named tool's newest upload never reminds (no named upload could ever clear it)
    expect(staleImports([{ source: 'csv', importedAt: '2026-10-01T00:00:00Z' }, { source: 'ahrefs', importedAt: '2026-12-10T00:00:00Z' }], now)).toEqual([]);
    expect(staleImports([{ source: 'csv', importedAt: '2026-10-01T00:00:00Z' }, { source: 'gsc_latest', importedAt: '2026-12-10T00:00:00Z' }], now).map((x) => x.group)).toEqual(['csv']);
    expect(staleImports([{ source: 'csv', importedAt: '2026-11-01T00:00:00Z' }, { source: 'ahrefs', importedAt: '2026-10-01T00:00:00Z' }], now).map((x) => x.group)).toEqual(['ahrefs', 'csv']);
    expect(staleImports([{ source: 'semrush', importedAt: new Date(now - IMPORT_FRESH_DAYS * 864e5).toISOString() }], now)).toEqual([]);
  });
  it('words for one tool and for several, plain', () => {
    expect(freshExportText([])).toBeNull();
    const one = freshExportText([{ group: 'ahrefs', name: 'Ahrefs', importedAt: '', days: 45 }])!;
    expect(one.title).toBe('Upload a fresh export from Ahrefs');
    expect(one.detail).toContain('45 days old');
    const two = freshExportText([{ group: 'ahrefs', name: 'Ahrefs', importedAt: '', days: 45 }, { group: 'gsc', name: 'Search Console', importedAt: '', days: 33 }])!;
    expect(two.title).toBe('Upload a fresh export from Ahrefs and Search Console');
    expect(`${two.title} ${two.detail}`).not.toMatch(/[—–“”‘’]/);
  });
});

describe('importAgainstLedger', () => {
  it('new and known linking websites by registrable domain, known ones by the sources that had them', () => {
    const rows = [{ ref_domain: 'peppol.org' }, { ref_domain: 'blog.peppol.org' }, { ref_domain: 'erplist.ae' }, { ref_domain: 'news.example.net' }];
    const ledger = [{ ref_domain: 'peppol.org', sources: 'dfs,gsc' }, { ref_domain: 'example.net', sources: 'bing' }];
    expect(importAgainstLedger(rows, ledger)).toEqual({ newDomains: 1, knownDomains: 2, knownBySource: { dfs: 1, gsc: 1, bing: 1 } });
    expect(importAgainstLedger(rows, [])).toEqual({ newDomains: 3, knownDomains: 0, knownBySource: {} });
  });
});

describe('importSummaryLines', () => {
  it('reads, saves, new and known by source, duplicates, set aside, what was kept: plain words', () => {
    const lines = importSummaryLines({ tool: 'Ahrefs', label: 'Ahrefs backlinks export', rows: 4, domains: 4, total: 9, duplicates: 1, setAside: { badUrl: 1, ownSite: 1, spam: 1, lost: 1, overLimit: 0 }, newDomains: 3, knownDomains: 1, knownBySource: { dfs: 1 }, withDr: 4, withRel: 4, detailsSaved: true });
    expect(lines[0]).toBe('9 rows read from your Ahrefs file: 4 links from 4 linking websites saved. They join your list on the next backlink check, where we open each page ourselves.');
    expect(lines[1]).toBe('3 linking websites are new to your list; 1 website was already in it (found before by DataForSEO 1).');
    expect(lines[2]).toContain('1 row appeared twice');
    expect(lines[3]).toBe('Set aside: 1 page of your own website; 1 link the tool itself marks as lost; 1 site report or WHOIS page (made for every website; Google ignores them); 1 row without a web address.');
    expect(lines[4]).toContain('Domain rating on 4 links');
    expect(lines.join(' ')).not.toMatch(/[—–“”‘’]/);
  });
  it('no ledger reading: no new / known line; nothing kept when the columns could not be saved', () => {
    const lines = importSummaryLines({ label: 'x', rows: 1, domains: 1, total: 1, newDomains: null, knownDomains: null, withDr: 1, detailsSaved: false });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('your file');
  });
});
