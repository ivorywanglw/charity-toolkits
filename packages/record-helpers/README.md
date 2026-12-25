# record-helpers

Small functions for the records that people type into a toolkit, and for the copies they save.

```json
"record-helpers": "link:../../packages/record-helpers"
```

```js
import { isUnedited, newId, personalDataIn, withChecksum } from 'record-helpers';

newId(); // '3f0c6a52-…', a random version 4 UUID
personalDataIn('Ask Dr Jane Smith'); // 'a person’s name'
personalDataIn('MS Teams'); // null

const copy = withChecksum({ cost: 240 });
isUnedited(copy); // true
isUnedited({ ...copy, cost: 999 }); // false
```

- **`newId`** also works on a web host without HTTPS, where browsers leave out `crypto.randomUUID`.
- **`personalDataIn`** says which kind of personal detail a text holds: an email address, a UK phone number, or a name with a title such as Dr or Mrs. It returns `null` when it finds none.
- **`withChecksum`** and **`isUnedited`** show whether somebody edited a saved copy by hand. The records in it may then say something else than an exported record with the same id.

## Limits

The checksum shows an accident. Someone who wants to deceive can write a new one. It covers all the content, so words that were deleted from a file by hand could be guessed from it. Keep it out of the browser's storage.

The check for personal details is a prompt for the person typing. It does not show that a text is free of personal details.

- It cannot see a name without a title, such as "Jane Smith".
- MS, DR and MX in capitals are often abbreviations: Microsoft, disaster recovery and mail records. After these, only a word in capitals counts as a name, so "DR Smith" is missed and "Dr Smith" and "DR SMITH" are caught.
- An IT term in capitals that is not on the list in `index.js`, such as "MS CRM", is taken for a name.

## Tests

`npm test`. A change here also runs the checks of the toolkits that use the package. When another toolkit starts to use it, add `packages/record-helpers/**` to the paths in that toolkit's workflow.
