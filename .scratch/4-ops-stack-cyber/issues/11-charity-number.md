# 11: Give the charity's number in the export

**What to build:** A charity that wants to can add its register number, so that someone holding files from several toolkits knows that they come from the same charity.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] The number is optional. Without it, the export works as before and gives no number.
- [x] A charity in England and Wales, Scotland or Northern Ireland can enter its number, and the page asks which register if the number does not say.
- [x] The file gives the number in the shared form, such as `GB-CHC-1069833`. A number that no register could hold is refused with a reason, and never reaches a file.
- [x] A backup keeps the number, and saved data and backups from before this change still open.
- [x] A supplier's promise names the charity it was made to. If the number is added, corrected or removed after a promise was exported, the next file replaces that record. No record keeps its ID with different content.

## Comments

- Split from shared/12. The coordinator chose an optional number on 25 December 2026, and the maintainer can change that.
- The shared identifiers package checks and tidies the number. Do not copy the register code in Toolkit 1, which is AGPL. The checks on GitHub should also run when that package changes, as they do for Toolkit 3.
- Delivered by [Pull request 42](https://github.com/ivorywanglw/charity-toolkits/pull/42).
