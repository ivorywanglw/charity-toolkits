import {
	add,
	cellName,
	columnCount,
	range,
	readAt,
	type CellRef,
	type Source
} from '../../lib/table';
import { monthOf, quarterOf } from './dates';
import { areSeparateGroups } from './groups';
import { hasWordsOrNumbers, type Table } from './layout';
import { guessMeasure } from './measures';
import { list, reading, textAt, type Problem } from './problem';

const EXACT =
	/^((grand|overall|sub|final|year(ly)?|annual)[\s-]*)?totals?\s*:?$|^(all( (activit(y|ies)|projects?|sites?|groups?|services?|areas?|ages|months|sessions|people|participants))?|overall|sum)\s*:?$/i;
const WORDED = /^((grand|overall|sub)[\s-]*)?totals?\b/i;

export interface TotalCheck {
	total: CellRef;
	/** The cells with numbers that it covers. */
	parts: CellRef[];
	/** Cells it covers that are hidden, blank or not a number. */
	without: CellRef[];
	stated: number;
	added: number;
	matches: boolean;
	/**
	 * “matches”: the parts add up to the total.
	 * “rounding”: they would, but the file shows rounded amounts.
	 * “hidden”: a hidden small number explains the difference.
	 * “gap”: the total is higher, and a part has no number.
	 * “overlap”: a count of people that is lower than its parts, as it should be when people repeat.
	 * “differs”: nothing here explains the difference.
	 */
	verdict: 'matches' | 'rounding' | 'hidden' | 'gap' | 'overlap' | 'differs';
}

type Shape = Omit<Table, 'totals' | 'totalCols'>;

/** Rows that repeat what other rows say: totals, subtotals, and quarters in a list of months. */
export function totalRowsIn({ source, block, numbers, rows }: Shape): Set<number> {
	const totals = new Set<number>();
	const months = rows.filter(
		(row) => monthOf(textAt(source, row, source.labelCol)) !== null
	).length;
	const lastNumbers = rows.findLast((row) => numbers.some((col) => isNumber(source, row, col)));

	for (const row of rows) {
		const label = labelIn(source, row, numbers);
		if (EXACT.test(label) || (months >= 3 && quarterOf(label) !== null)) {
			totals.add(row);
			continue;
		}
		if (label !== '' && !WORDED.test(label)) continue;
		// “Total people” can be a total of the rows above, or one line in a list of measures.
		const cols = numbers.filter((col) => isNumber(source, row, col));
		const sums = cols.filter((col) =>
			partsAbove(source, rows, numbers, row, col, totals).some(
				(parts) => parts.length > 1 && sumOf(source, parts) === numberAt(source, { row, col })
			)
		);
		const addsUp = cols.length > 0 && sums.length === cols.length;
		const closes =
			label !== '' &&
			row === lastNumbers &&
			(cols.length > 1 || allMoney(source, block, rows, cols));
		if (addsUp || closes || (label !== '' && sums.length > 0)) totals.add(row);
	}
	return totals;
}

/** Columns that add up the columns before them. */
export function totalColsIn({ source, block, numbers, rows }: Shape): Map<number, number[]> {
	const found = new Map<number, number[]>();
	for (const col of numbers) {
		if (!WORDED.test(textAt(source, block.headingRow, col))) continue;
		const before = numbers.filter((c) => c < col && !found.has(c));
		// The total may cover only the nearest columns: “Sessions, Women, Men, Total”.
		// It cannot cover a different kind of thing: “Total people” does not include “Sessions”.
		const kind = (c: number) => guessMeasure(textAt(source, block.headingRow, c)).measure;
		const options = before
			.map((_, i) => before.slice(i))
			.filter((parts) => parts.length > 1)
			.filter((parts) => new Set([col, ...parts].map(kind).filter((k) => k !== null)).size < 2);
		const fits = (parts: number[]) =>
			rows.filter((row) => {
				const check = compare(
					source,
					block,
					{ row, col },
					parts.map((c) => ({ row, col: c }))
				);
				return check !== null && ['matches', 'rounding', 'hidden'].includes(check.verdict);
			}).length;
		const best = options
			.map((parts) => ({ parts, fits: fits(parts) }))
			.reduce((a, b) => (b.fits > a.fits ? b : a), { parts: [] as number[], fits: 0 });
		// If no row adds up, this is a measure of its own, such as “Total people” after “Sessions”.
		if (best.fits > 0) found.set(col, best.parts);
	}
	return found;
}

