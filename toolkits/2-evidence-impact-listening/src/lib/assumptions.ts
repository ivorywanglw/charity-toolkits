import { checkTotals, isTotalName, readTables } from '../data/check';
import {
	add,
	cellAt,
	heading,
	mostHidden,
	numberAt,
	range,
	readAt,
	rowLabel,
	type CellRef,
	type Source
} from './table';
import type { Cover } from './covers';
import type { Equation } from './suppression';
import { cleanName, isSameCell, MOST_HIDDEN } from './versions';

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

/** In a larger table many rows add up to the same number, so a match says little and takes long. */
const MOST_CELLS = 100;

/** Two or more rows that follow each other, or all rows but one or two. */
function severalOf(line: Group): Group[] {
	const { source, numbers } = line;
	const values = numbers.map((ref) => numberAt(source, ref));
	const size = numbers.length;
	const found = new Map<string, number[]>();
	const keep = (places: number[]) => {
		if (places.length > 1 && places.length < size) found.set(places.join(), places);
	};
	const all = range(0, size);
	for (const from of all) {
		for (const to of range(from + 2, size + 1)) keep(range(from, to));
		for (const other of range(from, size)) keep(all.filter((i) => i !== from && i !== other));
	}
	return [...found.values()].map((places) => ({
		...line,
		numbers: places.map((i) => numbers[i]!),
		sum: add(places.map((i) => values[i]!))
	}));
}

