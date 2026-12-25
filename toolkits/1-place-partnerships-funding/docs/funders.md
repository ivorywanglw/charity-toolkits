# Funding: how it works and how to keep it current

The Funding screen compares a project with programme rules that a person has read on the funder's own page. It also shows which funders have supported similar charities. It does not train a model or predict success.

## Parts

| Part                                                                    | Where                                                               |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Rule checks                                                             | `src/lib/funding/matching.ts`, `programme-conditions.ts`            |
| Reviewed programmes                                                     | `src/lib/data/opportunities.json`                                   |
| Verification board, calendar and exchange file                          | `src/lib/funding/board.ts`, `deadlines-ics.ts`, `board-exchange.ts` |
| Awards to similar charities                                             | `src/lib/funding/peer-awards.ts`, from `static/funding/`            |
| What each funder usually gives, and what the register says about it     | `src/lib/funding/funder-facts.ts`, from `static/funding/`           |
| How the award files are built, and why each source was kept or left out | `scripts/data/README.md`                                            |
| Web search                                                              | `src/lib/server/live-funding.ts`                                    |

Register numbers such as `ew/302947`, `sc/SC012345` and `ni/100123` become `GB-CHC-302947`, `GB-SC-SC012345` and `GB-NIC-100123` before they are joined to award data. The join never uses a charity's name.

## Programme matching

The purpose comes from the search bar. Amount, cost, focus, start date, country and income are optional,
and each answer lets one more rule be checked.
`src/lib/funding/matching.ts` produces a pass, mismatch or unknown for each checked condition:

- A confirmed mismatch puts a programme in **Ruled out**, regardless of peer support.
- **Probably not** holds programmes that broke a rule when it was last read, or whose local area does not
  seem to cover the postcode.
- **Could fit** means the basic checked fields match; the full eligibility review is still required.
- Missing or ambiguous rules produce **To check**, never an assumed pass or rejection.

The catalogue's optional `conditions` object stores source-backed total/annual/typical amount bounds,
country coverage, allowed/excluded cost categories, focus, income thresholds and lead times. Annual
or typical grant amounts are not hard limits on the total request. A minimum application lead time
can rule out a start date; an indicative decision time only prompts a check. A start date that has
passed counts as not known. `area` names the regions or districts a funder is limited to, and is compared
with the postcode's; an area that has only a name always prompts a check. Applicant legal form, beneficiary requirements and other unstructured restrictions remain visible
in `toConfirm`. After an out-of-date review the old rules are shown as something to check again, and
neither pass nor rule out a programme. A closed programme is set aside.

Results sort by match category, current open status, purpose word overlap, checked matches, supported
peer count, then programme ID. `purpose.ts` counts distinct shared terms from programme titles,
non-exclusion eligibility clauses and reviewed focus labels. A small explicit English synonym map
connects terms such as football to sport; repeated words do not increase the score. Cards show the
terms used. This is a lexical baseline, not a trained model or an eligibility check, and it does not
interpret negation or full sentence meaning. No match leaves the other checks and programmes visible.
Purpose does not override mismatches or change the checked project focus. The planner requests up to
300 historical funder candidates before matching programmes;
the independent API retains its five-funder default. Peer evidence is funder-level and does not prove
eligibility for a particular programme. No success probability or model performance is claimed.

A request more than twice the top of the funder's usual awards, or less than half of the bottom, adds one
question, **Usual award**. The usual range is the middle half of the awards that the funder published in the last
five years, and it comes from the whole funder, not one programme. It is asked only when the programme's own
limits do not settle the amount, and it never rules a programme out.

## Live opportunity discovery

