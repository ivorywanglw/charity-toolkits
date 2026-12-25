# 02: See what we pay for and what is out of date

**What to build:** An office manager imports the software list and sees renewals, the last day to cancel, spare seats, possible overlaps, charity prices and software that no longer gets security updates.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] All 12 shared test spreadsheets give the expected answer.
- [x] Adding the same file twice is questioned before the spending doubles.
- [x] Two entries with the same mistake can both be corrected on the page.
- [x] Adding one tool too many is refused, and nothing already saved is lost.
- [x] A period such as "12 month" or "3 year" gives the right yearly cost or none.
- [x] A file with a missing quotation mark is refused or explained, and no row disappears silently.
- [x] More seats used than paid for is questioned.
- [x] Software whose paid updates have also stopped is not described as protected.
- [x] The page and the printed summary say that no warning does not mean supported.
- [x] Two independent reviewers, one for how it works and one for code quality, confirm that their blocking findings are fixed.

## Comments

- Delivered by [Pull request 1](https://github.com/ivorywanglw/charity-toolkits/pull/1). The data came in with [Pull request 3](https://github.com/ivorywanglw/charity-toolkits/pull/3). The four points on repeated mistakes, the limit, periods and quotation marks come from the code quality recheck of 6d130c6.
