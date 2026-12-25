# 02: Let a file say a fact is withdrawn without repeating deleted words

**What to build:** When a charity deletes a fact and exports again, the new file can mark the old record as withdrawn. It does not need to quote what was deleted. Today the format demands a quote on every record, so a toolkit must either keep the deleted words or stay silent.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] A withdrawn record with an empty value and empty evidence passes the schema.
- [x] A proposed or confirmed record with empty evidence still fails.
- [x] The example includes a withdrawn record, and the README states the rule: never quote words that a person deleted.
- [x] Every toolkit that already exports still passes its own export tests.

## Comments

- Raised by the reviewers of Toolkits 3 and 4.
- Held by the Toolkit 1 builder, in [Pull request 7](https://github.com/ivorywanglw/charity-toolkits/pull/7).
- Toolkits adopt it in 3-board-assurance-knowledge/04 and 4-ops-stack-cyber/04.
- A withdrawn statement may also leave its value empty, because a value can repeat what was deleted. The export tests of Toolkits 2, 3 and 4 passed against the new schema on 25 December 2026.
