# How the funding data is made

```sh
python3 scripts/data/fetch_sources.py --raw ~/.cache/toolkit-1                         # about 2 GB, a few minutes
uv run --with duckdb scripts/data/build_funding.py --raw ~/.cache/toolkit-1            # about 30 seconds
uv run --with duckdb python -m unittest discover -s scripts/data
```

The first command checks each region's file against GrantNav's own count. The second writes `static/funding/` and stops if a file is incomplete. The same downloads always give the same files. Never commit the downloads.

## Design

Funding fit leads this toolkit, so each file answers one question that a fundraiser asks. The app joins them on the funder and charity identifiers from [`packages/identifiers`](../../../../packages/identifiers/README.md), and reads only the files that a page needs.

| Question                                            | Answer comes from                                                                  | Can it rule a funder out?                         |
| --------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------- |
| Is it open to us now?                               | `src/lib/data/opportunities.json`, read by a person or Claude on the funder's page | Yes, while the review is in date                  |
| Does it still exist, and does it take applications? | the register, in `funders.json`                                                    | A removal can. Anything else is a prompt to check |
| Does it fund charities like ours?                   | award history                                                                      | No                                                |

## Cleaning rules, in order

1. Awards to people are dropped as the files are read. Only their number is kept.
2. Identifiers are tidied. Northern Irish charity numbers that were published as English ones are moved to the right register, but only for awards in Northern Ireland.
3. These awards are removed, and `index.json` counts each kind: no date or a future date, no amount, not in pounds, no usable identifier, and a funder paying itself.
4. If one award number has two different sets of facts, both are removed, because neither can be trusted.
5. Repeats are counted once.

**Repeats.** Some funders publish the same award twice under two numbers. Two awards count as one when the funder, charity, date, amount, title, programme and description are all the same. Garfield Weston Foundation's 2024 awards show why this matters. The files hold 3,656 awards for its 2024–25 year, its annual report says 2,967, and 2,298 remain after this rule. So the rule also removes some real awards that were described in the same words. A lower count is the safer mistake here, because a doubled one makes a funder look more generous than it is.

**Income** is the last figure filed before the award, because a grant can make a small charity large. The latest income is used only when there is no earlier one.

**The usual award** is the middle half of a funder's awards to charities, and needs at least five. It leaves out money given to be granted on again.

## Sources kept

| Source                           | Used for                    | Why this one                                                                                               |
| -------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| GrantNav regional files          | awards                      | Cleaned, matched to registers and licensed. Covers the UK                                                  |
| Charity Commission daily extract | status, income, grants paid | The official record, with a clear licence and date                                                         |
| UK Charity Activity Tags         | causes                      | The only open tagging of every UK charity. It works from words, so it orders results and never removes one |

## Sources left out

| Source                                           | Why                                                                        |
| ------------------------------------------------ | -------------------------------------------------------------------------- |
| 360Giving API and datastore                      | The same awards as GrantNav, before cleaning                               |
| Older London-only award extract                  | A part of the UK files, with some awards counted twice                     |
| OpenCharities                                    | States no licence or refresh date. The official extract has the same facts |
| Register keyword rules, ICNPTSO categories       | They overlap with the activity tags and are less specific                  |
| Matching unknown recipients by name and postcode | Would add less than 1% of awards, at the risk of false matches             |
| Register table of trustees, and contact details  | They name people, and funding fit does not need them                       |

## The charity registers

`load_register.py` puts every charity on the three registers into the app's database. The main README has the command.

| Choice                                                      | Why                                                                                                                 |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| One table for the three registers                           | One search, and one shape for the app to read. Each result still names its register and date                        |
| A new table for each load, then a switch                    | A load that stops halfway leaves the old copy in use                                                                |
| Removed charities keep only a name and dates                | People need to know that a charity has gone, and nothing else about it                                              |
| A charity that wrote no description gets its formal objects | 7,700 charities in England and Wales, mostly new ones, wrote nothing. Without this, no search by subject finds them |
| Missing income stays empty                                  | Northern Ireland publishes 0 for a charity with no accounts yet, so that 0 is dropped                               |
| Emails and phone numbers are cut out of descriptions        | Some charities typed them there                                                                                     |
| Contact details and trustees are not kept                   | Some belong to people, and the look-up does not need them                                                           |

**Northern Ireland** gives a postcode for only 6% of its charities. The app shows the town for the rest, does not guess a distance, and does not let distance leave anyone out there.

## Where combining sources misleads

- **Awards and accounts.** `accounts_check` compares a charity funder's published awards with the grants in its accounts. Of 152 that could be compared, 91 are close, 31 partial, 20 mostly missing and 10 unclear. Where awards are partial, do not read a low count as a small funder.
- **Awards and place.** A national charity's awards sit at its registered address, so London looks better funded than it is.
- **Awards and today's rules.** A funder that gave last year may be closed now. Only the reviewed programme list says so.
- **Several area measures.** The sources give 148, and most are versions of one deprivation index. Adding them up counts one fact many times. `area-indicators.json` names the 16 that the area picture shows, one for each need, with a reason for each. `choose_measures.py` cuts the data to them. The health and crime scores are still parts of the overall deprivation index, so they overlap with it.

## Checks made on 25 December 2026

- A second program recounted 400 random charities straight from the raw files. Every difference was traced to a rule above, or to mistyped charity numbers that are now corrected.
- Links add up to each funder's totals, and the size bands add up to its number of charities. The tests repeat both on every build.
