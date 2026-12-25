/**
 * Decides which numbers to withhold so that no reader can learn a small count of people.
 *
 * Hiding the small number alone is not enough: with a total and every other row on the page, a
 * reader can subtract. So this treats everything the reports will show as a set of equations and
 * asks whether a small count can still be worked out. While it can, one more number is withheld.
 *
 * The approach is standard primary and secondary suppression. Limits are listed in the README.
 */

import { findFullGroups, findSmallGroups, solve, type Solution } from './solver';
import { add } from './table';

/** Cell key to the number of times it is counted. */
export type Sum = ReadonlyMap<string, number>;

export interface Item {
	key: string;
	label: string;
	/** Everything a reader learns from this item. A percentage gives away both its numbers. */
	reveals: { sum: Sum; value: number }[];
	/** What a reader would learn if no part of it were hidden in the file, which they cannot see. */
	asIfWhole?: { sum: Sum; value: number }[];
	/** Lower goes first when something extra has to be withheld. */
	rank: number;
	/** False for items that are only here because they help a reader subtract. */
	protects: boolean;
	/** Set for two counts compared. A share tells the reader that one is part of the other. */
	compares?: 'share' | 'difference';
	/** The file hides part of it, so no report can show it. */
	hidden?: boolean;
}

/** Something a reader can assume, such as “the rows add up to the total”. */
export interface Equation {
	sum: Sum;
	value: number;
	/** The table itself says so. Otherwise it is a guess, because two sums can match by chance. */
	certain?: boolean;
	/** The names agree too, so of two guesses that cannot both be right, this is the likelier one. */
	sameName?: boolean;
}

export interface Withheld {
	/** “small”: the number itself is below the minimum, or none. “linked”: it would reveal a small one. */
	why: 'small' | 'linked';
	/** For linked items, what a reader could have worked out. */
	reveals?: string;
}

/** Items in reports that were already downloaded, which nothing decided now can change. */
export interface AlreadyOut {
	shown: ReadonlySet<string>;
	withheld: ReadonlySet<string>;
}

/**
 * A count of none looks like a small one in a report. Unless a second number is withheld beside it as
 * well, a reader who knows these rules can still tell them apart. This costs an ordinary number in
 * most tables that have a zero. False prints those numbers.
 */
export const HIDE_BESIDE_NONE = true;

/** When this many likely items have not hidden a number by themselves, it nearly always takes two. */
const MOST_TRIES = 6;

interface Target {
	sum: Sum;
	value: number;
	label: string;
}

interface Reader {
	/** Whether this reader can work out the number. The quick check can miss a few. */
	knows(target: { sum: Sum }, exact: boolean, ifUnclear?: boolean): boolean;
	/** The same reader when this item is withheld too. */
	without(item: Item): Reader;
	/** Rules out most items that would not keep this number from the reader. */
	waysToHide(target: { sum: Sum }): { couldHide(item: Item): boolean; isPrecise: boolean };
	/**
	 * The cells of each group that this reader can count by adding and subtracting, if it is small or
	 * its count gives away that each cell is one less than the minimum.
	 */
	smallGroups(): string[][];
}

export function decide(
	allItems: Item[],
	values: ReadonlyMap<string, number>,
	allAssumptions: Equation[],
	minimum: number,
	nameCell: (key: string) => string,
	out: AlreadyOut = { shown: new Set(), withheld: new Set() },
	/** Cells to protect whatever their size, because the file hides them itself. */
	secret: ReadonlySet<string> = new Set(),
	/** Items that are withheld for another reason already. */
	before: ReadonlyMap<string, Withheld> = new Map()
): Map<string, Withheld> {
	const decideFor = (isNoneSmall: boolean, before: ReadonlyMap<string, Withheld>) =>
		decideOnce(
			allItems,
			values,
			allAssumptions,
			minimum,
			nameCell,
			out,
			secret,
			before,
			isNoneSmall
		);
	// First for a reader who was told which cells are zero, and then for one who should not find out.
	const withheld = decideFor(false, before);
	const isNeeded =
		[...values.values()].includes(0) || allItems.some(({ asIfWhole }) => asIfWhole !== undefined);
	return HIDE_BESIDE_NONE && isNeeded ? decideFor(true, withheld) : withheld;
}

