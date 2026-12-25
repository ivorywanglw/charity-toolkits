# Spec: Toolkit 2, Evidence, Impact & Listening

## Problem Statement

A charity with several funders reports the same work several times, each time in a different form. Staff copy numbers from a spreadsheet, regroup them and rewrite the story. In [an IVAR workshop](https://www.ivar.org.uk/blog/grant-reporting-is-broken-can-we-fix-it/), funders and charities described reporting as "Funder-led. Bureaucratic. Time-consuming. Misunderstood."

Errors creep in on the way. A total is counted twice, or one person is counted in two activities. A small number can also identify someone, even when it only appears by subtracting one report from another.

## Solution

The charity adds the totals it already keeps, as a CSV file. It picks the figures it needs, writes each answer once and reuses it for every funder that asks the same thing. Every figure leads back to its cell. The toolkit points out what could make a figure wrong, and withholds small numbers across all the reports together. A person checks each report before it can be downloaded.

Everything happens in the browser. No file leaves the charity's computer.

## User Stories

1. As a programme manager, I want to write an answer once and use it in several reports, so that I stop retyping the same work.
2. As a programme manager, I want to paste in any funder's questions, so that I am not limited to built-in forms.
3. As a programme manager, I want each answer ready to copy with a character count, so that I can fill in a funder's portal.
4. As a programme manager, I want an editable Word report as well as a PDF, so that I can add what the tool does not cover.
5. As a manager checking a report, I want to click a figure and see its cell, so that I can defend it if the funder asks.
6. As a programme manager, I want a typed number marked as having no source, so that I know what still rests on memory.
7. As a programme manager, I want a warning when a total does not match its rows, so that I fix the sheet before the funder notices.
8. As a programme manager, I want to be stopped from adding a total to the rows it covers, so that I do not double the figure.
9. As a programme manager, I want to be asked whether one person could be in two cells, so that I do not count people twice.
10. As a programme manager, I want to be told which cells could not be read, so that a total is not quietly too low.
11. As a programme manager who has corrected a file, I want to replace it and keep my figures, so that a small fix does not mean starting again.
12. As someone we support, I want small numbers withheld, so that nobody can work out who I am.
13. As someone we support, I want that to hold across all reports and the data file, so that two documents side by side do not give me away.
14. As a programme manager, I want a report I have already sent treated as published, so that a later report cannot reveal what the first one hid.
15. As a programme manager, I want lists of named people refused, so that I do not load personal data by mistake.
16. As a programme manager, I want to regroup age or ethnicity counts into a funder's own groups, so that I do not do it by hand for each form.
17. As a programme manager, I want to know when a funder's group cannot be filled from my data, so that I do not invent a split.
18. As a programme manager, I want to state what volunteer time was worth when a funder asks, with the rate and its source shown, so that the claim is honest.
19. As a chair or manager, I want a report to need my check, and a new check after any change, so that nothing goes out unread.
20. As someone on a shared computer, I want nothing left in the browser, so that the next person cannot see our data.
21. As a charity that wants to keep its figures, I want to download them in the shared format, so that another tool can use them.

## Implementation Decisions

- The page runs entirely in the browser and keeps nothing there except the look chosen in the Display menu. Work is saved to a file that the person chooses to download.
- A figure stores the cells it uses, not a copy of the number. An outside rate is the exception: it is copied in, so an old report does not change when the list does.
- Withholding is decided once for all chosen reports together, and again for the data file. Regrouped figures go through the same decision, with no other route.
- Counts of people from 1 to 4 are never shown, and a count of 0 looks the same. The minimum can be raised and cannot be lowered, even for a private report. This stays strict unless real charities show that it stops them reporting.
- Numbers of people are also rounded to the nearest 5 in everything that leaves the page, and each report says so. Withholding has to foresee what a reader compares, and rounding does not. The page shows the exact numbers to the person who has the file.
- What cannot be inferred safely, such as a total in a separate file, is asked or warned about. What remains is listed for the user.
- Yellow marks a value that came from a spreadsheet cell, and nothing else. An assumed rate must not use it.
- Only two outside lists are used: the National Living Wage by year and the Census ethnic groups. None of the nine funder forms that were read asks for local population or deprivation figures.
- Reports are built directly, and PDFs use Typst. A site generator was planned at first, but it does not suit someone opening their own file.
- No text is written by AI.

## Testing Decisions

- A good test starts from a file a charity might really have and checks what a reader of the reports could learn.
- Two seams. The first is the built page in a browser: add a file, choose figures, answer, check, download. The second is the function that takes the files, figures and chosen reports and returns what each report and the data file show. Attacks on withheld numbers run there, by trying every possibility.
- Attack tests must include readers who know things the tool does not recognise, such as a total row called "Everyone".
- Prior art: the leftover-number, withholding, spreadsheet fault and exchange tests, and the browser suite.

## Out of Scope

- Registers of participants, case notes or anything with a row for each person.
- Comparison with local statistics, social value multipliers and wellbeing benchmarks.
- Transcribing workshop audio.
- Removing names from case studies and meeting transcripts, and cleaning up contact spreadsheets. All three were in the first plan and need a different privacy design. In a small test, automatic name removal fully caught only 10 of 16 names. Each needs its own spec, starting with a conversation with the charity that raised it.

## Further Notes

This toolkit answers the hack day's Impact Report Helper challenge. It lowers the risk of identifying someone and does not remove it. That limit belongs on the page as well as here.
