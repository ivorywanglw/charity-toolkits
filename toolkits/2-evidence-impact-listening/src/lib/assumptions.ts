import { checkTotals, isTotalName, readTables } from '../data/check';
import {
	add,
	cellAt,
	heading,
	mostHidden,
	numberAt,
	readAt,
	rowLabel,
	type CellRef,
	type Source
} from './table';
import type { Equation } from './suppression';
import { cleanName } from './versions';

/**
 * Works out what a reader can assume about numbers that belong together. It does not rely on a row
 * being called “Total”: a reader who sees 100 and 97 needs only the arithmetic. So any number that
 * equals the sum of a whole row or column of a table is treated as its total, in whatever place,
 * under whatever name and even in another file.
 */

export const cellKey = (source: Source, ref: CellRef) => `${source.id}:${ref.row}:${ref.col}`;

type KeyOf = typeof cellKey;

/** What a row or a column is called, which can be more than one name. */
export interface NamesOf {
	rows(source: Source, row: number): string[];
	cols(source: Source, col: number): string[];
}

export const ownNames: NamesOf = {
	rows: (source, row) => [cleanName(rowLabel(source, row))],
	cols: (source, col) => [cleanName(heading(source, col))]
};

export interface Assumptions {
	equations: Equation[];
	/** Values of the cells in them. Hidden cells get a share of what is left over. */
	values: Map<string, number>;
	/** Cells the file hides itself, as “<5” or “*”. They stay protected whatever their size. */
	secret: Set<string>;
}

/** A cell that only says “*” or “x” may hide a number up to ten, the highest limit in common use. */
const LIKELY_LIMIT = 10;

/** The cells of one row or column that could add up to a total. */
interface Group {
	source: Source;
	numbers: CellRef[];
	hidden: CellRef[];
	sum: number;
	/** What the file calls this row or column. */
	names: string[];
	/** For a column, the heading over the names of its rows, which can say whom it splits up. */
	splits?: string;
	table: { source: Source; cells: CellRef[] };
}

const without = (group: Group, ref: CellRef): Group => ({
	...group,
	numbers: group.numbers.filter((other) => other !== ref),
	sum: add([group.sum, -numberAt(group.source, ref)])
});

interface PublishedSum {
	sum: ReadonlyMap<string, number>;
	value: number;
}

interface NamedSum extends PublishedSum {
	/** What the reports call it, which can differ. */
	names: string[];
}

