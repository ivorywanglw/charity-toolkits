# 01: Turn one spreadsheet into reports for several funders

**What to build:** A programme manager adds a CSV file of totals, picks figures, writes each answer once and downloads a Word or PDF report for each funder. Every figure leads back to its cell.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] One answer appears in every report that asks the same question.
- [x] Clicking a figure shows its file and cell. A typed number is marked as having no source, including forms such as "£3m" and "20k".
- [x] A total cannot be added to the rows it covers, in a row or a column.
- [x] Cells that cannot be read are named, even when a whole column is chosen.
- [x] A list with a row for each person is refused or questioned, including one headed "Name" and one in a second table.
- [x] A figure never keeps the "What does it count?" answer of the one before it.
- [x] A sheet with two tables that share a gap opens without an error.
- [x] Any change after a report is checked asks for a new check.
- [x] The page sends nothing to another site and stores nothing in the browser.
- [x] Two independent reviewers, one for how it works and one for code quality, confirm that their blocking findings are fixed.

## Comments

- Held by the Toolkit 2 builder, in [Pull request 2](https://github.com/ivorywanglw/charity-toolkits/pull/2). That pull request also takes the smaller findings of the code quality review of 40c6311.
- Both reviewers confirmed at commit ffe30b3 that no blocking finding is left.
