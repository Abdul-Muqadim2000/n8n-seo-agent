# Decisions log (backlinks upgrade, 2026-12-10)

Choices made while the owner was away. Each says what was unclear, what was chosen and why.

1. **Which sites are "our site".** The backlink system runs for the platform's clients, so its real results live on the production
   sites it serves: devaicon.com, techand.ai and aragtibile.com. "Our site", "us" and "competitors" in the brief are read as those
   sites (the competitors the platform already stores for them). alaventra.com itself is checked for link readiness only, with free
   data, because it is not a site inside the system.
2. **No money, no sending.** "Spend no money" rules out DataForSEO, Claude, paid Ahrefs and paid Jina calls, so the live checks use
   free sources only: stored production data (read-only), direct page fetches, Bing Webmaster reads, the Common Crawl index and web
   search by the research agents. The dry run replays the pipeline offline on recorded production data.
3. **Public repo.** The GitHub repo is public. BACKLINK_AUDIT/ holds only public facts (linking domains and URLs, counts). Contact
   names, e-mail addresses, mailbox details and raw production dumps stay in a private folder outside the repo
   (`~/seo-agent-secrets/backlinks-2026-12-10/`).
4. **Commit and push.** The branch `backlinks-upgrade` is committed after each phase and pushed (a branch push is not a merge or a
   deploy; CLAUDE.md asks for a push after each finished piece). Nothing is merged, deployed, imported into n8n or published.
5. **The sender is the mailbox, not the business profile.** Pitches were held because the profile named no person. Rather than ask
   every client to add an author, the engine now writes a `{{sender}}` slot and the app fills it from the connected mailbox's name at
   approval time. Reason: the mailbox is who actually sends, and it already exists for both clients.
6. **Directories and lists are the client's own to-dos, not e-mails.** A directory profile or a list inclusion is claimed by the
   business itself (free profile, submit form). The system finds and explains them; it never submits anything. Lists that charge for
   inclusion are refused as selling links (Google's link-spam policy).
7. **"Ready for you" includes pitches held for the client's edit.** Now that a held pitch can be edited, saved and approved in the
   app, both the engine and the app count it in the review-queue stage, and both name the held count as the blocker.
8. **Kept two existing rules** in the link check (BL-C): pages already labelled as link farms are never fetched, and already-read rows
   are re-read on full runs only. Farms are excluded from the real count anyway, and fetching 1,300 junk pages a week would be slow and
   impolite.
9. **The AEO / SEO / GEO engine.** The link kits are inlined into the AI Growth, AI ranking and main workflows by the build, so their
   generated files change. Only functions those nodes do not call were changed; the one side effect the review found (AI-cited boost
   reordering AI ranking placements, R-16) is removed.
10. **Dry run without production writes.** "Run the pipeline end to end on a small batch with sending in dry-run mode" was done by
    replaying the exported production rows through the new code offline (app and engine), plus the full engine harness. Starting a real
    n8n run would have meant paid calls (DataForSEO, Claude) and writes to production, both outside the limits.
11. **Tutorials backlog row** (CLAUDE.md rule) is committed in the video-skills repo but not pushed: pushing another repo's main branch
    is closer to publishing than the owner asked for today.

## Round 2 (2026-12-11, owner asked for one more round and for workarounds)

12. **Sender names are already in place.** Production read today: both clients have one active mailbox (connected 2026-12-03) with a
    sender name, never used. So the round-1 sender slot fills on deploy and no workaround (such as copy-and-send by hand) is needed.
13. **Main workflow headroom is a round-2 job, not an owner decision.** At 15.49 MB against the 15.5 MB guard, any later engine change
    would fail the build. The link kits are inlined into the main workflow 18 times with their comment lines; inlining them without
    comments frees space with no change in behaviour, proven by key and result parity and unchanged harness counts. Raising the guard
    instead is the owner's call (n8n refuses workflows over 16 MiB), so it was not touched.
14. **The shared competitor classifier stays untouched.** It belongs to the AEO engine. The two directories it mislabels are handled by a
    rule inside the Link Builder that needs page evidence of a directory; real competing providers stay excluded.
15. **Asset ideas without competitor proof are allowed, labelled.** When no competitor page proves a kind of asset, the Link Builder may
    suggest at most two from the client's own services, marked "not yet proven in your market". It never writes a page (spam policy).
16. **No new journalist source.** Bluesky works; its zero matches are topic misses. Mastodon's #journorequest is near dead. Accounts on
    journalist platforms stay the owner's item.
17. **aragtibile.com stays out of scope.** It is not verified in the app, so the engine has never run for it.
