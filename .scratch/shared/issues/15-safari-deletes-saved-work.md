# 15: Keep saved work safe in Safari

**What to build:** A charity worker on a Mac or iPhone finds their work again, or knows beforehand that they need a copy. Safari deletes everything that a site has saved in it after seven days of using Safari without a click or a key press on that site. Toolkits 1, 3 and 4 save work only in the browser, and a board may open Toolkit 3 a few times a year.

**Blocked by:** 1-place-partnerships-funding/15, 3-board-assurance-knowledge/11, 4-ops-stack-cyber/12

**Status:** resolved

- [x] Toolkits 1, 3 and 4 say this on screen where they say that work stays in the browser, and point to the copy to save.
- [x] Toolkit 1 can save a copy of the board and saved workspaces, and restore it.
- [x] Nobody has to know which browser they use to understand the message.

## Comments

- Found while testing for shared/07. Each README says it, but the people who use the toolkits do not read those. The rule is in WebKit's [tracking prevention policy](https://webkit.org/tracking-prevention/). Automated WebKit cannot show it, so nobody has seen it happen here.
- Only days on which Safari is used count. A web app added to the home screen keeps its own count, and WebKit does [not expect it to lose data](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/), so that may be part of the answer.
- Toolkit 2 keeps nothing in the browser, so it is not affected.
- The work is in those three tickets, one for each toolkit, and the thread that builds the toolkit has it. This one closes when they are done.
- All three tickets are merged, and Toolkits 1, 3 and 4 use the same sentence. The review thread closed this one.
