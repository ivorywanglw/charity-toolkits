import { columnCount, range, type CellRef, type Source } from '../../lib/table';
import { cellName, columnLetter } from '../../lib/table';
import { isEmptyRow, list, plain, reading, textAt, type Problem } from './problem';

/** One table inside a sheet. Row numbers count from 0, and lastRow is included. */
export interface Block {
	headingRow: number;
	firstRow: number;
	lastRow: number;
}

/** One table with everything the checks need to know about its shape, worked out once. */
export interface Table {
	source: Source;
	block: Block;
	/** Columns that hold numbers. */
	numbers: number[];
	/** Rows between the headings and the end, without repeated headings. */
	rows: number[];
	/** Rows that repeat what other rows say: totals, subtotals, and quarters among months. */
	totals: ReadonlySet<number>;
	/** Columns that add up other columns, with the columns they cover. */
	totalCols: ReadonlyMap<number, number[]>;
}

/**
 * Splits a sheet into its tables. A new table starts at a row of words standing where the rows
 * beneath it have numbers. A printed heading that is simply repeated does not start a new table.
 */
export function blocksIn(source: Source): Block[] {
	const last = lastDataRow(source);
	const starts = [source.headingRow];
	for (let row = source.headingRow + 1; row < last; row += 1) {
		if (isHeadingLike(source, row) && !repeatsHeading(source, row, starts.at(-1)!))
			starts.push(row);
	}
	return starts.map((headingRow, i) => {
		let lastRow = (starts[i + 1] ?? last + 1) - 1;
		// A title line and blank rows above the next table do not belong to this one.
		while (i + 1 < starts.length && lastRow > headingRow && !hasNumber(source, lastRow))
			lastRow -= 1;
		return { headingRow, firstRow: headingRow + 1, lastRow };
	});
}

/** The heading row that applies to a row, which matters once a sheet holds more than one table. */
export function headingRowFor(source: Source, row: number, blocks = blocksIn(source)): number {
	return blocks.findLast((block) => block.headingRow <= row)?.headingRow ?? source.headingRow;
}

/** Column headings joined with the group heading above them: “Q1 Sessions”. */
export function fullHeadings(source: Source, headingRow = source.headingRow): string[] {
	const own = range(0, columnCount(source)).map((col) => textAt(source, headingRow, col));
	const above = groupHeadings(source, headingRow);
	return own.map((text, col) => [above[col], text].filter(Boolean).join(' '));
}

/** Group headings sit in the row above, one per merged cell, with blanks after each. */
function groupHeadings(source: Source, headingRow: number): (string | undefined)[] {
	const row = headingRow - 1;
	if (row < 0) return [];
	const cols = range(0, columnCount(source));
	const filled = cols.filter((col) => textAt(source, row, col) !== '');
	const usable =
		filled.length >= 2 && filled.every((col) => textAt(source, headingRow, col) !== '');
	if (!usable || filled.length > cols.length / 2 + 1) return [];
	let current: string | undefined;
	return cols.map((col) => {
		if (filled.includes(col)) current = textAt(source, row, col);
		return textAt(source, headingRow, col) ? current : undefined;
	});
}

export function repeatedHeadingRows(source: Source, blocks = blocksIn(source)): number[] {
	return range(source.headingRow + 1, source.rows.length).filter((row) =>
		repeatsHeading(source, row, headingRowFor(source, row - 1, blocks))
	);
}

function repeatsHeading(source: Source, row: number, headingRow: number): boolean {
	const cols = range(0, columnCount(source));
	const filled = cols.filter((col) => textAt(source, headingRow, col) !== '');
	return (
		filled.length >= 2 &&
		cols.every((col) => plain(textAt(source, row, col)) === plain(textAt(source, headingRow, col)))
	);
}

