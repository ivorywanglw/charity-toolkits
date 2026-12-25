# 15: Save a copy of the board and shortlist before the browser deletes them

**What to build:** A fundraiser who comes back after a few weeks still has their funding board and saved workspaces. If the browser has deleted them, they restore a copy that the toolkit told them to save.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] One button saves a copy of the board, the shortlist, the project, the saved workspaces, the settings and what later exports need to replace or withdraw a record.
- [x] Restoring that copy brings all of it back. It says what it will replace before it does so.
- [x] A damaged file, or one from somewhere else, is refused and changes nothing.
- [x] Where the page says that work stays in the browser, it also says that the browser may delete it, and leads to the copy.
- [x] Nobody has to know which browser they use to understand the message.

## Comments

- Some browsers delete what a site has saved after seven days of use without a click or a key press on that site. This is in the [tracking prevention policy](https://webkit.org/tracking-prevention/) of WebKit, the engine behind Safari. Nobody has seen it happen here, and automated tests cannot show it.
- Suggested words, so that Toolkits 1, 3 and 4 say the same: "Some browsers delete saved work after about a week without a visit." Then say where to save a copy.
- The file downloaded today holds only confirmed facts, so it cannot bring the board back.
- Known limit: export facts, restore a copy from before that export, and export again under another role. Both files then hold the same record ID with a different `confirmed_by`. The page warns before a restore that later files will not follow on.
