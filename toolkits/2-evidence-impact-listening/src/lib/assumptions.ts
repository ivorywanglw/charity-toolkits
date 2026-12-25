import { checkTotals, readTables } from '../data/check';
import { add, cellAt, mostHidden, numberAt, readAt, type CellRef, type Source } from './table';
import type { Equation } from './suppression';

/**
 * Works out what a reader can assume about numbers that belong together. It does not rely on a row
 * being called “Total”: a reader who sees 100 and 97 needs only the arithmetic. So any number that
 * equals the sum of a whole row or column of a table is treated as its total, in whatever place,
 * under whatever name and even in another file.
 */

export const cellKey = (source: Source, ref: CellRef) => `${source.id}:${ref.row}:${ref.col}`;

export type KeyOf = typeof cellKey;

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
}

interface PublishedSum {
	sum: ReadonlyMap<string, number>;
	value: number;
}

export function findAssumptions(
	sources: Source[],
	published: PublishedSum[],
	minimum: number,
	keyOf: KeyOf
): Assumptions {
	const found: Assumptions = { equations: [], values: new Map(), secret: new Set() };
	const groups = sources.flatMap(groupsIn);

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
			const others = {
				...group,
				numbers: group.numbers.filter((ref) => ref !== candidate),
				sum: add([group.sum, -value])
			};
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
	return found;

	function couldBeTotal(value: number, { source, numbers, hidden, sum }: Group): boolean {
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
		group: Group,
		total: ReadonlyMap<string, number>,
		value: number,
		certain = false
	) {
		const { source, numbers, hidden } = group;
		const parts = [...numbers, ...hidden].map((ref) => keyOf(source, ref));
		const sum = new Map(parts.map((cell) => [cell, 1]));
		for (const [cell, times] of total) sum.set(cell, (sum.get(cell) ?? 0) - times);
		found.equations.push({ sum, value: 0, parts, certain });
		for (const ref of numbers) found.values.set(keyOf(source, ref), numberAt(source, ref));
		const left = add([value, -group.sum]);
		hidden.forEach((ref, i) => {
			const share = Math.floor(left / hidden.length) + (i < left % hidden.length ? 1 : 0);
			found.values.set(keyOf(source, ref), share);
			found.secret.add(keyOf(source, ref));
		});
	}
}

interface Place {
	source: Source;
	ref: CellRef;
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

function groupsIn(source: Source): Group[] {
	return readTables(source).tables.flatMap((table) => {
		const rows = table.rows.filter((row) => !table.totals.has(row));
		const isPart = (col: number) => !table.totalCols.has(col);
		// Totals at the top are not found by checkTotals, so every row is a candidate here.
		const unread = [...table.totals].filter((row) => row < (rows[0] ?? 0));
		return [
			// A row or column of totals has a total of its own, which can have any name too.
			...table.numbers.map((col) => [...unread, ...rows].map((row) => ({ row, col }))),
			...table.rows.map((row) => table.numbers.filter(isPart).map((col) => ({ row, col })))
		].map((cells): Group => {
			const plain = cells.filter((ref) => {
				const reading = readAt(source, ref);
				return reading.kind === 'number' && reading.unit === null;
			});
			return {
				source,
				numbers: plain,
				hidden: cells.filter((ref) => readAt(source, ref).kind === 'withheld'),
				sum: add(plain.map((ref) => numberAt(source, ref)))
			};
		});
	});
}