/** Many numbers are equal by chance, so nothing else may fit the row, and nothing else the group. */
function withoutRivals<Row extends { names: string[] }>(fits: { row: Row; group: Group }[]) {
	const byGroup = new Map<Group, Row[]>();
	const byRow = new Map<Row, Group[]>();
	for (const { row, group } of fits) {
		byGroup.set(group, [...(byGroup.get(group) ?? []), row]);
		byRow.set(row, [...(byRow.get(row) ?? []), group]);
	}
	// One row can be there twice, such as in two versions of a file.
	const isOne = (all: { names: string[] }[]) =>
		all.every(({ names }) => names.some((name) => all[0]!.names.includes(name)));
	return fits.filter(({ row, group }) => isOne(byGroup.get(group)!) && isOne(byRow.get(row)!));
}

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
	names: NamesOf = ownNames,
	covers: Cover[] = []
): Assumptions {
	const found: Assumptions = { equations: [], values: new Map(), secret: new Set() };
	const shares: { keys: string[]; left: number }[] = [];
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
	const elsewhere = ({ names, total, parts }: Gap) =>
		[...new Set(names.flatMap((name) => cells.get(name) ?? []))].filter(
			({ source }) => ![...total, ...parts].some((place) => place.source === source)
		);
	for (const gap of gaps.filter(({ hidden }) => hidden.length === 0)) {
		const { others, rest, certain } = gap;
		const sum = count(gap);
		if (others > 0) sum.set(rest, 1);
		found.equations.push({ sum, value: 0, certain });
		if (others === 0) continue;
		found.values.set(rest, others);
		// Another file can have them under the same name, such as last year's column of women.
		for (const other of elsewhere(gap)) {
			if (numberAt(other.source, other.ref) !== others) continue;
			const key = keyOf(other.source, other.ref);
			if (sum.has(key)) continue;
			found.values.set(key, others);
			found.equations.push({ sum: new Map([[rest, 1]]).set(key, -1), value: 0 });
		}
	}
	for (const [a, b] of sources.flatMap(sameTwice)) {
		const keys = [keyOf(a.source, a.ref), keyOf(b.source, b.ref)] as const;
		const isHidden = ({ source, ref }: Place) => readAt(source, ref).kind === 'withheld';
		const value = numberAt(a.source, isHidden(a) ? b.ref : a.ref);
		for (const place of [a, b]) {
			if (isHidden(place)) share(place.source, [place.ref], value);
			else found.values.set(keyOf(place.source, place.ref), value);
		}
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
	for (const { row, group } of splitSeveral()) {
		assume(group, new Map(row.numbers.map((ref) => [keyOf(row.source, ref), 1])), row.sum);
	}
	covers.forEach(assumeCover);
	const known = hiddenValues();
	for (const gap of gaps.filter(({ hidden }) => hidden.length > 0)) assumeHidden(gap, known);
	for (const [key, value] of hiddenValues()) found.values.set(key, value);
	return found;

	/** The person said, or the numbers leave no other choice, that both of these count the same people. */
	function assumeCover({ part, whole, rows }: Cover) {
		const sides = [part, { sourceId: whole.sourceId, cells: rows }].map(({ sourceId, cells }) => {
			const source = sources.find(({ id }) => id === sourceId);
			const isKind = (kind: string) => (ref: CellRef) =>
				source !== undefined && readAt(source, ref).kind === kind;
			const numbers = cells.filter(isKind('number'));
			const sum = add(numbers.map((ref) => numberAt(source!, ref)));
			return { source, numbers, hidden: cells.filter(isKind('withheld')), sum };
		});
		const [a, b] = sides as [(typeof sides)[number], (typeof sides)[number]];
		if (!a.source || !b.source) return;
		const sum = new Map<string, number>();
		for (const [{ source, numbers, hidden }, times] of [
			[a, 1],
			[b, -1]
		] as const) {
			for (const ref of [...numbers, ...hidden]) {
				const key = keyOf(source!, ref);
				sum.set(key, (sum.get(key) ?? 0) + times);
			}
			for (const ref of numbers) found.values.set(keyOf(source!, ref), numberAt(source!, ref));
		}
		// If both hide a number, those of the one side are taken to be as small as they can be.
		const left = add([b.sum, b.hidden.length, -a.sum]);
		if (a.hidden.length > 0) {
			if (b.hidden.length > 0) share(b.source, b.hidden, b.hidden.length);
			share(a.source, a.hidden, left);
		} else share(b.source, b.hidden, add([a.sum, -b.sum]));
		found.equations.push({ sum, value: 0 });
	}

	function count({ total, parts }: Pick<Gap, 'total' | 'parts'>) {
		const sum = new Map<string, number>();
		for (const [places, times] of [
			[parts, 1],
			[total, -1]
		] as const) {
			for (const { source, ref } of places) {
				const key = keyOf(source, ref);
				sum.set(key, (sum.get(key) ?? 0) + times);
				found.values.set(key, numberAt(source, ref));
			}
		}
		return sum;
	}

	/**
	 * A total less its parts leaves the hidden ones and the people in no group. If another file has
	 * those people, that gives the hidden ones away. Otherwise a reader can only suppose that there
	 * are none.
	 */
	function assumeHidden(gap: Gap, values: ReadonlyMap<string, number>) {
		const { source } = gap.hidden[0]!;
		const refs = gap.hidden.map(({ ref }) => ref);
		const known = refs.map((ref) => values.get(keyOf(source, ref)));
		const isUnclear = known.includes(undefined);
		const agrees = (left: number) => isUnclear || add(known.map((value) => value!)) === left;
		const others = new Map(
			elsewhere(gap)
				.filter((place) => couldHide(gap.others - numberAt(place.source, place.ref), source, refs))
				.map((place) => [keyOf(place.source, place.ref), place])
		);
		const other = others.size === 1 ? [...others.values()] : [];
		if (other.length === 0 && !(couldHide(gap.others, source, refs) && agrees(gap.others))) return;
		const sum = count({ ...gap, parts: [...gap.parts, ...other] });
		for (const ref of refs) sum.set(keyOf(source, ref), 1);
		const left = other.map(({ source, ref }) => -numberAt(source, ref));
		share(source, refs, add([gap.others, ...left]));
		found.equations.push({ sum, value: 0 });
	}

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
			return withoutRivals(fits);
		}
	}

	/**
	 * A table can split up several rows of another together, such as the areas that boys and girls come
	 * from, without those of no stated gender. The rows have to follow each other, or be all but one or
	 * two, and no other rows may fit.
	 */
	function splitSeveral(): { row: Group; group: Group }[] {
		const whole = groups
			.filter(({ table }) => table.cells.length <= MOST_CELLS)
			.filter(({ numbers, hidden }) => numbers.length > 1 && hidden.length === 0);
		const bySum = new Map<number, Group[]>();
		for (const group of whole) bySum.set(group.sum, [...(bySum.get(group.sum) ?? []), group]);
		const fits = whole
			.filter(({ numbers }) => numbers.length > 2)
			.flatMap((line) => {
				const bySize = new Map<number, Group[]>();
				for (const row of severalOf(line)) {
					bySize.set(row.sum, [...(bySize.get(row.sum) ?? []), row]);
				}
				return [...bySize.values()]
					.filter((rows) => rows.length === 1 && rows[0]!.sum >= minimum)
					.flatMap(([row]) =>
						(bySum.get(row!.sum) ?? [])
							.filter(({ table }) => table !== line.table)
							.map((group) => ({ row: row!, group }))
					);
			});
		return withoutRivals(fits);
	}

	function withoutTotal(group: Group): Group[] {
		// With a hidden number, any other could be the total, and most of those guesses are wrong.
		if (group.hidden.length > 0) return [];
		const isTotal = (ref: CellRef) =>
			couldBeTotal(numberAt(group.source, ref), without(group, ref));
		return group.numbers.filter(isTotal).map((ref) => without(group, ref));
	}

	function couldBeTotal(
		value: number,
		{ source, numbers, hidden, sum }: Pick<Group, 'source' | 'numbers' | 'hidden' | 'sum'>
	): boolean {
		// Zeros add up to zero wherever they are, and that says nothing about a person.
		if (value === 0 || numbers.length + hidden.length < 2) return false;
		const left = add([value, -sum]);
		return left === 0 ? hidden.length === 0 : couldHide(left, source, hidden);
	}

	/** Whether these hidden cells can hold this many people together. */
	function couldHide(left: number, source: Source, hidden: CellRef[]): boolean {
		const most = hidden.map((ref) =>
			Math.max(minimum - 1, mostHidden(cellAt(source, ref)?.value ?? '') ?? MOST_HIDDEN)
		);
		return left >= hidden.length && left <= add(most);
	}

	function share(source: Source, hidden: CellRef[], left: number) {
		const keys = hidden.map((ref) => keyOf(source, ref));
		for (const key of keys) found.secret.add(key);
		if (keys.length > 0) shares.push({ keys, left });
	}

	/** Works out the hidden numbers that add up everywhere, as far as that is possible. */
	function hiddenValues(): Map<string, number> {
		const values = new Map<string, number>();
		const valueOf = (key: string) => found.values.get(key) ?? values.get(key);
		let open = shares.toReversed();
		while (open.length > 0) {
			open = open
				.map(({ keys, left }) => {
					const unknown = keys.filter((key) => valueOf(key) === undefined);
					const known = keys.filter((key) => valueOf(key) !== undefined);
					return { keys: unknown, left: add([left, ...known.map((key) => -valueOf(key)!)]) };
				})
				.filter(({ keys }) => keys.length > 0);
			// A number that is hidden by itself is clear. Others get a share of what is left over.
			const next = open.find(({ keys }) => keys.length === 1) ?? open[0];
			next?.keys.forEach((key, i) => {
				const { left, keys } = next;
				const part = Math.floor(left / keys.length) + (i < left % keys.length ? 1 : 0);
				values.set(key, Math.max(1, part));
			});
		}
		return values;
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
		share(source, hidden, add([value, -group.sum]));
	}
}

