# Third-party notices

The code and our own wording in this folder are under the Apache License 2.0 (see [LICENSE](LICENSE)). The material below keeps its own licence.

## Charity Commission guidance

`data/guidance.json` and `data/raw/` hold text from 19 GOV.UK pages by the Charity Commission for England and Wales. It is Crown copyright, used under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Anyone who reuses it must keep this line:

> Contains public sector information licensed under the Open Government Licence v3.0.

The Charity Commission has not endorsed this toolkit.

## trustee-guide

`data/ingest_guidance.py`, the section ids in `data/guidance.json`, and the first version of the duty titles, duty summaries and new-trustee checklist come from [trustee-guide](https://github.com/geocontrol/trustee-guide), made at Charity Tools Hack Day #1.

> MIT License
>
> Copyright (c) 2026 Mark Simpkins
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Not included

The [Charity Governance Code](https://charitygovernancecode.org/) is "All rights reserved". This toolkit names its eight principles and links to it. It does not copy the Code's text.

## Packages

The built site includes Svelte, SvelteKit, Papa Parse and Tabler Icons (MIT) and the typefaces Outfit, Libre Baskerville and Atkinson Hyperlegible Next (SIL Open Font License 1.1, with the licence texts in `packages/toolkit-style/fonts/`).

The tools used to build and test it are not part of the site. They are under the MIT, Apache-2.0, BSD-3-Clause, ISC and MPL-2.0 licences. `pnpm licenses list` shows each one.
