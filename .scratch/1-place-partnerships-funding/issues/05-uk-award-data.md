# 05: Cover the whole UK with checked award data

**What to build:** A charity anywhere in the UK sees which funders have supported similar charities, how often, how much and how recently. Today the data covers London only, and every programme check has expired.

**Blocked by:** 01

**Status:** resolved

- [x] Award history covers all 12 UK regions and Scottish and Northern Irish charities.
- [x] Awards published twice are counted once.
- [x] Charity numbers with an obvious typing slip still count, and the correction is recorded.
- [x] Reviewed programmes carry a quotation, a source and the date read, and include funders that are closed or take no applications.
- [x] The first quotation shows beside the date it was read.
- [x] A request far from what the funder usually gives prompts a question, and never rules a programme out.
- [x] A past funder that has left the register, is insolvent or takes no unsolicited requests is marked.
- [x] One set of award links remains. The London-only set is removed.
- [x] No individual recipient appears.
- [x] A note beside the data gives each source, its licence, its date and its gaps, and says why others were left out.

## Comments

- Held by the Toolkit 1 data thread. The cleaning is finished: 1.4 million awards read and 65 programmes, of which 18 were refreshed and 44 are new. Only the hand-over to the app waits for 01, because pull request 7 changes the page that reads the award links.
- Stories 3 and 8 of the spec were added to this ticket, because the data that they need is built here.
- A recount of 400 random charities from the raw files agreed on 902 of 909 charity and funder pairs. The other 7 were spellings of an identifier that the build understands and the recount did not. An earlier recount found 1,256 recent awards lost to mistyped charity numbers, mostly in Northern Ireland and Scotland. They now count.
- Every quotation was on the funder's live page on 25 December for 62 of the 65 programmes. Arts Council England, the Co-op and the Bernard Sunley Foundation turn away automatic readers, so a person should open those.
- Delivered in [pull request 15](https://github.com/ivorywanglw/charity-toolkits/pull/15).
