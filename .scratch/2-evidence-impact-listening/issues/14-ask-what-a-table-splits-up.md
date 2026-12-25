# 14: Ask which rows a table splits up

**What to build:** When one table might split up rows of another, the page asks the person which rows it covers. Withholding then uses the answer, so a reader who knows it from the headings learns nothing more.

**Blocked by:** 13

**Status:** wontfix

- [ ] The page asks only when a small or hidden number could be worked out and the numbers alone do not settle which rows belong together.
- [ ] The person can choose one row, several rows, everyone or none of them. The answer is kept in the saved work, and asked again if either file changes.
- [ ] A report cannot be marked as checked while the question is open.
- [ ] The code quality reviewer's attack on printed text, `printed-two-tables`, finds nothing once the question is answered.
- [ ] Both reviewers find no way to work out a small group. Then the notice against real data can come down, with ticket 11.

## Comments

- Found by both reviewers in [Pull request 57](https://github.com/ivorywanglw/charity-toolkits/pull/57). With age groups of 7, 17 and 17, a table of 23 women and 1 man can split up the first two groups, or the first and the third. The numbers cannot say, and the headings can.
- On about 140,000 pairs of tables, where the reader knows which rows are split up, the printed text gave away 213 of 214,954 small numbers. Nearly all were cases like this one, or files that hide a number themselves.
- Decided against. It was built and it closed the case above, but both reviewers found more ways that two tables can overlap, and one of the answers that the page worked out by itself took protection away. No list of questions covers every overlap. [Ticket 15](15-print-none-like-a-few.md) needs to know nothing about how tables relate. The code is in the first commit of [Pull request 59](https://github.com/ivorywanglw/charity-toolkits/pull/59).