export function findAssumptions(
	sources: Source[],
	published: PublishedSum[],
	minimum: number,
	keyOf: KeyOf,
	/** Rows on show, each of which can be split up by another table. */
	rows: NamedSum[] = [],
	names: NamesOf = ownNames
): Assumptions {
	const found: Assumptions = { equations: [], values: new Map(), secret: new Set() };
	const all = sources.flatMap((source) => groupsIn(source, names));
	// A line that ends in its own total, under any name, is also a line without it.
	const groups = [...all, ...all.flatMap(withoutTotal)];

	for (const source of sources) {
		for (const { total, parts, without, stated, added, matches } of checkTotals(source)) {
			const hidden = without.filter((ref) => readAt(source, ref).kind === 'withheld');
			// With a gap as well, the difference does not say what the hidden number is.
			const isHidden = hidden.length > 0 && hidden.length === without.length && stated > added;
			if (!matches && !isHidden) continue;
			const group = { source, numbers: parts, hidden: isHidden ? hidden : [], sum: added };
			assume(group, new Map([[keyOf(source, total), 1]]), stated, true);
			found.values.set(keyOf(source, total), stated);
		}
	}
	const gaps = [
		...sources.flatMap((source) => leftOut(source, names)),
		...groups.flatMap((split) => groups.flatMap((row) => leftOutOf(split, row)))
	];
	const cells = gaps.length > 0 ? cellsByName(sources, names) : new Map<string, Place[]>();
	for (const { total, parts, others, rest, names, certain } of gaps) {
		const sum = new Map<string, number>();
		const count = ({ source, ref }: Place, times: number) => {
			const key = keyOf(source, ref);
			sum.set(key, (sum.get(key) ?? 0) + times);
			found.values.set(key, numberAt(source, ref));
		};
		for (const place of parts) count(place, 1);
		for (const place of total) count(place, -1);
		if (others > 0) sum.set(rest, 1);
		found.equations.push({ sum, value: 0, certain });
		if (others === 0) continue;
		found.values.set(rest, others);
		// Another file can have them under the same name, such as last year's column of women.
		for (const other of new Set(names.flatMap((name) => cells.get(name) ?? []))) {
			const isInside = [...total, ...parts].some(({ source }) => source === other.source);
			if (isInside || numberAt(other.source, other.ref) !== others) continue;
			const key = keyOf(other.source, other.ref);
			if (sum.has(key)) continue;
			found.values.set(key, others);
			found.equations.push({ sum: new Map([[rest, 1]]).set(key, -1), value: 0 });
		}
	}
	for (const [a, b] of sources.flatMap(sameTwice)) {
		const value = numberAt(a.source, a.ref);
		const keys = [keyOf(a.source, a.ref), keyOf(b.source, b.ref)] as const;
		for (const key of keys) found.values.set(key, value);
		if (keys[0] === keys[1]) continue;
		const sum = new Map([
			[keys[0], 1],
			[keys[1], -1]
		]);
		found.equations.push({ sum, value: 0 });
	}
	for (const group of groups) {
		for (const candidate of group.numbers) {
			const value = numberAt(group.source, candidate);
			const others = without(group, candidate);
			if (!couldBeTotal(value, others)) continue;
			const key = keyOf(group.source, candidate);
			found.values.set(key, value);
			assume(others, new Map([[key, 1]]), value);
		}
		const cells = new Set([...group.numbers, ...group.hidden].map((r) => keyOf(group.source, r)));
		for (const { sum, value } of published) {
			if ([...sum.keys()].some((cell) => cells.has(cell)) || !couldBeTotal(value, group)) continue;
			assume(group, sum, value);
		}
	}
	for (const { row, group } of splitRows()) assume(group, row.sum, row.value);
	return found;

	/**
	 * “Children 60” is split up by another table of girls and boys. Many numbers are equal by chance,
	 * so the names have to agree, or no other row and no other table may fit.
	 */
	function splitRows(): { row: NamedSum; group: Group }[] {
		// A row does not have to be on show itself: the women and the men in it say what it adds up to.
		const lines = [...groups, ...sources.flatMap((source) => totalsIn(source, names))];
		const keys = new Map(
			[...new Set(lines.map(({ table }) => table))].map((table) => [
				table,
				new Set(table.cells.map((ref) => keyOf(table.source, ref)))
			])
		);
		const isApart = (sum: ReadonlyMap<string, number>, { table }: Group) =>
			![...sum.keys()].some((cell) => keys.get(table)!.has(cell));

		const shown = rows.map((row) => ({ ...row, names: row.names.map(cleanName) }));
		const whole = lines
			.filter(({ numbers, hidden }) => numbers.length > 0 && hidden.length === 0)
			.map(({ source, numbers, sum: value, names }) => ({
				sum: new Map(numbers.map((ref) => [keyOf(source, ref), 1])),
				value,
				names
			}));

		const byName = new Map<string, NamedSum[]>();
		for (const row of [...shown, ...whole]) {
			for (const name of new Set(row.names)) {
				if (name !== '') byName.set(name, [...(byName.get(name) ?? []), row]);
			}
		}
		const sameName = lines.flatMap((group) => {
			const { numbers, hidden, names, sum: added } = group;
			const isSame = (value: number) =>
				numbers.length > 0 && hidden.length === 0 && value === added;
			return [...new Set(names.flatMap((name) => byName.get(name) ?? []))]
				.filter(({ value }) => isSame(value) || couldBeTotal(value, group))
				.filter(({ sum }) => isApart(sum, group))
				.map((row) => ({ row, group }));
		});
		return [...sameName, ...onlyFits(shown), ...onlyFits(whole)];

		function onlyFits(rows: NamedSum[]) {
			const large = rows.filter(({ value }) => value >= minimum);
			const fits = groups.flatMap((group) =>
				large
					.filter(({ sum, value }) => couldBeTotal(value, group) && isApart(sum, group))
					.map((row) => ({ row, group }))
			);
			const byGroup = new Map<Group, NamedSum[]>();
			const byRow = new Map<NamedSum, Group[]>();
			for (const { row, group } of fits) {
				byGroup.set(group, [...(byGroup.get(group) ?? []), row]);
				byRow.set(row, [...(byRow.get(row) ?? []), group]);
			}
			// One row can be on show twice, such as in two versions of a file.
			const isOne = (all: { names: string[] }[]) =>
				all.every(({ names }) => names.some((name) => all[0]!.names.includes(name)));
			return fits.filter(({ row, group }) => isOne(byGroup.get(group)!) && isOne(byRow.get(row)!));
		}
	}

	function withoutTotal(group: Group): Group[] {
		const isTotal = (ref: CellRef) =>
			couldBeTotal(numberAt(group.source, ref), without(group, ref));
		return group.numbers.filter(isTotal).map((ref) => without(group, ref));
	}

	function couldBeTotal(
		value: number,
		{ source, numbers, hidden, sum }: Pick<Group, 'source' | 'numbers' | 'hidden' | 'sum'>
	): boolean {
		const mostIn = (refs: CellRef[]) =>
			add(
				refs.map((ref) =>
					Math.max(minimum - 1, mostHidden(cellAt(source, ref)?.value ?? '') ?? LIKELY_LIMIT)
				)
			);
		if (numbers.length + hidden.length < 2) return false;
		const left = add([value, -sum]);
		return left === 0 ? hidden.length === 0 : left >= hidden.length && left <= mostIn(hidden);
	}

	function assume(
		group: Pick<Group, 'source' | 'numbers' | 'hidden' | 'sum'>,
		total: ReadonlyMap<string, number>,
		value: number,
		certain = false
	) {
		const { source, numbers, hidden } = group;
		const sum = new Map([...numbers, ...hidden].map((ref) => [keyOf(source, ref), 1]));
		for (const [cell, times] of total) sum.set(cell, (sum.get(cell) ?? 0) - times);
		found.equations.push({ sum, value: 0, certain });
		for (const ref of numbers) found.values.set(keyOf(source, ref), numberAt(source, ref));
		const left = add([value, -group.sum]);
		hidden.forEach((ref, i) => {
			const share = Math.floor(left / hidden.length) + (i < left % hidden.length ? 1 : 0);
			found.values.set(keyOf(source, ref), share);
			found.secret.add(keyOf(source, ref));
		});
	}
}

