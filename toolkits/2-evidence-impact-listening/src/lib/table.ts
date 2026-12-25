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
const WITHHELD = /^(\*+|\[?c\]?|<\s*\d+|(fewer|less) than \d+|suppressed)$/i;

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

export function heading(source: Source, col: number): string {
	const text = source.rows[source.headingRow]?.[col]?.value.trim();
	return text || `Column ${columnLetter(col)}`;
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
