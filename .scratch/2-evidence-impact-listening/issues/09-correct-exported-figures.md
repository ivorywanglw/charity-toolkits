# 09: Say in the data file which figures changed

**What to build:** A charity corrects a figure and downloads the data file again. Whoever holds the earlier file can see which record replaces which, and which no longer holds.

**Blocked by:** 03

**Status:** claimed

- [ ] An unchanged figure keeps its record ID. Today every download gives every record a new ID and replaces nothing.
- [ ] A changed figure names the record it replaces. Today a reader of two files sees 41 and 42 people, both confirmed.
- [ ] A figure that is taken out, or is now withheld, is marked as withdrawn with no value and no evidence.
- [ ] A figure that was taken out and one that is now withheld look the same in the file. Otherwise the withdrawal tells a reader that the number became small.
- [ ] The page tells the person to save their work after a data file, because the next file cannot replace records without it.
- [ ] The IDs are kept in the saved work file and hold no withheld number, nor a hash of one.
- [ ] The attack tests also read the data files one after another.
- [ ] A percentage is a number, as it is when it comes from a cell. Today it is the text "48%".
- [ ] A role such as "Dr Jane Smith" is refused, as in Toolkit 3.

## Comments

- From the review of all four toolkits (shared/08). Rule 4 of the exchange format asks for this, and Toolkits 1, 3 and 4 do it.
- Tickets 04 ([pull request 20](https://github.com/ivorywanglw/charity-toolkits/pull/20)) and 05 change the same code. Whichever merges second must cover the regrouped figures and the volunteer value.
- Held by the Toolkit 2 data thread.
