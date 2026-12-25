import { isTotalName, readTables } from '../data/check';
import {
	add,
	columnCount,
	heading,
	range,
	cellAt,
	mostHidden,
	readAt,
	type CellRef,
	type Source
} from './table';

/**
 * Finds the same cells in two versions of a file. Figures move by name only, because a person has
 * to be able to rely on that. To protect small groups the match is looser: a row that was renamed
 * or corrected still counts the same people, and someone with both reports would see that.
 */

/** Row or column numbers in one file, and where they are in the other. */
export type Lines = ReadonlyMap<number, number>;

export interface Match {
	rows: Lines;
	cols: Lines;
	/** Where a cell of one file is in the other, or null if it is not there. */
	cell(ref: CellRef): CellRef | null;
}

export const matchByName = (from: Source, to: Source): Match =>
	matchOf(matchNames(rowNames(from), rowNames(to)), matchNames(colNames(from), colNames(to)));

/**
 * Matches names first. The rows and columns that are left are matched by the numbers in them. When
 * two of them are equally close, `last` takes the second one.
 */
export function matchByContent(
	from: Source,
	to: Source,
	compare: Compare = howFar,
	last = false
): Match {
	const { rows, cols } = matchLines(from, to, compare, last);
	for (const [x, y] of cols) if (x === OTHERS || y === OTHERS) cols.delete(x);
	return matchOf(rows, cols);
}

function matchLines(from: Source, to: Source, compare: Compare, last = false) {
	const rows = matchNames(rowNames(from), rowNames(to));
	const cols = matchNames(colNames(from), colNames(to));
	const [a, b] = [gridOf(from), gridOf(to)];

	const sameRows = [...rows].filter(([x, y]) => a.rows.includes(x) && b.rows.includes(y));
	const inOrder = (lines: number[]) => (last ? lines.toReversed() : lines);
	matchNumbers(cols, a.cols, inOrder(b.cols), (x, y) => {
		const same = compare(sameRows.map(([p, q]) => [a.at(p, x), b.at(q, y)]));
		if (sameRows.length * 2 >= Math.min(a.rows.length, b.rows.length)) return same;
		if (sameRows.length > 0 && same === null) return null;
		// Most rows have new names too, so compare whole columns whatever order they are in.
		return compare(closest(numbersIn(a, x), numbersIn(b, y)));
	});
	const sameCols = [...cols].filter(([x, y]) => a.cols.includes(x) && b.cols.includes(y));
	matchNumbers(rows, a.rows, inOrder(b.rows), (x, y) =>
		compare(sameCols.map(([p, q]) => [a.at(x, p), b.at(y, q)]))
	);
	return { rows, cols };
}

/** The numbers that a cell can stand for. Most stand for one, but “<5” is anything from 1 to 4. */
interface Span {
	from: number;
	to: number;
	isHidden?: boolean;
}

type Pairs = [Span | null, Span | null][];
/** How different two lines of numbers are, or null if they cannot be the same line. */
type Compare = (pairs: Pairs) => number | null;

/** “*” or “x” may hide a number up to ten, the highest limit in common use. */
export const MOST_HIDDEN = 10;

function spanAt(source: Source, ref: CellRef): Span | null {
	const reading = readAt(source, ref);
	if (reading.kind === 'number') return { from: reading.value, to: reading.value };
	if (reading.kind !== 'withheld') return null;
	return { from: 1, to: mostHidden(cellAt(source, ref)!.value) ?? MOST_HIDDEN, isHidden: true };
}

/** How far apart two numbers are at least. One version of a file can hide what another one gives. */
const gapOf = (x: Span, y: Span) => Math.max(0, x.from - y.to, y.from - x.to);

const isSame = (x: Span | null, y: Span | null) =>
	x === null || y === null ? x === y : gapOf(x, y) === 0;

/** Whether two cells can hold the same number. */
export const isSameCell = (a: Source, x: CellRef, b: Source, y: CellRef) => {
	const [here, there] = [spanAt(a, x), spanAt(b, y)];
	return here !== null && isSame(here, there);
};

/** Two hidden numbers are easily alike, so they do not show that two lines are the same. */
const isEvidence = ([x, y]: Pairs[number]) => x !== null && !x.isHidden && !y?.isHidden;

/** For a line that only has a new name. */
export const isEqual: Compare = (pairs) =>
	pairs.some(isEvidence) && pairs.every(([x, y]) => isSame(x, y)) ? 0 : null;

/** For a line that was corrected too: each number has to be within a quarter, or a few people. */
const howFar: Compare = (pairs) => {
	const none: Span = { from: 0, to: 0 };
	const both = pairs.map(([x, y]) => [x ?? none, y ?? none] as const);
	const apart = both.map(([x, y]) => gapOf(x, y));
	const isNear = both.every(([x, y], i) => apart[i]! <= Math.max(4, Math.max(x.from, y.from) / 4));
	return isNear && pairs.some(([x]) => x !== null) ? apart.reduce((n, d) => n + d, 0) : null;
};

/** Pairs each number of the shorter list with the closest one that is left in the longer. */
function closest(a: Span[], b: Span[]): Pairs {
	const [few, many] = a.length <= b.length ? [a, [...b]] : [b, [...a]];
	const width = ({ from, to }: Span) => to - from;
	return few
		.toSorted((x, y) => width(x) - width(y) || y.from - x.from)
		.map((x) => {
			const isCloser = (y: Span, best: Span) =>
				gapOf(x, y) - gapOf(x, best) || width(y) - width(best);
			const near = many.reduce((best, y, i) => (isCloser(y, many[best]!) < 0 ? i : best), 0);
			return [x, many.splice(near, 1)[0]!];
		});
}

