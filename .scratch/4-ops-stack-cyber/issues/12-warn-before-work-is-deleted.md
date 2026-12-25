# 12: Say that the browser may delete saved work

**What to build:** An office manager who waits weeks for a supplier's reply knows, before they leave, that they need a backup.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Where the page says that what you type stays in the browser, it also says that the browser may delete it, and leads to the backup.
- [x] Someone who adds a supplier sees this without opening another page.
- [x] Nobody has to know which browser they use to understand the message.

## Comments

- Some browsers delete what a site has saved after seven days of use without a click or a key press on that site. This is in the [tracking prevention policy](https://webkit.org/tracking-prevention/) of WebKit, the engine behind Safari. Nobody has seen it happen here, and automated tests cannot show it.
- Suggested words, so that Toolkits 1, 3 and 4 say the same: "Some browsers delete saved work after about a week without a visit." Then say where to save a copy.
- Delivered by [Pull request 42](https://github.com/ivorywanglw/charity-toolkits/pull/42).