function decideOnce(
	allItems: Item[],
	values: ReadonlyMap<string, number>,
	allAssumptions: Equation[],
	minimum: number,
	nameCell: (key: string) => string,
	out: AlreadyOut,
	secret: ReadonlySet<string>,
	before: ReadonlyMap<string, Withheld>,
	/** Protects a count of none as if it were a small one. */
	isNoneSmall: boolean
): Map<string, Withheld> {
	// Reports print no zeros, but a reader may know from elsewhere which cells are zero and that all the
	// others are at least one. Then nothing that comes out later can add to what is assumed here.
	const isZero = (cell: string) => !isNoneSmall && values.get(cell) === 0;
	const withoutZeros = <T extends { sum: Sum }>(equation: T): T => ({
		...equation,
		sum: new Map([...equation.sum].filter(([cell]) => !isZero(cell)))
	});
	const items = allItems.map((item) => {
		const reveals = (isNoneSmall && item.asIfWhole) || item.reveals;
		return { ...item, reveals: reveals.map(withoutZeros) };
	});
	const assumptions = isNoneSmall
		? withoutProofOfNone(allAssumptions, (cell) => values.get(cell) === 0)
		: allAssumptions.map(withoutZeros);
	const withheld = new Map<string, Withheld>([
		...before,
		...[...out.withheld].map((key) => [key, { why: 'linked' }] as const)
	]);
	const shown = (hidden: ReadonlyMap<string, Withheld>) =>
		items
			.filter((item) => !hidden.has(item.key) || out.shown.has(item.key))
			.flatMap((item) => item.reveals);
	const isSmall = (value: number) => value >= (isNoneSmall ? 0 : 1) && value < minimum;
	/** Counting none as one keeps the search for small groups as short as it is with a one there. */
	const sizeOf = (cell: string) => Math.max(values.get(cell) ?? 0, isNoneSmall ? 1 : 0);
	const total = (cells: string[]) => cells.reduce((n, cell) => n + (values.get(cell) ?? 0), 0);
	const isSecret = ({ sum }: { sum: Sum }) => sum.size === 1 && secret.has([...sum.keys()][0]!);

	for (const item of items) {
		const values = item.reveals.map(({ value }) => value);
		// The rest of “100%” is nobody, and that is as telling as the rest of “98%”.
		if (item.compares) values.push(Math.abs(values[0]! - values[1]!));
		// “None” looks the same as “a few”. If it did not, a withheld number would be at least one, and
		// with rounded numbers beside it that can be enough to tell that it is exactly one.
		const isFew = values.some((value) => value < minimum);
		if (item.protects && (item.hidden || isFew || item.reveals.some(isSecret))) {
			withheld.set(item.key, { why: 'small' });
		}
	}

	/**
	 * What reports already sent give away by themselves. Nothing withheld now can help with that.
	 * Guesses are left out, because a wrong one would make a number look known when it is not.
	 */
	const alreadySent = readerOf(assumptions.filter(({ certain }) => certain)).given(
		new Map(items.map((item) => [item.key, { why: 'linked' }]))
	);
	const reader = readerOf(assumptions);
	const partsOf = new Map(
		assumptions
			.filter(({ certain }) => certain)
			.flatMap(({ sum }) =>
				[...sum].filter(([, times]) => times < 0).map(([cell]) => [cell, sum.size - 1] as const)
			)
	);
	/** The quick check settles nearly everything, and the exact one looks for what it missed. */
	let exact = false;
	const linked = findLinked();
	const targets = findTargets();
	let current = reader.given(withheld);
	for (let changed = true; changed || !exact;) {
		exact ||= !changed;
		// Each number withheld can leave a new small group behind, so look again until none is left.
		changed = hide(targets) || hide(remainders(current));
	}
	return withheld;

	/** Withholds more until the reader knows none of these. Says whether it had to. */
	function hide(targets: Target[]): boolean {
		let changed = false;
		for (const target of targets) {
			if (!current.knows(target, exact) || alreadySent.knows(target, exact, false)) continue;
			const next = chooseNext(target);
			if (!next) continue;
			withheld.set(next.item.key, { why: 'linked', reveals: target.label });
			current = next.reader;
			changed = true;
		}
		return changed;
	}

	/** Someone who has everything on show except what is withheld, and makes these assumptions. */
	function readerOf(assumptions: Equation[]) {
		const smaller = compact(assumptions, items);
		// Someone who may not learn that a small number is not none cannot be taken to know it.
		const isOneOrMore = (cell: string) =>
			values.get(cell)! >= (isNoneSmall && !secret.has(cell) ? minimum : 1);
		const least = new Map(
			[...values.keys()].map((cell) => [cell, smaller.countedWith(cell).filter(isOneOrMore).length])
		);
		// An item that adds up several cells is a number of its own, which a reader sees or does not.
		const names = new Map<Sum, string>();
		const sums = new Map<string, Sum>();
		const using = new Map<string, Item[]>();
		for (const item of items) {
			for (const { sum } of item.reveals) {
				const cells = [...sum.keys()].sort();
				const name = cells.length === 1 ? cells[0]! : `sum:${cells.join('+')}`;
				names.set(sum, name);
				if (cells.length > 1) sums.set(name, sum);
				using.set(name, [...(using.get(name) ?? []), item]);
			}
		}
		const nameOf = ({ sum }: { sum: Sum }) => names.get(sum)!;
		const itemsWith = (all: Iterable<string>) => [...all].flatMap((name) => using.get(name)!);
		return {
			given(hidden: ReadonlyMap<string, Withheld>): Reader {
				const seen = items.filter((item) => !hidden.has(item.key) || out.shown.has(item.key));
				const numbers = new Map(
					seen.flatMap((item) => item.reveals.map((sum) => [nameOf(sum), sum.value]))
				);
				return readerWith(new Set(seen), solve(smaller.equations, sums, numbers, least));
			},
			/** Cells that are in a sum with one of these, and the size of the smallest such sum. */
			near(target: Target) {
				const found = new Map<string, number>();
				for (const { sum } of [...shown(withheld), ...assumptions]) {
					if (![...target.sum.keys()].some((cell) => sum.has(cell))) continue;
					for (const cell of sum.keys()) {
						found.set(cell, Math.min(sum.size, found.get(cell) ?? Infinity));
					}
				}
				return found;
			},
			/** Cells linked by any chain of sums. No other cell can make a difference. */
			related(target: Target) {
				return withChains(new Set(target.sum.keys()), [...shown(withheld), ...assumptions]);
			}
		};

		function readerWith(seen: ReadonlySet<Item>, solution: Solution): Reader {
			/** The numbers that no other item gives away. */
			const onlyIn = (item: Item) => {
				const names = new Set(item.reveals.map(nameOf));
				for (const other of itemsWith(names)) {
					if (other === item || !seen.has(other)) continue;
					for (const sum of other.reveals) names.delete(nameOf(sum));
				}
				return [...names];
			};
			return {
				knows(target, exact, ifUnclear = true) {
					const sum = smaller.translate(target.sum);
					return sum !== null && solution.isKnown(sum, exact, ifUnclear);
				},
				without(item) {
					const left = new Set(seen);
					left.delete(item);
					return readerWith(left, solution.without(onlyIn(item)));
				},
				waysToHide(target) {
					const { couldHide, isPrecise } = solution.waysToHide(smaller.translate(target.sum)!);
					return { isPrecise, couldHide: (item) => couldHide(onlyIn(item)) };
				},
				smallGroups() {
					const known = [...[...seen].flatMap((item) => item.reveals), ...smaller.equations];
					const valueOf = (cell: string) => add(smaller.countedWith(cell).map(sizeOf));
					const isFull = (cell: string) =>
						smaller.countedWith(cell).every((part) => values.get(part) === minimum - 1);
					return [
						...findSmallGroups(known, least, valueOf, minimum),
						...findFullGroups(known, isFull)
					].map((group) => group.flatMap(smaller.countedWith));
				}
			};
		}
	}

	/** The total of a table counts as all its rows, so that “everyone” stays on show if it can. */
	function rowsIn(item: Item): number {
		const cells = item.reveals.flatMap(({ sum }) => [...sum.keys()]);
		return add(cells.map((cell) => partsOf.get(cell) ?? 1));
	}

	function chooseNext(target: Target): { item: Item; reader: Reader } | undefined {
		// Withholding a zero cannot help, because the reader is taken to know it.
		const candidates = items
			.filter((item) => !withheld.has(item.key) && !out.shown.has(item.key) && largest(item) > 0)
			.sort(
				(a, b) =>
					a.rank - b.rank || sizeClass(a, minimum) - sizeClass(b, minimum) || rowsIn(a) - rowsIn(b)
			);
		const cellsOf = (item: Item) => item.reveals.flatMap(({ sum }) => [...sum.keys()]);
		// Those in the same sum are tried first, and a short sum first of all, because they are nearly
		// always enough.
		const sizes = reader.near(target);
		const distance = new Map(
			candidates.map((item) => [
				item,
				Math.min(...cellsOf(item).map((cell) => sizes.get(cell) ?? Infinity))
			])
		);
		const near = candidates
			.filter((item) => distance.get(item)! < Infinity)
			.sort((a, b) => distance.get(a)! - distance.get(b)!);
		const related = reader.related(target);
		const others = candidates.filter((item) => cellsOf(item).some((cell) => related.has(cell)));
		const useful = [...new Set([...near, ...others])];
		const { couldHide, isPrecise } = current.waysToHide(target);
		let first = useful[0];
		let tries = 0;
		for (const item of useful) {
			if (!couldHide(item)) continue;
			if (tries === 0) first = item;
			tries += 1;
			const reader = current.without(item);
			if (!reader.knows(target, exact)) return { item, reader };
			if (!isPrecise && tries === MOST_TRIES) break;
		}
		// If no single item is enough, take the first and look again.
		return first && { item: first, reader: current.without(first) };
	}

	/** Single cells and differences that must not be known. */
	function findTargets(): Target[] {
		const found = new Map<string, Target>();
		const addTarget = (sum: Sum, value: number, label: string) => {
			if (!isSmall(value) && !isSecret({ sum })) return;
			const key = [...sum]
				.map(([cell, times]) => `${cell}×${times}`)
				.sort()
				.join('+');
			if (!found.has(key)) found.set(key, { sum, value, label });
		};
		const addCells = (sum: Sum) => {
			for (const cell of sum.keys()) {
				addTarget(new Map([[cell, 1]]), values.get(cell) ?? 0, nameCell(cell));
			}
		};
		const protectedItems = items.filter((item) => item.protects);
		for (const item of protectedItems) {
			for (const { sum, value } of item.reveals) {
				addTarget(sum, value, item.label);
				addCells(sum);
			}
			// “98% of 92 people” also says that 2 people did not.
			if (item.compares === 'share') {
				const [part, base] = item.reveals as [Equation, Equation];
				const rest = new Map(base.sum);
				for (const [cell, times] of part.sum) rest.set(cell, (rest.get(cell) ?? 0) - times);
				addTarget(rest, base.value - part.value, `the rest of “${item.label}”`);
			}
		}
		// A row that no figure shows can still be found by subtraction, from a total that covers it.
		for (const { sum } of linked) addCells(sum);
		return [...found.values()];
	}

	/** Assumptions linked, by any chain, to the cells that a protected item uses. */
	function findLinked(): Equation[] {
		const used = new Set(
			items
				.filter((item) => item.protects)
				.flatMap((item) => item.reveals.flatMap(({ sum }) => [...sum.keys()]))
		);
		const cells = withChains(used, assumptions);
		return assumptions.filter(({ sum }) => [...sum.keys()].some((cell) => cells.has(cell)));
	}

	/** Small groups that no row shows, but that are left when a reader adds and subtracts the rest. */
	function remainders(reader: Reader): Target[] {
		const cared = new Set(
			[...linked, ...items.filter((item) => item.protects).flatMap((item) => item.reveals)].flatMap(
				({ sum }) => [...sum.keys()]
			)
		);
		return reader
			.smallGroups()
			.filter((cells) => cells.length > 1 && cells.every((cell) => cared.has(cell)))
			.map((cells) => ({
				sum: new Map(cells.map((cell) => [cell, 1])),
				value: total(cells),
				label: cells.map(nameCell).join(' with ')
			}));
	}
}

