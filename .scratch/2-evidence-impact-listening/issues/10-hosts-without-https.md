# 10: Work on a web host without HTTPS, or say that it cannot

**What to build:** A charity that puts the page on its own web space either gets a working page or is told what is missing.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Over plain HTTP, adding a file and opening the example either work or show a message that HTTPS is needed. Today both do nothing, with no message.
- [ ] The README agrees. Today it says that any web host can serve the page.
- [ ] A browser test opens the built page on a host without HTTPS.

## Comments

- From the review of all four toolkits (shared/08). Browsers offer `crypto.randomUUID` and `crypto.subtle` only over HTTPS or on localhost. Toolkit 3 had the same fault and has a small replacement for the first. The file fingerprint needs the second.
