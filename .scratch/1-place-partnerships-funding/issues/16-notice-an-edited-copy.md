# 16: Notice a saved copy that was edited by hand

**What to build:** Someone who edits a saved copy in a text editor and restores it gets a next file that replaces the old records. Today the new words go out under the old ID, so one ID says two things.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Export, save a copy, change a quotation in the file, restore it and export again. The answer has a new ID, names the record it replaces, and names the role that saves this file. This holds in the same browser and in another one.
- [x] A changed programme name or web address gets a new source ID too.
- [x] Before the restore, the page says that the file was changed.
- [x] A copy that nobody edited restores as it does today, and so does one whose spacing changed.
- [x] Copies saved before this change still open.

## Comments

- Toolkit 4's builder found the same fault there (shared/19) and suspected it here. The Toolkit 1 builder has it.
- [Pull request 56](https://github.com/ivorywanglw/charity-toolkits/pull/56).
- The answers keep the date in the file. The toolkit cannot tell which words were edited, and a new date would claim a check that nobody made.
