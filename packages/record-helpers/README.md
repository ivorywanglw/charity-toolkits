# record-helpers

Two small functions for the records that people type into a toolkit.

```json
"record-helpers": "link:../../packages/record-helpers"
```

```js
import { newId, personalDataIn } from 'record-helpers';

newId(); // '3f0c6a52-…', a random version 4 UUID
personalDataIn('Ask Dr Jane Smith'); // 'a person’s name'
personalDataIn('MS Teams'); // null
```

- **`newId`** also works on a web host without HTTPS, where browsers leave out `crypto.randomUUID`.
- **`personalDataIn`** says which kind of personal detail a text holds: an email address, a UK phone number, or a name with a title such as Dr or Mrs. It returns `null` when it finds none.

## Limits

The check is a prompt for the person typing. It does not show that a text is free of personal details.

- It cannot see a name without a title, such as "Jane Smith".
- MS, DR, MX and SIR in capitals are often abbreviations: Microsoft, disaster recovery, mail records and serious incident report. After these, only a word in capitals counts as a name, so "DR Smith" is missed and "Dr Smith" and "DR SMITH" are caught.
- An IT term in capitals that is not on the list in `index.js`, such as "MS CRM", is taken for a name.

## Tests

`npm test`. A change here also runs the checks of the toolkits that use the package. When another toolkit starts to use it, add `packages/record-helpers/**` to the paths in that toolkit's workflow.
