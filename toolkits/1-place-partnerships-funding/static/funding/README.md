# Funding data

Who has funded UK charities in the last five years, how much, and how recently. Awards show what a funder has done. They never show that a funder is open, or that it would refuse.

| File                               | One row for                                     | Use it to                                                                                           |
| ---------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `links/00.json` to `99.json`       | charity and funder                              | find who funds similar charities                                                                    |
| `funders.json`                     | funder with an award to a charity               | show usual award size, places, causes, size of charity, and what the register says about the funder |
| `programmes.json`                  | funder and programme name                       | see which named programmes made the awards                                                          |
| `councils.json`                    | council area and funder                         | see who has funded work in a place                                                                  |
| `other-grant-makers.json`          | grant-making charity with no award in this data | suggest funders that the award data cannot show                                                     |
| `index.json`                       | the whole set                                   | read the dates, counts, sources and file rule                                                       |
| `provenance.json`, `licences.json` | source, publisher                               | credit the sources                                                                                  |

A charity's links are in the file named after the last two digits in its identifier: `GB-CHC-230260` is in `60.json`, `GB-SC-SC012345` in `45.json`.

## Sources, licences and dates

| Source                                                                                                                           | Licence                                   | Taken              |
| -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ------------------ |
| [GrantNav](https://grantnav.threesixtygiving.org/) regional files, all 12 UK regions                                             | CC BY 4.0, plus each funder's own licence | 25 December 2026   |
| [Charity Commission register extract](https://register-of-charities.charitycommission.gov.uk/en/register/full-register-download) | Open Government Licence v3.0              | 25 December 2026   |
| [UK Charity Activity Tags](https://charityclassification.org.uk/)                                                                | CC BY 4.0                                 | version `ab48ff3a` |

Eleven funders publish their awards under a share-alike licence, so reuse these files under **CC BY-SA 4.0** and keep the credits in `provenance.json`.

## Gaps

- **Funders that do not publish.** Only funders that use the 360Giving standard are here. "No award found" never means "no funders".
- **Awards with no place.** GrantNav holds about 182,000 awards that it cannot put in a region, and the regional files leave them out. Wellcome Trust is missing for this reason.
- **Awards with no usable identifier.** The build drops them. They cannot be matched to a charity without guessing from a name.
- **Scotland and Northern Ireland.** Their charities have award links, but no income, status or accounts, because the register covers England and Wales.
- **Places.** A charity's council is that of its registered address, unless the funder named another place. Council changes planned for April 2026 were not checked.
- **Blank is not zero.** `null` means not known. Zero means counted, and none found.

How the files are made, and why each source was chosen, is in [`scripts/data/README.md`](../../scripts/data/README.md). Do not edit the files by hand.
