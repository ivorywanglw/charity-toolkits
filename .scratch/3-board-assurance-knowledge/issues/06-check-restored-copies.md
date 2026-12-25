# 06: Check a restored copy as strictly as the forms

**What to build:** Personal details and impossible dates cannot come in through a restored copy.

**Blocked by:** 02, 03

**Status:** resolved

- [x] An email address or a phone number in a restored copy is refused or flagged, as in the forms.
- [x] A review date in the future is left blank, with a note, as in an import.

## Comments

- What is left of findings 6 and 7 of the code quality review. The false alarms and the check of a damaged export log are in [Pull request 4](https://github.com/ivorywanglw/charity-toolkits/pull/4).
- Built in [Pull request 14](https://github.com/ivorywanglw/charity-toolkits/pull/14). Text that the forms would refuse is left blank, and a title is flagged. Imports use the same code.