const numbersIn = (grid: Grid, col: number) =>
	grid.rows.map((row) => grid.at(row, col)).filter((value) => value !== null);

/**
 * Whether two files seem to count the same people. A file that was replaced or removed only needs
 * the same names, because its numbers may have been corrected. Two files that are both in use can
 * have the same names for different months, so most of their numbers have to be the same.
 */
export function areVersions(a: Source, b: Source, bothInUse: boolean): boolean {
	const [cells, others] = [gridOf(a), gridOf(b)];
	const named = matchNames(rowNames(a), rowNames(b));
	const shared = cells.rows.filter((row) => others.rows.includes(named.get(row) ?? -1)).length;
	const smaller = Math.min(cells.rows.length, others.rows.length);
	if (!bothInUse && smaller > 0 && shared * 2 >= smaller) return true;

	const { rows, cols } = matchLines(a, b, howFar);
	const { cell } = matchOf(rows, cols);
	let [all, equal] = [0, 0];
	for (const row of cells.rows) {
		for (const col of cells.cols) {
			const value = cells.at(row, col);
			const to = cell({ row, col });
			if (value === null || !to) continue;
			all += 1;
			if (isSame(others.at(to.row, to.col), value)) equal += 1;
		}
	}
	return equal > 1 && equal * (bothInUse ? 2 : 3) >= all;
}

export const isSameMatch = (a: Match, b: Match) =>
	[...a.rows, ...a.cols].join() === [...b.rows, ...b.cols].join();

function matchOf(rows: Lines, cols: Lines): Match {
	const cell = (ref: CellRef) => {
		const [row, col] = [rows.get(ref.row), cols.get(ref.col)];
		return row === undefined || col === undefined ? null : { row, col };
	};
	return { rows, cols, cell };
}

/**
 * Stands for a column of the people that a total covers and no other column shows. If a newer file
 * has only them, under new names, this is all that the two files have in common.
 */
const OTHERS = -1;

interface Grid {
	rows: number[];
	cols: number[];
	at(row: number, col: number): Span | null;
}

/** The rows and columns that hold numbers. */
function gridOf(source: Source): Grid {
	const { tables } = readTables(source);
	const at = (row: number, col: number) => spanAt(source, { row, col });
	const others = new Map<number, Span>();
	for (const { rows, numbers, totalCols } of tables) {
		const total = numbers.findLast((col) => isTotalName(heading(source, col)));
		if (total === undefined) continue;
		const covered = totalCols.get(total) ?? numbers.filter((col) => col < total);
		for (const row of rows) {
			const all = at(row, total) ?? { from: 0, to: 0 };
			const parts = covered.map((col) => at(row, col)).filter((part) => part !== null);
			others.set(row, {
				from: add([all.from, ...parts.map(({ to }) => -to)]),
				to: add([all.to, ...parts.map(({ from }) => -from)])
			});
		}
	}
	const hasOthers = [...others.values()].some(({ to }) => to > 0);
	return {
		rows: tables.flatMap((table) => table.rows),
		cols: [...new Set(tables.flatMap((table) => table.numbers)), ...(hasOthers ? [OTHERS] : [])],
		at: (row, col) => (col === OTHERS ? (others.get(row) ?? null) : at(row, col))
	};
}

/** Adds the closest pairs of lines that no name has matched, closest first. */
function matchNumbers(
	lines: Map<number, number>,
	from: number[],
	to: number[],
	compare: (a: number, b: number) => number | null
) {
	const taken = new Set(lines.values());
	const left = to.filter((b) => !taken.has(b));
	from
		.filter((a) => !lines.has(a))
		.flatMap((a) =>
			left.flatMap((b) => {
				const apart = compare(a, b);
				return apart === null ? [] : [{ a, b, apart }];
			})
		)
		.sort((x, y) => x.apart - y.apart)
		.forEach(({ a, b }) => {
			if (lines.has(a) || taken.has(b)) return;
			lines.set(a, b);
			taken.add(b);
		});
}

type Names = [index: number, name: string][];

/** “0–10” and “0-10” are the same name. */
export const cleanName = (text: string | undefined) =>
	(text ?? '')
		.trim()
		.replace(/\s*[‐‑‒–—−]\s*|\s*-\s*/g, '-')
		.replace(/\s+/g, ' ')
		.toLowerCase();

export const rowNames = (source: Source): Names =>
	range(source.headingRow + 1, source.rows.length).map((row) => [
		row,
		cleanName(source.rows[row]?.[source.labelCol]?.value)
	]);

const colNames = (source: Source): Names =>
	range(0, columnCount(source)).map((col) => [col, cleanName(heading(source, col))]);

/** A name that repeats is matched in order, and only if it repeats as often in both files. */
function matchNames(from: Names, to: Names): Map<number, number> {
	const group = (names: Names) => {
		const places = new Map<string, number[]>();
		for (const [i, name] of names) places.set(name, [...(places.get(name) ?? []), i]);
		return places;
	};
	const others = group(to);
	const matched = new Map<number, number>();
	for (const [name, places] of group(from)) {
		const found = others.get(name);
		if (name === '' || found?.length !== places.length) continue;
		places.forEach((place, i) => matched.set(place, found[i]!));
	}
	return matched;
}
