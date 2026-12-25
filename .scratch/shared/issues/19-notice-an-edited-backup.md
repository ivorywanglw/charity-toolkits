# 19: Notice a backup that was edited by hand

**What to build:** Someone who edits a backup of the IT check-up in a text editor and restores it gets a next file that replaces the old records. Today the new figure goes out under the old ID, still marked as confirmed, so one ID says two things.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] In Toolkit 4: export, download a backup, change a cost in the file, restore it and export again. The cost has a new ID, names the record it replaces and is not marked as confirmed. This holds in the same browser and in another one.
- [x] A backup that nobody edited restores as it does today, and so does one whose spacing changed.
- [x] Toolkits 3 and 4 use one copy of the check. Toolkit 3 still accepts the copies it saved before.
- [x] The README of Toolkit 4 says to delete words in the toolkit and download a new backup, and not to edit a backup by hand.

## Comments

- Seen by the Toolkit 3 builder while working on ticket 17, and reproduced in Toolkit 4. Toolkit 3 had the same fault and notices an edit by a checksum, since [pull request 49](https://github.com/ivorywanglw/charity-toolkits/pull/49).
- The checksum shows an accident. It does not stop someone who wants to deceive.
- Resolved in [pull request 55](https://github.com/ivorywanglw/charity-toolkits/pull/55).
