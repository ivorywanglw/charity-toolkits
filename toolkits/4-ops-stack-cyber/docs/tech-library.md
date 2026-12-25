# Tech Library

The data lives in [`data/`](../data), and [`data/SOURCES.md`](../data/SOURCES.md) says where it comes from, how to read an offer and how to update one. Read that before you change an entry.

- The app reads `data/tech-library.json` and `data/support-dates.json`. Types and matching rules are in `src/lib/tech-library.ts`.
- The built site serves the library at `/tech-library.json` for other tools to read.
- `node data/scripts/check-data.mjs` checks both files. CI runs it.

## Peer reports

`peerReports` is empty because no charity has contributed yet. Do not fill it with examples or estimates. A report holds facts in bands (`PeerReport` in the types) and no charity or person's name. How contributions are checked is still undecided.
