# 10: Put the toolkits online

**What to build:** A charity opens a toolkit from a link, with nothing to install. The trials need this.

**Blocked by:** 2-evidence-impact-listening/01, 2-evidence-impact-listening/02, 3-board-assurance-knowledge/01, 4-ops-stack-cyber/01, 2-evidence-impact-listening/09, 2-evidence-impact-listening/10, 3-board-assurance-knowledge/10, 4-ops-stack-cyber/09

**Status:** needs-info

- [ ] Each toolkit has its own host name, not a folder on a shared one. Other apps on the same host could read what it saves in the browser.
- [ ] Each site is served over HTTPS.
- [ ] Merging to `main` publishes the new version only after the checks pass.
- [ ] Each toolkit keeps its content security rules on the live site.
- [ ] No visitor tracking is added.

## Comments

- Question for the maintainer: which host and address? Toolkits 2, 3 and 4 are static sites and fit any host. Toolkit 1 was written for Cloudflare Workers.
- Toolkit 1's charity look-up needs Cloudflare's paid plan, because the free plan takes too few new rows a day. Its README has the figures.
- On hold since 25 December 2026, at the maintainer's request. Do not start it.