/** People whom a total covers and none of these parts do. */
interface Gap {
	total: Place[];
	parts: Place[];
	others: number;
	/** Stands for them in the equations. */
	rest: string;
	/** What the row or column with the total is called. */
	names: string[];
	certain: boolean;
}

/**
 * A total can cover people who are in no group of the table. With 12 women in a total of 16, the
 * other 4 are as easy to find as if they had a column. An empty cell beside its total is the same.
 */
function leftOut(source: Source, { rows, cols }: NamesOf): Gap[] {
	const checks = checkTotals(source)
		.filter(({ matches }) => !matches)
		.map(({ total, parts }) => ({ total, parts }));
	const single = readTables(source).tables.flatMap((table) =>
		table.numbers
			.filter((col) => isTotalName(heading(source, col)) && !table.totalCols.has(col))
			.flatMap((col) => {
				const parts = table.numbers.filter((other) => other < col);
				return table.rows.map((row) => ({
					total: { row, col },
					parts: parts.map((other) => ({ row, col: other }))
				}));
			})
	);
	return [...checks, ...single].flatMap(({ total, parts }) => {
		const readings = [total, ...parts].map((ref) => readAt(source, ref));
		const isPlain = readings.every((r) => r.kind === 'number' && r.unit === null);
		if (parts.length === 0 || !isPlain) return [];
		const others = add([numberAt(source, total), ...parts.map((ref) => -numberAt(source, ref))]);
		if (others < 0) return [];
		const isAcross = parts.every(({ row }) => row === total.row);
		return [
			{
				total: [{ source, ref: total }],
				parts: parts.map((ref) => ({ source, ref })),
				others,
				// Two versions of a file can share the total and leave out different people.
				rest: `${cellKey(source, total)}:${isAcross ? 'row' : 'column'}`,
				names: isAcross ? rows(source, total.row) : cols(source, total.col),
				certain: true
			}
		];
	});
}

/** A table headed “Children” can count more children than the row of that name in another table. */
function leftOutOf(split: Group, row: Group): Gap[] {
	const { splits } = split;
	const others = add([split.sum, -row.sum]);
	if (splits === undefined || splits === '' || row.splits !== undefined) return [];
	if (row.source === split.source || !row.names.includes(splits) || others <= 0) return [];
	if (row.numbers.length === 0 || row.hidden.length + split.hidden.length > 0) return [];
	const placesOf = ({ source, numbers }: Group) => numbers.map((ref) => ({ source, ref }));
	const rest = `${cellKey(row.source, row.numbers[0]!)}:${split.source.id}`;
	return [
		{
			total: placesOf(split),
			parts: placesOf(row),
			others,
			rest,
			names: row.names,
			certain: false
		}
	];
}

