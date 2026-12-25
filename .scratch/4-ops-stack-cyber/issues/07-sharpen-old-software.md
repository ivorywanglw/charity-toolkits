# 07: Warn about old software only when it is old software

**What to build:** An entry such as "Licences for Windows 10" gets the security update warning. Today it gets none, because "for" before a product counts as a sign that the entry is something else. Entries that are not software at all get no warning.

**Blocked by:** 05

**Status:** resolved

- [x] "Licences for Windows 10" is flagged. So is any entry with only licence, support or update words before "for".
- [x] "Norton 360 for Windows 10 users" is still not flagged.
- [x] "Double glazed windows 10", "Head office 2016 lease" and "Stock Exchange 2019" are not flagged.
- [x] "Dell Windows 10" and every other name in the tests is still flagged. Where the two goals conflict, a needless warning is better than a missed one.

## Comments

- Found by the two reviewers at d6b9e80. Neither point blocked the merge.
- Delivered by [Pull request 11](https://github.com/ivorywanglw/charity-toolkits/pull/11).
- "Licence for Publisher" is still not flagged. "Publisher" is a common word, so it counts only after "Microsoft" or "MS", or by itself.
