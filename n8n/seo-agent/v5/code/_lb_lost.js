// ---- R3-P1 (backlinks round 3, 2026-12-11, spec items 2 and 4): Link Builder-only rules for lost links and dead-link pitches. Inlined into
// LB Assemble only (never into the main workflow: contract 5). It wraps the outreach kit's OK.pickTarget, which it never changes.
// Item 4: a "dead link on their page" pitch is offered only when one of OUR inner pages really covers what the dead link was about: a topic
// match of BROKEN_MIN (35%) or more, never the homepage as a fallback (the kit's own floor is 20% with a homepage fallback at 40%, which let a
// generic page or the front page stand in for a guide). The dead link's words are its link text and its PATH (the host is the old site's
// name: a competitor's domain matched our pages on the competitor's name, not on the topic).
// Item 2: the evidence of a lost link (their page, the link text, until when), whether their page is gone (ask where it moved) or the link was
// taken out (ask for it back), and the page we ask for: our page as before, or where the redirect to add sends it when our page is gone.
const LBL = (() => {
  const BROKEN_MIN = 0.35;
  const pk = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const bare = (u) => String(u || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  // the words of a dead link: its text and the words of its path (never its host)
  const deadText = (dead) => { const d = dead || {}; const path = String(d.url || '').replace(/^https?:\/\/[^\/?#]+/i, '').replace(/[?#].*$/, '');
    return [String(d.anchor || ''), path.replace(/[\/_.-]+/g, ' ')].map(x => x.trim()).filter(Boolean).join(' '); };
  const topicWords = (t) => String(t || '').replace(/https?:\/\/\S+/g, ' ').split(/\s+/).filter(w => w && !/[\/:%]/.test(w) && /[a-z]/i.test(w)).slice(0, 8).join(' ');
  // tg: OK.pickTarget's answer for a dead-link pitch -> the same answer, or a hold (no page of ours covers their topic)
  function brokenTarget(tg, home, deadWords) {
    const t = tg || {}; if (t.hold) return t;
    const f = Number(t.fit) || 0;
    if (t.url && pk(t.url) !== pk(home) && f >= BROKEN_MIN) return t;
    const w = topicWords(deadWords);
    return { url: '', hold: 'no_matching_page', anchor: '', anchor_text: '', fit: f,
      reason: 'no page of yours covers their topic: their dead link was about ' + (w ? '"' + w + '"' : 'something else') + (t.url && pk(t.url) === pk(home) ? ' and only your homepage came close' : t.url ? ' (best match ' + Math.round(f * 100) + '%, ' + Math.round(BROKEN_MIN * 100) + '% needed)' : '') + ': publish one first, then this pitch can go out' };
  }
  // the dead-link pick: OK.pickTarget among our inner pages whose own topic match is BROKEN_MIN or more (its usual order among them: position
  // band, links needed, pacing), then brokenTarget (never the homepage). args: pickTarget's first argument with dead_text set.
  function brokenPick(OKx, args, pages, df, nDocs, home, brand, domain) {
    const a = args || {}; const probe = String(a.dead_text || a.text || '');
    const pw = (x) => [x.title, x.keyword, String(x.url || '').replace(/^https?:\/\/[^\/]+/, '').replace(/[\/_.-]+/g, ' ')].join(' ');
    const strong = (pages || []).filter(x => x && x.url && (x.kind === 'home' || (probe && OKx.fit(probe, pw(x), df, nDocs) >= BROKEN_MIN)));
    return brokenTarget(OKx.pickTarget({ ...a, type: 'broken' }, strong, df, nDocs, home, brand, domain), home, probe);
  }
  // does a dead link fit one of our pages? (decides whether a resource / gap page with a dead link gets the dead-link angle at all)
  function deadFits(OKx, dead, pages, df, nDocs, home, brand, domain) {
    const w = deadText(dead); if (!w) return false;
    return !brokenPick(OKx, { type: 'broken', text: w, topics: '', dead_text: w }, pages, df, nDocs, home, brand, domain).hold;
  }
  // the redirects to add we know of (stored Wayback rows: { from, to }) -> the page an address of ours now goes to ('' when none)
  const redirectFor = (u, pairs) => { const k = pk(u); if (!k) return ''; const hit = (pairs || []).find(x => x && pk(x.from) === k && String(x.to || '').trim()); return hit ? String(hit.to) : ''; };
  // the page a lost link pitch asks for: the monitor's choice when it already went through a redirect, else a redirect we know of, else as before
  function lostTarget(row, stored, pairs) {
    const r = row || {}; const st = String((stored || {}).target_url || '');
    if (st && pk(st) !== pk(r.to_url)) return st;
    return redirectFor(r.to_url, pairs) || String(r.to_url || '') || st;
  }
  const GONE = new Set(['page_gone', 'redirected_away']);
  const isGone = (row) => !!row && String(row.status || '') === 'lost' && GONE.has(String(row.lost_reason || ''));
  // the evidence a first line can quote (plain words; the writer names their page and the link text)
  function lostEvidence(row) {
    const r = row || {}; const title = String(r.page_title || '').trim(); const anchor = String(r.anchor || '').trim(); const until = String(r.last_seen || '').slice(0, 10);
    const head = 'Their page ' + bare(r.from_url) + (title ? ' ("' + title.slice(0, 120) + '")' : '') + ' linked to you' + (anchor ? ' with the text "' + anchor.slice(0, 80) + '"' : '') + (until ? ' until ' + until : '');
    const tail = String(r.lost_reason) === 'page_gone' ? '; that page now answers "page not found"' : String(r.lost_reason) === 'redirected_away' ? '; that page now sends visitors to another site' : '; the link is no longer on it';
    return (head + tail + '.').slice(0, 500);
  }
  return { BROKEN_MIN, pk, deadText, brokenTarget, brokenPick, deadFits, redirectFor, lostTarget, isGone, lostEvidence };
})();
