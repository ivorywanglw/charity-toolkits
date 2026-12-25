# 18: Search with every number that Settings accepts

**What to build:** Someone whose charity number works in Settings can search with it too, because Settings fills in the search with the number as they typed it.

**Blocked by:** 17

**Status:** resolved

- [x] The search reads `1,069,833`, `SC-038144` and `219432–49` with a long dash. Today it says that they are not charity numbers in any part of the UK.
- [x] Every number that the search reads today still finds the same charity.
- [x] The message in Settings makes sense after each reason, including the one for a company number.
- [x] A test covers restoring a copy when a number in Settings cannot be read.

## Comments

- Both reviewers of [pull request 61](https://github.com/ivorywanglw/charity-toolkits/pull/61) found that Settings and the search disagree.
- [Pull request 63](https://github.com/ivorywanglw/charity-toolkits/pull/63).
