# 02: Keep our documents reviewed and spread the work

**What to build:** A secretary keeps one list of documents with owners by role and review dates, imports it from a spreadsheet, spreads reviews over the year and adds them to a calendar.

**Blocked by:** None (can start immediately)

**Status:** claimed

- [ ] An imported review date in the future is left blank, with a note.
- [ ] An older review cannot replace a newer one.
- [ ] Loading the example charity asks before it replaces anything, on every page.
- [ ] Removing a document removes its words from the browser, from saved copies and from later exports.
- [ ] "Delete everything" is available whenever anything is stored, and leaves nothing behind.
- [ ] A second review does not change the date of the first. A finished commitment is not withdrawn when its document is removed, and later files carry only its completion. Withdrawals can be exported after the last document goes.
- [ ] "Trustees who miss three meetings are removed." is accepted, and a pair of dates is not read as a phone number.
- [ ] An unchanged confirmed record stays confirmed when no role is given.
- [ ] Two independent reviewers, one for how it works and one for code quality, confirm that their blocking findings are fixed.

## Comments

- In [Pull request 4](https://github.com/ivorywanglw/charity-toolkits/pull/4). The last six points come from the code quality review of 8f2847a.
