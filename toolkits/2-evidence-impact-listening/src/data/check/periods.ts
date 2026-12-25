import { cellName, columnCount, columnLetter, range, type CellRef } from '../../lib/table';
import { monthOf, quarterOf, readDate, type DateReading } from './dates';
import { gaps, overlaps, readAgeBand } from './groups';
import type { Table } from './layout';
import { list, textAt, type Problem } from './problem';

const MONTH_NAMES = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];

export function checkPeriods({ source, block, rows }: Table): Problem[] {
	const problems: Problem[] = [];
	for (const col of range(0, columnCount(source))) {
		const cells = rows
			.map((row) => ({ ref: { row, col }, text: textAt(source, row, col) }))
			.filter(({ text }) => text !== '');
		const changed = ageBandsTurnedIntoDates(cells);
		if (changed) problems.push(changed);
		else problems.push(...checkDateColumn(cells, columnLetter(col)));
		if (col === source.labelCol && !changed) {
			problems.push(...checkMonths(cells), ...checkAgeBands(cells));
		}
	}
	// Months and age groups are as often headings across the top as names down the side.
	const headings = range(0, columnCount(source))
		.map((col) => ({
			ref: { row: block.headingRow, col },
			text: textAt(source, block.headingRow, col)
		}))
		.filter(({ ref, text }) => text !== '' && ref.col !== source.labelCol);
	const changed = ageBandsTurnedIntoDates(headings);
	if (changed) problems.push(changed);
	else problems.push(...checkMonths(headings), ...checkAgeBands(headings));
	return problems;
}

interface Entry {
	ref: CellRef;
	text: string;
}

function checkDateColumn(cells: Entry[], letter: string): Problem[] {
	const dates = cells.map((cell) => ({ ...cell, date: readDate(cell.text) }));
	const read = dates.filter(({ date }) => date.kind !== 'none');
	// Two dates in a column of names are a coincidence. Most of the column has to be dates.
	if (read.length < 2 || read.length < cells.length * 0.6) return [];
	const problems: Problem[] = [];
	const unclear = (why: Extract<DateReading, { kind: 'unclear' }>['why']) =>
		read.filter(({ date }) => date.kind === 'unclear' && date.why === why).map(({ ref }) => ref);

	const impossible = unclear('impossible');
	if (impossible.length > 0) {
		problems.push({
			code: 'impossible_date',
			level: 'check',
			message: `${list(impossible.map(cellName))} ${impossible.length === 1 ? 'is a date' : 'are dates'} that ${impossible.length === 1 ? 'does' : 'do'} not exist. Check the day and the month.`,
			cells: impossible
		});
	}
	const monthFirst = unclear('month_first');
	if (monthFirst.length > 0) {
		const swappable = read
			.filter(({ date }) => date.kind === 'date' && date.swappable)
			.map(({ ref }) => ref);
		const others =
			swappable.length > 0
				? ` That puts ${swappable.length === 1 ? 'one other date' : `${swappable.length} other dates`} in doubt too, such as ${cellName(swappable[0]!)}.`
				: '';
		problems.push({
			code: 'month_first',
			level: 'check',
			message: `${list(monthFirst.map(cellName))} ${monthFirst.length === 1 ? 'has' : 'have'} the month before the day, as in the United States.${others} Write the dates in column ${letter} one way, such as 3 April 2026.`,
			cells: [...monthFirst, ...swappable]
		});
	}
	return problems;
}

