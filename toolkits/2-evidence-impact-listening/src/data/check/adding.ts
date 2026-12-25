/**
 * Decides whether the cells someone picked can be added into one figure.
 *
 * The rule that matters most: people counted once per activity cannot be added across activities,
 * because one person can go to several. The true number lies between the largest cell (everyone else
 * was already in it) and the sum (nobody went twice). Only the charity knows where.
 */
import type { Measure } from '../../lib/figures';
import { add, cellName, type CellRef, type Source } from '../../lib/table';
import { monthOf, quarterOf, readDate } from './dates';
import { areSeparateGroups } from './groups';
import type { Table } from './layout';
import { guessMeasure } from './measures';
import { list, reading, textAt, type Problem } from './problem';
import { readTables } from './tables';
import { limit, totalChecksIn } from './totals';

export interface AddingCheck {
	/**
	 * “yes”: the sum is right.
	 * “ask”: right only if the person says each one is in a single row. Do not show a sum until then.
	 * “no”: the sum would be wrong whatever the person says.
	 */
	verdict: 'yes' | 'ask' | 'no';
	/** For “ask”, worded so that “no” means the cells can be added. */
	question: string | null;
	problems: Problem[];
	/** What the true total can be, when the cells limit it. */
	atLeast: number | null;
	atMost: number | null;
}

export function checkAdding(source: Source, cells: CellRef[], measure: Measure): AddingCheck {
	const problems: Problem[] = [];
	const { tables } = readTables(source);
	const tableOf = (ref: CellRef) =>
		tables.find(({ block }) => ref.row >= block.headingRow && ref.row <= block.lastRow) ??
		tables[0]!;
	const parts = cells.map((ref) => ({ ref, reading: reading(source, ref.row, ref.col) }));
	const numbers = parts.flatMap(({ ref, reading: r }) =>
		r.kind === 'number' ? [{ ref, ...r }] : []
	);
	const sum = add(numbers.map(({ value }) => value));
	const done = (
		verdict: AddingCheck['verdict'],
		bounds: [number, number | null] | null,
		question: string | null = null
	) => ({
		verdict,
		question,
		problems,
		atLeast: bounds?.[0] ?? null,
		atMost: bounds?.[1] ?? null
	});
	if (cells.length < 2) return done('yes', null);

	const no = (code: string, message: string, at: CellRef[] = cells) =>
		problems.push({ code, level: 'stop', message, cells: at });
	const headingOf = (ref: CellRef) => textAt(source, tableOf(ref).block.headingRow, ref.col);
	const labelOf = (ref: CellRef) => textAt(source, ref.row, source.labelCol);

	const covered = totalsWithTheirParts(cells, tableOf, headingOf);
	if (covered.length > 0) {
		no(
			'total_and_parts',
			`${list(covered.map(cellName))} already ${covered.length === 1 ? 'includes' : 'include'} other cells you chose, so adding would count them twice. Choose the total alone, or the cells without it.`,
			covered
		);
	}
	const guesses = cells.map((ref, i) => {
		const r = parts[i]!.reading;
		return guessMeasure(headingOf(ref), r.kind === 'number' ? r.unit : null);
	});
	if (guesses.some(({ adding }) => adding === 'rate')) {
		no(
			'rate_added',
			'Percentages, averages and scores cannot be added. Work out one figure from the counts behind them.'
		);
	}
	const measures = new Set(guesses.map((guess) => guess.measure));
	if (measures.size > 1 && !measures.has(null)) {
		no(
			'different_things',
			`These columns count different things (${list([...new Set(cells.map(headingOf))].map((h) => `“${h}”`))}), so one total would mean nothing. Make a figure for each.`
		);
	}
	const oneColumn = cells.every((ref) => ref.col === cells[0]!.col);
	const names = cells.map(oneColumn ? labelOf : headingOf);
	const isTime = names.every(
		(name) => monthOf(name) !== null || quarterOf(name) !== null || readDate(name).kind === 'date'
	);
	if (guesses.some(({ adding }) => adding === 'snapshot') && isTime) {
		no(
			'snapshot_added',
			'Each of these is a count on one date, so adding them would count the same people or money again each time. Choose the latest one.'
		);
	}
	if (problems.length > 0) return done('no', null);

	// A hidden number is above zero and below the limit written in the cell.
	const hidden = parts.filter(({ reading: r }) => r.kind === 'withheld').map(({ ref }) => ref);
	const extra = hidden.map((ref) => limit(textAt(source, ref.row, ref.col)));
	const mostHidden = extra.includes(null) ? null : add(extra as number[]);
	if (hidden.length > 0) {
		problems.push({
			code: 'hidden_in_total',
			level: 'check',
			message: `${list(hidden.map(cellName))} ${hidden.length === 1 ? 'hides a small number' : 'hide small numbers'}, so the total is at least ${sum.toLocaleString('en-GB')}${mostHidden === null ? '' : ` and at most ${add([sum, mostHidden]).toLocaleString('en-GB')}`}. Use the full number from your own records if you have it.`,
			cells: hidden
		});
	}
	const missing = parts
		.filter(({ reading: r }) => r.kind === 'blank' || r.kind === 'text')
		.map(({ ref }) => ref);
	const nameWithText = (ref: CellRef) => {
		const text = textAt(source, ref.row, ref.col).trim();
		return text ? `${cellName(ref)} (“${text}”)` : cellName(ref);
	};
	if (missing.length > 0) {
		problems.push({
			code: 'gap_in_total',
			level: 'check',
			message: `${list(missing.map(nameWithText))} ${missing.length === 1 ? 'has' : 'have'} no number that this page can read, so this total covers ${cells.length - missing.length} of ${cells.length} cells. Say so in the report, or fill the gap.`,
			cells: missing
		});
	}

	const countsPeople = measure === 'people' || measure === 'volunteers';
	const over = oneColumn ? headingOf({ ...cells[0]!, col: source.labelCol }) : '';
	if (!countsPeople || areSeparateGroups(names, over)) {
		const known = missing.length === 0;
		const bounds: [number, number | null] = [
			sum,
			known && mostHidden !== null ? add([sum, mostHidden]) : null
		];
		// “Actual: people supported 142, sessions delivered 88” is a list of measures.
		const kinds = new Set(
			names.map((name) => guessMeasure(name).measure).filter((k) => k !== null)
		);
		if (oneColumn && guesses[0]!.measure === null && kinds.size > 1) {
			problems.push({
				code: 'maybe_different_things',
				level: 'check',
				message: `These rows may count different things, such as “${names[0]}” and “${names.at(-1)}”. One total of different things would mean nothing.`,
				cells
			});
			return done('ask', null, 'Do any of these rows count different things?');
		}
		return done('yes', bounds);
	}
	const largest = Math.max(...numbers.map(({ value }) => value));
	const most = missing.length > 0 || mostHidden === null ? null : add([sum, mostHidden]);
	const who = measure === 'people' ? 'person' : 'volunteer';
	const where = isTime
		? oneColumn
			? 'these rows'
			: 'these columns'
		: oneColumn
			? 'these rows'
			: 'these columns';
	problems.push({
		code: 'people_counted_twice',
		level: 'check',
		message: `Adding these gives ${sum.toLocaleString('en-GB')}, but one ${who} can be in several of them. The true number is at least ${largest.toLocaleString('en-GB')}${most === null ? '' : ` and at most ${most.toLocaleString('en-GB')}`}. Use a figure for the whole project if your records have one, or report each separately.`,
		cells
	});
	return done(
		'ask',
		[largest, most],
		`Could the same ${who} be counted in more than one of ${where}?`
	);
}

