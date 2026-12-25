# 05: Recognise old software under more names

**What to build:** The list flags unsupported software however people write it, and does not flag something else by mistake.

**Blocked by:** 02

**Status:** resolved

- [x] "Server 2012" is flagged without the word "Windows".
- [x] "Norton 360 for Windows 10 users", "Windows Pro, 10 licences", "Affinity Publisher" and "WPS Office 2019" are not reported as a product or version that they are not.
- [x] Google Drive and OneDrive do not count as email.
- [x] Two tools with names in another alphabet are not reported as the same tool.
- [x] A make, a room or a machine name before the product, as in "Dell Windows 10", does not hide the warning.

## Comments

- Delivered by [Pull request 1](https://github.com/ivorywanglw/charity-toolkits/pull/1). The points come from the function review and from points 6, 8 and 9 of the code quality recheck.