/**
 * “40 is the total of 35 and 5” can be a guess that holds only because a third number is zero. Together
 * with the real total it would prove that zero, so the guess is left out. With 36 women and no men, a
 * table of 36 women by area fits the women and the total, and there the names say which guess to keep.
 * Elimination takes out the cells that are not zero first. A row with nothing but zeros left, all
 * counted the same way, is such a proof.
 */
function withoutProofOfNone(
	assumptions: Equation[],
	isNone: (cell: string) => boolean
): Equation[] {
	const cells = [...new Set(assumptions.flatMap(({ sum }) => [...sum.keys()]))];
	const none = cells.filter(isNone);
	if (none.length === 0) return assumptions;
	const others = cells.filter((cell) => !isNone(cell));
	const order = new Map([...others, ...none].map((cell, i) => [cell, i]));
	type Row = [column: number, times: number][];
	const rows = new Map<number, Row>();
	const reduce = ({ sum }: Equation): Row => {
		let row: Row = [...sum].map(([cell, times]) => [order.get(cell)!, times]);
		row.sort(([a], [b]) => a - b);
		for (let by = rows.get(row[0]?.[0] ?? -1); by; by = rows.get(row[0]?.[0] ?? -1)) {
			row = combine(row, by, -row[0]![1] / by[0]![1]);
		}
		return row;
	};
	const certain = assumptions.filter((equation) => equation.certain);
	const guesses = assumptions.filter((equation) => !equation.certain);
	const named = guesses.filter(({ sameName }) => sameName);
	const unnamed = guesses.filter(({ sameName }) => !sameName);
	return [...certain, ...named, ...unnamed].filter((equation) => {
		const row = reduce(equation);
		if (row.length === 0) return true;
		const [column, first] = row[0]!;
		const isProof = column >= others.length && row.every(([, times]) => times > 0 === first > 0);
		if (isProof && !equation.certain) return false;
		rows.set(column, row);
		return true;
	});

	function combine(a: Row, b: Row, factor: number): Row {
		const result: Row = [];
		for (let i = 0, j = 0; i < a.length || j < b.length;) {
			const [x, y] = [a[i]?.[0] ?? Infinity, b[j]?.[0] ?? Infinity];
			const times = (x <= y ? a[i]![1] : 0) + (y <= x ? b[j]![1] * factor : 0);
			if (Math.abs(times) > 1e-9) result.push([Math.min(x, y), times]);
			if (x <= y) i += 1;
			if (y <= x) j += 1;
		}
		return result;
	}
}