/** Totals picked together with something they cover, including a quarter picked with its months. */
function totalsWithTheirParts(
	cells: CellRef[],
	tableOf: (ref: CellRef) => Table,
	headingOf: (ref: CellRef) => string
): CellRef[] {
	return cells.filter((ref) => {
		const { totals, totalCols } = tableOf(ref);
		const sameCol = cells.filter(
			(o) => o !== ref && o.col === ref.col && tableOf(o) === tableOf(ref)
		);
		const sameRow = cells.filter((o) => o !== ref && o.row === ref.row);
		// Subtotals can be added to each other. A total under other totals covers them as well.
		const coversRows =
			totals.has(ref.row) &&
			sameCol.some((o) => o.row < ref.row && (!totals.has(o.row) || coversTotals(ref, o)));
		const covers = totalCols.get(ref.col) ?? [];
		const quarter =
			quarterOf(headingOf(ref)) !== null && sameRow.some((o) => monthOf(headingOf(o)) !== null);
		return coversRows || sameRow.some((o) => covers.includes(o.col)) || quarter;
	});

	function coversTotals(ref: CellRef, other: CellRef): boolean {
		const table = tableOf(ref);
		const check = totalChecksIn(table).find(
			({ total }) => total.row === ref.row && total.col === ref.col
		);
		return check?.verdict === 'matches' && check.parts.some((part) => part.row === other.row);
	}
}
