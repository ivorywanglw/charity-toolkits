# 07: Never lose a review or set a reminder in the past

**What to build:** What the charity recorded survives two open windows, a damaged copy and a missed month.

**Blocked by:** 02

**Status:** resolved

- [x] Saving a form keeps a review that was recorded in another window.
- [x] A second unreadable copy does not overwrite the first.
- [x] No calendar reminder is dated in the past. An overdue review gets today's date.
- [x] An imported governing document is never described as something the board can change.

## Comments

- Built in [Pull request 4](https://github.com/ivorywanglw/charity-toolkits/pull/4). Findings 8 to 11 of the code quality review. The second unreadable copy has no test yet.
- Resolved in [Pull request 14](https://github.com/ivorywanglw/charity-toolkits/pull/14), with a test for the second unreadable copy.
