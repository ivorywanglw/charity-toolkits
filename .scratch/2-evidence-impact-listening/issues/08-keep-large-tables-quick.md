# 08: Keep the page quick when figures show large tables

**What to build:** A programme manager who shows a large table is never left with a frozen page.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Any set of figures the page accepts is worked out in 5 seconds or less, or the page stays usable while it works.
- [ ] The limit, its message and the README agree.
- [ ] A test covers tables with few columns and many rows, which are the slowest.

## Comments

- From the code quality review of [Pull request 2](https://github.com/ivorywanglw/charity-toolkits/pull/2). Figures can hold 1,000 numbers of people, but 245 rows by 4 columns took 29 seconds. 200 rows took 7 seconds and 150 took 3. Lowering the limit to about 600 avoids most of it.
- Needed before a public release.
