# 12: Give the charity's number in the data file

**What to build:** A charity that wants to can add its register number, so that someone holding files from several toolkits knows that they come from the same charity.

**Blocked by:** 11, shared/14

**Status:** resolved

- [x] The number is optional. Without it, every download works as before and the file gives no number.
- [x] A charity in England and Wales, Scotland or Northern Ireland can enter its number, and the page asks which register if the number does not say.
- [x] The file gives the number in the shared form, such as `GB-CHC-1069833`. A number that no register could hold is refused with a reason, and never reaches a file.
- [x] The saved work keeps the number, and work saved before this change still opens.
- [x] Adding or correcting the number replaces no figure's record, because no figure has changed.

## Comments

- Split from shared/12. The coordinator chose an optional number on 25 December 2026, and the maintainer can change that.
- It waits for 11, because protecting small groups comes first.
- The shared identifiers package checks and tidies the number. Do not copy the register code in Toolkit 1, which is AGPL.
- shared/14 puts the function that reads a typed number into the identifiers package, so this ticket only uses it.
- In [Pull request 58](https://github.com/ivorywanglw/charity-toolkits/pull/58).
