# 07: Flag licences bought for old software

**What to build:** An entry such as "Licences for Windows 10" gets the security update warning. Today it gets none, because "for" before a product counts as a sign that the entry is something else.

**Blocked by:** 05

**Status:** ready-for-agent

- [ ] "Licences for Windows 10" is flagged. So is any entry with only licence, support or update words before "for".
- [ ] "Norton 360 for Windows 10 users" is still not flagged.

## Comments

- Found by the function reviewer at d6b9e80. It does not block, because the page says that no warning does not mean supported.
