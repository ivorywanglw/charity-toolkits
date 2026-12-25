# 11: Protect small groups when two files count the same people

**What to build:** Nobody can work out a small group by comparing reports, whatever happened to the files behind them. Until that holds, the toolkit says plainly that it is not for real data.

**Blocked by:** 02, 04

**Status:** claimed

- [x] The README and the first step say not to use the toolkit with real data yet.
- [x] A row that is renamed in a newer file is still protected, with or without a row of totals. This includes a hyphen changed to a dash.
- [x] The same holds when the file is removed and added again, and when both versions are kept.
- [x] A row of one table that another table splits up is treated as its total. With "Children 60" beside "Girls 57, Boys 3", 57 is withheld as well.
- [ ] The random attack covers files with and without totals, renamed rows and columns, kept and re-added files, and linked tables, and recovers nothing.
- [ ] Two independent reviewers confirm that they find no way to work out a small group. Only then does the notice come down.

## Comments

- Held by the Toolkit 2 builder. The renamed row was found by the function reviewer after [pull request 2](https://github.com/ivorywanglw/charity-toolkits/pull/2) merged, and the linked tables by the builder of 04.
- The random attack covers all of these, and files that hide a number themselves in one version only. The leaks it still finds are of three kinds:
  - A table splits up a row of another without naming it, and more than one row fits. The toolkit's README lists this gap.
  - A row has a new name and no number in common with its old version. The README lists this one too.
  - The attack knows which row is which from a file that no report has used. A reader does not have those names.
- The reviewers decide whether these are acceptable before the fifth box is ticked.
- In [Pull request 57](https://github.com/ivorywanglw/charity-toolkits/pull/57).
