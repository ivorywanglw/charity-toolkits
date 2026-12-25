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

/** The first row that reads like headings: words only, with a row of numbers beneath it. */
export function guessHeadingRow(rows: Cell[][]): number {
	for (let row = 0; row < Math.min(rows.length - 1, 15); row += 1) {
		const cells = rows[row]!.filter((cell) => cell.value.trim() !== '');
		if (cells.length < 2 || cells.some((cell) => read(cell.value).kind === 'number')) continue;
		const next = rows
			.slice(row + 1)
			.find((below) => below.some((cell) => cell.value.trim() !== ''));
		if (next?.some((cell) => read(cell.value).kind === 'number')) return row;
	}
	return 0;
}

/** The first column whose entries are mostly words. */
export function guessLabelCol(rows: Cell[][], headingRow: number): number {
	const body = rows.slice(headingRow + 1);
	const columns = Math.max(...rows.map((row) => row.length));
	for (let col = 0; col < columns; col += 1) {
		const words = body.filter((row) => read(row[col]?.value).kind === 'text').length;
		if (words > body.length / 2) return col;
	}
	return 0;
}

const TOTAL = /^((grand|overall|sub)[\s-]*)?totals?\b|^(all|overall)$/i;

export function isTotalRow(source: Source, row: number): boolean {
	return (
		row > source.headingRow && TOTAL.test(source.rows[row]?.[source.labelCol]?.value.trim() ?? '')
	);
}

export function isTotalCol(source: Source, col: number): boolean {
	return TOTAL.test(source.rows[source.headingRow]?.[col]?.value.trim() ?? '');
}

export interface TotalCheck {
	total: CellRef;
	parts: CellRef[];
	stated: number;
	added: number;
	matches: boolean;
}

/** Finds every cell labelled as a total and compares it with the cells it appears to add up. */
export function checkTotals(source: Source): TotalCheck[] {
	const checks: TotalCheck[] = [];
	const columns = columnCount(source);
	const rows = range(source.headingRow + 1, source.rows.length);
	const cols = range(0, columns).filter((col) => col !== source.labelCol);

	for (const row of rows.filter((r) => isTotalRow(source, r))) {
		const above = rows.filter((r) => r < row);
		const previous = above.filter((r) => isTotalRow(source, r));
		const groups = [
			above.filter((r) => r > (previous.at(-1) ?? -1)),
			above.filter((r) => !previous.includes(r)),
			previous
		];
		for (const col of cols) {
			compare(
				{ row, col },
				groups.map((group) => group.map((r) => ({ row: r, col })))
			);
		}
	}
	for (const col of cols.filter((c) => isTotalCol(source, c))) {
		const before = cols.filter((c) => c < col && !isTotalCol(source, c));
		for (const row of rows) compare({ row, col }, [before.map((c) => ({ row, col: c }))]);
	}
	return checks;

	function compare(total: CellRef, groups: CellRef[][]) {
		const stated = readAt(source, total);
		if (stated.kind !== 'number' || stated.unit === '%') return;
		const options = groups
			.map((group) => {
				const parts = group.filter((ref) => readAt(source, ref).kind === 'number');
				return { parts, added: add(parts.map((ref) => numberAt(source, ref))) };
			})
			.filter((option) => option.parts.length > 0);
		const best = options.find((option) => option.added === stated.value) ?? options[0];
		if (!best) return;
		checks.push({ total, ...best, stated: stated.value, matches: best.added === stated.value });
	}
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
