# Data for the ops, software and cyber toolkit

This folder holds two small lists that make a charity's own software list more useful. Both ship with the app and are read only. What a charity enters stays in its browser.

| File                  | What it holds                                                                     | What a charity gets from it                                              |
| --------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `tech-library.json`   | 66 tools, the job each does, and what the seller's page says about charity prices | Two tools bought for one job, and discounts to ask for                   |
| `support-dates.json`  | 25 products and the day their maker stops security updates                        | Software that has to be replaced, which Cyber Essentials also asks about |
| `offer-evidence.json` | The words read on each seller's page                                              | A way for a maintainer to recheck an offer. The app does not need it     |
| `test-files/`         | 12 invented spending lists and the right answer for each                          | Nothing directly. They test the import                                   |

Matches between a charity's list and these files are worked out when the page opens and are never stored.

## Sources kept

| Source                                                                          | Used for                                 | Why it won                                                                               | Terms                                                                  |
| ------------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Each seller's own page                                                          | Charity prices                           | It is the only source the seller has to honour. Catalogues disagreed with it (see below) | Facts in our own words, with a link                                    |
| Each maker's support page                                                       | Support dates                            | Same reason                                                                              | Facts, with a link                                                     |
| [endoflife.date](https://github.com/endoflife-date/endoflife.date)              | An alarm when a support date changes     | It agrees with the maker on all 20 products compared here, and a script can read it      | MIT. Nothing is copied                                                 |
| [supplier-checkup](https://github.com/geocontrol/supplier-checkup)              | Questions for an IT supplier, in the app | Written for this exact job                                                               | MIT, credited in `NOTICE.md`                                           |
| [NCSC](https://www.ncsc.gov.uk/section/about-this-website/terms-and-conditions) | Quotes and links in the app              | It sets the Cyber Essentials rules                                                       | Open Government Licence v3.0, except logos and other people's material |

## Sources left out

| Source                                         | Why                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TechSoup Product Bundle (CC BY-SA 4.0)         | 142 current offers, and none says whether the UK is covered. It lists HubSpot's 40% for all regions, but HubSpot limits it to North America, Australia and New Zealand. It names a Notion plan the discount does not cover, and a Brevo rate that is not the one on Brevo's page. It is useful only for finding sellers to look up |
| Charity Digital's catalogue                    | Its terms forbid reuse, and it moved to TechSoup UK in July 2025                                                                                                                                                                                                                                                                   |
| CISA's list of exploited flaws (public domain) | 1,867 entries, matched by maker. Almost every charity would match Microsoft's 396, which says nothing about its own computers                                                                                                                                                                                                      |
| The Cyber Essentials question set, from IASME  | We found a copyright notice and no licence to reuse it. Link to it instead                                                                                                                                                                                                                                                         |

Companies House, the Digital Marketplace, the US vulnerability database, Wikidata and the Cyber Security Breaches Survey were not assessed. Nothing in this version needs them.

## How to read an offer

- `status`: `confirmed` means the seller's page states the terms. `ask` means a scheme exists but a key detail is missing. `none-found` means we read a page and found nothing for the UK. `null` means no page has been read yet.
- `uk`: `named` means the page names the UK or is the seller's UK page. `not-named` means we do not know, and it covers 22 of the 32 confirmed offers. `excluded` means the UK or the product is ruled out.
- `notFor`: kinds of organisation the page rules out. A kind that is missing has not been cleared.
- `maxBudgetUsd`: the seller's income limit, in US dollars.
- `provedBy`: who checks that you are a charity. `null` means the page does not say.
- `checked`: the date of the copy of the page that was read. Some copies were weeks old. The oldest is Microsoft 365, 13 October 2026.

Every confirmed offer starts "You may qualify for", because only the seller decides.

## Combinations that help

- **Software list and support dates.** Cyber Essentials (v3.3, April 2026) says software in scope must be "licensed and supported", and removed or cut off from the internet when support ends.
- **Software list and charity prices.** Show the most expensive tools first, because that is where a discount matters most.
- **Software list and jobs.** Two tools for one job is a question to ask. It does not prove waste.

## Combinations that mislead

- **Donor records and casework records.** Beacon and Lamplight are both databases of people, but many charities need both. They are separate jobs here (`crm` and `casework`).
- **Two plans of one product.** Business Basic and Business Premium are often bought together on purpose.
- **Costs with and without VAT, or monthly and yearly.** Do not add them without saying so.
- **A percentage off and a charity's bill.** Many discounts cover one plan, or new customers only. Do not turn them into a promised saving in pounds.
- **Software name and support date.** "Office 365" has no end date and "Office 2021" does. If the year or version is missing, ask for it.
- **Software name and known security flaws.** Without the version, this alarms people and tells them nothing.

## Matching a product to a support date

A product matches when its `words` are in what the charity typed, in order, with only edition words such as "Home and Business" between them, and none of its `unlessWords`. Any word may come first, such as a make or a room, except a few that show it is something else: "WPS Office 2019", "Norton for Windows 10". A missed warning is worse here than an extra one. A short version number after a comma counts as a quantity: "Windows Pro, 10 licences". "Win10", "MSOffice2010" and "Server 2012" are understood, and one entry can name several products. `src/lib/support-match.ts` does this for the app and for `scripts/check-data.mjs`.

The list covers few products, so the app says that no warning does not mean a tool is supported.

## Known gaps

- Eight tools have no offer read: Microsoft Office (bought once), Microsoft Publisher, GoodCRM, Raiser's Edge, Upshot, FreeAgent, LastPass and Norton. For LastPass, the page came back empty.
- Pages were read through a web reader, not a browser, so a price shown only after a click could be missing.
- Eventbrite's page was readable only at its Italian address. It names the UK.
- OpenAI's two pages disagree (75% and 20%), so the ChatGPT summary says so.
- Publisher's date rests on Microsoft's page alone.
- `alsoIncludes` reflects a product's usual plans. A charity on a smaller plan may not have that feature.
- `peerReports` is empty because no charity has contributed.

## Keeping it current

```sh
node data/scripts/check-data.mjs            # errors, and what is due for a fresh look
node data/scripts/check-data.mjs --online   # also compare support dates with endoflife.date
```

An offer is due again after 90 days and a support date after 180. To update one, read the seller's or maker's page, then change the entry, its evidence and `checked` together. The check fails if a figure in an offer is not in its evidence. If endoflife.date disagrees with a support date, the maker's page decides.
