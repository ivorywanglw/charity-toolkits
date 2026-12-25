# 12: Keep what someone enters while the page is still loading

**What to build:** On a slow connection, nothing that someone types, chooses or ticks disappears when the scripts arrive.

**Blocked by:** None

**Status:** resolved

- [x] The search, the project form and the map's choices accept nothing until the page can keep it. Before, they took it and then lost it.
- [x] A page that takes more than a second to be ready says so.
- [x] A browser test holds the scripts back and covers all three.

## Comments

- Found while testing the toolkits in other browsers (shared/07). Toolkit 3 has the same rule and test.
