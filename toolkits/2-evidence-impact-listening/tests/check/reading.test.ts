import { describe, expect, it } from 'vitest';
import { checkAdding, listsPeople } from '../../src/data/check';
import { findInRows, findInText } from '../../src/lib/identifiers';
import { heading, read } from '../../src/lib/table';
import { decideWithheld } from '../../src/lib/withholding';
import { breakdown, cells, project, source, total } from '../helpers';

describe('small numbers that a file already hides', () => {
	it.each([
		'<5',
		'< 5',
		'<=4',
		'≤4',
		'under 5',
		'Under five',
		'fewer than 5',
		'1-4',
		'1 – 4',
		'x',
		'supp.',
		'*'
	])('reads “%s” as hidden, and keeps the total from giving it away', (text) => {
		expect(read(text).kind).toBe('withheld');
		const table = source(`Area,People\nEast,12\nWest,${text}\nNorth,25\nTotal,40`);
		const figures = [breakdown('Areas', 'B2:B4'), total('All', 'B5')];
		const withheld = decideWithheld(project({ sources: [table], figures }), figures);
		expect(withheld.size).toBe(2);
	});

	it('does not take an age for a hidden number', () => {
		for (const text of ['Under 18', 'under 25', '11-16', '5-11'])
			expect(read(text).kind).toBe('text');
		const table = source('Area,Under 5,5 to 11\nEast,12,20\nWest,14,30');
		expect(table.headingRow).toBe(0);
		expect(heading(table, 1)).toBe('Under 5');
	});
});

/** Everything the page looks at before it lets a file in. */
const refused = (text: string) => {
	const file = source(text);
	const found = findInRows(file.rows, file.headingRow);
	return listsPeople(file) || found.some((f) => f.level === 'stop');
};
const asked = (text: string) =>
	(({ rows, headingRow }) => findInRows(rows, headingRow))(source(text)).some(
		(f) => f.level === 'check'
	);

describe('lists of people', () => {
	it.each([
		[
			'names in a second table',
			'Area,Visits\nEast,40\nWest,30\n\nFirst name,Surname\nAda,Smith\nJo,Bell'
		],
		[
			'names in a second table with numbers',
			'Area,Visits\nEast,40\n\nFirst name,Surname,Visits\nAda,Smith,4\nJo,Bell,6'
		],
		['names under a title', 'Summer club 2026\n\nFirst name,Surname\nAda,Smith\nJo,Bell'],
		[
			'a row for each reference code',
			'Ref,Gender,Ethnicity,Needs\nP001,F,White,Housing\nP002,M,Black,Debt\nP003,F,Asian,Housing'
		],
		['phone numbers without their first zero', 'Contact,Phone\nA,7700900123\nB,7700900456']
	])('refuses %s', (_, text) => {
		expect(refused(text)).toBe(true);
	});

	it('asks about a column of names beside a number', () => {
		const text = 'Name,Sessions attended\nAda Smith,4\nJo Bell,6';
		expect(refused(text) || asked(text)).toBe(true);
	});

	it.each([
		['ways of getting in touch', 'Month,Phone,Email\nApril,12,30\nMay,15,41'],
		['numbers of participants', 'Area,Participant number\nEast,12\nWest,40\nNorth,25'],
		['clubs', 'Club,Visits\nChess,40\nChoir,22']
	])('lets in counts of %s', (_, text) => {
		expect(refused(text) || asked(text)).toBe(false);
	});
});

describe('phone numbers', () => {
	it.each([
		'(01865) 270000',
		'+44 (0)20 7946 0958',
		'07700.900.123',
		'07700 900 123',
		'020-7946-0958'
	])('finds %s', (text) => expect(findInText(text).map((f) => f.what)).toContain('a phone number'));
	it.each(['01-04-2026 10:30', '01/04/2026', '0.123456789012', '2026-04-01 09:00'])(
		'leaves %s',
		(text) => expect(findInText(text)).toEqual([])
	);
});

describe('adding people', () => {
	it.each([
		'Disability',
		'Disability activity',
		'Employment support',
		'Age UK project',
		'Faith group visited'
	])('asks first when the rows are called “%s”', (name) => {
		const table = source(`${name},People\nSwimming,40\nChoir,22`);
		expect(checkAdding(table, cells('B2:B3'), 'people').verdict).toBe('ask');
	});
	it.each([
		'Ward',
		'Home postcode area',
		'Ethnic group',
		'Religion or belief',
		'Employment status',
		'Housing tenure'
	])('adds groups that cannot overlap, such as “%s”', (name) => {
		const table = source(`${name},People\nAlpha,40\nBeta,22`);
		expect(checkAdding(table, cells('B2:B3'), 'people').verdict).toBe('yes');
	});
});

it('keeps the quarter printed above a heading', () => {
	const table = source(
		',Q1,,Q2,\nSite,Sessions,People,Sessions,People\nElm,4,40,5,50\nOak,3,30,6,60'
	);
	expect(heading(table, 1)).toBe('Q1 Sessions');
	expect(heading(table, 4)).toBe('Q2 People');
});
