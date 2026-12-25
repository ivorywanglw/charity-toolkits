# 11: Say that the browser may delete saved work

**What to build:** A board that opens the toolkit a few times a year knows, before it leaves, that it needs to save a copy.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Where the page says that entries stay in the browser, it also says that the browser may delete them, and leads to "Save a copy".
- [x] Someone who adds a review date sees this without opening another page.
- [x] Nobody has to know which browser they use to understand the message.

## Comments

- Some browsers delete what a site has saved after seven days of use without a click or a key press on that site. This is in the [tracking prevention policy](https://webkit.org/tracking-prevention/) of WebKit, the engine behind Safari. Nobody has seen it happen here, and automated tests cannot show it.
- Suggested words, so that Toolkits 1, 3 and 4 say the same: "Some browsers delete saved work after about a week without a visit." Then say where to save a copy.
- Resolved in [Pull request 41](https://github.com/ivorywanglw/charity-toolkits/pull/41). An empty list also tells people that the browser may have deleted their old one, and leads to "Restore a copy".
