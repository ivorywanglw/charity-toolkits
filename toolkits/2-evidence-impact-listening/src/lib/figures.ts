import { valueOfHours, type HourlyRate } from '../data/reference/rates';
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

const COUNTS_PEOPLE: Measure[] = ['people', 'attendances', 'volunteers'];

/** Set this to 1 to print exact numbers of people again. */
export const ROUND_TO = 5;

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
	/** Every cell in the breakdown. Groups share these out, and none is in two of them. */
	cells: CellRef[];
	/** Set when rows of the file are merged into the groups that a funder asks for. */
	groups?: RowGroup[];
}

export interface RowGroup {
	label: string;
	/** Whole cells of the file, added together. None when the file cannot fill the group. */
	cells: CellRef[];
	/** Why there are none, or what the group leaves out. */
	note?: string;
}

/** What hours of volunteering were worth in pounds. The rate is not in the file. */
export interface ValueFigure extends Common {
	kind: 'value';
	measure: 'hours';
	sourceId: string;
	cells: CellRef[];
	/** Which cells get which rate. Every number in the figure has one. */
	rates: PricedHours[];
}

export interface PricedHours extends HourlyRate {
	cells: CellRef[];
}

/** Two totals compared: “A as a percentage of B”, or “A minus B”. */
export interface PairFigure extends Common {
	kind: 'share' | 'difference';
	partId: string;
	wholeId: string;
}

/** A figure that is worked out from cells, and not from other figures. */
export type CellFigure = TotalFigure | BreakdownFigure | ValueFigure;

export type Figure = CellFigure | PairFigure;

export interface Amount {
	value: number;
	decimals: number;
	unit: Unit;
}

export interface BreakdownRow {
	label: string;
	cells: CellRef[];
	reading: Reading;
}

/** Small numbers matter most when they describe the people a charity helps. */
export function isProtected(figure: CellFigure): boolean {
	if (MEASURES[figure.measure].protects) return true;
	// Splitting a small team by, say, disability can point at one person.
	return figure.measure === 'volunteers' && figure.kind === 'breakdown';
}

/** Returns what is wrong with a choice of cells, in words for the person, or null. */
export function problemWith(
	figure: Pick<BreakdownFigure, 'measure' | 'cells' | 'groups'> & Pick<Figure, 'kind'>,
	source: Source
): string | null {
	const numbersIn = (cells: CellRef[]) =>
		cells.map((ref) => readAt(source, ref)).filter((r) => r.kind === 'number');
	const numbers = numbersIn(figure.cells);
	if (numbers.length === 0) return 'Choose at least one cell with a number in it.';
	const sums =
		figure.kind === 'total' ? [numbers] : (figure.groups ?? []).map((g) => numbersIn(g.cells));
	for (const added of sums.filter((sum) => sum.length > 1)) {
		if (added.some((r) => r.unit === '%')) return 'Percentages cannot be added together.';
		if (new Set(added.map((r) => r.unit)).size > 1) {
			return 'These cells mix pounds with other numbers, so they cannot be added together.';
		}
	}
	if (COUNTS_PEOPLE.includes(figure.measure)) {
		const bad = numbers.some((r) => r.value < 0 || !Number.isInteger(r.value) || r.unit !== null);
		if (bad)
			return 'A count of people has to be a whole number. Choose a different kind of figure.';
	}
	return null;
}

export function isPair(figure: Figure): figure is PairFigure {
	return figure.kind === 'share' || figure.kind === 'difference';
}

export function totalOf(figure: Pick<TotalFigure, 'cells'>, source: Source): Amount {
	const numbers = figure.cells.map((ref) => readAt(source, ref)).filter((r) => r.kind === 'number');
	return {
		value: add(numbers.map((r) => r.value)),
		decimals: Math.max(0, ...numbers.map((r) => r.decimals)),
		unit: numbers[0]?.unit ?? null
	};
}

/**
 * The number that leaves this page. Withholding cannot foresee everything that a reader may compare,
 * and a rounded number does not say exactly how two counts differ. Rows and their total are rounded
 * one by one, so the same count always looks the same. Only a total of volunteers can be shown below
 * 5, and then it is exact.
 */
export function published<T extends Amount>(amount: T, measure: Measure): T {
	if (!isRounded(measure) || amount.value < ROUND_TO) return amount;
	return { ...amount, value: Math.round(amount.value / ROUND_TO) * ROUND_TO };
}

export const isRounded = (measure: Measure) => ROUND_TO > 1 && COUNTS_PEOPLE.includes(measure);

export function numberCells(figure: Pick<CellFigure, 'cells'>, source: Source): CellRef[] {
	return figure.cells.filter((ref) => readAt(source, ref).kind === 'number');
}

/** Numbers with no rate, which would be missing from the value of the hours. */
export function hoursWithoutRate({ cells, rates }: ValueFigure, source: Source): CellRef[] {
	const priced = new Set(rates.flatMap((rate) => rate.cells).map(cellName));
	return numberCells({ cells }, source).filter((ref) => !priced.has(cellName(ref)));
}

/** Pounds an hour, with no more than two decimals, because more could not be shown. */
export const isRate = (pounds: unknown): pounds is number =>
	typeof pounds === 'number' &&
	Number.isFinite(pounds) &&
	pounds > 0 &&
	Number(pounds.toFixed(2)) === pounds;

