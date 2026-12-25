# 11: Check the formatting of the code on GitHub, as the other toolkits do

**What to build:** A contributor can run the formatter without changing hundreds of files that they did not touch.

**Blocked by:** 06

**Status:** ready-for-agent

- [ ] `prettier --check .` passes and GitHub runs it. Today it names 619 files, and nothing checks them.
- [ ] Generated data is left out.

## Comments

- From the review of all four toolkits (shared/08). It waits for 06 so that it does not clash with that pull request.
