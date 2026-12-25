# 08: Run on any web host, with its licences

**What to build:** Anyone can host the built site as the README promises, and the notices travel with it.

**Blocked by:** 01

**Status:** resolved

- [x] Every page works over plain HTTP, or the README says that HTTPS is needed.
- [x] The site includes the licence notices for its font and bundled code, linked from About.
- [x] Security rules in the page block requests to other sites, as in Toolkit 4.

## Comments

- Findings 5 and 12 of the code quality review. The licence notices are in [Pull request 4](https://github.com/ivorywanglw/charity-toolkits/pull/4), which also makes record ids work without HTTPS. Still open: a run of the built site over plain HTTP, and the security rules.
- Resolved in [Pull request 10](https://github.com/ivorywanglw/charity-toolkits/pull/10). A browser test opens every main page on a host without HTTPS and shows that a request to another site is blocked.
