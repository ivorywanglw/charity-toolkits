# 02: Compare possible partners

**What to build:** A charity manager shortlists as many organisations as they need, compares them on facts, and sees why each might fit and what is unknown.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] The shortlist is not fixed at three, and any limit is stated on the page.
- [x] Two unrelated charities do not receive a match on size and place alone.
- [x] Shared trustees appear as a count, never as names.
- [x] An unknown value reads as unknown, not zero.
- [x] Two independent reviewers, one for how it works and one for code quality, confirm that their blocking findings are fixed.

## Comments

- Held by the Toolkit 1 builder, in [Pull request 7](https://github.com/ivorywanglw/charity-toolkits/pull/7).
- The limit is 30. Size and place used to give two unrelated neighbours 60 out of 100. Now they only count as far as the work itself connects, and a test holds that.
- Both reviewers confirmed on 25 December 2026, for f495ee3, that nothing blocks.
