# 09: Work on a web host without HTTPS

**What to build:** A charity that puts the site on its own web space can use it.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Over plain HTTP, a supplier and a tool can be added, a list imported and records exported. Today "Add supplier" does nothing and shows no message.
- [x] A browser test uses the built site on a host without HTTPS.

## Comments

- From the review of all four toolkits (shared/08). Browsers offer `crypto.randomUUID` only over HTTPS or on localhost. Toolkit 3 had the same fault and has a small replacement in `new-id.ts`.
- Delivered by [Pull request 24](https://github.com/ivorywanglw/charity-toolkits/pull/24).
