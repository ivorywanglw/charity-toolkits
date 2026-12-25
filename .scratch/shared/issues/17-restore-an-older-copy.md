# 17: Restore an older copy without repeating replaced records

**What to build:** Someone who restores a copy saved before their last export gets a next file that follows on from that export. A reader who holds both files does not meet a record that was already replaced or withdrawn.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] In Toolkits 3 and 4: export, save a copy, change a record, export again, restore the copy and export a third time. The third file replaces the record in the second, not the one in the first.
- [x] A record that was withdrawn before the restore comes back under a new ID.
- [x] A copy restored in another browser, which has no history of its own, works as it does today.
- [x] Neither the browser nor a copy keeps words that were deleted, nor a hash of them.
- [x] The README of Toolkit 3 says to delete words in the toolkit and save a new copy, and not to edit a saved copy by hand.

## Comments

- Raised by the Toolkit 3 builder. Read from the code of Toolkits 3 and 4, where restoring replaces the export history as well. Nobody has reproduced it, so start with a failing test.
- Toolkit 1 is gaining saved copies in [pull request 46](https://github.com/ivorywanglw/charity-toolkits/pull/46). Check it too.
- Toolkit 2 keeps its work only in a file, so it cannot know about a newer one. It is not part of this ticket.
- Not urgent: nothing reads the files yet. Do it before anything does.
- Resolved for Toolkits 3 and 4 in [Pull request 51](https://github.com/ivorywanglw/charity-toolkits/pull/51). The fault was real in both.
- Toolkit 1 had the fault too, shown by failing tests, and is fixed in `src/lib/funding/board-restore.ts`. Each answer now remembers when a file last carried it. If this browser saved a file later than the copy did, the copy's words come back under IDs that follow on from that file, unless the copy holds another charity's work. A file that Toolkit 1 saved before this fix has no such time, so the rule starts with the next file. Known limit: with no charity number, a name that changed and two later files, no record is in common any more, so Toolkit 1 takes the copy for another charity's work. [Pull request 52](https://github.com/ivorywanglw/charity-toolkits/pull/52).
