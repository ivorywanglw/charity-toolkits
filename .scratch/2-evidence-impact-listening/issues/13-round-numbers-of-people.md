# 13: Round numbers of people in everything that leaves the page

**What to build:** A funder who compares reports, corrected files and tables that nobody expected to be compared still cannot work out a small group, because every number of people is rounded to the nearest 5.

**Blocked by:** 02

**Status:** resolved

- [x] Reports, copied answers, Word, PDF and the data file print numbers of people, attendances and volunteers rounded to the nearest 5. Percentages and differences are worked out from the rounded numbers.
- [x] Each of them says that these numbers are rounded, so that a funder does not take 50 for an exact count.
- [x] The person who has the file still sees the exact number beside the printed one, and is told when rounding moves a percentage by more than 2 points.
- [x] Typing an exact number that a report rounds is flagged.
- [x] Changing one constant prints exact numbers again.
- [x] The random attack on files that are renamed, corrected and hidden finds no small number in what is printed.

## Comments

- Withholding alone kept missing cases, because it has to foresee what a reader compares. In the same 9,130 random sequences, with files corrected and renamed between reports, it left 86 ways to work out a small number. Rounding the same reports left none. This is evidence and not proof.
- Rounding instead of withholding is not enough. When only counts from 1 to 4 were withheld and the rest rounded, 1 to 6% of small sets of tables still gave one away. So the withholding rules stay underneath.
- Public bodies do the same. [HESA](https://www.hesa.ac.uk/node/6205) rounds every count to the nearest 5. [NHS England](https://digital.nhs.uk/data-and-information/data-tools-and-services/data-services/hospital-episode-statistics/disclosure-control-methodology-for-hospital-episode-statistics-and-emergency-care-data-set) withholds 1 to 7 and rounds the rest. The [Government Analysis Function](https://analysisfunction.civilservice.gov.uk/policy-store/sdc-for-tables-produced-from-administrative-data/) says that rounding protects against comparison across linked tables, and that withholding does not.
- The cost is that a funder who asks for an exact count gets a rounded one. No charity has tried this yet, so [ticket 07](07-trial.md) should ask about it. `ROUND_TO` in `src/lib/figures.ts` turns it off.
- On the finished version, the attack ran 17,080 new sequences, two thirds of them with files that hide some numbers themselves. It found nothing in the rounded reports. The same reports with exact numbers gave a small number away 150 times.
- Both reviewers then built a report by hand that still gives a group of one away, when a table splits up several rows of another. Rounded numbers are ranges, and the ends of those ranges can meet. The page now recognises such a table when only one set of rows fits. What is left is for [ticket 14](14-ask-what-a-table-splits-up.md).
- In [Pull request 57](https://github.com/ivorywanglw/charity-toolkits/pull/57).