function isHeadingLike(source: Source, row: number): boolean {
	const cols = range(0, columnCount(source));
	const filled = cols.filter((col) => textAt(source, row, col) !== '');
	if (filled.length < 2 || filled.some((col) => reading(source, row, col).kind !== 'text'))
		return false;
	const below = range(row + 1, source.rows.length).find((r) => !isEmptyRow(source, r));
	if (below === undefined) return false;
	const overNumbers = filled.filter((col) => reading(source, below, col).kind === 'number').length;
	const numbers = cols.filter((col) => reading(source, below, col).kind === 'number').length;
	if (overNumbers === 0 || overNumbers < numbers) return false;
	// Without a gap or a title above it, one wordy row in a table is more likely to be a note.
	const above = cols.filter((col) => textAt(source, row - 1, col) !== '').length;
	return above <= 1 || (overNumbers >= 2 && overNumbers === filled.length - 1);
}

function hasNumber(source: Source, row: number): boolean {
	return (source.rows[row] ?? []).some((_, col) =>
		['number', 'withheld'].includes(reading(source, row, col).kind)
	);
}

/** True for a row of data, and false for a section title or a note with nothing in the number columns. */
export function hasWordsOrNumbers(source: Source, row: number, numbers: number[]): boolean {
	return numbers.some((col) => textAt(source, row, col) !== '');
}

/** Includes a last row that names something but has no number yet, and leaves out notes. */
function lastDataRow(source: Source): number {
	const all = range(0, source.rows.length);
	const numbered = all.findLast((row) => hasNumber(source, row));
	// A list of people can have no numbers at all, and its rows still have to be looked at.
	if (numbered === undefined) {
		return all.findLast((row) => !isEmptyRow(source, row)) ?? source.headingRow;
	}
	let last = numbered;
	const names = (row: number) => {
		const label = textAt(source, row, source.labelCol);
		return (
			label !== '' &&
			label.length <= 40 &&
			!/^(notes?|source|key|n\.?b\.?|\*|†)\b|[:.]$/i.test(label)
		);
	};
	while (last > source.headingRow && last + 1 < source.rows.length && names(last + 1)) last += 1;
	return last;
}

/** Columns that hold numbers in a table. Words are allowed in a few cells, since those are slips. */
export function numberColumns(source: Source, block: Block): number[] {
	return range(0, columnCount(source)).filter((col) => {
		if (col === source.labelCol || namesRows(source, block, col)) return false;
		const kinds = range(block.firstRow, block.lastRow + 1).map((r) => reading(source, r, col).kind);
		const numbers = kinds.filter((kind) => kind === 'number' || kind === 'withheld').length;
		const words = kinds.filter((kind) => kind === 'text').length;
		return numbers > 0 && numbers >= words;
	});
}

