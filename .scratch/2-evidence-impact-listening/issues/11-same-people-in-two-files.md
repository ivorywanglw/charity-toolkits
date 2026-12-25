# 11: Protect small groups when two files count the same people

**What to build:** Nobody can work out a small group by comparing reports, whatever happened to the files behind them. Until that holds, the toolkit says plainly that it is not for real data.

**Blocked by:** 02, 04, 16

**Status:** resolved

- [x] The README and the first step say not to use the toolkit with real data yet.
- [x] A row that is renamed in a newer file is still protected, with or without a row of totals. This includes a hyphen changed to a dash.
- [x] The same holds when the file is removed and added again, and when both versions are kept.
- [x] A row of one table that another table splits up is treated as its total. With "Children 60" beside "Girls 57, Boys 3", 57 is withheld as well.
- [x] The maintainer accepts the limits that the README describes, and the notice comes down (25 December 2026).

## Comments

- **Not met, and dropped by the maintainer's decision:** “The random attack covers files with and without totals, renamed rows and columns, kept and re-added files, and linked tables, and recovers nothing.” “Two independent reviewers confirm that they find no way to work out a small group. Only then does the notice come down.”
- In [Pull request 66](https://github.com/ivorywanglw/charity-toolkits/pull/66).
- Held by the Toolkit 2 builder. The renamed row was found by the function reviewer after [pull request 2](https://github.com/ivorywanglw/charity-toolkits/pull/2) merged, and the linked tables by the builder of 04.
- The random attack covers all of these, and files that hide a number themselves in one version only. Withholding alone still misses some of them: a table that splits up a row without naming it, a row whose name and number both changed, and a report that hides a number an older one gave. [Ticket 13](13-round-numbers-of-people.md) rounds what is printed, and the attack finds nothing in that.
- Both reviewers say that more rules will not get there. The first page and the README now point to the known limits instead of the notice. Tickets [16](16-withhold-beside-none.md) and [17](17-two-groups-at-the-limit.md) have the measurements.
- In [Pull request 57](https://github.com/ivorywanglw/charity-toolkits/pull/57).
