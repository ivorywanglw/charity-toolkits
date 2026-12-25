# 15: Print none and a few the same way

**What to build:** A withheld number can be none, so a reader who puts tables together can no longer tell that a group is exactly one person, however the tables overlap.

**Blocked by:** 13

**Status:** resolved

- [x] A count of 0 people is withheld like 1 to 4, in totals, breakdowns, rows merged for a funder, percentages and differences, and in the data file.
- [x] The report says that `[c]` also stands for none.
- [x] What else is withheld is still decided for a reader who knows every zero.
- [x] A random attack on tables that overlap in ways the page is not told about finds no small group in what is printed.
- [x] Both reviewers confirm it.
- [x] It is decided whether a reader who knows these rules has to be kept out as well.

## Comments

- Found by both reviewers in [Pull request 59](https://github.com/ivorywanglw/charity-toolkits/pull/59). With 23 disabled people, 23 not disabled and 1 not stated, a table of disabled carers (18 and 5) shows that “not stated” is at most one. Because zeros were printed, it had to be exactly one. Every case they found ended at exactly one.
- The attack knows who is counted in every table, and the page does not. In 6,400 sets of tables built so that the ends of the rounded ranges meet, printed zeros gave away 101 groups of one, and hidden zeros none. In 17,500 sets of ordinary sizes with 25,594 small groups, it was 1 and none.
- What is left is a reader who knows that the page withholds a second number beside a small group and not beside a zero. For that reader the numbers are the same as with printed zeros. To stop that, the page would withhold a second number beside every zero as well. The coordinator chose to do that for now, in [ticket 16](16-withhold-beside-none.md). It costs less than first estimated here.
- Practice differs. [HESA](https://www.hesa.ac.uk/node/6205) prints 0, 1 and 2 all as 0. [Ofqual](https://www.gov.uk/government/publications/ofquals-statistics-policies-and-procedures/rounding-policy) prints a true 0 and “fewer than 5”.
- In [Pull request 59](https://github.com/ivorywanglw/charity-toolkits/pull/59).
