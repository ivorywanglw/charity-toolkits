# 17: Never put another charity's number in the export

**What to build:** Someone who types their charity's number in Settings gets the same number in the board's file as in the other toolkits' files, or is told what is wrong with it.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] A number that starts with 0, such as `01234567`, puts no number in the file, because it is probably a company number. Today it gives `GB-CHC-1234567`, which would be a different charity.
- [x] `1 069 833` and `SC 038144` give `GB-CHC-1069833` and `GB-SC-SC038144`, and `219432-49` gives `GB-CHC-219432-49`. Today none of them puts a number in the file.
- [x] Settings says so when the number cannot be right. Today it says nothing, and the file has no number.
- [x] The search still finds every charity that it finds today.

## Comments

- Found by comparing the files of all four toolkits for shared/12. Toolkits 2, 3 and 4 agree on every number tried.
- shared/14 left Toolkit 1 out because the search shows the charity it found. The export takes the number from Settings, where nobody sees a match. The shared `readCharityNumber` gives the answers above.
- [Pull request 61](https://github.com/ivorywanglw/charity-toolkits/pull/61).
