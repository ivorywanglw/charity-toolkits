import Papa from 'papaparse';
import { describe, expect, it } from 'vitest';
import { codePoints, decode, detectDelimiter, parse, readCsv } from '../src/lib/csv';

const bytes = (...values: number[]) => new Uint8Array(values);

describe('reading CSV', () => {
	it('matches PapaParse on random files, and every cell points at its own text', () => {
		const pieces = ['a', '12', '1,204', '"', '\n', '\r\n', ',', ' ', '£', 'é', '😀', ''];
		let seed = 7;
		const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
		for (let file = 0; file < 500; file += 1) {
			const table = Array.from({ length: 1 + random(5) }, () =>
				Array.from({ length: 2 + random(3) }, () =>
					Array.from({ length: random(4) }, () => pieces[random(pieces.length)]).join('')
				)
			);
			const text = Papa.unparse(table, { newline: random(2) ? '\n' : '\r\n' });
			const cells = parse(text, ',');
			expect(cells.map((row) => row.map((cell) => cell.value))).toEqual(Papa.parse(text).data);
			for (const cell of cells.flat()) {
				expect(text.slice(cell.start, cell.end).replaceAll('""', '"')).toBe(cell.value);
			}
		}
	});

	it('keeps blank rows so that row numbers match the spreadsheet', () => {
		expect(readCsv('Report\n\nArea,People\nEast,4\n\n\n')).toHaveLength(4);
	});

	it('finds the separator', () => {
		expect(detectDelimiter('Area;People\nEast;4')).toBe(';');
		expect(detectDelimiter('Area\tPeople\nEast\t1,204')).toBe('\t');
		expect(detectDelimiter('"Smith, East",4\nWest,5')).toBe(',');
	});

	it('reads the encodings Excel writes', () => {
		expect(decode(bytes(0xef, 0xbb, 0xbf, 0x41))).toBe('A');
		expect(decode(bytes(0xa3, 0x35))).toBe('£5');
		expect(decode(bytes(0xff, 0xfe, 0x41, 0x00))).toBe('A');
	});

	it('explains what is wrong with files it cannot use', () => {
		expect(() => decode(bytes(0x50, 0x4b, 3, 4))).toThrow(/a spreadsheet, not a CSV/);
		expect(() => decode(bytes(0xd0, 0xcf, 0x11, 0xe0))).toThrow(/a spreadsheet, not a CSV/);
		expect(() => decode(bytes())).toThrow(/empty/);
		expect(() => decode(new Uint8Array(1024 * 1024 + 1))).toThrow(/larger than 1 MB/);
		expect(() => readCsv('a,"b\nc,d')).toThrow(/Row 1 has an opening quotation mark/);
		expect(() => readCsv(' , \n,')).toThrow(/no rows/);
		expect(() => readCsv('a,1\n'.repeat(501))).toThrow(/one person/);
	});

	it('counts characters the way Python does', () => {
		expect(codePoints('😀£5', 2)).toBe(1);
		expect(codePoints('😀£5', 4)).toBe(3);
	});
});
