# 04: Keep a list of what to verify before applying

**What to build:** A fundraiser saves a promising funder and ticks off what still has to be checked. Deadlines go into a calendar.

**Blocked by:** 01

**Status:** resolved

- [x] A saved funder is still there after the browser is closed.
- [x] Each entry lists the checks still open and its deadline.
- [x] Deadlines download as a calendar file.
- [x] An expired review shows up on the saved entry too.

## Comments

- Held by the Toolkit 1 builder, in [Pull request 7](https://github.com/ivorywanglw/charity-toolkits/pull/7).
- A browser test saves a programme, reloads, moves the clock past the review date and finds the expired label.
