# 18: Keep a very long word inside the screen

**What to build:** A long title or web address without spaces wraps on a phone, and the page does not scroll sideways.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] In the shared style, a 90-letter word in a notice, a card and a table cell fits a screen 375 pixels wide.
- [x] Ordinary words in tables and buttons do not break in the middle.
- [x] The browser tests of all four toolkits pass with the change, including the printed pages.

## Comments

- Seen by the Toolkit 3 builder in the note after a restore. The shared style uses `overflow-wrap: break-word`, which does not let a flex or grid item shrink below its longest word. In a small test page, `anywhere` brought the width from 752 to 375 pixels. It also lets table columns shrink, so the second criterion needs a look.
- Held by the shared design thread.
- `anywhere` on every element split ordinary words, such as “Riverside” in a sheet. Table cells therefore use it only on a phone, and tags and the sheets in Toolkit 2 never do. Of 48 screens in Toolkits 3 and 4 filled with long words, 15 scrolled sideways before and none do now.
- Delivered by [Pull request 53](https://github.com/ivorywanglw/charity-toolkits/pull/53).
- In Toolkit 1, the status now goes under the title of a programme on a narrow screen. Beside it, the title had about 90 pixels, so a word such as "Refurbishment" would break. [Pull request 54](https://github.com/ivorywanglw/charity-toolkits/pull/54).
