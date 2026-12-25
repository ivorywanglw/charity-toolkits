# Data in Toolkit 2

Almost all the data here belongs to the charity using the page. Only two small lists come from outside, and both ship with the page. Nothing is fetched while someone works.

## What is held, and where

| Data                                                         | Where it lives                                    | How long                                      |
| ------------------------------------------------------------ | ------------------------------------------------- | --------------------------------------------- |
| The charity's CSV files, kept exactly as they were added     | The open page, and the work file if someone saves | Until the page closes, or as long as the file |
| Figures: which cells, what kind of thing they count, a label | The same                                          | The same                                      |
| Answers, and who checked each report (a role, never a name)  | The same                                          | The same                                      |
| Wage rates and ethnic groups                                 | `reference/`, read only                           | Until the next release                        |
| A downloaded report or `pilos.exchange` file                 | Wherever the person puts it                       | It holds only what the checked report shows   |

Nothing is kept in browser storage, because small charities often share computers. A figure stores the cells it uses and never a copy of the number. A rate from an outside list is the exception: it is copied into the figure, so last year's report does not change when the list does.

Every file goes through [`check/`](check) when it is added. The same checks give the same answer each time, and the file itself is never altered. A blank, a hidden number such as `<5`, and a zero stay three different things.

## Outside sources kept

| List                                                 | Source and licence                                                                                                                                                                          | Used for                                                    | Known gaps                                                                                                                                                               |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`wage-rates.json`](reference/wage-rates.json)       | [GOV.UK](https://www.gov.uk/national-minimum-wage-rates), Open Government Licence v3.0, read 25 December 2026                                                                               | Valuing volunteer time, when a funder asks and sets no rate | April 2019 to March 2028. The age for the full rate fell from 25 to 23 to 21. No value is given outside these dates                                                      |
| [`ethnic-groups.json`](reference/ethnic-groups.json) | [Race Disparity Unit](https://www.ethnicity-facts-figures.service.gov.uk/style-guide/ethnic-groups/), 2021 Census of England and Wales, Open Government Licence v3.0, read 25 December 2026 | Merging detailed groups into the five Census headings       | Scotland and Northern Ireland use other lists. The [government standard](https://gss.civilservice.gov.uk/policy-store/ethnicity-harmonised-standard/) is being rewritten |

The rates were read directly from GOV.UK. The ethnic groups and the forms below were read through stored copies of the pages, most of them days old and some undated. The other spellings in `ethnic-groups.json` are ours, taken from the forms. A name that is not in the list is never guessed. Both lists contain public sector information licensed under the Open Government Licence v3.0.

To update the rates, run `pnpm update:rates` after the Budget and read the difference before you commit it. `pnpm update:rates --check` only compares. It stops if the page has changed shape, a year is missing, or a rate moves by more than a fifth. Compare the ethnic groups with their source by hand, once a year.

## Why so little

We read nine funders' report forms: [Winchester](https://www.winchester.gov.uk/assets/attach/36071/REPF-End-of-grant-report-example.pdf), [Greater London Authority](https://www.london.gov.uk/sites/default/files/sport_unites_end_of_project_report_example.pdf), [Heart of England Community Foundation](https://www.heartofenglandcf.co.uk/wp-content/uploads/2023/06/End-of-grant-monitoring-report-example-questions.pdf.pdf), [Cripplegate Foundation](https://cripplegate.org/wp-content/uploads/2023/03/Example-monitoring-questions-v3.pdf), [Sport England](https://www.sportengland.org/funding-and-campaigns/our-funds/funding-guidance/movement-fund-reporting-requirements), [Rayne Foundation](https://www.raynefoundation.org.uk/wp-content/uploads/2024/05/RF-Monitoring-report-Form.pdf), [Nottinghamshire](https://www.nottinghamshire.gov.uk/media/5081013/revenue-fund-examples-of-monitoring-questions-general.pdf), [BBC Children in Need](https://www.bbcchildreninneed.co.uk/wp-content/uploads/2020/04/MGR-Grant-Report-form_QAR.pdf) (2020) and [Newham](https://www.newham.gov.uk/downloads/file/7516/lbn-neighbourhood-small-grants-monitoring-and-equalities-form-2024-25). They were the ones a search turned up, not a representative sample, so treat the counts as a guide.

- None asks for a comparison with the local population or any outside statistic.
- None asks for participants' postcodes or deprivation scores. Cripplegate asks how many live in its borough, and Sport England asks whether most are from one of its listed groups, such as people in deprived areas.
- Four ask for a count in each age group: Newham, the Greater London Authority, Cripplegate and Children in Need. No two use the same groups. The first three also ask for ethnicity.
- Three more touch on age, ethnicity or disability without asking for counts by group.
- One asks what volunteers' time was worth, and gives no rate.

**Regrouping has a hard limit.** From the age groups on one of those four forms, only 9 of the 75 groups on the other three can be filled, because the edges fall in different places. Ethnicity does much better: Newham's and the Authority's detailed lists each fill all six of Cripplegate's groups. So the page also says which ages to count in next time. Sixteen groups fill all four forms, and counting single years of age fills any form.

| Left out                                                                                                                                                                | Why                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local population and deprivation                                                                                                                                        | No form asks. They support a funding application, which is Toolkit 1's job                                                                                                  |
| Charity names, numbers and finances                                                                                                                                     | The charity types its own name once. Toolkit 1 holds the registers                                                                                                          |
| [Median pay](https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/bulletins/annualsurveyofhoursandearnings/2026) as the volunteer rate | The 2026 figure is provisional until October 2027, and £20.81 for full-time staff would claim over 60% more than the legal minimum. A funder who wants it can give the rate |
| Social value multipliers and wellbeing averages                                                                                                                         | No form asks, and they put a price or a benchmark on outcomes that a small charity has not measured that way                                                                |
| A list of each funder's age groups                                                                                                                                      | Forms change every year, and an old list would be trusted. People paste the groups from the form in front of them                                                           |

## Combinations that help

- **One count, several funders.** Age and ethnicity rows are merged into each funder's own groups. Whole rows are added and none is ever split, so a group that cannot be filled is left empty with the reason. It works best from narrow age groups and the detailed Census list.
- **Volunteer hours and the wage list.** Hours on either side of 1 April get their own rate.

## Combinations that mislead

- **People across activities or months.** One person can be in several. The true number lies between the largest cell and the sum, and only the charity knows where.
- **People and attendances.** They count different things, even when both are headed "Total".
- **Averages, percentages and scores.** They cannot be added or averaged into one. Go back to the counts.
- **Counts on a date, such as a waiting list, over several months.** Adding them counts the same people again.
- **Two funders' groupings of the same people.** Side by side they can give away a small group that neither shows alone. All chosen reports are checked together for this reason.
- **A breakdown of everyone, for a funder who asked about some.** Cripplegate wants ages for Islington residents only. The toolkit cannot tell which people a file covers.
- **Volunteer time in pounds, beside money spent or saved.** It is an estimate of what the hours would cost at the legal minimum. It is not income, a saving or a measure of what volunteers achieved.
- **The deprivation of an area and the people who came.** A poor area does not make its visitors poor, and a venue's postcode does not say where people live.
- **"White British" in one file and "White" in another.** Merge up to the wider group. Going the other way needs the original records.
