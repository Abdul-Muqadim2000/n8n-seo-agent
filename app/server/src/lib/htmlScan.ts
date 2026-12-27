// AUDIT B-1 (2026-12-12): reading tags out of a page a customer controls, in time linear in the page.
//
// The verification meta tag and the "about" links were found with regexes of the shape `<tag[^>]*attr=...[^>]*>` run over up to 512 KB of
// the customer's own home page. Two unbounded `[^>]*` around a literal backtrack polynomially when the page holds many tag openings and no
// `>`: 8 KB of `<a href="x" ` took 4 s, so a crafted page (sign-up is open; any account can add a domain it controls and ask us to verify
// it) stopped the single API process for every customer. Here a tag is found with indexOf and its attributes are read from that one
// bounded tag, so no input can make the scan more than linear.

/** Lower case for A to Z only: toLowerCase() makes one Turkish letter into two and every place after it moves. */
const asciiLower = (s: string) => s.replace(/[A-Z]+/g, (x) => x.toLowerCase());

const NAME_END = new Set([9, 10, 12, 13, 32, 47, 62]); // whitespace, '/', '>' end a tag name

/** Every `<name ...>` tag of the page (case-insensitive), with the index just after its `>`. Tags longer than `maxTag` are skipped. */
export function* tagsOf(html: string, name: string, maxTag = 4096): Generator<{ tag: string; end: number }> {
  const lower = asciiLower(html);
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
  const lower = asciiLower(html);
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

// ---------- CLICKS TO WIN (2026-12-27): a page's title, description, headings and text, in the same linear way ----------

const endOf = (lower: string, name: string, from: number) => lower.indexOf(`</${name}`, from);
/** The page without these blocks (tag and content); an unclosed one ends the page. */
function without(html: string, name: string): string {
  const lower = asciiLower(html);
  const out: string[] = [];
  let at = 0;
  let i = 0;
  while ((i = lower.indexOf('<' + name, i)) !== -1) {
    if (!NAME_END.has(lower.charCodeAt(i + name.length + 1))) {
      i += name.length + 1;
      continue;
    }
    out.push(html.slice(at, i));
    const close = endOf(lower, name, i);
    const gt = close === -1 ? -1 : html.indexOf('>', close);
    if (gt === -1) return out.join(' ');
    i = at = gt + 1;
  }
  out.push(html.slice(at));
  return out.join(' ');
}
/** The text between the tags (still with its HTML entities). */
export function stripTags(html: string): string {
  const out: string[] = [];
  let at = 0;
  for (;;) {
    const lt = html.indexOf('<', at);
    if (lt === -1) break;
    out.push(html.slice(at, lt));
    const gt = html.indexOf('>', lt);
    if (gt === -1) return out.join(' ');
    at = gt + 1;
  }
  out.push(html.slice(at));
  return out.join(' ');
}
/** The inner HTML of the first `max` elements with this name, each at most `size` characters. */
function inner(html: string, name: string, max: number, size: number): string[] {
  const lower = asciiLower(html);
  const out: string[] = [];
  let from = 0;
  for (const { end } of tagsOf(html, name)) {
    if (out.length >= max) break;
    if (end < from) continue;
    const close = endOf(lower, name, end);
    if (close === -1) break;
    out.push(html.slice(end, Math.min(close, end + size)));
    from = close;
  }
  return out;
}

/** The page without its comments. A `<!--` inside a script is code; one that is never closed hides the rest, as in a browser. */
function withoutComments(html: string): string {
  const lower = asciiLower(html);
  const out: string[] = [];
  let at = 0;
  let i = 0;
  let script = lower.indexOf('<script');
  let open = lower.indexOf('<!--');
  for (;;) {
    // searched again only once it is passed: a far comment must not be looked for after every script
    while (open !== -1 && open < i) open = lower.indexOf('<!--', i);
    if (open === -1) break;
    while (script !== -1 && script < i) script = lower.indexOf('<script', i);
    if (script !== -1 && script < open) {
      const close = endOf(lower, 'script', script);
      if (close === -1) break;
      i = close;
      script = lower.indexOf('<script', i);
      continue;
    }
    out.push(html.slice(at, open));
    const close = lower.indexOf('-->', open + 2);
    if (close === -1) return out.join(' ');
    i = at = close + 3;
  }
  out.push(html.slice(at));
  return out.join(' ');
}
/** An attribute as browsers read it, also without quotes (HTML minifiers leave them out). */
function looseAttr(tag: string, attr: string): string | null {
  const quoted = attrOf(tag, attr);
  if (quoted != null) return quoted;
  return new RegExp(`\\s${attr}\\s*=\\s*([^\\s"'>]+)`, 'i').exec(tag)?.[1] ?? null;
}
function metaOf(html: string, name: string): string {
  for (const { tag } of tagsOf(html, 'meta')) {
    if ((looseAttr(tag, 'name') ?? '').trim().toLowerCase() !== name) continue;
    const c = looseAttr(tag, 'content');
    if (c && c.trim()) return c;
  }
  return '';
}

export interface PageRead {
  title: string;
  description: string;
  h1: string;
  headings: string[];
  text: string;
  language: string;
  noindex: boolean;
}
/** What a page says about itself. `decode` turns HTML entities into characters. */
export function readPage(html: string, decode: (s: string) => string, maxText = 12_000): PageRead {
  let h = withoutComments(html);
  for (const x of ['script', 'style', 'noscript', 'svg', 'template']) h = without(h, x);
  const plain = (s: string, max: number) => decode(stripTags(s)).replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  const first = (name: string) => plain(inner(h, name, 1, 2000)[0] ?? '', 300);
  let body = inner(h, 'main', 1, h.length)[0] ?? inner(h, 'body', 1, h.length)[0] ?? h;
  for (const x of ['nav', 'header', 'footer', 'aside', 'form']) body = without(body, x);
  let language = '';
  for (const { tag } of tagsOf(h, 'html')) {
    language = (looseAttr(tag, 'lang') ?? '').trim().slice(0, 12);
    break;
  }
  return {
    title: first('title'),
    description: plain(metaOf(h, 'description'), 500),
    h1: first('h1'),
    headings: [...inner(h, 'h2', 14, 1000), ...inner(h, 'h3', 6, 1000)].map((x) => plain(x, 200)).filter(Boolean),
    text: plain(body.slice(0, 400_000), maxText),
    language,
    noindex: /\bnoindex\b|\bnone\b/i.test(`${metaOf(h, 'robots')} ${metaOf(h, 'googlebot')}`),
  };
}
