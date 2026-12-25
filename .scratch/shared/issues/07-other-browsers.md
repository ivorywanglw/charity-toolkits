# 07: Prove the toolkits work beyond Chrome

**What to build:** A charity worker on Safari or Firefox gets the same result as on Chrome. So far every toolkit has been tested in Chromium only.

**Blocked by:** 1-place-partnerships-funding/01, 2-evidence-impact-listening/01, 3-board-assurance-knowledge/01, 4-ops-stack-cyber/01

**Status:** resolved

- [x] Each toolkit's browser suite also runs in Firefox and WebKit on GitHub.
- [x] Where a toolkit saves, restores or downloads, that works in all three.
- [x] Printing gives the right number of sheets in Chromium and Firefox. In WebKit the button asks to print, and Toolkit 3's page has the right height.
- [x] Any difference that cannot be fixed is stated in that toolkit's README.

## Comments

- WebKit is the engine behind Safari, not Safari itself, so one check on a real Mac or iPhone is still worth making.
- Delivered in [pull request 30](https://github.com/ivorywanglw/charity-toolkits/pull/30).
- The printing criterion changed, because a test cannot get a printed page out of WebKit. Paper from a real Mac or iPhone is ticket 16.
- Toolkit 1 wiped words typed while its page was loading, in every browser. That fix is in [pull request 31](https://github.com/ivorywanglw/charity-toolkits/pull/31).
