# 17: Protect small groups whose sum puts each of them at 4

**What to build:** Nobody can tell from a total that several withheld groups are each as large as a withheld group can be.

**Blocked by:** 16

**Status:** claimed

- [x] With women by area 4 and 4 in one report, and "Women 8" in another, the 8 is withheld. Otherwise a reader sees two groups below 5 with at least 8 women between them.
- [x] The number of withheld numbers on ordinary monitoring forms stays about the same.
- [ ] Both reviewers have checked it.

## Comments

- The function reviewer found it, with a list of every set of tables with up to 27 people in ten arrangements. In the arrangement of the example, a reader could work out 30 of 2,688 small groups, and now 0 of 2,610.
- Over all ten arrangements little changes: 405 of 275,273 before, and 398 of 273,879 now. The rest need a reader who works through these rules for every possible table. This case could be done by hand.
- A stricter rule was tried and dropped. It protected the sum of any small groups, whatever their size. It withheld 22% instead of 17% of ordinary numbers for 150 people, and a reader could still work out 387 of 246,801.
- Left as it is, and in the README: the same case when only some rows of a table split up a row of another, such as “Boys north” and “Boys south” beside “Boys”. It needs no knowledge of the rules. The function reviewer suggests matching rows by the start of their names. That would help only where the names agree, so it was not added.
