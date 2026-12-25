# 04: Say in the export when a fact no longer holds

**What to build:** After a charity clears or deletes a fact, its next file marks the old record as withdrawn and repeats nothing that was deleted. Today the record is simply missing, so a reader may think that it still holds.

**Blocked by:** 01, shared/02

**Status:** resolved

- [x] A cleared or deleted fact produces a withdrawn record with no typed words.
- [x] A fact that returns replaces the withdrawn record.
- [x] Nothing saved lets someone work out a value that was cleared or changed, even before the next export.
- [x] The note about this limit is gone from the README and the export page.

## Comments

- Delivered by [Pull request 17](https://github.com/ivorywanglw/charity-toolkits/pull/17), in the format that [Pull request 7](https://github.com/ivorywanglw/charity-toolkits/pull/7) allows. Both reviewers approved it.
- The function reviewer recovered a cleared cost from its saved hash at 326487e, so the export history no longer keeps hashes.
