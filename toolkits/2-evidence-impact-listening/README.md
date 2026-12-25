# Toolkit 2: Evidence, Impact & Listening

A web page that turns the totals a charity already keeps into reports for several funders. Write an answer once, use it in every report that asks the same thing, and trace every figure back to the spreadsheet cell it came from.

This is the first version. It covers reports only. Case-study anonymising, meeting transcripts and spreadsheet clean-up are planned and not built.

## What it does

1. **Add your data.** Reads CSV files of totals. It turns away files that seem to hold personal details or a row for each person. It points out what could put a wrong figure in a report, such as a total that does not add up, a missing month, or people counted twice.
2. **Choose figures.** Pick cells for a total, a breakdown, a percentage or a difference. Each figure keeps its file, cell and character position.
3. **Write answers.** Three report outlines are included, and you can paste in the questions from any other form. Questions on the same topic share one answer.
4. **Check and download.** A person reads each report and marks it as checked. Any later change needs a new check. Then download Word, PDF or [`pilos.exchange`](../../packages/exchange-format) data, or copy one answer at a time into a funder's portal.

The three outlines are our own summaries of what the National Lottery Community Fund, Nottinghamshire County Council and Sported publish, read on 25 December 2026. None of them has approved this tool. The sources are in [`templates.ts`](src/lib/templates.ts).

## Run it

You need Node 22.12 or later and pnpm.

```sh
pnpm install
pnpm dev
```

`pnpm build` writes a static site to `dist/`. Any web host can serve it, and there is no server or database.

| Check         | Command                                                                         |
| ------------- | ------------------------------------------------------------------------------- |
| Types         | `pnpm check`                                                                    |
| Unit tests    | `pnpm test`                                                                     |
| Browser tests | `pnpm test:e2e --trace off` (first run `pnpm exec playwright install chromium`) |
| Formatting    | `pnpm lint`                                                                     |

## Privacy

- Files are read in the browser. Nothing is uploaded or kept in browser storage. Work is lost when the page closes unless you save it to a file, and **that file contains your original data, including small numbers.**
- A content policy in the built page makes the browser refuse background requests to other websites. The browser tests check this. It does not cover links that you follow.
- Files are refused if they contain NHS numbers, National Insurance numbers, email addresses, phone numbers or columns headed with personal details. These are pattern checks. They cannot recognise a name inside a sentence.

### Small numbers

Counts of people and attendances from 1 to 4 are shown as `[c]`. So are any other figures that would let a reader work one out by adding or subtracting. This is decided across all the chosen reports together. It includes numbers your file already hides, such as `<5`, when its total would give them away. The minimum can be raised to 10 and cannot be lowered. Zeros are shown. Volunteers are protected in breakdowns, not as a single total.

This lowers the risk of identifying someone. It does not remove it, and these gaps remain:

- A report that was already sent is only taken into account while it stays ticked.
- Numbers typed by hand are flagged for a person to check, not withheld.
- Money or hours shown beside a withheld count can hint at its size.
- If everyone in a group shares an answer, the report reveals that answer for each of them.
- A count of people labelled as something else is not protected.

## How it works

| File                                                                           | Job                                                     |
| ------------------------------------------------------------------------------ | ------------------------------------------------------- |
| [`csv.ts`](src/lib/csv.ts)                                                     | Reads CSV and keeps the start and end of every cell     |
| [`table.ts`](src/lib/table.ts), [`identifiers.ts`](src/lib/identifiers.ts)     | Reads numbers and finds personal details                |
| [`data/check/`](src/data/check)                                                | Finds headings and totals, and checks a file for faults |
| [`figures.ts`](src/lib/figures.ts), [`suppression.ts`](src/lib/suppression.ts) | Works out figures and decides what to withhold          |
| [`report.ts`](src/lib/report.ts), [`exchange.ts`](src/lib/exchange.ts)         | Builds each report, its notes and its data file         |
| [`word.ts`](src/lib/word.ts), [`pdf.ts`](src/lib/pdf.ts)                       | Makes the downloads                                     |

The original plan named [Evidence](https://github.com/evidence-dev/evidence) for the report builder. Evidence builds a site from data on a developer's machine, so it does not suit someone opening their own file in a browser. The reports are built directly instead. PDFs do use [Typst](https://typst.app), as planned. Its compiler is an 11 MB download, fetched only when someone asks for a PDF.

## Licence

Apache-2.0 (provisional). See [LICENSE](LICENSE). The page uses Source Sans 3 under the SIL Open Font License. The build writes the licences of everything it includes to `dist/licences.md`.
