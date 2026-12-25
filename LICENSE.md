# Licences

This repository holds several works under different licences. The `LICENSE` file in each folder applies to everything in that folder.

| Path | Licence |
| --- | --- |
| `toolkits/1-place-partnerships-funding/` | AGPL-3.0-or-later |
| `toolkits/2-evidence-impact-listening/` | Apache-2.0 (provisional) |
| `toolkits/3-board-assurance-knowledge/` | Apache-2.0 (provisional) |
| `toolkits/4-ops-stack-cyber/` | Apache-2.0 (provisional) |
| `packages/*/` | Apache-2.0 (provisional) |
| Files at the root, `scripts/` and `.github/` | Apache-2.0 (provisional) |

"Provisional" means the maintainer has not yet made the final choice for new code.

## Which way code may flow

- Toolkit 1 may use the Apache-2.0 code in this repository.
- Nothing outside Toolkit 1 may import, copy or bundle code from Toolkit 1. Doing so would bring that code under the AGPL.
- Toolkits may exchange data files in the shared format. Reading a file that another toolkit wrote is not a code dependency.

`scripts/check-licences.mjs` checks the folder licences and looks for imports that cross this line. It cannot detect copied code, so reviewers still need to look for that.

Third-party data and content keep their own licences. The fonts in `packages/toolkit-style/fonts/` are under the SIL Open Font License 1.1, and the icons in `packages/toolkit-style/icons/` are under the MIT licence. Each toolkit's README lists them.
