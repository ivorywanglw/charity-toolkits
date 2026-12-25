# 13: Check a suspicious message on a slow connection

**What to build:** On a slow connection, nobody presses an answer in the message check and sees nothing happen.

**Blocked by:** None

**Status:** claimed

- [ ] The answers can't be pressed until the page can act on them. Today an early press does nothing, and nothing says so.
- [ ] A page that takes more than a second or two to be ready says so, and says to load it again if that does not change. The advice for someone who has already clicked or paid can be read from the start.
- [ ] A browser test holds the scripts back and then answers the first question.

## Comments

- Found while testing the toolkits in other browsers (shared/07). Toolkits 1 and 3 have the same rule and test.
