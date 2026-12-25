# 14: Read a charity number the same way everywhere

**What to build:** Someone who types their charity's number gets the same answer in Toolkits 2, 3 and 4. A company number, or a number from another register, is never turned into a different charity's number.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Toolkits 3 and 4 read a typed number through one function in the shared identifiers package, and it is ready for Toolkit 2.
- [x] With England and Wales chosen, a typed number that starts with 0 is refused as a likely company number. Today Toolkit 3 reads `01234567` as charity 1234567.
- [x] Toolkit 3 refuses `SC212345` and says that it covers only England and Wales. Today it drops the letters and reads the number as charity 212345.
- [x] Data files are still tidied as before, so `GB-CHC-01069833` in a grant file gives `GB-CHC-1069833`.
- [x] Every number that Toolkit 4 accepts or refuses in its tests still gets the same answer.

## Comments

- Raised by the Toolkit 4 builder and its code quality reviewer. Start from Toolkit 4's version, which already asks for the register and refuses the leading zero.
- The difference is on purpose: a zero in a data file is usually padding, and a zero that a person types usually means a company number.
- Toolkit 1 also drops the zeros, but it shows the charity it found, so the person can see a wrong match. It may use the function, and does not have to.
- Delivered by [Pull request 44](https://github.com/ivorywanglw/charity-toolkits/pull/44).
