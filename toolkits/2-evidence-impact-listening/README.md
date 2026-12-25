# Toolkit 2: Evidence, Impact & Listening

> **A person has to read each report before it is sent.** This page hides and rounds small numbers of people. That lowers the risk of identifying someone and does not remove it. [Small numbers](#small-numbers) lists the cases we know of in which a reader can still work out a small group. No charity has tried the page with its own data yet.

A web page that turns the totals a charity already keeps into reports for several funders. Write an answer once, use it in every report that asks the same thing, and trace every figure back to the spreadsheet cell it came from.

This is the first version. It covers reports only. Case-study anonymising, meeting transcripts and spreadsheet clean-up are planned and not built.

## What it does

1. **Add your data.** Reads CSV files of totals. It turns away files that seem to hold personal details or a row for each person. It points out what could put a wrong figure in a report, such as a total that does not add up, a missing month, or people counted twice. When a file is corrected, replace it and the figures move to the same row and column names.
2. **Choose figures.** Pick cells for a total, a breakdown, a percentage or a difference. Each figure keeps its link to the file and the exact cells. For ages and ethnicity, paste the groups a funder asks for and the page fills them by adding whole rows. It never splits a row. A group it cannot fill is shown as not available, with the reason, and people who fit in none of the groups are shown in a row of their own. If a funder asks what volunteers' time was worth, the page multiplies the hours by the funder's own rate, or by the National Living Wage for the year they were given in. The report calls this an estimate and says which rate it used.
3. **Write answers.** Three report outlines are included, and you can paste in the questions from any other form. Questions on the same topic share one answer.
4. **Check and download.** A person reads each report and marks it as checked. Any later change needs a new check. Then download Word, PDF or [`pilos.exchange`](../../packages/exchange-format) data, or copy one answer at a time into a funder's portal. The data file can also give your charity's register number, if you add it.

The three outlines are our own summaries of what the National Lottery Community Fund, Nottinghamshire County Council and Sported publish, read on 25 December 2026. None of them has approved this tool. The sources are in [`templates.ts`](src/lib/templates.ts).

## Run it

You need Node 22.12 or later and pnpm.

```sh
pnpm install
pnpm dev
```

`pnpm build` writes a static site to `dist/`. Any web host can serve it over HTTPS, and there is no server or database. Without HTTPS, the page shows only a message that says so. Someone on the network could change it and read the files, and browsers switch off some of what it needs.

| Check         | Command                                                                                        |
| ------------- | ---------------------------------------------------------------------------------------------- |
| Types         | `pnpm check`                                                                                   |
| Unit tests    | `pnpm test`                                                                                    |
| Browser tests | `pnpm test:e2e --trace off` (first run `pnpm exec playwright install chromium firefox webkit`) |
| Formatting    | `pnpm lint`                                                                                    |

## Privacy

- Files are read in the browser. Nothing is uploaded, and the only thing kept in browser storage is the look chosen in the Display menu. Work is lost when the page closes unless you save it to a file, and **that file contains your original data, including small numbers.**
- A content policy in the built page makes the browser refuse background requests to other websites. The browser tests check this. It does not cover links that you follow.
- Files are refused if they contain NHS numbers, National Insurance numbers, email addresses, phone numbers or columns headed with personal details. These are pattern checks. They cannot recognise a name inside a sentence.

### Small numbers

Two things protect them:

1. **Withholding.** Counts of people and attendances below 5 are shown as `[c]`, and so is any other figure that would let a reader work out a count from 1 to 4.
2. **Rounding.** All other numbers of people, attendances and volunteers are rounded to the nearest 5 in everything that leaves the page. Percentages and differences are worked out from the rounded numbers. Every report says so, because rounded rows may not add up to their total. The page still shows you the exact number, and tells you when rounding moves a percentage by more than 2 points.

Withholding has to foresee what a reader will compare, and it misses some cases. Rounding makes it rare that one of those gives a small number away, because 45 and 50 do not say exactly how far apart two counts are. It does not make it impossible. [Ticket 13](../../.scratch/2-evidence-impact-listening/issues/13-round-numbers-of-people.md) has the measurements and the public bodies that do the same. To print exact numbers, set `ROUND_TO` in [`figures.ts`](src/lib/figures.ts) to 1. That removes the second protection.

**None looks the same as a few.** A count of 0 is shown as `[c]` too, and so are 0%, 100% and a difference of 0 between two counts of people. If zeros were printed, a reader would know that every `[c]` is at least one person. With rounded numbers beside it, that could be enough to tell that it is exactly one. A second number is withheld beside a zero, as beside a small count. Otherwise a reader who knows these rules could tell the two apart. In our tests on monitoring forms filled in for 75 to 400 people, that hid about one more number in every two reports. To print those numbers, set `HIDE_BESIDE_NONE` in [`suppression.ts`](src/lib/suppression.ts) to false. The second number is chosen by its size class, such as 5 to 9 or 10 to 19, and then by its place in the file. If it were always the smallest one, the choice would sometimes give away a group of 4. This makes that much rarer. It does not rule it out. Merging small groups keeps more of the others. Tickets [15](../../.scratch/2-evidence-impact-listening/issues/15-print-none-like-a-few.md) and [16](../../.scratch/2-evidence-impact-listening/issues/16-withhold-beside-none.md) have the measurements.

What is withheld includes numbers your file already hides, such as `<5`, and rows left out of every figure. A total is recognised by its value, so it is found wherever it is and whatever it is called, even in another file. Rows merged for a funder count as the sum of the rows behind them, so two funders' groups cannot give away the people between them.

This is decided across all the chosen reports together. A report you download, or copy an answer from, counts as sent. Its numbers cannot be taken back, so later reports withhold whatever would combine with them. If nobody else has seen it, you can tell the page to ignore it. The minimum can be raised to 10 and cannot be lowered. Volunteers are protected in breakdowns, not as a single total. If you replace or remove a file that a sent report used, the old file stays in your saved work, so that its numbers still count.

Figures can hold up to 500 numbers of people together. More could freeze the page while it works out what to withhold.

This lowers the risk of identifying someone. It does not remove it. Our random attacks find nothing in what reports print, which is evidence and not proof.

In the cases below withholding misses something, so only rounding and the hidden zeros are left. The numbers that a report prints can then still show that a group has at most one person in it, or that two groups shown as `[c]` have exactly 4 each. A reader who also knows these rules can sometimes tell from what else is withheld that it is not none, and so that it is exactly one.

- **A row with a new name and new numbers.** If a file is replaced after a report was sent, the old and new numbers can be compared. The page treats both files as counts of the same people. It matches rows and columns by name, and those with a new name by their numbers. A row that changed in both ways has no match. Keep some names the same, and add a new period as a file of its own.
- **A table that splits up another.** Girls and boys can split up "Children 60". The page recognises this when the table is headed with the name of the row, when the total of the whole table is on show, or when only one row fits. It also recognises a table that splits up several rows together, if only those rows fit and neither table has more than 100 numbers. Otherwise it does not, for example when only part of each table counts the same people. If one table shows “Boys 10”, which means at least 8, and another shows “Boys north” and “Boys south” as `[c]`, any reader can tell that both are 4. Avoid putting two such tables in your reports when the groups are this small.
- **People who are in the total and in no row.** With 23 yes, 23 no and a total of 47, one person did not answer. The page protects that person by withholding another number, which it does not do when nobody is missing. So a reader who knows these rules can tell that somebody is, and sometimes that it is one person. Add a row such as “Not recorded”, with 0 when there is nobody. It then counts like any other group.
- **A heading that does not say whom a table covers.** If a table of women by area is headed “People” and there are no men, it looks the same as a table of everyone. A reader who knows these rules can then sometimes tell none from a few. Head the column “Women”.
- **A reader who knows these rules in detail.** They can compare what is withheld with what each possible size would have led to. We listed every set of tables with up to 27 people in ten arrangements. Such a reader could work out 398 of 273,879 small groups, all of exactly 1 or 4 people. We expect fewer in larger tables, but have not measured it.
- **Two counts that differ by a few people**, when nothing in your file shows that one group is part of the other.

These gaps have no second protection:

- The record of sent reports is in your saved work file. If you start again without that file, or send numbers another way, the page cannot know.
- Numbers and small groups typed by hand are flagged for a person to check. They are not withheld or rounded.
- Money or hours shown beside a withheld count can hint at its size.
- If everyone in a group shares an answer, the report reveals that answer for each of them.
- A count of people set as something else, such as sessions, is not protected. The page asks when the name of the row or column suggests people.
- The [`pilos.exchange`](../../packages/exchange-format) file gives cells without character positions, because these show how long the numbers in between are. It also has no fingerprint of a source file that holds a small number or a number of people that a report rounds, or of any file once a figure has been withdrawn. The saved work file has everything.

### Correcting a data file

When you download a report's figures as data again, the new file says what has changed since the last one. A figure that still says the same keeps its record. A changed one names the record it replaces. When you replace a file, a record that quotes one of its cells is replaced even if the number is the same, because its source is now the new file.

A figure that you took out and one that is now withheld are both marked as withdrawn, in the same words. If another report also gave the figure, taking it out of one report does not withdraw it.

- **Save your work after each data file.** The saved work remembers what the file said. Without it, the next file starts again and replaces nothing.
- Give a reader every file, in order. A record can replace one from another report's file.
- Start new work for a new year. Otherwise its figures replace last year's.

## Browsers

The browser tests run in Chromium, Firefox and WebKit. WebKit is the engine behind Safari, not Safari itself, and nobody has yet checked this toolkit on a Mac or an iPhone. Saving, opening saved work, and the Word, PDF and data downloads work in all three.

## How it works

| File                                                                                                                                                                 | Job                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| [`csv.ts`](src/lib/csv.ts)                                                                                                                                           | Reads CSV and keeps the start and end of every cell         |
| [`table.ts`](src/lib/table.ts), [`identifiers.ts`](src/lib/identifiers.ts)                                                                                           | Reads numbers and finds personal details                    |
| [`data/check/`](src/data/check)                                                                                                                                      | Finds headings and totals, and checks a file for faults     |
| [`grouping.ts`](src/lib/grouping.ts), [`data/reference/`](src/data/reference)                                                                                        | Fills a funder's groups, and holds the two outside lists    |
| [`volunteering.ts`](src/lib/volunteering.ts)                                                                                                                         | Finds the hourly rate for volunteer hours                   |
| [`figures.ts`](src/lib/figures.ts), [`replace.ts`](src/lib/replace.ts), [`versions.ts`](src/lib/versions.ts)                                                         | Works out figures, and finds the same cells in a newer file |
| [`withholding.ts`](src/lib/withholding.ts), [`assumptions.ts`](src/lib/assumptions.ts), [`suppression.ts`](src/lib/suppression.ts), [`solver.ts`](src/lib/solver.ts) | Turns reports into sums and decides what to withhold        |
| [`report.ts`](src/lib/report.ts), [`exchange.ts`](src/lib/exchange.ts)                                                                                               | Builds each report, its notes and its data file             |
| [`word.ts`](src/lib/word.ts), [`pdf.ts`](src/lib/pdf.ts)                                                                                                             | Makes the downloads                                         |

The original plan named [Evidence](https://github.com/evidence-dev/evidence) for the report builder. Evidence builds a site from data on a developer's machine, so it does not suit someone opening their own file in a browser. The reports are built directly instead. PDFs do use [Typst](https://typst.app), as planned. Its compiler is an 11 MB download, fetched only when someone asks for a PDF.

## Licence

Apache-2.0. See [LICENSE](LICENSE). The page uses Outfit, Libre Baskerville and Atkinson Hyperlegible Next, and the PDF uses Source Sans 3. All four are under the SIL Open Font License. The icons are Tabler Icons, under the MIT licence. These licences are in `public/`. The build writes the licences of its npm packages to `dist/licences.md`. The PDF compiler is covered by [`typst-licence.txt`](public/typst-licence.txt). That file does not include the notices of the Rust libraries inside the compiler, which still need to be collected.
