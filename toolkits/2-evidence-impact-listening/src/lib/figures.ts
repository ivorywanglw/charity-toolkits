import {
	add,
	cellName,
	heading,
	rangeName,
	readAt,
	rowLabel,
	type CellRef,
	type Reading,
	type Source,
	type Unit
} from './table';

export const MEASURES = {
	people: { name: 'People, each counted once', protects: true },
	attendances: { name: 'Attendances (the same person can count more than once)', protects: true },
	volunteers: { name: 'Volunteers or staff', protects: false },
	activity: { name: 'Sessions, events or things delivered', protects: false },
	money: { name: 'Money', protects: false },
	hours: { name: 'Hours or days', protects: false },
	other: { name: 'Something else that is not a count of people', protects: false }
} as const;

export type Measure = keyof typeof MEASURES;

interface Common {
	id: string;
	/** Unique, because answers refer to figures by label: “We reached {People supported}”. */
	label: string;
}

export interface TotalFigure extends Common {
	kind: 'total';
	measure: Measure;
	sourceId: string;
	cells: CellRef[];
}

export interface BreakdownFigure extends Common {
	kind: 'breakdown';
	measure: Measure;
	sourceId: string;
	cells: CellRef[];
}

/** Two totals compared: “A as a percentage of B”, or “A minus B”. */
export interface PairFigure extends Common {
	kind: 'share' | 'difference';
	partId: string;
	wholeId: string;
}

export type Figure = TotalFigure | BreakdownFigure | PairFigure;

export interface Amount {
	value: number;
	decimals: number;
	unit: Unit;
}

export interface BreakdownRow {
	label: string;
	cell: CellRef;
	reading: Reading;
}

/** Small numbers matter most when they describe the people a charity helps. */
export function isProtected(figure: TotalFigure | BreakdownFigure): boolean {
	if (MEASURES[figure.measure].protects) return true;
	// Splitting a small team by, say, disability can point at one person.
	return figure.measure === 'volunteers' && figure.kind === 'breakdown';
}

/** Returns what is wrong with a choice of cells, in words for the person, or null. */
export function problemWith(
	figure: Pick<TotalFigure | BreakdownFigure, 'kind' | 'measure' | 'cells'>,
	source: Source
): string | null {
	const numbers = figure.cells.map((ref) => readAt(source, ref)).filter((r) => r.kind === 'number');
	if (numbers.length === 0) return 'Choose at least one cell with a number in it.';
	if (figure.kind === 'total' && numbers.length > 1) {
		if (numbers.some((r) => r.unit === '%')) return 'Percentages cannot be added together.';
		if (new Set(numbers.map((r) => r.unit)).size > 1) {
			return 'These cells mix pounds with other numbers, so they cannot be added together.';
		}
	}
	if (['people', 'attendances', 'volunteers'].includes(figure.measure)) {
		const bad = numbers.some((r) => r.value < 0 || !Number.isInteger(r.value) || r.unit !== null);
		if (bad)
			return 'A count of people has to be a whole number. Choose a different kind of figure.';
	}
	return null;
}

export function isPair(figure: Figure): figure is PairFigure {
	return figure.kind === 'share' || figure.kind === 'difference';
}

export function totalOf(figure: TotalFigure, source: Source): Amount {
	const numbers = figure.cells.map((ref) => readAt(source, ref)).filter((r) => r.kind === 'number');
	return {
		value: add(numbers.map((r) => r.value)),
		decimals: Math.max(0, ...numbers.map((r) => r.decimals)),
		unit: numbers[0]?.unit ?? null
	};
}

export function numberCells(figure: TotalFigure | BreakdownFigure, source: Source): CellRef[] {
	return figure.cells.filter((ref) => readAt(source, ref).kind === 'number');
}

export function breakdownRows(figure: BreakdownFigure, source: Source): BreakdownRow[] {
	const acrossOneRow =
		figure.cells.length > 1 && figure.cells.every((ref) => ref.row === figure.cells[0]!.row);
	const inOneColumn = figure.cells.every((ref) => ref.col === figure.cells[0]!.col);
	const nameOf = ({ row, col }: CellRef) => {
		if (acrossOneRow) return heading(source, col);
		return inOneColumn
			? rowLabel(source, row)
			: `${rowLabel(source, row)}, ${heading(source, col)}`;
	};
	return figure.cells.map((cell) => ({
		label: nameOf(cell),
		cell,
		reading: readAt(source, cell)
	}));
}

export function format(amount: Amount, measure: Measure): string {
	const money = measure === 'money' || amount.unit === '£';
	const whole = Number.isInteger(amount.value);
	const digits = money ? (whole ? 0 : 2) : whole ? 0 : amount.decimals;
	const text = Math.abs(amount.value).toLocaleString('en-GB', {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits
	});
	const sign = amount.value < 0 ? '−' : '';
	return `${sign}${money ? '£' : ''}${text}${amount.unit === '%' ? '%' : ''}`;
}

/** Whole percentages, except where rounding would wrongly say none or all. */
export function formatShare(part: number, whole: number): string {
	const percent = (part / whole) * 100;
	const rounded = Math.round(percent);
	const misleading = (rounded === 0 && part > 0) || (rounded === 100 && part !== whole);
	if (!misleading) return `${rounded}%`;
	return rounded === 0 ? 'under 1%' : percent < 100 ? 'over 99%' : `${percent.toFixed(1)}%`;
}

/** Says how a figure was worked out, for the list of sources. */
export function explain(figure: TotalFigure | BreakdownFigure, source: Source): string {
	const used = numberCells(figure, source);
	const withheld = figure.cells.filter((ref) => readAt(source, ref).kind === 'withheld');
	const missing = figure.cells.filter((ref) =>
		['blank', 'text'].includes(readAt(source, ref).kind)
	);
	const cells = rangeName(used);
	const how =
		figure.kind === 'breakdown'
			? `${source.name}, cells ${cells}`
			: used.length > 1
				? `${source.name}, cells ${cells} added together`
				: `${source.name}, cell ${cells} (${rowLabel(source, used[0]!.row)}, ${heading(source, used[0]!.col)})`;
	const notes = [how];
	if (withheld.length > 0) {
		const effect = figure.kind === 'total' ? ', so the true total is higher' : '';
		notes.push(`The file already withholds ${withheld.map(cellName).join(', ')}${effect}`);
	}
	if (missing.length > 0) {
		const names = missing.map(cellName).join(', ');
		notes.push(`There was no number in ${names}, which is not the same as zero`);
	}
	return notes.join('. ');
}
