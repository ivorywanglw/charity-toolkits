# Triage labels

A ticket's `Status` line holds exactly one of these.

| Status | Meaning |
| --- | --- |
| `needs-triage` | The maintainer has not judged it yet |
| `needs-info` | Waiting for an answer or a decision |
| `ready-for-agent` | Fully specified, so an agent can take it once its blockers are resolved |
| `ready-for-human` | Needs a person, such as a trial with a charity |
| `claimed` | Someone is working on it, or its pull request is open |
| `resolved` | Merged into `main`, or done |
| `wontfix` | Decided against. The reason is under Comments |

The first four and `wontfix` are the default triage roles. `claimed` and `resolved` stand in for an assignee and a closed issue, which files do not have.
