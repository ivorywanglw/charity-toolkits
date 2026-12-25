import { describe, expect, it } from 'vitest';
import guidance from '../data/guidance.json';
import limits from '../data/thresholds.json';
import { dutiesFor, incomeBands, outcomeFor, type Limit } from '#lib/accounts/check.js';

/** The file's figures as one plain shape, because each entry has its own type. */
const duties: { source: { row: string }; periods: { any_of: Limit[] }[] }[] = limits.duties;

const pounds = (amount: number) => `£${amount.toLocaleString('en-GB')}`;

const OLD = '2026-09-29';
const NEW = '2026-09-30';

describe('dutiesFor', () => {
	it.each(limits.examples)(
		'$structure, income $income, assets $assets, year to $year_end',
		({ income, assets, year_end, duties: expected }) => {
			expect(dutiesFor({ yearEnd: year_end, income, assets })).toEqual(expected);
		}
	);
});

describe('incomeBands', () => {
	const shape = (yearEnd: string) =>
		incomeBands(yearEnd).map(({ over, assetsOver }) => [over, assetsOver]);

	it('changes with the limits on 30 September 2026, and asks about assets in one band only', () => {
		expect(shape(OLD)).toEqual([
			[0, null],
			[25_000, null],
			[250_000, 3_260_000],
			[1_000_000, null]
		]);
		expect(shape(NEW)).toEqual([
			[0, null],
			[40_000, null],
			[500_000, 5_000_000],
			[1_500_000, null]
		]);
	});

	it('gives one answer from the bottom of a band to its top', () => {
		for (const yearEnd of [OLD, NEW])
			for (const { over, upTo } of incomeBands(yearEnd))
				for (const assets of [0, Infinity])
					expect(outcomeFor({ yearEnd, income: over + 1, assets })).toBe(
						outcomeFor({ yearEnd, income: upTo ?? 1e12, assets })
					);
	});
});

it('holds the same figures as the Commission’s table', () => {
	const table = guidance.sections.find(({ id }) => id === 'accounts-limits#intro')!.text;
	for (const { source, periods } of duties) {
		const rows = table.split('\n').filter((line) => line.startsWith(`- ${source.row}.`));
		for (const [index, { any_of }] of periods.entries()) {
			const when = index === 0 ? 'before 30 September 2026' : 'on or after 30 September 2026';
			for (const { income_over, assets_over } of any_of) {
				const figures = [`Income over ${pounds(income_over)}`];
				if (assets_over) figures.push(`Assets over ${pounds(assets_over)}`);
				const wanted = `ending ${when}: ${figures.join('; and ')}.`;
				expect(rows.some((row) => `${row}.`.includes(wanted))).toBe(true);
			}
		}
	}
});
