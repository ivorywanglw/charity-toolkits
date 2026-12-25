import type { Cell } from './csv';

export interface CellRef {
	row: number;
	col: number;
}

export interface Source {
	id: string;
	name: string;
	sha256: string;
	/** The decoded file. Cell positions refer to this text. */
	text: string;
	rows: Cell[][];
	headingRow: number;
	labelCol: number;
}

export type Unit = '£' | '%' | null;

export type Reading =
	| { kind: 'number'; value: number; decimals: number; unit: Unit }
	| { kind: 'blank' }
	/** The file already hides this number, for example “<5” or “*”. */
	| { kind: 'withheld' }
	| { kind: 'text' };

const NUMBER = /^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d+))?$/;
const BLANK = /^(-|–|—|n\/?a|not (known|recorded|available)|null)?$/i;
const LOW_WORDS: Record<string, number> = { three: 3, five: 5, ten: 10 };
/** “Under 5” hides a number. “Under 18” is an age, so words are read this way only up to ten. */
const WITHHELD = new RegExp(
	[
		'\\*+|x|\\[?c\\]?|supp(ressed)?\\.?',
		'(<=?|≤)\\s*\\d+|(fewer|less) than \\d+',
		`(under|below|(fewer|less) than|up to|no more than) (\\d|10|${Object.keys(LOW_WORDS).join('|')})`,
		'1\\s?[-–]\\s?4'
	]
		.map((pattern) => `^(${pattern})$`)
		.join('|'),
	'i'
);

export function read(value: string | undefined): Reading {
	let text = (value ?? '').trim();
	if (BLANK.test(text)) return { kind: 'blank' };
	if (WITHHELD.test(text)) return { kind: 'withheld' };

	let sign = 1;
	if (/^\(.*\)$/.test(text)) {
		sign = -1;
		text = text.slice(1, -1).trim();
	} else if (/^[-−]/.test(text)) {
		sign = -1;
		text = text.slice(1).trim();
	}
	let unit: Unit = null;
	if (text.startsWith('£')) {
		unit = '£';
		text = text.slice(1).trim();
	} else if (text.endsWith('%')) {
		unit = '%';
		text = text.slice(0, -1).trim();
	}
	const match = NUMBER.exec(text);
	if (!match) return { kind: 'text' };
	const decimals = match[2]?.length ?? 0;
	return { kind: 'number', value: sign * Number(text.replaceAll(',', '')), decimals, unit };
}

/** The highest whole number that a hidden cell can stand for, or null when it does not say. */
export function mostHidden(text: string): number | null {
	const word = Object.keys(LOW_WORDS).find((name) => text.toLowerCase().endsWith(name));
	const limit = word ? LOW_WORDS[word]! : Number(/\d+$/.exec(text.trim())?.[0] ?? NaN);
	if (Number.isNaN(limit)) return null;
	return /^(<=|≤|up to|no more|1\s?[-–])/i.test(text.trim()) ? limit : limit - 1;
}

export function cellAt(source: Source, ref: CellRef): Cell | undefined {
	return source.rows[ref.row]?.[ref.col];
}

export function readAt(source: Source, ref: CellRef): Reading {
	return read(cellAt(source, ref)?.value);
}

export function columnCount(source: Pick<Source, 'rows'>): number {
	return Math.max(...source.rows.map((row) => row.length));
}

export function columnLetter(col: number): string {
	let name = '';
	for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26)) {
		name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
	}
	return name;
}

export function cellName(ref: CellRef): string {
	return `${columnLetter(ref.col)}${ref.row + 1}`;
}

/** Writes cells the way a spreadsheet does, joining runs: “B2:B13, B15”. */
export function rangeName(refs: CellRef[]): string {
	const parts: { from: CellRef; to: CellRef }[] = [];
	for (const ref of refs) {
		const last = parts.at(-1);
		const down =
			last && ref.col === last.to.col && ref.row === last.to.row + 1 && last.from.col === ref.col;
		const across =
			last && ref.row === last.to.row && ref.col === last.to.col + 1 && last.from.row === ref.row;
		if (last && (down || across)) last.to = ref;
		else parts.push({ from: ref, to: ref });
	}
	return parts
		.map(({ from, to }) => (from === to ? cellName(from) : `${cellName(from)}:${cellName(to)}`))
		.join(', ');
}

/** Sources never change, and every number in a report asks for its heading. */
const headings = new WeakMap<Source, string[]>();

export function heading(source: Source, col: number): string {
	if (!headings.has(source)) headings.set(source, fullHeadings(source));
	return headings.get(source)![col] || `Column ${columnLetter(col)}`;
}

/** Column headings joined with the group heading above them: “Q1 Sessions”. */
export function fullHeadings(source: Source, headingRow = source.headingRow): string[] {
	const textIn = (row: number) =>
		range(0, columnCount(source)).map((col) => source.rows[row]?.[col]?.value.trim() ?? '');
	const own = textIn(headingRow);
	// Group headings sit in the row above, one per merged cell, with blanks after each.
	const above = headingRow > 0 ? textIn(headingRow - 1) : [];
	const groups = above.flatMap((text, col) => (text ? [col] : []));
	const areGroups =
		groups.length >= 2 &&
		groups.length <= own.length / 2 + 1 &&
		groups.every((col) => own[col] !== '');
	if (!areGroups) return own;
	return own.map((text, col) => {
		const group = groups.findLast((start) => start <= col);
		return text && group !== undefined ? `${above[group]} ${text}` : text;
	});
}

export function rowLabel(source: Source, row: number): string {
	const text = source.rows[row]?.[source.labelCol]?.value.trim();
	return text || `Row ${row + 1}`;
}

export function numberAt(source: Source, ref: CellRef): number {
	const reading = readAt(source, ref);
	if (reading.kind !== 'number') throw new Error(`${cellName(ref)} is not a number`);
	return reading.value;
}

/** Adds without the stray digits that floating-point leaves on amounts of money. */
export function add(values: number[]): number {
	return Math.round(values.reduce((sum, value) => sum + value, 0) * 1e6) / 1e6;
}

export function range(from: number, to: number): number[] {
	return Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);
}
