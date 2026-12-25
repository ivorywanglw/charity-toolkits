# 04: Follow the shared rule for withdrawn records

**What to build:** When a charity removes a document, its next file says that the old record is withdrawn and repeats nothing that was deleted.

**Blocked by:** 02, shared/02

**Status:** resolved

- [x] A withdrawn record carries no words that the charity typed.
- [x] A document that returns replaces its withdrawn record.
- [x] The export page explains this in one sentence.

## Comments

- [Pull request 4](https://github.com/ivorywanglw/charity-toolkits/pull/4) sends a withdrawn record with the neutral quotation "Removed from the register". This ticket drops that quotation and leaves the evidence empty.
- Resolved in [Pull request 18](https://github.com/ivorywanglw/charity-toolkits/pull/18). The values are empty too, as the shared format asks. Tests cover the empty records, a document that returns, and the sentence on the export page.
