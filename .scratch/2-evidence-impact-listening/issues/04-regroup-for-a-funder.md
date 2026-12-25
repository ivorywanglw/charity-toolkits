# 04: Regroup age and ethnicity for each funder

**What to build:** A programme manager pastes the groups a funder wants and the toolkit fills them from the charity's own rows. It does not guess.

**Blocked by:** 01, 02

**Status:** claimed

- [x] Whole rows are merged, and none is ever split.
- [x] A group that cannot be filled is left empty, with the reason.
- [x] People left out of a merged table are counted in plain sight.
- [x] A merged row goes through the same withholding decision as any other figure.
- [x] Tests show that two funders' groupings of the same people do not expose a small group.
- [x] A row the toolkit cannot place, such as Children or Latin American, is asked about.
- [x] A funder's own ethnic groups can be used, as well as the five Census headings.
- [x] If a replaced file moves a merged row, the report must be checked again. If it renames one, the figure is removed and the person is told.
- [x] Someone whose rows cannot fill every group is told which ages to count in next time.

## Comments

- Held by the Toolkit 2 data thread, in its own pull request after pull request 2 merges. The function, the reference list and the screen are written.
- Changed while building, with the spec thread's agreement: the wording about names that cannot be placed, and the criteria on people left out, a funder's own ethnic groups, replaced files and ages for next time.
- Trying every possibility on random tables found that three groupings together could give away a small group even when no two did. The search for small groups now uses elimination, which finds any group that follows from adding and subtracting what is on show.
