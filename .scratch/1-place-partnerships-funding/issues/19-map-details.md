# 19: Make the map and the network drawing match their keys and fit a phone

**What to build:** Someone who compares an area with the key sees the same colour in both, and someone on a phone can read who is linked to whom.

**Blocked by:** None, can start immediately

**Status:** resolved

- [x] In light, an area on the map has the colour that the key shows for it. Today the shading is 74% opaque, so the darkest areas look closer to the second-darkest colour of the key.
- [x] On a phone, the names in the network drawing can be read, or the table that lists the same links opens first. Today the names are about 5 pixels high.
- [x] The pop-up of a mark near the top of the map opens in front of the key, or away from it. Today the key covers part of it.
- [x] The names of streets and places on the background map can still be read where that is possible today.

## Comments

- Both reviewers looked at the maps for [pull request 68](https://github.com/ivorywanglw/charity-toolkits/pull/68). These faults were there before it.
- [Pull request 70](https://github.com/ivorywanglw/charity-toolkits/pull/70). In light, a name on the darkest shade is harder to read than before, because the shade is now as dark as its key says.
