# 08: Review the whole repository once all four are in

**What to build:** One reviewer reads the four toolkits together and finds what a review of one cannot: the same fault in several places, shared code that has drifted, and rules that contradict each other.

**Blocked by:** 1-place-partnerships-funding/01, 1-place-partnerships-funding/02, 1-place-partnerships-funding/03, 2-evidence-impact-listening/01, 2-evidence-impact-listening/02, 3-board-assurance-knowledge/01, 3-board-assurance-knowledge/02, 4-ops-stack-cyber/01, 2-evidence-impact-listening/09

**Status:** resolved

- [x] Exports from Toolkits 2, 3 and 4 follow the same rules for confirming, replacing and withdrawing a record.
- [x] No AGPL code has been copied out of Toolkit 1.
- [x] Every finding is fixed, or has a ticket.

## Comments

- Held by the review thread. Reviewed on 25 December 2026 at 56ed0d6, from a fresh clone. Every check in every toolkit passes.
- The first criterion holds for Toolkits 3 and 4. Toolkit 2 never replaces or withdraws a record, so this ticket now waits for 2-evidence-impact-listening/09 and a recheck.
- No code was found copied out of Toolkit 1. The longest shared passages are button styles, which went from `packages/toolkit-style` into Toolkit 1, and a few lines of common date and setup code.
- Findings: 1-place-partnerships-funding/10 and 11, 2-evidence-impact-listening/09 and 10, 3-board-assurance-knowledge/10, 4-ops-stack-cyber/09 and 10, and 12 here. Gaps in the root README and in two toolkits' READMEs are fixed in the same pull request.
- Rechecked on 25 December 2026 at bb8f41f, after 2-evidence-impact-listening/09. Toolkit 2 now repeats, replaces and withdraws records as Toolkits 3 and 4 do. A figure that was taken out and one that became too small to show give the same kind of withdrawn record.
- Toolkit 1 passes the same check at 0d4ec69. One difference is left, and the format allows it: its withdrawn records still give a role and a date, and those of the other three do not.
- Still open from this review: 1-place-partnerships-funding/11 (formatting) and 12 here (a register number for the charity).
