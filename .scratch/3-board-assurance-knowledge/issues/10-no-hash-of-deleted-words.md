# 10: Leave no trace of a deleted title

**What to build:** When a charity deletes or changes a document after an export, nothing left in the browser or in a saved copy lets someone work out what it said.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] After a document is deleted or changed, the export history holds no hash of its old words, even before the next export.
- [ ] Hashes that an earlier version stored, in the browser or in an old saved copy, are removed when it is opened or restored.
- [ ] An unchanged record still keeps its ID, and a changed one still replaces the old one.
- [ ] The README no longer says that a hash is kept.

## Comments

- From the review of all four toolkits (shared/08). The hash covers the title and the last review date. After a decision was deleted, trying 187,000 titles and dates took 1.7 seconds and gave back "Redundancy of the centre manager" with its date.
- Toolkit 4 had the same fault and fixed it in its ticket 04. It notes that a fact changed at the moment of the edit, and keeps no hash.
