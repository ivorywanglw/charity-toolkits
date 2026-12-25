# Toolkit 1: Place, Partnerships & Funding

For a small charity that asks "who would fund this, who could we do it with, and what does our area need?" It works from public registers and open data. Nobody signs in, and it stores no personal data.

| Screen | What it does |
| --- | --- |
| **Funding** (opens first) | Compares your project with each programme's published rules and shows which rule fails. A verification board records what you have confirmed with each funder, exports deadlines to a calendar and saves confirmed facts for the other toolkits. |
| **Partners** | Puts any number of charities side by side, counts trustees they may share without naming them, and writes a neutral summary by fixed rules. |
| **Area picture** | A map with layers you switch on and off: local need, charities from your search, services in public directories, places nearby, and boroughs where need outruns provision. Click a borough, ward or neighbourhood for its figures. |

The search bar at the top (issue, charity number, postcode, size) follows you between the three screens, and the address holds the whole search, so a link reproduces it. Saved workspaces, the shortlist and the board stay in your browser.

## What it cannot tell you

- **A match is not eligibility.** It is a reason to read the funder's page. Web results are always labelled "Verification still needed".
- **Reviewed programme rules expire after 14 days.** After that they no longer count as a pass or a fail, and the screen says so. Someone has to read the funders' pages again: see [docs/funders.md](docs/funders.md#reviewing-current-programmes).
- **Need figures cover London only.** Past grants and the register search cover the UK. Past grants leave out funders that do not publish: see [the data note](static/funding/README.md).
- **Few areas publish service directories** in the Open Referral UK format. "No feed here" does not mean "no services".
- A registered address is not where a charity works. Missing data is shown as missing, never as zero.

## Run it

You need Node 22.12 or later and pnpm 10.28.0.

```sh
pnpm install
pnpm dev          # http://localhost:5173
pnpm check        # types
pnpm test:unit && pnpm test:funding && pnpm test:funding-data
pnpm test:e2e     # builds the app and tests it in a browser, with invented data and no network
```

Run `pnpm exec playwright install chromium firefox webkit` once. If Chromium is already installed, you can set `E2E_CHROMIUM` to its path. Add `--project=chromium` to test in one browser.

The development server of SvelteKit 3.4 answers a redirect with an error page. The built app does not, so check old addresses such as `/funders` with `pnpm preview`.

Both keys are optional. Put them in `.env.development.local`, which Git ignores, or in a Worker secret.

| Variable | What it adds |
| --- | --- |
| `TAVILY_API_KEY` | A web search for more programmes |
| `OPENROUTER_API_KEY` | A language model, instead of fixed rules, for the partnership summary. `OPENROUTER_MODEL` picks the model |

## How it is built

SvelteKit 3, Svelte 5, TypeScript and Leaflet, on Cloudflare Workers.

| Folder | What is in it |
| --- | --- |
| `src/routes/(toolkit)/` | The three screens, `/sources` and `/settings` |
| `src/lib/workspace/` | Search bar, shortlist, saved workspaces, and where old links lead now |
| `src/lib/funding/` | Rule checks, verification board, calendar and exchange file |
| `src/lib/partners/`, `src/lib/collaborate/` | Comparison table and the partner fit rules |
| `src/lib/place/` | Map layers (`modes/`), area figures (`dossier/`), loaders and sources |
| `src/lib/oruk/` | Reader for Open Referral UK v3 services, and the list of feeds |
| `src/lib/server/` | Calls to the register, funders' pages and service feeds |
| `static/place/` | Open data for London, exported by `scripts/place/` |

Colours, type and common components come from [`packages/toolkit-style`](../../packages/toolkit-style). Exported facts follow [`packages/exchange-format`](../../packages/exchange-format).

## Put it online

`wrangler.jsonc` holds a placeholder database ID. Create your own Cloudflare D1 database, put its ID there, then run `pnpm build && pnpm exec wrangler deploy`. Without grant history in the database, the app reads the bundled London copy. This repository does not deploy by itself.

## Data sources

