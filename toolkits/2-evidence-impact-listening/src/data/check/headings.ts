import type { Cell } from '../../lib/csv';
import { range, read } from '../../lib/table';
import { readAgeBand } from './groups';
import { slipIn } from './slips';

/**
 * The first row that reads like headings. It has words only, or years, with numbers beneath it. A
 * section title or a row still waiting for its numbers can come in between.
 */
export function guessHeadingRow(rows: Cell[][]): number {
	const last = Math.min(rows.length - 1, 15);
	const seen = new Set<string>();
	const candidates = range(0, last).filter((row) => {
		// The same headings printed again on the next page are not a better choice.
		const text = rows[row]!.map((cell) => cell.value.trim().toLowerCase()).join('|');
		if (seen.has(text) || !couldBeHeadings(rows, row)) return false;
		seen.add(text);
		return true;
	});
	// “Grant reference, 20123” above a table also looks like headings, but for one row only.
	const table = candidates.find((row, i) => {
		const below = rows.slice(row + 1, candidates[i + 1] ?? rows.length);
		return below.filter((cells) => cells.some(isNumber)).length > 1;
	});
	return table ?? candidates[0] ?? 0;
}

/** The first column whose entries are mostly words. */
export function guessLabelCol(rows: Cell[][], headingRow: number): number {
	const body = rows.slice(headingRow + 1).filter((row) => row.some(isNumber));
	const columns = Math.max(...rows.map((row) => row.length));
	for (let col = 0; col < columns; col += 1) {
		const words = body.filter((row) => read(row[col]?.value).kind === 'text').length;
		if (words > body.length / 2) return col;
	}
	return 0;
}

function couldBeHeadings(rows: Cell[][], row: number): boolean {
	const cells = filled(rows[row]!);
	if (cells.length < 2 || cells.some((cell) => isNumber(cell) && !isYear(cell))) return false;
	// One name and one year is a line of data, such as “Founded, 1998”.
	if (cells.length === 2 && cells.some(isYear)) return false;
	if (standsForData(cells)) return false;
	let passed = 0;
	for (const below of rows.slice(row + 1).map(filled)) {
		if (below.length === 0) {
			if (passed > 0) return false;
			continue;
		}
		if (below.some(isNumber)) return !isRunOfYears(below);
		if ((below.length > 1 && !standsForData(below)) || passed === 3) return false;
		passed += 1;
	}
	return false;
}

/** “Choir, tbc” and “11-17, 12 people” are data with a slip in it. “Group, 11-17, 65+” is not. */
function standsForData(cells: Cell[]): boolean {
	const bands = cells.filter(({ value }) => readAgeBand(value) !== null);
	// Each age group is there once, so “Leeds, <5, <5, <5” is a row of hidden numbers.
	const ages = new Set(bands.map(({ value }) => value.trim())).size;
	return cells.slice(1).some(({ value }) => {
		// “<5” is a hidden number, unless it stands in a row of age groups.
		if (isYear({ value }) || (readAgeBand(value) !== null && ages > 2)) return false;
		return ['blank', 'withheld'].includes(read(value).kind) || slipIn(value) !== null;
	});
}

function filled(cells: Cell[]): Cell[] {
	return cells.filter((cell) => cell.value.trim() !== '');
}

function isNumber(cell: Cell): boolean {
	return read(cell.value).kind === 'number';
}

function isYear(cell: Pick<Cell, 'value'>): boolean {
	return /^\s*(19[5-9]|20[0-9])\d\s*$/.test(cell.value);
}

/** “2024, 2025, 2026” is a second line of headings. “2010, 1985” is data that looks like years. */
function isRunOfYears(cells: Cell[]): boolean {
	const numbers = cells.filter(isNumber);
	const years = numbers.filter(isYear).map((cell) => Number(cell.value));
	return (
		years.length > 1 &&
		years.length === numbers.length &&
		years.every((year, i) => i === 0 || Math.abs(year - years[i - 1]!) === 1)
	);
}
