# 09: Say in the data file which figures changed

**What to build:** A charity corrects a figure and downloads the data file again. Whoever holds the earlier file can see which record replaces which, and which no longer holds.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] An unchanged figure keeps its record ID. Today every download gives every record a new ID and replaces nothing.
- [ ] A changed figure names the record it replaces. Today a reader of two files sees 41 and 42 people, both confirmed.
- [ ] A figure that is taken out, or is now withheld, is marked as withdrawn with no value and no evidence.
- [ ] The IDs are kept in the saved work file and hold no withheld number, nor a hash of one.
- [ ] The attack tests also read the data files one after another.
- [ ] A percentage is a number, as it is when it comes from a cell. Today it is the text "48%".
- [ ] A role such as "Dr Jane Smith" is refused, as in Toolkit 3.

## Comments

- From the review of all four toolkits (shared/08). Rule 4 of the exchange format asks for this, and Toolkits 1, 3 and 4 do it.
