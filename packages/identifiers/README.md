# identifiers

How the four toolkits identify an organisation and a place, so that their data can be joined. Draft 0.1.

`index.js` is for the apps and `identifiers.py` is for data scripts. Both must pass every example in `cases.json`.

```json
"identifiers": "link:../../packages/identifiers"
```

```js
import { parseOrgId, primaryOrgId, parsePostcode, parseAreaCode } from 'identifiers';

parseOrgId('GB-CHC-00278257'); // { id: 'GB-CHC-278257', status: 'ok', notes: ['tidied'], ... }
parseOrgId('SC038144');        // { id: null, status: 'invalid', notes: ['register_not_stated'], ... }
```

## Organisations

Use the [org-id.guide](https://org-id.guide) form: a register prefix, then the number in that register.

| Organisation | Form | Example |
|---|---|---|
| Charity, England and Wales | `GB-CHC-` and 6 or 7 digits (one charity has 8, `GB-CHC-19262026`) | `GB-CHC-1069833` |
| Linked charity | main number, then its own number | `GB-CHC-219432-49` |
| Charity, Scotland | `GB-SC-SC` and 6 digits | `GB-SC-SC002327` |
| Charity, Northern Ireland | `GB-NIC-` and 6 digits | `GB-NIC-100041` |
| Company, CIC or supplier | `GB-COH-` and 8 characters | `GB-COH-06874729` |
| Council, as an organisation | `GB-LAE-`, `GB-LAS-`, `GB-PLA-` or `GB-LANI-` and a code | `GB-LAE-HCK` |

1. Always store the register prefix. `SC038144` could be a Scottish charity or a Scottish company, and seven digits could be a charity number or a company number that lost its leading zero. `parseOrgId` refuses to guess.
   It corrects a slip only when the number leaves one reading, such as `GB-SC-SCO45779`, where the letter O was typed for a zero.
2. Keep the ID as the source gave it, next to the tidied one.
3. Two IDs are the same organisation only when a register or a published lookup says so. Then group by `primaryOrgId`. Its order puts charity numbers first and company numbers last.
4. A shared name, or a shared name and postcode, is only a candidate. A person confirms it.
5. These are links between different organisations. Never add their figures together: a charity that merged into another, a linked charity and its main charity, members of a federation. Find that Charity's lookups label register mergers `sameas`, so filter that file out.
6. Status `local` means a publisher made the ID up, such as `360G-…`. It can be joined within that publisher's data and nowhere else.

### Numbers that people type

Use `readCharityNumber(typed, register)` for a form field, and `parseOrgId` for data files. In a data file a leading zero is usually padding. A person who types one usually has a company number, and dropping the zero would give another charity's number.

```js
readCharityNumber('SC012345', '').id; // 'GB-SC-SC012345'
readCharityNumber('1234567', '').problem; // 'choose_register'
readCharityNumber('01234567', 'GB-CHC').problem; // 'company_number'
```

Each toolkit writes its own words for a `problem`. Two mistakes cannot be noticed: a company number typed without its leading zero, and a Scottish company number, which has the same form as a Scottish charity number. Ask for the number on the charity register, and say that a company number is not wanted.

`identifiers.py` has no such function, because data scripts read nothing that a person types.

## Places

1. Store a place as an ONS area code, such as `E09000012`, with the year of the boundaries. Do not join on place names.
2. Say what the place means for the organisation: `registered_address`, `area_of_operation`, `delivery_location` or `grant_beneficiary_area`. A registered address is often an accountant's or a trustee's. It does not show where a charity works.
3. Use 2021 codes for small areas (LSOA and MSOA). Scottish data zones exist in 2011 and 2022 versions with the same `S01` prefix, so the code alone does not tell you which.
4. `parseAreaCode` reports councils that were recoded or merged since 2019. Counts can be added up into the new area. Rates, ranks and averages cannot.
5. Deprivation ranks and deciles compare areas within one nation. Do not compare them between nations.
6. Never store a full postcode for a person who uses a service. Toolkit 2 should keep a council area, with small numbers suppressed.

## Missing values

Use `null` for missing and `0` only when the source says zero. Where the reason matters, store it beside the value: `not_published`, `not_reported`, `suppressed`, `not_matched` or `invalid`.

## Every dataset

Record the source link, publisher, licence, date retrieved, the date the data describes and its known gaps.

## Tests

`npm test` runs both versions against `cases.json`, and tests `readCharityNumber` in JavaScript only. The examples come from real faults in the 360Giving data for London, retrieved on 25 December 2026.

Limits: this checks the form of a number, not that the organisation exists. Council codes changed in April 2026, if any, are not in `area-changes.json` yet.