/** Months in order with one left out usually mean a total that is too low. */
function checkMonths(cells: Entry[]): Problem[] {
	const months = cells
		.map((cell) => ({ ...cell, month: monthOf(cell.text) }))
		.filter((cell): cell is Entry & { month: number } => cell.month !== null);
	if (months.length < 3 || months.length < cells.length * 0.6) return [];
	const problems: Problem[] = [];

	const seen = new Set(months.map(({ text }) => text.toLowerCase()));
	const missing: string[] = [];
	for (let i = 1; i < months.length; i += 1) {
		const step = (months[i]!.month - months[i - 1]!.month + 12) % 12;
		// Longer jumps are more likely to be a new year or another activity than a gap.
		if (step < 2 || step > 4) continue;
		for (let n = 1; n < step; n += 1) {
			const month = (months[i - 1]!.month - 1 + n) % 12;
			if (!months.some((m) => m.month === month + 1)) missing.push(MONTH_NAMES[month]!);
		}
	}
	if (missing.length > 0 && seen.size === months.length) {
		problems.push({
			code: 'missing_month',
			level: 'check',
			message: `There is nothing for ${list(missing)}. If nothing ran then, add ${missing.length === 1 ? 'it' : 'them'} with 0. If the numbers are missing, a total for the period would be too low.`,
			cells: months.map(({ ref }) => ref)
		});
	}

	const quarters = cells.filter(({ text }) => quarterOf(text) !== null);
	if (quarters.length > 0) {
		problems.push({
			code: 'quarters_among_months',
			level: 'check',
			message: `${list(quarters.map(({ ref }) => cellName(ref)))} ${quarters.length === 1 ? 'is a quarter' : 'are quarters'} in a list of months. Adding ${quarters.length === 1 ? 'it' : 'them'} to the months would count the same activity twice.`,
			cells: quarters.map(({ ref }) => ref)
		});
	}
	return problems;
}

function checkAgeBands(cells: Entry[]): Problem[] {
	const bands = cells.flatMap(({ ref, text }) => {
		const band = readAgeBand(text);
		return band ? [{ ref, text, band }] : [];
	});
	if (bands.length < 3) return [];
	const problems: Problem[] = [];
	const shared = overlaps(bands.map(({ band }) => band));
	if (shared.length > 0) {
		const [first] = shared;
		const [a, b] = first!.between.map((i) => bands[i]!);
		problems.push({
			code: 'age_bands_overlap',
			level: 'check',
			message: `The age groups “${a!.text}” and “${b!.text}” both include age ${first!.shared}. ${first!.ages === 1 ? 'It is not clear which one someone that age is in, and your next file may do it differently.' : 'People in both could be counted twice.'}`,
			cells: [a!.ref, b!.ref]
		});
	}
	const uncovered = gaps(bands.map(({ band }) => band));
	if (uncovered.length > 0) {
		const ages = uncovered.map(({ from, to }) => (from === to ? `${from}` : `${from} to ${to}`));
		problems.push({
			code: 'age_bands_gap',
			level: 'note',
			message: `No age group covers ${list(ages)}. Check whether anyone that age took part.`,
			cells: bands.map(({ ref }) => ref)
		});
	}
	return problems;
}

/** Excel turns the age group 5-10 into 05-Oct, and 11-17 into Nov-17. */
function ageBandsTurnedIntoDates(cells: Entry[]): Problem | null {
	const bands = cells.filter(({ text }) => readAgeBand(text) !== null);
	const dates = cells
		.map((cell) => ({ ...cell, was: asAgeBand(cell.text) }))
		.filter((cell): cell is Entry & { was: string } => cell.was !== null);
	if (
		bands.length === 0 ||
		dates.length === 0 ||
		bands.length + dates.length < cells.length * 0.6
	) {
		return null;
	}
	const examples = dates.map(
		({ ref, text, was }) => `${cellName(ref)} (“${text}”, probably ${was})`
	);
	return {
		code: 'age_group_as_date',
		level: 'check',
		message: `Excel has turned ${dates.length === 1 ? 'an age group' : 'age groups'} into ${dates.length === 1 ? 'a date' : 'dates'}: ${list(examples)}. In your spreadsheet, format the column as text and type the age groups again.`,
		cells: dates.map(({ ref }) => ref)
	};
}

function asAgeBand(text: string): string | null {
	const m = /^(?:(\d{1,2})-([a-z]{3})|([a-z]{3})-(\d{2}))$/i.exec(text.trim());
	if (!m) return null;
	const month = monthOf(m[2] ?? m[3]!);
	if (month === null) return null;
	const [from, to] = m[1] ? [+m[1], month] : [month, +m[4]!];
	return from < to ? `${from}–${to}` : null;
}
