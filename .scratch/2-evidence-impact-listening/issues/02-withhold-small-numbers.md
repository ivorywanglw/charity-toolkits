# 02: Keep small groups hidden across every report

**What to build:** Nobody can work out a small group from the reports or the data file, even by comparing two of them.

**Blocked by:** 01

**Status:** claimed

- [ ] A small row left out of a report is still protected when its total is shown.
- [ ] This holds when the total comes first, has a name such as "Everyone", or covers two small rows left out together.
- [ ] Other marks for a hidden number, such as "under 5", "x", "≤4" and "1-4", are protected like any other.
- [ ] A difference of 1 to 4 people between two published numbers is withheld or questioned.
- [ ] When a total sits in another file, the person is asked or warned.
- [ ] A report that has been downloaded counts as published, and a later report gives way.
- [ ] The data file quotes no withheld number, volunteers included. Its cell positions and file fingerprint give no clue.
- [ ] An attack that tries every possibility recovers nothing, even when the attacker knows totals that the tool does not recognise.
- [ ] What remains unprotected is stated on the page and in the README.
- [ ] Two independent reviewers, one for how it works and one for code quality, confirm that their blocking findings are fixed.

## Comments

- In [Pull request 2](https://github.com/ivorywanglw/charity-toolkits/pull/2). Both reviewers found leaks, so this is where the second check matters most.
