# Toolkit 3: Board, Assurance & Knowledge

A trustee often cannot tell what the law requires, what the regulator expects and what the board may choose for itself, or whether the charity's own rules are still current. This website answers those questions for charities in England and Wales.

| Page         | What it does                                                                                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rules        | 17 topics, such as paying trustees or safeguarding. Each sets "Must" beside "Expected" and the charity's own rules, with the Charity Commission's words under every line |
| Reviews      | One list of the charity's documents and decisions with their review dates, a calendar download, and a plan that spreads the reviews over twelve months                   |
| Induction    | One side of A4 for a new trustee, chair or treasurer                                                                                                                     |
| Your charity | Facts that decide which rules apply, a copy to save or restore, and an export for other tools                                                                            |

It is a static site. There is no server, login, tracking or AI. What a charity types stays in its browser until somebody saves a copy.

## Run it

You need Node 22.12 or later and pnpm 10.

```sh
pnpm install
pnpm dev
```

| Command         | Purpose                                                                                            |
| --------------- | -------------------------------------------------------------------------------------------------- |
| `pnpm test`     | Tests of the rules, schedule, records and export                                                   |
| `pnpm check`    | Types and Svelte warnings                                                                          |
| `pnpm build`    | Writes the site to `build/`, which any web host can serve. Set `BASE_PATH=/board` for a sub-folder |
| `pnpm test:e2e` | Browser, accessibility and print tests against `build/`, so build first                            |

Before the first browser test, run `pnpm exec playwright install chromium firefox webkit`.

## How a rule gets its label

`src/lib/rules/topics.ts` holds the rules. Each has our plain sentence, an exact quotation and the section it comes from.

- **Must** needs the word "must" in the quotation, and **Expected** needs "should". The Commission's guidance CC3 defines the first as a legal or regulatory requirement and the second as good practice it expects.
- The Commission's shorter guides do not define those words. A "must" from one of them needs a `caution`.
- **Yours** covers the governing document, which trustees must follow by law, and policies and decisions, which the board can change. The site keeps the two apart.

`src/lib/rules/validate.ts` checks all of this, and the build fails if a quotation is not in `data/guidance.json` word for word. No check can tell whether our plain sentence is a fair reading, so a person has to review every change to one.

The Charity Governance Code is "All rights reserved". Name its principles and link to it, but never copy its text.

## Update the guidance

`data/thresholds.json` holds the income and asset limits for examinations and audits, with the law behind each and ten worked examples.

`data/guidance.json` holds parts of 19 GOV.UK pages, copied on 25 December 2026. To refresh it:

```sh
python3 data/ingest_guidance.py refresh
pnpm test
```

The first command prints every section that changed. A failing test names each quotation that no longer matches. [data/README.md](data/README.md) says why each page is in or out.

## Records and privacy

- Records hold the names of documents and roles, never people. The forms refuse an owner that looks like an email address, a phone number or a titled name. They cannot recognise every name.
- The export uses [`pilos.exchange/0.1`](../../packages/exchange-format). It downloads a file and sends nothing. Every record is marked private to the charity.
- A changed record points back to the version it replaces. A finished review is exported as a claim that the planned one is complete. The records of a removed document are exported again as withdrawn, with no evidence and no values. A review that was exported as done stays, with its date but not the document's title. The browser remembers the ids of what was exported and whether each record has changed since. It keeps no text and no hash of it, because a short title can be guessed from a hash.
- To remove words from a saved copy, delete them in the toolkit and save a new copy. Do not edit the file by hand. It has a checksum of the whole content, from which the words could be guessed, and after such an edit the next export replaces every record.
- A restored copy may be older than this browser's last export. The next file then follows on from that export, so nobody meets a record that was already replaced.

## Browsers

The browser tests run in Chromium, Firefox and WebKit. WebKit is the engine behind Safari, not Safari itself, and nobody has yet checked this toolkit on a Mac or an iPhone.

- Safari deletes what a site has saved after [seven days of using Safari](https://webkit.org/tracking-prevention/) without a click or a key press on that site. Reviews are often a year apart, so save a copy after each visit and restore it at the next one.
- The induction page is laid out to fit one side of A4. Tests count the sheets in Chromium and Firefox, and measure the height in WebKit. Safari before 18.2 ignores the page's own margins, so it may need a second sheet.

## Limits

- England and Wales only, and not legal advice.
- The accounts check covers the Charities Act. It does not work out what company law, funders, a governing document or group accounts add.
- Review intervals are our suggestions, except the yearly ones for conflicts, money, risk and safeguarding.
- No charity has tested it yet.

## Licence

Apache-2.0, see [LICENSE](LICENSE). The guidance and the code we adapted keep their own licences, listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
