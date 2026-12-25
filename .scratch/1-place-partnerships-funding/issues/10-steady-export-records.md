# 10: Keep saved facts the same from one file to the next

**What to build:** Someone who holds two files from the funding board can trust that a record with the same ID says the same thing in both. A programme that the charity removes leaves none of its words behind.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Exporting twice without a change gives identical records, even when a different role makes the second file. Today `confirmed_by` and the source ID change under the same record ID.
- [ ] After a programme that was exported is removed, and Undo is no longer offered, the browser keeps only the IDs that a withdrawal needs. Today its name, funder, amount and link stay for good.
- [ ] A charity number goes into the file only in the shared form. `12` and `0` give no ID, and `01069833` gives `GB-CHC-1069833`. Today they give `GB-CHC-12`, `GB-CHC-0` and `GB-CHC-01069833`.
- [ ] The button no longer says that the file is for the other toolkits, because none of them can open one yet.

## Comments

- From the review of all four toolkits (shared/08). Toolkits 3 and 4 already pass the first check.
- The shared `parseOrgId` does the third. Ticket 06 is changing it at the moment, so take its latest version.
