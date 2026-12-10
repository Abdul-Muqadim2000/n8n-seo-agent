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