export function valueOf({ rates }: Pick<ValueFigure, 'rates'>, source: Source): number {
	return valueOfHours(
		rates.map(({ cells, pounds }) => ({ hours: totalOf({ cells }, source).value, pounds }))
	);
}

export function formatPounds(value: number): string {
	return format({ value, decimals: 2, unit: '£' }, 'money');
}

/** The hours and the rate, for a reader to judge: “520 hours at £12.71 an hour, the National…”. */
export function explainRates({ rates }: Pick<ValueFigure, 'rates'>, source: Source): string {
	const parts = rates
		.filter(({ cells }) => numberCells({ cells }, source).length > 0)
		.map(({ cells, pounds, basis }) => {
			const hours = totalOf({ cells }, source);
			return `${format(hours, 'hours')} ${hours.value === 1 ? 'hour' : 'hours'} at ${formatPounds(pounds)} an hour, ${basis}`;
		});
	return parts.join('; and ');
}

/** What the file calls each of these cells: its row, its column, or both when they differ. */
export function namesOf(cells: CellRef[], source: Source): string[] {
	const acrossOneRow = cells.length > 1 && cells.every((ref) => ref.row === cells[0]!.row);
	const inOneColumn = cells.every((ref) => ref.col === cells[0]!.col);
	return cells.map(({ row, col }) => {
		if (acrossOneRow) return heading(source, col);
		return inOneColumn
			? rowLabel(source, row)
			: `${rowLabel(source, row)}, ${heading(source, col)}`;
	});
}

/** The cells behind each row of a breakdown. */
export function rowCells({ cells, groups }: BreakdownFigure): CellRef[][] {
	return groups ? groups.map((group) => group.cells) : cells.map((cell) => [cell]);
}

export function breakdownRows(figure: BreakdownFigure, source: Source): BreakdownRow[] {
	if (figure.groups) {
		return figure.groups.map(({ label, cells }) => ({
			label,
			cells,
			reading: readTogether(cells, source)
		}));
	}
	const names = namesOf(figure.cells, source);
	return figure.cells.map((cell, i) => ({
		label: names[i]!,
		cells: [cell],
		reading: readAt(source, cell)
	}));
}

/** Reads merged cells as one. If the file hides one of them, nobody can say what they add up to. */
function readTogether(cells: CellRef[], source: Source): Reading {
	const kinds = cells.map((ref) => readAt(source, ref).kind);
	if (kinds.includes('withheld')) return { kind: 'withheld' };
	return kinds.includes('number')
		? { kind: 'number', ...totalOf({ cells }, source) }
		: { kind: 'blank' };
}

/** What a breakdown says where it has no number to show. */
export function noNumber({ cells, reading }: BreakdownRow): string {
	if (reading.kind === 'withheld') return 'Hidden in the file';
	return cells.length > 0 ? 'Not recorded' : 'Not available';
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
export function explain(figure: CellFigure, source: Source): string {
	const used = numberCells(figure, source);
	const withheld = figure.cells.filter((ref) => readAt(source, ref).kind === 'withheld');
	const missing = figure.cells.filter((ref) =>
		['blank', 'text'].includes(readAt(source, ref).kind)
	);
	// A count of people that the file hides is not none. A reader may not tell those cells apart from the
	// ones that are, so every total of people says the same, whether its file hides anything or not.
	const isPeople = COUNTS_PEOPLE.includes(figure.measure);
	const counted = isPeople ? figure.cells.filter((ref) => !missing.includes(ref)) : used;
	const cells = rangeName(counted);
	const [first] = counted;
	const how =
		figure.kind === 'breakdown'
			? `cells ${cells}`
			: counted.length > 1
				? `cells ${cells} added together`
				: first && `cell ${cells} (${rowLabel(source, first.row)}, ${heading(source, first.col)})`;
	const notes = [first && how ? `${source.name}, ${how}` : source.name];
	if (isPeople && figure.kind === 'total' && counted.length > 1) {
		notes.push('If the file withholds any of these, the true total is higher');
	}
	if (!isPeople && withheld.length > 0 && figure.kind !== 'breakdown') {
		const names = withheld.map(cellName).join(', ');
		notes.push(`The file already withholds ${names}, so the true total is higher`);
	}
	if (missing.length > 0) {
		const names = missing.map(cellName).join(', ');
		notes.push(`There was no number in ${names}, which is not the same as zero`);
	}
	if (figure.kind === 'breakdown') notes.push(...explainGroups(figure, source));
	if (figure.kind === 'value') notes.push(`An estimate: ${explainRates(figure, source)}`);
	return notes.join('. ');
}

/** Which rows of the file are in each group, wherever the name does not already say so. */
function explainGroups({ cells, groups = [] }: BreakdownFigure, source: Source): string[] {
	const names = new Map(namesOf(cells, source).map((name, i) => [cellName(cells[i]!), name]));
	const merged = groups.flatMap(({ label, cells: parts }) => {
		const from = parts.map((ref) => names.get(cellName(ref))!);
		const isSame = from.length === 1 && from[0] === label;
		return from.length > 0 && !isSame ? [`“${label}” is ${from.join(' + ')}`] : [];
	});
	// Several groups are often empty for the same reason.
	const labels = new Map<string, string[]>();
	for (const { label, note } of groups) {
		if (note) labels.set(note, [...(labels.get(note) ?? []), `“${label}”`]);
	}
	const reasons = [...labels].map(
		([note, which]) => `${which.join(', ')}: ${note.replace(/\.$/, '')}`
	);
	return [...merged, ...reasons];
}
