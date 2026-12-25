# 16: Withhold a second number beside none

**What to build:** A reader who knows this toolkit's rules cannot tell a count of none from a small one by what else is withheld.

**Blocked by:** 15

**Status:** resolved

- [x] When the page chooses what else to withhold, it treats none like 1 to 4. A number that the file hides counts the same way.
- [x] One constant, `HIDE_BESIDE_NONE`, turns it off.
- [x] Notes, explanations and cell ranges read the same whether a group is none, small or hidden in the file.
- [x] The cost is measured on monitoring forms of ordinary sizes, with an example report.
- [x] With a 1 changed to a 0, the same places are withheld about as often as with a 1 changed to a 2.
- [x] The same holds for a second report that splits up one row of the first, when its heading names that row.
- [x] Which number is chosen as the second one does not give away a small group in any table of three rows up to 40 with its total.
- [x] The maintainer accepts the limits that the README describes, and the notice comes down (25 December 2026).

## Comments

- **Not met, and dropped by the maintainer's decision:** “Both reviewers find no way to work out a small group. Then the notice against real data can come down, with ticket 11.”
- In [Pull request 66](https://github.com/ivorywanglw/charity-toolkits/pull/66).
- The coordinator chose the stricter rule until the maintainer decides. The other choice is to describe the risk: before this ticket, a reader who knew the rules and who was in every table could work out one of 25,594 small groups in made-up tables of ordinary sizes.
- The cost, on 200 monitoring forms for each size. Each has a total and breakdowns by ethnic group, sexual orientation, gender, disability and age. The shares for ethnic group and sexual orientation are those of [Census 2021](https://www.ons.gov.uk/peoplepopulationandcommunity/culturalidentity/ethnicity/bulletins/ethnicgroupenglandandwales/census2021), rounded. The others are estimates.

  | People in the form | Numbers of 5 or more | Withheld before | Withheld now |
  | ------------------ | -------------------- | --------------- | ------------ |
  | 30                 | 8.9                  | 44%             | 51%          |
  | 75                 | 13.7                 | 23%             | 28%          |
  | 150                | 16.3                 | 14%             | 17%          |
  | 400                | 19.2                 | 9%              | 11%          |
  | 1,000              | 20.7                 | 6%              | 7%           |

- The function reviewer's test: change a 1 to a 0 in made-up tables, and compare where `[c]` appears. In 81% of 4,500 tables it is the same. Before, it nearly always differed in a table with its total and no other small group. Changing a 1 to a 2 gives the same places in 91%. The rest comes from sums that match by chance.
- With the code quality reviewer's test for a reader who knows the code, 613 of 622 groups of one could also have been none. Of the other 9, 8 sit beside a group of exactly 4, and one beside a group of 2. The page also protects against a reader who was told every zero, and that reader needs one more number withheld there. With the choice by size class, described below, the reviewer counted 88 of 6,099 such groups that could not have been none, against 53 of 13,240 before. That is the price of closing the case below.
- The function reviewer found that two reports together still told none from a few. A table of women by area fits the total as well when there are no men, and the page kept the wrong one of the two guesses. Now the guess whose names agree goes first. If the table of women is headed only “People”, the file is the same as one about everyone, and no rule can tell them apart. The README says to name the column.
- The code quality reviewer found that the choice of the second number gave away a 4 in 5 of 21,952 tables, such as 7, 7 and 4 with a total of 18. This was older than this ticket. Now the choice goes by size class and place in the file. In all 68,921 tables of three rows up to 40, no small group has only one possible size. In longer tables it can still happen, if every row is at the top of its rounded range: 9, 7, 7, 7, 7, 7 and 4 with a total of 48. About as many numbers are withheld as before.
- Left as it is, and in the README: people who are in the total and in no row. A reader who knows the rules can tell that somebody is missing, and in 1 of the function reviewer's 22 cases that it was one person. A “Not recorded” row closes this.
- In [Pull request 64](https://github.com/ivorywanglw/charity-toolkits/pull/64).
