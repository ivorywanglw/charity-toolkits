# 08: Run on any web host, with its licences

**What to build:** Anyone can host the built site as the README promises, and the notices travel with it.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Every page works over plain HTTP, or the README says that HTTPS is needed.
- [ ] The site includes the licence notices for its font and bundled code, linked from About.
- [ ] Security rules in the page block requests to other sites, as in Toolkit 4.

## Comments

- Findings 5 and 12 of the code quality review. The licence notices are in [Pull request 4](https://github.com/ivorywanglw/charity-toolkits/pull/4), which also makes record ids work without HTTPS. Still open: a run of the built site over plain HTTP, and the security rules.
