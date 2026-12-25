# 02: Keep small groups hidden across every report

**What to build:** Nobody can work out a small group from the reports or the data file, even by comparing two of them.

**Blocked by:** 01

**Status:** resolved

- [x] A small row left out of a report is still protected when its total is shown.
- [x] This holds when the total comes first, has a name such as "Everyone", or covers two small rows left out together.
- [x] Other marks for a hidden number, such as "under 5", "x", "≤4" and "1-4", are protected like any other.
- [x] A difference of 1 to 4 people between two published numbers is withheld or questioned.
- [x] When a total sits in another file, the small number is withheld if the sums match, and the person is asked if two counts are close.
- [x] A report that has been downloaded counts as published, and a later report gives way.
- [x] The data file quotes no withheld number, volunteers included. Its cell positions and file fingerprint give no clue.
- [x] An attack that tries every possibility recovers nothing, even when the attacker knows totals that the tool does not recognise.
- [x] A small number that only several limits together pin down is protected. An exact solver, separate from the page's own, finds none in thousands of random tables.
- [x] This still holds when reports are sent one after another, and when a file behind a sent report is replaced, renamed or removed.
- [x] What remains unprotected is stated on the page and in the README.
- [x] Two independent reviewers, one for how it works and one for code quality, confirm that their blocking findings are fixed.

## Comments

- In [Pull request 2](https://github.com/ivorywanglw/charity-toolkits/pull/2). Both reviewers found leaks, so this is where the second check matters most.
- The rare leak was found by the builder while speeding up the check. 27,680 random tables with 108,162 small counts, using only figures the page allows, gave none away. Adding a total to its own rows can still leave one in several thousand open, and the page refuses that sum.
- The second check found small numbers leaking between one sent report and the next. The attack now sends up to three reports in a row, replacing the file between them.
- Both reviewers confirmed at commit ffe30b3 that no blocking finding is left.