/** Compares every total with the cells it appears to add up. */
export function totalChecksIn(table: Table): TotalCheck[] {
	const { source, block, numbers, rows, totals, totalCols } = table;
	const checks: TotalCheck[] = [];
	for (const row of totals) {
		for (const col of numbers) {
			const options = partsAbove(source, rows, numbers, row, col, totals)
				.map((parts) => compare(source, block, { row, col }, parts))
				.filter((check) => check !== null);
			const best =
				options.find((check) => check.verdict === 'matches') ??
				options.find((check) => check.verdict !== 'differs') ??
				// A subtotal can cover its own section or everything so far. The nearest sum is what was meant.
				options.toSorted((a, b) => offBy(a) - offBy(b))[0];
			if (best) checks.push(best);
		}
	}
	for (const [col, parts] of totalCols) {
		for (const row of rows) {
			const check = compare(
				source,
				block,
				{ row, col },
				parts.map((c) => ({ row, col: c }))
			);
			if (check) checks.push(check);
		}
	}
	return checks;
}

export function totalProblems(table: Table): Problem[] {
	const { source, block } = table;
	const problems: Problem[] = [];
	for (const { total, parts, without, stated, added, verdict } of totalChecksIn(table)) {
		const [name, says, sum] = [cellName(total), show(stated), show(added)];
		const cells = [total, ...parts];
		if (verdict === 'differs') {
			problems.push({
				code: 'total_differs',
				level: 'check',
				message: `${name} says ${says}, but the cells it covers add up to ${sum}. Check the formula, and that no row was added after it was written.`,
				cells
			});
		} else if (verdict === 'gap') {
			problems.push({
				code: 'total_with_gap',
				level: 'check',
				message: `${name} says ${says}, but the cells it covers add up to ${sum}. ${list(without.map(cellName))} ${without.length === 1 ? 'has' : 'have'} no number, which may be why.`,
				cells
			});
		} else if (verdict === 'matches' && countsPeople(source, block, total)) {
			const acrossRows = parts[0]?.col === total.col;
			const names = parts.map((ref) =>
				ref.col === total.col
					? textAt(source, ref.row, source.labelCol)
					: textAt(source, block.headingRow, ref.col)
			);
			const some = parts.filter((ref) => (numberOrNull(source, ref) ?? 0) > 0);
			if (
				some.length > 1 &&
				!areSeparateGroups(
					names,
					acrossRows ? textAt(source, block.headingRow, source.labelCol) : ''
				)
			) {
				problems.push({
					code: 'people_total_is_a_sum',
					level: 'check',
					message: `${name} is the exact sum of the people in each ${ref(total, parts)}. Anyone who took part in more than one is counted more than once in it. Use it as a count of people only if that never happened.`,
					cells
				});
			}
		}
	}
	return problems;
}

function ref(total: CellRef, parts: CellRef[]): string {
	return parts[0]?.col === total.col ? 'row' : 'column';
}

