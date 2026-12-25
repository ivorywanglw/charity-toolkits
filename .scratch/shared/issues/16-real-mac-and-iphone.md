# 16: Try each toolkit on a Mac and an iPhone

**What to build:** Someone with a Mac and an iPhone uses all four toolkits in Safari itself. The automated tests use WebKit, the engine behind it, and cannot show the print dialog, the file picker or where a download goes.

**Blocked by:** 07

**Status:** ready-for-human

- [ ] Toolkit 3's induction page prints on one side of A4 from Safari, and Toolkit 4's trustee summary prints without its controls.
- [ ] Each download opens on the device, and saved work and backups can be opened again from it.
- [ ] What is different from the other browsers is in that toolkit's README, or has a ticket.

## Comments

- Safari before 18.2 ignores a page's own print margins, so note the version.
