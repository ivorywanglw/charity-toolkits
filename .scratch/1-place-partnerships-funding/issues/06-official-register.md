# 06: Look charities up in the official register

**What to build:** Charity details come from the regulator's own daily extract, so they have a clear licence and date. The current source states neither.

**Blocked by:** 01, 05

**Status:** resolved

- [x] Looking up a charity by name or number gives its status, income, purposes and the date of the data.
- [x] A removed charity or funder is clearly marked.
- [x] A missing income is shown as missing.
- [x] The file that names trustees is never downloaded.
- [x] Scottish and Northern Irish charities still work, or the page says that they are not covered.
- [x] The old source is no longer called.

## Comments

- Held by the Toolkit 1 data thread. The builder has agreed the design: the three regulators' daily files, loaded into the app's own database with one command.
- Delivered in [Pull request 19](https://github.com/ivorywanglw/charity-toolkits/pull/19). GitHub loaded all three registers from start to finish on 25 December 2026: 203,980 registered charities and 219,847 removed ones.
- Trustees in common come from counts for London charities, made in advance. The page says when two charities were not compared, and links to the regulators' own trustee lists.