function compare(
	source: Source,
	block: Table['block'],
	total: CellRef,
	group: CellRef[]
): TotalCheck | null {
	const stated = readAt(source, total);
	if (stated.kind !== 'number' || stated.unit === '%') return null;
	const readings = group.map((part) => ({ part, reading: readAt(source, part) }));
	const numbers = readings.flatMap(({ part, reading: r }) =>
		r.kind === 'number' ? [{ part, ...r }] : []
	);
	if (numbers.length === 0) return null;
	const added = add(numbers.map(({ value }) => value));
	const difference = add([stated.value, -added]);
	const guess = guessMeasure(textAt(source, block.headingRow, total.col), stated.unit);
	if (guess.adding === 'rate') return null;
	const hidden = readings.filter(({ reading: r }) => r.kind === 'withheld').map(({ part }) => part);
	const gap = readings.some(({ reading: r }) => r.kind === 'blank' || r.kind === 'text');
	const largest = Math.max(...numbers.map(({ value }) => value));

	const verdict = ((): TotalCheck['verdict'] => {
		if (difference === 0) return 'matches';
		if (hidden.length > 0 && difference > 0) {
			const most = hidden.map((part) => limit(textAt(source, part.row, part.col)));
			if (most.includes(null) || difference <= add(most as number[])) return 'hidden';
		}
		if (guess.measure === 'money' || guess.measure === 'hours') {
			// Rounding errors partly cancel out, so allow three standard deviations and not the worst case.
			const step = 10 ** -Math.max(stated.decimals, ...numbers.map(({ decimals }) => decimals));
			if (
				Math.abs(difference) <=
				step * Math.max(1, 3 * Math.sqrt((numbers.length + 1) / 12)) + 1e-9
			) {
				return 'rounding';
			}
		}
		if (guess.adding === 'people' && difference < 0 && stated.value >= largest) return 'overlap';
		return gap && difference > 0 ? 'gap' : 'differs';
	})();
	const parts = numbers.map(({ part }) => part);
	const without = readings.filter(({ reading: r }) => r.kind !== 'number').map(({ part }) => part);
	return {
		total,
		parts,
		without,
		stated: stated.value,
		added,
		matches: verdict === 'matches',
		verdict
	};
}

/** The highest whole number a hidden cell can stand for, or null when it does not say. */
export function limit(text: string): number | null {
	const digits = /\d+/.exec(text);
	return digits ? Number(digits[0]) - 1 : null;
}

/** The sets of rows a total might cover: those since the last total, all of them, or the totals. */
function partsAbove(
	source: Source,
	rows: number[],
	numbers: number[],
	row: number,
	col: number,
	totals: ReadonlySet<number>
): CellRef[][] {
	// With one number column, a name with nothing beside it is a gap and not a section title.
	const above = rows.filter(
		(r) =>
			r < row &&
			(hasWordsOrNumbers(source, r, numbers) ||
				(numbers.length === 1 && textAt(source, r, source.labelCol) !== ''))
	);
	const previous = above.filter((r) => totals.has(r));
	return [
		above.filter((r) => r > (previous.at(-1) ?? -1)),
		above.filter((r) => !totals.has(r)),
		previous
	].map((found) => found.map((r) => ({ row: r, col })));
}

/** A total’s name can sit in any column to the left of the numbers. */
function labelIn(source: Source, row: number, numbers: number[]): string {
	const own = textAt(source, row, source.labelCol);
	const words = range(0, Math.min(columnCount(source), numbers[0] ?? 0)).map((col) =>
		textAt(source, row, col)
	);
	return words.find((text) => EXACT.test(text)) ?? own;
}

function countsPeople(source: Source, block: Table['block'], total: CellRef): boolean {
	return guessMeasure(textAt(source, block.headingRow, total.col)).adding === 'people';
}

function allMoney(source: Source, block: Table['block'], rows: number[], cols: number[]): boolean {
	return (
		cols.length > 0 &&
		cols.every((col) => {
			const units = rows.flatMap((row) => {
				const r = reading(source, row, col);
				return r.kind === 'number' ? [r.unit] : [];
			});
			return (
				units.every((unit) => unit === '£') ||
				guessMeasure(textAt(source, block.headingRow, col)).measure === 'money'
			);
		})
	);
}

function isNumber(source: Source, row: number, col: number): boolean {
	return reading(source, row, col).kind === 'number';
}

function numberOrNull(source: Source, cell: CellRef): number | null {
	const r = readAt(source, cell);
	return r.kind === 'number' ? r.value : null;
}

function numberAt(source: Source, cell: CellRef): number {
	return numberOrNull(source, cell) ?? NaN;
}

function sumOf(source: Source, cells: CellRef[]): number {
	return add(cells.map((cell) => numberOrNull(source, cell) ?? 0));
}

function offBy({ stated, added }: TotalCheck): number {
	return Math.abs(stated - added);
}

function show(value: number): string {
	return value.toLocaleString('en-GB', { maximumFractionDigits: 2 });
}
