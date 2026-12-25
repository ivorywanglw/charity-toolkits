# 10: Name the charity, and no person, in an export

**What to build:** A file of records says which charity it belongs to and names no person.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Without a charity name there is no export, and the page says why. Today the file belongs to "Not named". Toolkits 1, 2 and 3 all ask for the name first.
- [x] A role that looks like a titled name, an email address or a phone number is refused, as in Toolkit 3. Today "Dr Jane Smith" is accepted.
- [x] The same check warns before an export that quotes a supplier's reply holding such details.

## Comments

- From the review of all four toolkits (shared/08). Rule 5 of the exchange format says that the toolkit must check.
- Delivered by [Pull request 24](https://github.com/ivorywanglw/charity-toolkits/pull/24).
