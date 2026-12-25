import { describe, expect, it } from 'vitest';
import { breakdownRows, problemWith, type BreakdownFigure } from '../src/lib/figures';
import { LEFT_OUT, agesForNextTime, groupRows, groupedBy, readGroups } from '../src/lib/grouping';
import type { Source } from '../src/lib/table';
import { breakdown, cells, source } from './helpers';

const none = new Map<number, string>();

/** The figure’s rows as “label: number”. */
function rowsOf(file: Source, range: string, wanted: string[], placed = none) {
	const chosen = cells(range);
	const { groups } = groupRows(chosen, file, 'people', wanted, placed);
	const figure: BreakdownFigure = { ...breakdown('f', range), groups };
	return breakdownRows(figure, file).map(
		({ label, reading }) => `${label}: ${reading.kind === 'number' ? reading.value : reading.kind}`
	);
}

describe('a funder’s groups', () => {
	const ages = source('Age,People\n0-10,40\n11-15,30\n16-17,13\n18+,25\nNot known,2\nTotal,110');

	it('are read one from each line, without bullets or a total', () => {
		expect(readGroups('• 0 to 15\n\n - 16 to 24\n25+\n25+\nTotal\n')).toEqual({
			wanted: ['0 to 15', '16 to 24', '25+'],
			totals: ['Total']
		});
		expect(readGroups('-5 to 0').wanted).toEqual(['-5 to 0']);
	});

	it('are filled from whole rows, and everyone chosen is still in the table', () => {
		expect(rowsOf(ages, 'B2:B6', ['Under 16', '16 to 24', '25 and over'])).toEqual([
			'Under 16: 70',
			'16 to 24: blank',
			'25 and over: blank',
			'Not stated: 2',
			`${LEFT_OUT}: 38`
		]);
		const { groups } = groupRows(cells('B2:B6'), ages, 'people', ['Under 16'], none);
		expect(groups.flatMap((group) => group.cells)).toHaveLength(5);
	});

	it('say why a group is empty, and who is in none of them', () => {
		const { groups } = groupRows(cells('B2:B6'), ages, 'people', ['Under 16', '16 to 24'], none);
		expect(groups[1]).toEqual({
			label: '16 to 24',
			cells: [],
			note: 'The file counts “18+” as one group, and it cannot be split.'
		});
		expect(groups.at(-1)!.note).toContain('“18+” is not wholly inside one');
	});

	it('ask where a name belongs that is not in the list, and keep the question open', () => {
		const file = source('Ethnicity,People\nWhite,40\nLatin American,12\nBlack,9');
		const wanted = ['White', 'Black', 'Any other ethnic group'];
		const ask = (placed: ReadonlyMap<number, string>) =>
			groupRows(cells('B2:B4'), file, 'people', wanted, placed).asked;
		expect(ask(none)).toEqual([
			{ part: 1, name: 'Latin American', why: expect.any(String), answer: null }
		]);
		expect(ask(new Map([[1, wanted[2]!]]))[0]!.answer).toBe(wanted[2]);
		expect(ask(new Map([[1, LEFT_OUT]]))[0]!.answer).toBe(LEFT_OUT);
		expect(ask(new Map([[1, 'A group no longer asked for']]))[0]!.answer).toBeNull();
		expect(rowsOf(file, 'B2:B4', wanted, new Map([[1, wanted[2]!]]))).toEqual([
			'White: 40',
			'Black: 9',
			'Any other ethnic group: 12'
		]);
	});

	it('refuse rows that would count people twice, or that cannot be added', () => {
		const problem = (text: string, range: string, wanted: string[]) =>
			groupRows(cells(range), source(text), 'people', wanted, none).problem;
		const twice = 'Age,People\nUnder 18,50\n11-17,20\n18+,30';
		expect(problem(twice, 'B2:B4', ['Under 18', '18+'])).toContain('cover some of the same people');
		const tables = 'Age,People\nUnder 18,50\n18+,20\nUnder 18,30\n18+,9';
		expect(problem(tables, 'B2:B5', ['All ages', '18+'])).toContain('more than once');
		const across = 'Measure,0-17,18+,Total\nPeople,50,20,70';
		expect(problem(across, 'B2:D2', ['0-17', '18+'])).toContain('includes a total');
		const rates = 'Age,Percentage of people\n0-10,40\n11-17,30\n18+,30';
		expect(problem(rates, 'B2:B4', ['Under 18', '18+'])).toContain('cannot be added');
		expect(problem('Age,People\n0-10,4\n11+,3', 'B2:B3', ['5 to 9'])).toContain('None of these');
		expect(problem('Age,People\n0-10,4\n11+,3', 'B2:B3', ['0-10'])).toBeNull();
	});

	it('are not offered for rows that divide people some other way', () => {
		expect(groupedBy(cells('B2:B6'), ages)).toBe('age');
		expect(groupedBy(cells('B2'), ages)).toBeNull();
		const wide = source('Age,Women,Men\n0-10,20,20\n11+,30,30');
		expect(groupedBy(cells('B2:C3'), wide)).toBeNull();
		expect(groupedBy(cells('B2:B3'), source('Area,People\nEast,20\nWest,30'))).toBeNull();
		const ethnic = source('Ethnicity,People\nIndian,20\nIrish,30\nSomewhere else,2');
		expect(groupedBy(cells('B2:B4'), ethnic)).toBe('ethnicity');
	});

	it('never add percentages', () => {
		const file = source('Age,Share\n0-10,40%\n11-17,30%\n18+,30%');
		const { groups } = groupRows(cells('B2:B4'), file, 'other', ['Under 18', '18+'], none);
		const figure = { ...breakdown('f', 'B2:B4', 'other'), groups };
		expect(problemWith(figure, file)).toContain('Percentages');
	});

	it('give the ages to count in next time, for every funder so far', () => {
		const { groups } = groupRows(cells('B2:B6'), ages, 'people', ['Under 18', '18+'], none);
		const figure = { ...breakdown('f', 'B2:B6'), groups };
		expect(agesForNextTime(['Under 16', '16 to 24', '25+'], [figure])).toEqual([
			'0-15',
			'16-17',
			'18-24',
			'25+'
		]);
	});
});