/**
 * Makes the assumptions smaller without changing what they say, so that large tables stay quick.
 * Most cells of a table are in no report. A total among them can be replaced by its parts, and
 * cells that always appear together can be counted as one.
 */
function compact(assumptions: Equation[], items: Item[]) {
	const used = new Set(items.flatMap((item) => item.reveals.flatMap((r) => [...r.sum.keys()])));
	const partsOf = new Map<string, Map<string, number>>();
	const inParts = (sum: Sum): Sum => {
		if (![...sum.keys()].some((cell) => partsOf.has(cell))) return sum;
		const result = new Map<string, number>();
		for (const [cell, times] of sum) {
			for (const [part, n] of partsOf.get(cell) ?? [[cell, 1] as const]) {
				const total = (result.get(part) ?? 0) + n * times;
				if (total === 0) result.delete(part);
				else result.set(part, total);
			}
		}
		return result;
	};
	const kept: Equation[] = [];
	for (const equation of assumptions) {
		const sum = inParts(equation.sum);
		// Only a total can be replaced: everything else in the equation has the opposite sign.
		const minus = [...sum].filter(([, times]) => times < 0);
		const [total, times] = minus[0] ?? ['', 0];
		if (equation.value !== 0 || minus.length !== 1 || times !== -1 || used.has(total)) {
			kept.push({ sum, value: equation.value });
			continue;
		}
		const parts = new Map([...sum].filter(([cell]) => cell !== total));
		for (const before of partsOf.values()) if (before.has(total)) replaceIn(before, total, parts);
		partsOf.set(total, parts);
	}

	const equations = kept.map(({ sum, value }) => ({ sum: inParts(sum), value }));
	const places = new Map<string, string>();
	equations.forEach(({ sum }, i) => {
		for (const [cell, times] of sum) {
			if (!used.has(cell)) places.set(cell, `${places.get(cell) ?? ''}|${i}×${times}`);
		}
	});
	const together = new Map<string, string[]>();
	for (const [cell, place] of places) together.set(place, [...(together.get(place) ?? []), cell]);
	const groupOf = new Map<string, string[]>();
	for (const cells of together.values()) for (const cell of cells) groupOf.set(cell, cells);

	/** Writes a sum in the smaller set of cells. Part of a group can never be known by itself. */
	const translate = (sum: Sum): Sum | null => {
		const result = new Map<string, number>();
		const parts = inParts(sum);
		for (const [cell, times] of parts) {
			const group = groupOf.get(cell) ?? [cell];
			if (group.length > 1 && group.some((other) => parts.get(other) !== times)) return null;
			result.set(group[0]!, times);
		}
		return result;
	};
	return {
		equations: equations.flatMap(({ sum, value }) =>
			sum.size > 0 ? [{ sum: translate(sum)!, value }] : []
		),
		translate,
		/** The cells that are counted together under this name. */
		countedWith: (cell: string) => groupOf.get(cell) ?? [cell]
	};
}

