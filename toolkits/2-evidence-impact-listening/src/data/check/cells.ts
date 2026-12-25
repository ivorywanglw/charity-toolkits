import { cellName, columnLetter, type CellRef } from '../../lib/table';
import { hasWordsOrNumbers, type Table } from './layout';
import { guessMeasure } from './measures';
import { slipIn, type Slip } from './slips';
import { list, reading, textAt, type Problem } from './problem';

/** Finds cells in number columns that would quietly drop out of a total. */
export function checkCells(table: Table): Problem[] {
	const { source, numbers: columns, rows, totals } = table;
	const problems: Problem[] = [];
	// With several number columns, a row with nothing in any of them is a section title or a note.
	const dataRows = rows.filter(
		(row) =>
			hasWordsOrNumbers(source, row, columns) ||
			(columns.length === 1 && textAt(source, row, source.labelCol) !== '')
	);

	const slips = new Map<string, { slip: Slip | null; cells: CellRef[] }>();
	const dashes: CellRef[] = [];
	const zeroDashes: CellRef[] = [];

	for (const col of columns) {
		const blanks: CellRef[] = [];
		for (const row of dataRows) {
			const kind = reading(source, row, col).kind;
			const text = textAt(source, row, col);
			const ref = { row, col };
			if (kind === 'text') {
				const slip = slipIn(text);
				const key = slip?.code ?? 'words_not_number';
				const entry = slips.get(key) ?? { slip, cells: [] };
				entry.cells.push(ref);
				slips.set(key, entry);
			} else if (kind === 'blank') {
				if (/^[-–—]$/.test(text)) {
					const raw = source.rows[row]?.[col]?.value ?? '';
					(/^\s+\S\s*$/.test(raw) ? zeroDashes : dashes).push(ref);
				} else blanks.push(ref);
			}
		}
		const missing = blanks.filter((ref) => !totals.has(ref.row));
		if (missing.length > 0) {
			const counted = dataRows.filter((row) => !totals.has(row)).length;
			problems.push({
				code: 'missing_numbers',
				level: 'note',
				message: `“${nameOf(table, col)}” has no number in ${missing.length} of ${counted} rows (${list(missing.map(cellName))}). A gap is not counted as zero, so a total would leave ${missing.length === 1 ? 'it' : 'them'} out. If the true number is zero, type 0.`,
				cells: missing
			});
		}
		problems.push(...checkValues(table, col, dataRows));
	}

	for (const [code, { slip, cells }] of slips) {
		const names = list(cells.map(cellName));
		const one = cells.length === 1;
		problems.push({
			code,
			level: slip?.level ?? 'check',
			message: slip
				? `${names} ${slip.says(one)}`
				: `${names} ${one ? 'has' : 'have'} words where the rest of the column has numbers, so a total would leave ${one ? 'it' : 'them'} out.`,
			cells
		});
	}
	if (zeroDashes.length > 0) {
		problems.push({
			code: 'dash_for_zero',
			level: 'check',
			message: `${list(zeroDashes.map(cellName))} ${zeroDashes.length === 1 ? 'has' : 'have'} a dash with spaces around it. Excel’s accounting format shows zero this way. If the number is zero, type 0. Until then, it is treated as not recorded.`,
			cells: zeroDashes
		});
	}
	if (dashes.length > 0) {
		problems.push({
			code: 'dash',
			level: 'note',
			message: `${list(dashes.map(cellName))} ${dashes.length === 1 ? 'has' : 'have'} a dash, which could mean zero or not recorded. It is treated as not recorded. If the number is zero, type 0.`,
			cells: dashes
		});
	}
	return problems;
}

/** Checks numbers against what the column says it counts. */
function checkValues(table: Table, col: number, rows: number[]): Problem[] {
	const { source } = table;
	const problems: Problem[] = [];
	const name = nameOf(table, col);
	const numbers = rows.flatMap((row) => {
		const r = reading(source, row, col);
		return r.kind === 'number' ? [{ ...r, ref: { row, col } }] : [];
	});
	const add = (code: string, found: { ref: CellRef }[], says: (names: string) => string) => {
		if (found.length === 0) return;
		const cells = found.map(({ ref }) => ref);
		problems.push({ code, level: 'check', message: says(list(cells.map(cellName))), cells });
	};

	const percent = numbers.filter(({ unit }) => unit === '%');
	if (percent.length > 0 && percent.length < numbers.length) {
		const fewer =
			percent.length * 2 <= numbers.length ? percent : numbers.filter((n) => n.unit !== '%');
		add(
			'mixed_units',
			fewer,
			(cells) =>
				`“${name}” mixes percentages with other numbers (${cells}). Put them in separate columns, because they cannot be added or compared.`
		);
	}
	const { measure, adding } = guessMeasure(name);
	add(
		'over_100_percent',
		percent.filter(
			({ value }) =>
				value < 0 ||
				(value > 100 && !/change|increase|growth|target|budget|achieved|plan/i.test(name))
		),
		(cells) =>
			`${cells}: a share cannot be below 0% or above 100%. Check the number and what it is a share of.`
	);
	const counts = ['people', 'attendances', 'volunteers', 'activity'].includes(measure ?? '');
	if (counts && adding !== 'rate') {
		const plainNumbers = numbers.filter(({ unit }) => unit === null);
		add(
			'negative_count',
			plainNumbers.filter(({ value }) => value < 0),
			(cells) => `${cells}: “${name}” is a count, so it cannot be below zero. Check the number.`
		);
		add(
			'part_of_a_person',
			plainNumbers.filter(({ value }) => !Number.isInteger(value)),
			(cells) =>
				`${cells}: “${name}” looks like a count, so it should be a whole number. If it is an average, say so in the heading.`
		);
	}
	return problems;
}

function nameOf({ source, block }: Table, col: number): string {
	return textAt(source, block.headingRow, col) || `Column ${columnLetter(col)}`;
}
