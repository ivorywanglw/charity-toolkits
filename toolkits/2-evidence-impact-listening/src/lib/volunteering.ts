import {
	WAGE_YEARS,
	livingWage,
	timeUnit,
	wageYearFor,
	type WageYear
} from '../data/reference/rates';
import { namesOf, totalOf, type PricedHours, type TotalFigure } from './figures';
import { cellName, heading, readAt, rowLabel, type CellRef, type Source } from './table';

/** Finds an hourly rate for hours of volunteering, for the few funders who ask what they were worth. */

export interface Pricing {
	rates: PricedHours[];
	/** Hours that the file does not date, so a person has to say which year they were given in. */
	asked: { cell: string; name: string }[];
	/** Why the National Living Wage cannot be used for these hours. */
	problem: string | null;
}

/** Why these hours cannot have an hourly rate, whoever sets it. */
export function problemWithHours({ cells }: Pick<TotalFigure, 'cells'>, source: Source) {
	if (cells.some((ref) => timeUnit(namesFor(ref, source)) === 'other')) {
		return 'The file counts these in days or minutes, and an hourly rate is only for hours. Add the hours to your file, then replace it.';
	}
	const { value, unit } = totalOf({ cells }, source);
	if (unit !== null) return 'These are pounds or percentages, not hours.';
	return value > 0 ? null : 'There are no hours here to put a value on.';
}

/** True when nothing in the file says that these are hours, so the person has to. */
export function mightNotBeHours({ cells }: Pick<TotalFigure, 'cells'>, source: Source): boolean {
	return cells.some(
		(ref) => isNumber(ref, source) && timeUnit(namesFor(ref, source)) === 'unknown'
	);
}

/** Gives each cell the rate of its own year. `answers` has the first day of the year, by cell. */
export function atLivingWage(
	{ cells }: Pick<TotalFigure, 'cells'>,
	source: Source,
	answers: ReadonlyMap<string, string>
): Pricing {
	const names = namesOf(cells, source);
	const byYear = new Map<WageYear, CellRef[]>();
	const asked: Pricing['asked'] = [];
	const outside: string[] = [];
	cells.forEach((ref, i) => {
		const dated = wageYearFor(namesFor(ref, source));
		// An empty cell with a date gets its rate now, in case a later file fills it.
		if (typeof dated === 'string' && !isNumber(ref, source)) return;
		if (dated === 'no rate') {
			outside.push(`“${names[i]}”`);
			return;
		}
		const cell = cellName(ref);
		if (dated === 'no date') asked.push({ cell, name: names[i]! });
		const year =
			dated === 'no date' ? WAGE_YEARS.find(({ from }) => from === answers.get(cell)) : dated;
		if (year) byYear.set(year, [...(byYear.get(year) ?? []), ref]);
	});
	return {
		rates: [...byYear]
			.sort(([a], [b]) => a.from.localeCompare(b.from))
			.map(([year, cells]) => ({ ...livingWage(year), cells })),
		asked,
		problem:
			outside.length > 0
				? `This page has no rate for ${outside.join(', ')}. Use a rate from your funder instead.`
				: null
	};
}

export function atFunderRate(cells: CellRef[], pounds: number, from: string): PricedHours {
	return { pounds, basis: `a rate from ${from.trim().replace(/^from\s+|\.$/gi, '')}`, cells };
}

const namesFor = (ref: CellRef, source: Source) => [
	rowLabel(source, ref.row),
	heading(source, ref.col)
];

const isNumber = (ref: CellRef, source: Source) => readAt(source, ref).kind === 'number';
