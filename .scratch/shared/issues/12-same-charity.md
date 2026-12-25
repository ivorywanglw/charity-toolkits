# 12: Let a reader tell that two files come from the same charity

**What to build:** A charity can give its register number in every toolkit, so that a reader can join its files without relying on its name.

**Blocked by:** 2-evidence-impact-listening/12, 4-ops-stack-cyber/11, 14, 1-place-partnerships-funding/17

**Status:** resolved

- [x] Toolkits 2 and 4 offer an optional charity number, checked by the shared identifiers package.
- [x] A charity in England or Wales has the same ID in the files of all four toolkits. One in Scotland or Northern Ireland has the same ID in Toolkits 1, 2 and 4, because Toolkit 3 does not cover them.

## Comments

- From the review of all four toolkits (shared/08). Toolkits 1 and 3 export a number. Toolkits 2 and 4 always leave it empty, and the identifiers package says that a shared name is only a candidate.
- It matters once something reads the files. Nothing does yet, so the maintainer decides when.
- The coordinator chose an optional number on 25 December 2026, and the maintainer can change that. The work is in 2-evidence-impact-listening/12 and 4-ops-stack-cyber/11. The review thread compares the files here once both are done.
- Compared on 25 December 2026 at ab666e5, by typing 27 numbers into the export of each toolkit. Toolkits 2 and 4 agree on all of them, and so does Toolkit 3 for England and Wales. Toolkit 1 differs on five, so this ticket waits for 1-place-partnerships-funding/17.
- Compared again at 7ea5081, with 30 numbers. All four toolkits agree for England and Wales, and Toolkits 1, 2 and 4 agree for Scotland and Northern Ireland. One limit stays: Toolkit 3 does not ask for a register, so it reads a Scottish number typed without its SC as one from England and Wales.
