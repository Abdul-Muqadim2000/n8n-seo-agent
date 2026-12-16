// AUDIT B-1 (2026-12-12): reading tags out of a page a customer controls, in time linear in the page.
//
// The verification meta tag and the "about" links were found with regexes of the shape `<tag[^>]*attr=...[^>]*>` run over up to 512 KB of
// the customer's own home page. Two unbounded `[^>]*` around a literal backtrack polynomially when the page holds many tag openings and no
// `>`: 8 KB of `<a href="x" ` took 4 s, so a crafted page (sign-up is open; any account can add a domain it controls and ask us to verify
// it) stopped the single API process for every customer. Here a tag is found with indexOf and its attributes are read from that one
// bounded tag, so no input can make the scan more than linear.

const NAME_END = new Set([9, 10, 12, 13, 32, 47, 62]); // whitespace, '/', '>' end a tag name

/** Every `<name ...>` tag of the page (case-insensitive), with the index just after its `>`. Tags longer than `maxTag` are skipped. */
export function* tagsOf(html: string, name: string, maxTag = 4096): Generator<{ tag: string; end: number }> {
  const lower = html.toLowerCase();
  const open = '<' + name.toLowerCase();
  let i = 0;
  while ((i = lower.indexOf(open, i)) !== -1) {
    if (!NAME_END.has(lower.charCodeAt(i + open.length))) {
      i += open.length;
      continue;
    }
    const close = html.indexOf('>', i + open.length);
    if (close === -1) return;
    if (close - i <= maxTag) yield { tag: html.slice(i, close + 1), end: close + 1 };
    i = close + 1;
  }
}

/** One attribute of one tag (quoted value), or null when the tag does not carry it. */
export function attrOf(tag: string, attr: string): string | null {
  const m = new RegExp(`\\s${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return m ? (m[1] ?? m[2] ?? '') : null;
}

/** The content of the first `<meta name="<name>" content="...">` with a non-empty content, or null. */
export function metaContent(html: string, name: string): string | null {
  const want = name.toLowerCase();
  for (const { tag } of tagsOf(html, 'meta')) {
    if ((attrOf(tag, 'name') ?? '').trim().toLowerCase() !== want) continue;
    const c = attrOf(tag, 'content');
    if (c && c.trim()) return c;
  }
  return null;
}

/** The links of a page: href (without its #fragment) and the inner HTML up to `</a>` when that is at most `maxText` characters away. */
export function* linksOf(html: string, maxText = 200): Generator<{ href: string; text: string }> {
  const lower = html.toLowerCase();
  for (const { tag, end } of tagsOf(html, 'a')) {
    const raw = attrOf(tag, 'href');
    if (raw == null) continue;
    const href = raw.split('#')[0].trim();
    if (!href) continue;
    // only the next maxText characters are searched: a page with no `</a>` must not cost a scan to its end for every link
    const rel = lower.slice(end, end + maxText + 4).indexOf('</a>');
    if (rel === -1) continue;
    yield { href, text: html.slice(end, end + rel) };
  }
}
