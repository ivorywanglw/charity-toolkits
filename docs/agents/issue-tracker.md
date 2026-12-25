# Issue tracker: local Markdown

Specs and tickets live in this repository, under `.scratch/`. GitHub Issues are not used. The layout and templates come from the `to-spec` and `to-tickets` skills in [mattpocock/skills](https://github.com/mattpocock/skills).

## Layout

| What | Where |
| --- | --- |
| Spec for a toolkit | `.scratch/<toolkit folder name>/spec.md` |
| Its tickets | `.scratch/<toolkit folder name>/issues/<NN>-<slug>.md`, one ticket in each file, numbered from `01` |
| Shared packages and work across toolkits | `.scratch/shared/` |

`node scripts/tickets.mjs` lists every ticket and what can start now. It fails if a ticket has a wrong status, a missing blocker or a circular one, and CI runs it.

## A ticket

```markdown
# 04: Say what now works, from the user's side

**What to build:** the behaviour, end to end. No file paths, because they go out of date.

**Blocked by:** 01, shared/01

**Status:** ready-for-agent

- [ ] Something a person or a test can check

## Comments

Pull requests, decisions and review findings, newest last.
```

Write `None (can start immediately)` when nothing blocks a ticket. Name a ticket in another folder as `<folder>/<NN>`. Statuses are in [triage-labels.md](triage-labels.md).

## Working on a ticket

1. Pick one from "Can start now". Read it and its spec.
2. On your branch, set the status to `claimed` before any other work, and say under Comments who has it. Push the branch, so that others can see the claim.
3. Build it. If the work turns out differently, change the ticket in the same branch.
4. Tick a criterion only when a test or a reviewer has shown that it holds.
5. In the pull request that finishes the ticket, set the status to `resolved` and link the pull request under Comments. The ticket then changes on `main` together with the code.

A review finding that blocks a merge is a criterion on the ticket being delivered. One that can wait becomes a ticket of its own, or joins one that already covers it.

If a ticket and its spec disagree, stop and settle the spec first.

## When a skill says

- **"Publish to the issue tracker"**: create the file in the layout above.
- **"Fetch the relevant ticket"**: read the file. `2/04` means ticket 04 of Toolkit 2.
- **"Apply a triage label"**: set the ticket's `Status`.

## Pull requests as a triage surface

**PRs as a request surface: no.**
