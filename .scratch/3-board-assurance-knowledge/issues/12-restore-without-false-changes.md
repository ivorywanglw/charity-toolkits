# 12: Restore a copy without marking everything as changed

**What to build:** Someone who restores a copy they have just saved gets the same records in the next file, because nothing has changed.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Load the example, export, save a copy and restore it without a reload: the next file replaces no record. Today it replaces all 17.
- [ ] The same holds for a charity's own entries, typed or imported.
- [ ] A record that did change between the copy and the restore is still replaced, and a removed one is still withdrawn.

## Comments

- Found by the function reviewer of [pull request 44](https://github.com/ivorywanglw/charity-toolkits/pull/44), who says that the version before it does the same. After a reload no record is replaced, so what is held in memory probably differs from what is saved.
- No data is lost. A reader of two files sees changes that did not happen.
