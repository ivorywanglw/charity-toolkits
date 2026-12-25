# pilos.exchange/0.1 (draft)

One JSON file format that all four charity toolkits can export. It is a proposal: Pilos Core has no importer for it yet.

Files: `pilos-exchange-0.1.schema.json` (JSON Schema 2020-12) and `example.json` (invented data). Validate with Ajv's 2020 build plus `ajv-formats`.

**Do not label a file `pilos.commitments/1`.** Core already uses that name for the file its extraction model writes. That format rejects unknown fields and has no owner, state or visibility.

| Record | Use it for | Example |
|---|---|---|
| `commitment` | One party owes another a result | A charity will run 12 lunch clubs by 31 March |
| `chain_event` | A step on a commitment | Progress reported |
| `statement` | Any other checked fact | `metric.sessions_run = 11`, `control.backup_restore_test = false` |

Words follow the Pilos glossary, not the plan's draft: `debtor` for giver, `creditor` for receiver, `consequent` for obligation, `antecedent` for condition, `evidence` for source_refs, `state` for verification_status.

Rules

1. Every record needs evidence: a source and the exact words or cell value. For something a person typed in, use a `form_entry` source and quote what they typed. A `withdrawn` record may have none. Never quote words that a person deleted, and leave its values null.
2. `confirmed` means a person at the charity checked the record. It is not permission to share it, and it is not a Pilos Decision. An importer should treat every record as a candidate.
3. `visibility` is a label, not a permission. Default to `owner`. Exporting a file sends nothing to anyone.
4. Never edit an exported record. Write a new one with `supersedes` set to the old ID. A completion may name a commitment that was sent in an earlier file, so an importer should keep the IDs it has seen.
5. Use random UUIDs. Name organisations and roles, never people. The schema cannot detect a person's name, so the toolkit must check.
6. The six `event` values are the ones Core accepts today. Core has no "accepted" event yet.
7. Attribute names start with the toolkit's own area, such as `metric.`, `service.`, `governance.`, `control.` or `tool.`.

## Using it

This folder is the only copy. Add it to a toolkit with `"exchange-format": "link:../../packages/exchange-format"` in `package.json`, then import `exchange-format/schema`. It must not depend on any toolkit.

Licence: Apache-2.0 (provisional). See [LICENSE](LICENSE).
