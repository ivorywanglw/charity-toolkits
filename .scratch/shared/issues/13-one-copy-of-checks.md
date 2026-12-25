# 13: Keep one copy of the personal details check and the id maker

**What to build:** Every toolkit gives the same answer when someone types a name, an email address or a phone number where only a role belongs. A fix made for one reaches the others. The same goes for making record ids on a web host without HTTPS.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Toolkits 3 and 4 take both functions from one shared package, and their own copies are gone.
- [x] "Dr Jane Smith", an email address and a phone number are caught in both. "MS Teams" and "DR Plan" are not.
- [x] Everything that Toolkit 3 accepted or refused in its tests before still gets the same answer, or the pull request says why it changed.
- [x] A change to the package runs the checks of every toolkit that uses it.
- [x] The package holds no code from Toolkit 1.

## Comments

- Held by the Toolkit 4 builder. Suggested by the code quality reviewer of Toolkit 4. Start from Toolkit 4's version of the check. The id functions are identical today.
- Use the existing identifiers package if they fit there, and a new one only if they do not.
- Toolkit 2 needs the id function for its ticket 10 and the role check for its ticket 09. Neither waits for this ticket. If they merge first, move Toolkit 2 over here as well. Its check on spreadsheets does a different job and stays where it is.
- Delivered by [Pull request 32](https://github.com/ivorywanglw/charity-toolkits/pull/32).