| Source | Used for | Key |
| --- | --- | --- |
| [OpenCharities](https://opencharities.uk/data) | Register search and charity details | None |
| [Postcodes.io](https://postcodes.io/) | Turning postcodes into points | None |
| [Open Referral UK](https://openreferraluk.org/) feeds | Services | None |
| [360Giving](https://www.360giving.org/) | Past awards | None |
| [Tavily](https://tavily.com/), [OpenRouter](https://openrouter.ai/) | Optional web search and summary | Yours |
| Esri World Street Map or OpenStreetMap | Map background | None |

### Place data (London)

Exported to `static/place/` by `scripts/place/`. Each layer and value in the app carries its own source, date and licence.

| Publisher | Licence |
| --- | --- |
| Office for National Statistics (Open Geography Portal, Nomis) | OGL v3.0 |
| Charity Commission for England and Wales; postcodes.io (ONS Postcode Directory) | OGL v3.0 |
| Ministry of Housing, Communities and Local Government; Department for Work and Pensions; Department for Education; Department for Transport; Department for Energy Security and Net Zero | OGL v3.0 |
| NHS England; Care Quality Commission | OGL v3.0 |
| UK Charity Activity Tags (UK-CAT) | CC BY 4.0 |
| Open Sessions; Sport England | CC BY 4.0 |
| OpenStreetMap contributors | ODbL 1.0 |
| Overture Maps Foundation | CDLA-Permissive-2.0 |
| 360Giving GrantNav (data published by each funder) | CC BY 4.0, plus each publisher's own licence. Some chose CC BY-SA 4.0, so share the combined files under that |

Attribution: contains public sector information licensed under the Open Government Licence v3.0. Contains OS data © Crown copyright and database right. Map data © OpenStreetMap contributors, available under the Open Database Licence. Includes data from Overture Maps Foundation.

Directories without an open licence (for example the Kingston and Hounslow service directories) are not included.

## Browsers

The browser tests run in Chromium, Firefox and WebKit. WebKit is the engine behind Safari, not Safari itself, and nobody has yet checked this toolkit on a Mac or an iPhone.

Safari deletes what a site has saved after [seven days of using Safari](https://webkit.org/tracking-prevention/) without a click or a key press on that site. That includes the board and saved workspaces, and the app cannot yet save a copy of either. The file it downloads holds only confirmed facts.

## Privacy

- Use public information only. Never enter personal data or casework.
- Trustee names are compared on the server and thrown away. Only counts reach the browser.
- The funding board and saved workspaces stay in the browser. The server sees a search, a shortlist (to compare trustees or draft a summary) and the amount and country of a web search, and stores none of them.
- With `TAVILY_API_KEY` set, the web search sends the issue, area, country and amount to Tavily. If nobody typed an issue, it sends the register's description of the charity, which may name it. The database keeps the pages found, under a one-way hash of the request, and deletes them at the first search after seven days.
- With `OPENROUTER_API_KEY` set, the summary sends the issue, the charity's name and the public facts about up to six shortlisted charities to OpenRouter. Each key is limited to 30 calls an hour, counted in the database. Without a database the AI summary stays off.

## Origin and credits

This project started at **Charity Tools Hack Day #1** on 4 December 2026 as [poteris-hackday-projects/hd1-charity-toolkit](https://github.com/poteris-hackday-projects/hd1-charity-toolkit). That repository stays the hack-day version. It was then developed as [charity-partnership-finder](https://github.com/ivorywanglw/charity-partnership-finder) and is now Toolkit 1 of this repository, maintained by Lingyi Wang ([@ivorywanglw](https://github.com/ivorywanglw)). It is not affiliated with or endorsed by Poteris or the hack-day organisers.

Contributors to the hack-day version:

- Sagar Gondaliya ([@sagar-gondaliya](https://github.com/sagar-gondaliya))
- Varvara Mikhailova ([@nolongerlaugh](https://github.com/nolongerlaugh))
- Peyman ([@peymanity](https://github.com/peymanity))
- Lingyi Wang ([@ivorywanglw](https://github.com/ivorywanglw))

The commit history came with it, so every contribution stays attributed. Thanks to Poteris for running the hack day and its infrastructure.

## Licence

GNU Affero General Public License v3.0 or later: see [`LICENSE`](./LICENSE). Copyright in each contribution stays with its author. If you run a changed version as a network service, you must offer its users the source code. Nothing outside this folder may import from it.

The app also ships the shared look from `packages/toolkit-style`: CSS and drawing under Apache-2.0, the Outfit and Libre Baskerville fonts under the SIL Open Font License 1.1, and icons from Tabler Icons under the MIT licence.