The web search is a button of its own under the reviewed programmes. It uses the purpose (or, without one, the
register's description of the charity), country, optional town or region, and amount. The amount only words the query. Every result carries
"Verification still needed", and a result that a reviewed programme already covers is left out. If the
search fails or has no key, the reviewed programmes stay as they are.

Get a [Tavily API key](https://app.tavily.com), add `TAVILY_API_KEY=...` to the gitignored
`.env.development.local`, and restart the dev server if it does not reload automatically. For a
hosted app, add it as a Worker secret.
`src/env.ts` declares it as an optional runtime private variable; the API key is never sent to the
browser. Local configuration does not configure production. This feature does not require an LLM key.

```http
POST /api/funders/live
Content-Type: application/json

{"purpose":"Football sessions for disadvantaged young people","country":"England","area":"London","amount":8000}
```

One discovery run makes two parallel [Tavily Search](https://docs.tavily.com/documentation/api-reference/endpoint/search)
calls, each with basic depth and up to eight results: one restricted to known funder websites and the
government grants service, and one broader search that also allows new websites. Results are deduplicated,
social/donation/history/parliamentary sources are filtered, and each hostname is capped at two results.
The shortlist reserves room for three known/government sources and two discoveries, filling unused slots
from the remaining results. Up to five source URLs are read in one
[Extract request](https://docs.tavily.com/documentation/api-reference/endpoint/extract).
Only fixed Tavily endpoints receive the key. Returned URLs must be public HTTPS URLs. Source text is
rendered as text, with no external HTML or model-generated answer execution.

Cards distinguish known funder domains, government domains and newly discovered sites whose publisher
needs checking. A known domain does not verify the individual programme. A successful page read shows
the retrieval time and short excerpts about application windows, amounts or eligibility, where found.
These are text excerpts, not parsed current deadlines or hard amount limits. **Application window not
confirmed** remains explicit: old open wording, a search snippet, or HTTP 200 never establishes that a
round is open today. A failed read leaves a source link and search excerpt, without fabricated facts.
Discovery uses the provider's search index, which may contain older pages. A source retrieval time is
not its publication or last-update date, and does not promise complete coverage or current eligibility.

The module creates only `funder_live_search_cache` and `funder_live_search_usage` in the app's D1 DB.
Cache keys hash the normalized input plus the query-version identifier. Complete searches are reused
for 12 hours, partial searches or reads for 15 minutes. If a refresh fails, results at most seven days old can be
returned with an explicit stale notice and their original timestamps. Older rows are deleted at the start
of the next search. Source URLs and short excerpts are stored. API keys, full pages and what the person
asked are not. Users should describe public charitable work, not private beneficiary records.

An atomic, site-wide guard allows 30 uncached discovery attempts per UTC hour (each up to two Search
calls and one Extract call). Identical concurrent
requests in one Worker instance share a request; requests in different instances still count against
the shared limit. Cached hits do not consume that allowance. Timeouts and provider limits return a
plain error, or a labelled fallback. Missing credentials do not stop the reviewed catalogue or peers.
A web search never changes the reviewed programmes or the award history.

## Historical funding API

Other frontends can call the independent endpoint:

```http
POST /api/funders
Content-Type: application/json

{
  "charityId": "GB-CHC-302947",
  "peerIds": ["GB-CHC-1202180", "GB-CHC-303145", "GB-CHC-1123902", "GB-CHC-1190960", "GB-CHC-1164277"]
}
```

`charityId` is optional. `peerIds` must contain 1–30 organisation identifiers. The response includes
`funders`, their `peerCount`, one latest award per supported peer in `evidence`, reviewed
`opportunities`, `matchedPeerIds`, `observedThrough`, and `existingFundersExcluded`.
Invalid input returns 400; unavailable history returns 503; no matching funding is a successful
response with an empty funder list. No private charity or applicant information is required.

The baseline counts one supported peer per funder in the last five years of the observed history.
Repeated grants and larger amounts do not multiply votes. Ties use the latest award date, then
funder ID. If the target charity is known, its existing funders are excluded using all available
history, including older awards and currencies. Recommendations use GBP awards. This is evidence
for investigation, not a calibrated prediction or proof that a charity is eligible to apply.

The **Past awards** tab, which appears only when D1 holds the award library, and `GET /api/grants?q=boxing&year=2025&page=1` cover all valid organisation
recipients in the London GrantNav export, including recipients outside the old London youth cohort.
It is not complete UK grant coverage. Full-text searches are literal words, not SQL/FTS expressions.
The library preserves multiple currencies and source attribution per award.

## Loading single awards

The files in `static/funding/` cover charities in all four UK nations, as totals for each funder and charity.
`scripts/data/README.md` says how to rebuild them. To search single awards as well, load the London export into D1
with Python 3.11 or later:

```sh
python3 scripts/refresh_funder_data.py --output data/snapshots/UNIQUE_RUN_ID
python3 scripts/import_funder_snapshot.py data/snapshots/UNIQUE_RUN_ID --local
```

The first command downloads the regional 360Giving export, checks its row count against the official
summary and builds a snapshot. The second checks the snapshot's checksums, loads it into versioned tables
and then switches to it, so a failed import changes nothing. It keeps the previous version for rollback.
`--remote` writes to the deployed database.

## Reviewing current programmes

The reviewed programmes are in `src/lib/data/opportunities.json`. After 14 days without a review, a
programme's rules stop counting as a pass or a fail and the screen shows **Needs a fresh check**, even when
its recorded deadline has passed, because the funder may have opened a new round. Within the 14 days, a
recorded deadline closes a programme at that moment.

`pnpm funding:check` looks for each quotation, word for word, on the funder's page and lists what must be
read again: words that are gone, deadlines that have passed and reviews of open programmes that are running
out. For words that are gone it also shows the closest wording now on the page. It exits with 1 when any of
these is found. Pages it cannot read are listed without failing the check, because some funders turn away
automatic readers; open those by hand. GitHub runs it every Monday and on any change to the list, in
`.github/workflows/toolkit-1-programmes.yml`.

For each programme on the list:

1. Read the funder's page and guidance.
2. Update the status, amounts, eligibility, deadline and the `conditions` that matching uses. Leave a rule
   unknown when the page does not settle it.
3. Copy the words that settle the status into `quotes`, exactly as the funder wrote them, with the most telling
   first. The screen shows the first one beside the review date.
4. Set `reviewedAt` to the day you read the page.

Words that are still on the page do not prove that a programme is open. When nobody can confirm that it is, set the
status to `unknown`. Never renew a review date without reading.

## If a refresh fails

The app keeps serving the previous snapshot. To go back to an older one, check that snapshot's manifest
first, then point the app at its table. The importer refuses to replace newer data with older data. An old
award date does not prove that we could have seen the award on that date.