function replaceIn(sum: Map<string, number>, cell: string, parts: Sum) {
	const times = sum.get(cell)!;
	sum.delete(cell);
	for (const [part, n] of parts) sum.set(part, (sum.get(part) ?? 0) + n * times);
}

/**
 * 0 for 5 to 9, 1 for 10 to 19, 2 for 20 to 39 and so on. If the very smallest number were always
 * chosen, the choice itself would say something. Of 7, 7 and 4 with a total of 18, the first 7 would be
 * withheld beside the second, so it would be at most 7, and that gives away the 4. Within a class, the
 * one that covers the fewest rows is chosen, and then the first, whatever their size.
 */
function sizeClass(item: Item, minimum: number): number {
	return Math.floor(Math.log2(Math.max(smallest(item), minimum) / minimum));
}

function smallest(item: Item): number {
	return Math.min(...item.reveals.map((r) => r.value));
}

function largest(item: Item): number {
	return Math.max(...item.reveals.map((r) => r.value));
}

/** All cells that any chain of sums connects to these. */
function withChains(cells: ReadonlySet<string>, equations: Equation[]): Set<string> {
	let found = new Set(cells);
	for (let size = -1; size < found.size;) {
		size = found.size;
		found = withNeighbours(found, equations);
	}
	return found;
}

/** Cells that are in a sum with one of these. */
function withNeighbours(cells: ReadonlySet<string>, equations: Equation[]): Set<string> {
	const found = new Set(cells);
	for (const { sum } of equations) {
		const inSum = [...sum.keys()];
		if (inSum.some((cell) => cells.has(cell))) for (const cell of inSum) found.add(cell);
	}
	return found;
}
