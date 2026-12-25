# 17: Protect small groups whose sum puts each of them at 4

**What to build:** Nobody can tell from a total that several withheld groups are each as large as a withheld group can be.

**Blocked by:** 16

**Status:** resolved

- [x] With women by area 4 and 4 in one report, and "Women 8" in another, the 8 is withheld. Otherwise a reader sees two groups with at least 8 women between them, and nothing that would explain a `[c]` of 5 or more.
- [x] The number of withheld numbers on ordinary monitoring forms stays about the same.
- [x] Both reviewers have checked it.

## Comments

- In [Pull request 65](https://github.com/ivorywanglw/charity-toolkits/pull/65).
- The code quality reviewer: when the areas are sent first, 4 and 4 is the only pair that prints that way. In one report, or with gender first, 19 other pairs print the same, so there the rule hides two numbers that it need not. On 5,181 random sets it never added a sum that a reader could not work out. It missed 129 of 1,143 where a 4 could be pinned, mostly with a none among the cells.
- The function reviewer found it, with a list of every set of tables with up to 27 people in ten arrangements. In the arrangement of the example, a reader could work out 30 of 2,688 small groups, and now 0 of 2,610.
- Over all ten arrangements little changes: 405 of 275,273 before, and 398 of 273,879 now. The rest need a reader who works through these rules for every possible table. This case could be done by hand.
- A stricter rule was tried and dropped. It protected the sum of any small groups, whatever their size. It withheld 22% instead of 17% of ordinary numbers for 150 people, and a reader could still work out 387 of 246,801.
- Left as it is, and in the README: the same case when only some rows of a table split up a row of another, such as “Boys north” and “Boys south” beside “Boys”. It needs no knowledge of the rules. The function reviewer suggests matching rows by the start of their names. That would help only where the names agree, so it was not added.