interface Place {
	source: Source;
	ref: CellRef;
}

/** Every number of a table, under the names of its row and of its column. */
function cellsByName(sources: Source[], names: NamesOf): Map<string, Place[]> {
	const found = new Map<string, Place[]>();
	for (const source of sources) {
		for (const { rows, numbers } of readTables(source).tables) {
			for (const ref of rows.flatMap((row) => numbers.map((col) => ({ row, col })))) {
				const reading = readAt(source, ref);
				if (reading.kind !== 'number' || reading.unit !== null) continue;
				for (const name of new Set([
					...names.rows(source, ref.row),
					...names.cols(source, ref.col)
				])) {
					if (!found.has(name)) found.set(name, []);
					found.get(name)!.push({ source, ref });
				}
			}
		}
	}
	return found;
}

/** A total of one row or one column repeats it, so each number is in the table twice. */
function sameTwice(source: Source): [Place, Place][] {
	return readTables(source).tables.flatMap(({ rows, numbers }) => {
		const inRow = (row: number) => numbers.map((col) => ({ row, col }));
		const inCol = (col: number) => rows.map((row) => ({ row, col }));
		const both = [
			...(rows.length === 2 ? [rows.map(inRow)] : []),
			...(numbers.length === 2 ? [numbers.map(inCol)] : [])
		];
		return both.flatMap(([one, two]): [Place, Place][] => {
			const isSame = one!.every((ref, i) => {
				const [a, b] = [readAt(source, ref), readAt(source, two![i]!)];
				return a.kind === 'number' && b.kind === 'number' && a.value === b.value;
			});
			if (!isSame || one!.length < 2) return [];
			return one!.map((ref, i) => [
				{ source, ref },
				{ source, ref: two![i]! }
			]);
		});
	});
}

/** Each total by itself, under the name of the row or column that it is the total of. */
function totalsIn(source: Source, { rows: rowNames, cols: colNames }: NamesOf): Group[] {
	return readTables(source).tables.flatMap(({ rows, numbers, totals, totalCols }) => {
		const table = { source, cells: rows.flatMap((row) => numbers.map((col) => ({ row, col }))) };
		return table.cells.flatMap((ref) => {
			const reading = readAt(source, ref);
			if (reading.kind !== 'number' || reading.unit !== null) return [];
			const [row, col] = [rowLabel(source, ref.row), heading(source, ref.col)];
			const names = [
				...(totalCols.has(ref.col) || isTotalName(col) ? rowNames(source, ref.row) : []),
				...(totals.has(ref.row) || isTotalName(row) ? colNames(source, ref.col) : [])
			];
			const group = { source, table, numbers: [ref], hidden: [], sum: reading.value };
			return names.length > 0 ? [{ ...group, names }] : [];
		});
	});
}

function groupsIn(source: Source, { rows: rowNames, cols: colNames }: NamesOf): Group[] {
	return readTables(source).tables.flatMap((table) => {
		const rows = table.rows.filter((row) => !table.totals.has(row));
		const whole = {
			source,
			cells: table.rows.flatMap((row) => table.numbers.map((col) => ({ row, col })))
		};
		const isPart = (col: number) => !table.totalCols.has(col);
		// Totals at the top are not found by checkTotals, so every row is a candidate here.
		const unread = [...table.totals].filter((row) => row < (rows[0] ?? 0));
		return [
			// A row or column of totals has a total of its own, which can have any name too.
			...table.numbers.map((col) => ({
				cells: [...unread, ...rows].map((row) => ({ row, col })),
				names: [...colNames(source, col), ...ownNames.cols(source, source.labelCol)],
				splits: ownNames.cols(source, source.labelCol)[0]
			})),
			...table.rows.map((row) => ({
				cells: table.numbers.filter(isPart).map((col) => ({ row, col })),
				names: rowNames(source, row),
				splits: undefined
			}))
		].map(({ cells, names, splits }): Group => {
			const plain = cells.filter((ref) => {
				const reading = readAt(source, ref);
				return reading.kind === 'number' && reading.unit === null;
			});
			return {
				source,
				table: whole,
				names,
				splits,
				numbers: plain,
				hidden: cells.filter((ref) => readAt(source, ref).kind === 'withheld'),
				sum: add(plain.map((ref) => numberAt(source, ref)))
			};
		});
	});
}
