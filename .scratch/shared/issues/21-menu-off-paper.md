# 21: Keep the Display menu off paper

**What to build:** A printed page never shows the Display menu, whatever the toolkit's header does.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] The shared style hides the menu in print, so a toolkit needs no class for it.
- [x] A browser test in Toolkit 2, whose header does print, shows that the menu is gone.

## Comments

- Seen by the Toolkit 1 builder in ticket 20. Toolkits 3 and 4 print no header, and Toolkit 1 hides the menu itself. Toolkit 2 printed it.
- Held by the shared design thread.
- Delivered by [Pull request 69](https://github.com/ivorywanglw/charity-toolkits/pull/69).
