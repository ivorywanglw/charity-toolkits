# Charity toolkits

Four open-source toolkits for UK charities, in one repository. Each toolkit has its own folder, runs by itself and can be used without the others.

| # | Toolkit | Folder | Licence | Status |
| --- | --- | --- | --- | --- |
| 1 | Place, Partnerships & Funding: what an area needs, who works there, who funds it | [`toolkits/1-place-partnerships-funding`](toolkits/1-place-partnerships-funding) | AGPL-3.0-or-later | Working app |
| 2 | Evidence, Impact & Listening: funder reports whose figures trace back to their source | [`toolkits/2-evidence-impact-listening`](toolkits/2-evidence-impact-listening) | Apache-2.0 | Working app, first version. It has [known limits](toolkits/2-evidence-impact-listening/README.md#small-numbers) in hiding small numbers |
| 3 | Board, Assurance & Knowledge: what trustees must do, what is expected and what the board decides, with review dates and an induction page | [`toolkits/3-board-assurance-knowledge`](toolkits/3-board-assurance-knowledge) | Apache-2.0 | Working app |
| 4 | Ops, Stack & Cyber Readiness: software, IT suppliers and cyber checks | [`toolkits/4-ops-stack-cyber`](toolkits/4-ops-stack-cyber) | Apache-2.0 | Working app, first version |

Shared code lives in [`packages/`](packages). All four can save records in one [exchange format](packages/exchange-format). No toolkit reads these files yet. [Identifiers](packages/identifiers) gives every toolkit the same way to name an organisation and a place. [Record helpers](packages/record-helpers) makes record ids, spots personal details where only a role belongs, and notices a saved copy that was edited by hand. [Toolkit style](packages/toolkit-style) gives them one look: colours, type, spacing and common components.

## Licences

**There is no single licence for this repository.** Each folder has its own `LICENSE` file, and that file applies. [LICENSE.md](LICENSE.md) explains the split and the one rule that protects it: nothing outside Toolkit 1 may import from Toolkit 1.

## Working on a toolkit

New work starts from a ticket. Specs and tickets are Markdown files in [`.scratch/`](.scratch), and `node scripts/tickets.mjs` lists what can start now. [How the tickets work](docs/agents/issue-tracker.md).

You need Node 22.12 or later and pnpm 10. There is no root install. Go into the toolkit's folder and follow its README. Each folder has its own `package.json` and lockfile.

- Keep changes inside your toolkit's folder, unless the change is to a shared package.
- Give each toolkit its own workflow in `.github/workflows/`, limited to its folder with `paths`. GitHub ignores workflow files anywhere else.
- Never commit secrets, personal data or real casework. Use made-up examples in tests.
- Run `node scripts/check-licences.mjs` before you push.

## Origin

Toolkit 1 began at Charity Tools Hack Day #1 (4 December 2026) and was imported with its full commit history from [charity-partnership-finder](https://github.com/ivorywanglw/charity-partnership-finder). Its contributors are credited in [its README](toolkits/1-place-partnerships-funding/README.md#origin-and-credits). This repository is not affiliated with the hack-day organisers.
