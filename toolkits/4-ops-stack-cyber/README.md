# IT check-up (Toolkit 4: Ops, Stack & Cyber Readiness)

Helps a small charity with no IT staff find out whether its IT supplier is doing the basics.

The person who looks after IT asks the supplier six plain questions, compares each reply with a good answer and the red flags, and prints a summary for trustees. Two smaller tools sit beside that:

| Tool                     | What it does                                                                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Software list            | Shows renewals, tools that may do the same job, unused seats, charity prices and software that no longer gets security updates. Reads a CSV. Uses the [Tech Library](docs/tech-library.md). |
| Suspicious message check | Six questions for anyone on a shared inbox, ending in what to do next.                                                                                                                      |

It is a static site. There is no server, account or AI. What people type is kept in their browser's `localStorage`, and the page's content security policy blocks requests to any other site. `Your data` makes backups and exports records in the shared [exchange format](../../packages/exchange-format).

## Run it

```bash
pnpm install
pnpm dev            # development
pnpm build          # writes the site to build/
pnpm check          # types
pnpm test           # rules and data
pnpm test:e2e       # browser tests, including accessibility
```

`pnpm test:e2e` needs Chromium: run `pnpm exec playwright install chromium`, or set `CHROMIUM_PATH` to one you have. To serve the site from a sub-folder, build with `BASE_PATH=/folder`.

## Where things are

- `src/lib/data/questions.json`: the supplier questions
- `data/`: the Tech Library, support dates and test spreadsheets, with [their sources](data/SOURCES.md)
- `src/lib/scam.ts`: the message check and all its rules
- `src/lib/software.ts`, `csv.ts`: the software list
- `src/lib/summary.ts`: the trustee summary
- `src/lib/state.ts`, `store.svelte.ts`: saved data, and how it is checked when read back
- `src/lib/exchange.ts`: the export

## Known limit

If someone deletes or clears a fact after an export, the next export leaves it out and does not mark it as withdrawn. The exchange format wants a quote on a withdrawn record, and this app does not keep words that a person has deleted. The export page says so.

## Not in this version

- NCSC digests, a Cyber Essentials readiness comparison and an online-abuse record.
- Supplier accounts. Supplier Check-Up lets a supplier answer once for many charities, but it has no sign-in yet, so this toolkit reuses its questions and not its server.

## Licence

Apache-2.0 (provisional). See [LICENSE](LICENSE), and [NOTICE.md](NOTICE.md) for the parts that come from Supplier Check-Up under MIT.
