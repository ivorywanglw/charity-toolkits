# IT check-up (Toolkit 4: Ops, Stack & Cyber Readiness)

Helps a small charity with no IT staff find out whether its IT supplier is doing the basics.

The person who looks after IT asks the supplier six plain questions, compares each reply with a good answer and the red flags, and prints a summary for trustees. Two smaller tools sit beside that:

| Tool                     | What it does                                                                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Software list            | Shows renewals, tools that may do the same job, unused seats, charity prices and software that no longer gets security updates. Reads a CSV. Uses the [Tech Library](docs/tech-library.md). |
| Suspicious message check | Six questions for anyone on a shared inbox, ending in what to do next.                                                                                                                      |

It is a static site. There is no server, account or AI. What people type is kept in their browser's `localStorage`, and the page's content security policy blocks requests to any other site. `Your data` makes backups and exports records in the shared [exchange format](../../packages/exchange-format).

## Run it

You need Node 22.12 or later and pnpm 10.

```bash
pnpm install
pnpm dev            # development
pnpm build          # writes the site to build/
pnpm check          # types
pnpm test           # rules and data
pnpm test:e2e       # browser tests, including accessibility
```

Before `pnpm test:e2e`, run `pnpm exec playwright install chromium firefox webkit`. If you already have Chromium, you can set `CHROMIUM_PATH` to it. To serve the site from a sub-folder, build with `BASE_PATH=/folder`.

## Where things are

- `src/lib/data/questions.json`: the supplier questions
- `data/`: the Tech Library, support dates and test spreadsheets, with [their sources](data/SOURCES.md)
- `src/lib/scam.ts`: the message check and all its rules
- `src/lib/software.ts`, `csv.ts`: the software list
- `src/lib/summary.ts`: the trustee summary
- `src/lib/state.ts`, `store.svelte.ts`: saved data, and how it is checked when read back
- `src/lib/charity-number.ts`: reads the charity's register number, which is optional and only goes into the export
- `src/lib/exchange.ts`: the export. A fact that was deleted or cleared since the last file is written as withdrawn, without its words

## Browsers

The browser tests run in Chromium, Firefox and WebKit. WebKit is the engine behind Safari, not Safari itself, and nobody has yet checked this toolkit on a Mac or an iPhone.

Safari deletes what a site has saved after [seven days of using Safari](https://webkit.org/tracking-prevention/) without a click or a key press on that site. Download a backup after each session.

To remove words from a backup, delete them in the toolkit and download a new one. Do not edit the file by hand. It has a checksum of the whole content, from which the words could be guessed, and after such an edit the next export replaces every record.

## Not in this version

- NCSC digests, a Cyber Essentials readiness comparison and an online-abuse record.
- Supplier accounts. Supplier Check-Up lets a supplier answer once for many charities, but it has no sign-in yet, so this toolkit reuses its questions and not its server.

## Licence

Apache-2.0. See [LICENSE](LICENSE), and [NOTICE.md](NOTICE.md) for the parts that come from Supplier Check-Up under MIT.
