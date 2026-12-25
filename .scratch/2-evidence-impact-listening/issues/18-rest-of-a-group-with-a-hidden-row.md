# 18: Protect the rest of a group when the file hides one of its rows

**What to build:** When the file hides a row, the page withholds as much as if it showed the small number.

**Blocked by:** None

**Status:** needs-triage

- [ ] With rows 1, 8, 13 and "<5", a total of 25, and figures for the total, all rows, rows 2 and 3, and rows 1 and 3, a reader cannot work out that rows 1 and 4 have 4 people between them.

## Comments

- The code quality reviewer found it while checking [ticket 17](17-two-groups-at-the-limit.md). It is older than ticket 15. The page prevents it without the last figure, or with 3 in place of "<5".
- Rounded, the page prints 25 and 20, so nothing small is given away. That makes it a low priority.
