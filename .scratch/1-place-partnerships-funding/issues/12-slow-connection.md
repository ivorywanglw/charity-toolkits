# 12: Keep what someone enters while the page is still loading

**What to build:** On a slow connection, nothing that someone types, chooses or ticks disappears when the scripts arrive.

**Blocked by:** None

**Status:** resolved

- [x] The search, the project form and the map's choices accept nothing until the page can keep it. Before, they took it and then lost it.
- [x] A page that takes more than a second to be ready says so. If its scripts never arrive, it offers to load again, and it says when JavaScript is off.
- [x] A browser test holds the scripts back and covers all three. Two more cover scripts that never arrive and JavaScript that is off.

## Comments

- Found while testing the toolkits in other browsers (shared/07). Toolkit 3 has the same rule and test.
