import { describe, expect, it } from 'vitest';
import { checkTotals } from '../src/data/check';
import { columnLetter, rangeName, read } from '../src/lib/table';
import { cells, source } from './helpers';

describe('reading cells', () => {
	it.each([
		['1,204', 1204, null],
		['£1,250.50', 1250.5, '£'],
		['45%', 45, '%'],
		['(£300)', -300, '£'],
		['-£300', -300, '£'],
		['0', 0, null]
	])('reads %s as a number', (text, value, unit) => {
		expect(read(text)).toMatchObject({ kind: 'number', value, unit });
	});

	it.each(['', ' ', '-', 'n/a', 'N/A', 'not recorded'])(
		'treats “%s” as missing, not zero',
		(text) => {
			expect(read(text).kind).toBe('blank');
		}
	);

	it.each(['<5', '*', '[c]', 'fewer than 5'])('knows %s is already withheld', (text) => {
		expect(read(text).kind).toBe('withheld');
	});

	it.each(['12/04/2026', '2025-26', '1,20', '12 people', '#REF!', '1.2E+05', '07700 900123'])(
		'does not read %s as a number',
		(text) => expect(read(text).kind).toBe('text')
	);
});

describe('tables', () => {
	it('names cells like a spreadsheet', () => {
		expect([0, 25, 26, 701, 702].map(columnLetter)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']);
		expect(rangeName([...cells('B2:B4'), ...cells('B6'), ...cells('C8:E8')])).toBe(
			'B2:B4, B6, C8:E8'
		);
	});

	it('finds the headings beneath a title', () => {
		const table = source('Summer programme 2026\n\nMonth,People\nJune,12\nJuly,15');
		expect(table.headingRow).toBe(2);
		expect(table.labelCol).toBe(0);
	});

	it('checks totals, including subtotals and a grand total', () => {
		const table = source(
			'Area,Q1,Q2,Total\nA,10,5,15\nB,7,4,11\nSubtotal,17,9,26\nC,3,6,10\nTotal,20,15,35'
		);
		const at = (row: number, col: number) =>
			checkTotals(table).find((c) => c.total.row === row && c.total.col === col);
		expect(at(3, 1)).toMatchObject({ matches: true, added: 17 });
		expect(at(5, 1)).toMatchObject({ matches: true, added: 20 });
		expect(at(4, 3)).toMatchObject({ matches: false, added: 9, stated: 10 });
	});
});