/** People whom a total covers and none of these parts do. */
interface Gap {
	total: Place[];
	parts: Place[];
	/** Parts that the file hides itself. Then `others` includes them. */
	hidden: Place[];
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
		const isHidden = (ref: CellRef) => readAt(source, ref).kind === 'withheld';
		const plain = parts.filter((ref) => !isHidden(ref));
		const readings = [total, ...plain].map((ref) => readAt(source, ref));
		const isPlain = readings.every((r) => r.kind === 'number' && r.unit === null);
		if (parts.length === 0 || !isPlain) return [];
		const others = add([numberAt(source, total), ...plain.map((ref) => -numberAt(source, ref))]);
		if (others < 0) return [];
		const isAcross = parts.every(({ row }) => row === total.row);
		return [
			{
				total: [{ source, ref: total }],
				parts: plain.map((ref) => ({ source, ref })),
				hidden: parts.filter(isHidden).map((ref) => ({ source, ref })),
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
			hidden: [],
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
			const isNumber = (ref: CellRef) => readAt(source, ref).kind === 'number';
			const pairs = one!.map((ref, i): [CellRef, CellRef] => [ref, two![i]!]);
			const isSame = pairs.every(([a, b]) => isSameCell(source, a, source, b));
			if (!isSame || pairs.length < 2 || !pairs.some((pair) => pair.every(isNumber))) return [];
			// If the file hides both, there is nothing to say that they are equal.
			const known = pairs.filter((pair) => pair.some(isNumber));
			return known.map(([a, b]) => [
				{ source, ref: a },
				{ source, ref: b }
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
