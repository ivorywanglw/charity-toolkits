# 04: Say in the export when a fact no longer holds

**What to build:** After a charity clears or deletes a fact, its next file marks the old record as withdrawn and repeats nothing that was deleted. Today the record is simply missing, so a reader may think that it still holds.

**Blocked by:** 01, shared/02

**Status:** ready-for-agent

- [ ] A cleared or deleted fact produces a withdrawn record with no typed words.
- [ ] A fact that returns replaces the withdrawn record.
- [ ] The note about this limit is gone from the README and the export page.

## Comments

- The Toolkit 4 builder will take this once shared/02 is on `main`.
