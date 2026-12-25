# Tech Library feed

`src/lib/data/tech-library.json` is the only copy of the library. The app reads it, and the built site serves the same data at `/tech-library.json`. Types and field notes are in `src/lib/tech-library.ts`, and `tests/data.test.ts` checks the file.

## Adding or correcting a tool

- Read the seller's own page before you write a `charityOffer`, and set `checked` to that day. Use `confirmed` only when the page states the offer, `ask` when a scheme exists but its terms are not published, and `none-found` when you looked and found nothing.
- Leave `charityOffer` as `null` when nobody has looked.
- List a job in `alsoIncludes` only if the tool's usual plans cover it.

## Peer reports

`peerReports` is empty because no charity has contributed yet. Do not fill it with examples or estimates. A report holds facts in bands (`PeerReport` in the types) and no charity or person's name. How contributions are checked is still undecided.