/** Row numbers, references and years are numbers that name a row. They are never added up. */
function namesRows(source: Source, block: Block, col: number): boolean {
	const heading = textAt(source, block.headingRow, col);
	const values = range(block.firstRow, block.lastRow + 1)
		.map((row) => textAt(source, row, col))
		.filter((text) => /^\d+$/.test(text));
	if (/^(#|no\.?|ref(erence)?\.?|id|code|row|week|week (no\.?|number))$/i.test(heading))
		return true;
	if (/\byear\b/i.test(heading)) return values.every((text) => /^(19|20)\d\d$/.test(text));
	return (
		heading === '' && values.length > 2 && values.every((text, i) => +text === +values[0]! + i)
	);
}

/** Blank cells under a group name, which a merged cell leaves behind when saved as CSV. */
export function blanksUnderGroups({ source, block, numbers, rows, totals }: Table): CellRef[] {
	const first = numbers[0] ?? 0;
	return range(0, first)
		.filter((col) => col !== source.labelCol && textAt(source, block.headingRow, col) !== '')
		.flatMap((col) => {
			const data = rows.filter(
				(row) =>
					!totals.has(row) && textAt(source, row, source.labelCol) !== '' && hasNumber(source, row)
			);
			const blank = data.filter((row) => textAt(source, row, col) === '');
			const startsFilled = data.length > 0 && textAt(source, data[0]!, col) !== '';
			return startsFilled ? blank.map((row) => ({ row, col })) : [];
		});
}

export function checkLayout(source: Source, tables: Table[], repeats: number[]): Problem[] {
	const problems: Problem[] = [];
	const blocks = tables.map((table) => table.block);
	const cols = range(0, columnCount(source));

	if (tables.every((table) => table.numbers.length === 0)) {
		problems.push({
			code: 'no_numbers',
			level: 'check',
			message:
				'There are no columns of numbers in this file, so there is nothing to make a figure from. If the amounts are typed as words, change them to digits.',
			cells: []
		});
	}

	if (blocks.length > 1) {
		const places = blocks.map((b) => `rows ${b.headingRow + 1} to ${b.lastRow + 1}`);
		problems.push({
			code: 'several_tables',
			level: 'check',
			message: `This sheet holds ${blocks.length} tables: ${list(places, 5)}. Each has its own headings. Save each table as its own file, so that every figure gets the right heading.`,
			cells: blocks.map((b) => ({ row: b.headingRow, col: firstFilled(source, b.headingRow) }))
		});
	}

	if (repeats.length > 0) {
		problems.push({
			code: 'repeated_headings',
			level: 'note',
			message: `The headings appear again in ${rows(repeats)}. ${repeats.length === 1 ? 'That row is' : 'Those rows are'} not counted as data.`,
			cells: repeats.map((row) => ({ row, col: firstFilled(source, row) }))
		});
	}

	for (const table of tables) {
		const { block, numbers, rows: tableRows, totals } = table;
		const under = blanksUnderGroups(table);
		if (under.length > 0) {
			problems.push({
				code: 'blank_under_group',
				level: 'check',
				message: `${list(under.map(cellName))} ${under.length === 1 ? 'is' : 'are'} blank. This often comes from merged cells. If the name above also applies, type it in, because a report shows each row on its own.`,
				cells: under
			});
		}
		const names = new Map<string, number[]>();
		const headings = cols.map((col) => textAt(source, block.headingRow, col));
		headings.forEach((text, col) => {
			if (text) names.set(plain(text), [...(names.get(plain(text)) ?? []), col]);
		});
		const full = fullHeadings(source, block.headingRow);
		const repeated = [...names.values()].filter((same) => same.length > 1);
		const unclear = repeated.filter((same) => new Set(same.map((c) => full[c])).size < same.length);
		for (const same of unclear) {
			problems.push({
				code: 'same_heading',
				level: 'check',
				message: `Columns ${list(same.map(columnLetter), 6)} are all called “${headings[same[0]!]}”. Give each one a different heading, so that a reader can tell the figures apart.`,
				cells: same.map((col) => ({ row: block.headingRow, col }))
			});
		}

		const unnamed = numbers.filter((col) => headings[col] === '');
		if (unnamed.length > 0) {
			problems.push({
				code: 'no_heading',
				level: 'check',
				message: `Column ${list(unnamed.map(columnLetter))} has numbers but no heading in row ${block.headingRow + 1}. Add one that says what is being counted.`,
				cells: unnamed.map((col) => ({ row: block.headingRow, col }))
			});
		}

		const unlabelled = tableRows.filter(
			(row) =>
				!totals.has(row) && textAt(source, row, source.labelCol) === '' && hasNumber(source, row)
		);
		if (unlabelled.length > 0) {
			const cells: CellRef[] = unlabelled.map((row) => ({ row, col: source.labelCol }));
			problems.push({
				code: 'no_label',
				level: 'check',
				message: `${list(cells.map(cellName))} ${cells.length === 1 ? 'is' : 'are'} blank, but the row has numbers. If the name above also applies here, or if this is a total, type that in the cell.`,
				cells
			});
		}
	}
	return problems;
}

function firstFilled(source: Source, row: number): number {
	return Math.max(
		0,
		(source.rows[row] ?? []).findIndex((cell) => cell.value.trim() !== '')
	);
}

export function rows(numbers: number[]): string {
	return `${numbers.length === 1 ? 'row' : 'rows'} ${list(numbers.map((row) => String(row + 1)))}`;
}
