/**
 * Decides which numbers to withhold so that no reader can learn a small count of people.
 *
 * Hiding the small number alone is not enough: with a total and every other row on the page, a
 * reader can subtract. So this treats everything the reports will show as a set of equations and
 * asks whether a small count can still be worked out. While it can, one more number is withheld.
 *
 * The approach is standard primary and secondary suppression. Limits are listed in the README.
 */

import { solve } from './solver';

/** Cell key to the number of times it is counted. */
export type Sum = ReadonlyMap<string, number>;

export interface Item {
	key: string;
	label: string;
	/** Everything a reader learns from this item. A percentage gives away both its numbers. */
	reveals: { sum: Sum; value: number }[];
	/** Lower goes first when something extra has to be withheld. */
	rank: number;
	/** False for items that are only here because they help a reader subtract. */
	protects: boolean;
	/** Set for two counts compared. A share tells the reader that one is part of the other. */
	compares?: 'share' | 'difference';
}

/** Something a reader can assume, such as “the rows add up to the total”. */
export interface Equation {
	sum: Sum;
	value: number;
	/** For a total, the cells it adds up. */
	parts?: string[];
	/** The table itself says so. Otherwise it is a guess, because two sums can match by chance. */
	certain?: boolean;
}

export interface Withheld {
	/** “small”: the number itself is below the minimum. “linked”: it would reveal one that is. */
	why: 'small' | 'linked';
	/** For linked items, what a reader could have worked out. */
	reveals?: string;
}

/** Items in reports that were already downloaded, which nothing decided now can change. */
export interface AlreadyOut {
	shown: ReadonlySet<string>;
	withheld: ReadonlySet<string>;
}

interface Target {
	sum: Sum;
	value: number;
	label: string;
}

interface Reader {
	/** Whether this reader can work out the number. The quick check can miss a few. */
	knows(target: { sum: Sum }, exact: boolean, ifUnclear?: boolean): boolean;
}

export function decide(
	allItems: Item[],
	values: ReadonlyMap<string, number>,
	allAssumptions: Equation[],
	minimum: number,
	nameCell: (key: string) => string,
	out: AlreadyOut = { shown: new Set(), withheld: new Set() },
	/** Cells to protect whatever their size, because the file hides them itself. */
	secret: ReadonlySet<string> = new Set()
): Map<string, Withheld> {
	// Reports print every zero, so a reader knows, or can find out later, which cells are zero and
	// that all the others are at least one. Then no later report can add to what is assumed here.
	const isZero = (cell: string) => values.get(cell) === 0;
	const withoutZeros = <T extends { sum: Sum }>(equation: T): T => ({
		...equation,
		sum: new Map([...equation.sum].filter(([cell]) => !isZero(cell)))
	});
	const items = allItems.map((item) => ({ ...item, reveals: item.reveals.map(withoutZeros) }));
	const assumptions = allAssumptions.map((assumption) => ({
		...withoutZeros(assumption),
		parts: assumption.parts?.filter((cell) => !isZero(cell))
	}));
	const withheld = new Map<string, Withheld>(
		[...out.withheld].map((key) => [key, { why: 'linked' }])
	);
	const shown = (hidden: ReadonlyMap<string, Withheld>) =>
		items
			.filter((item) => !hidden.has(item.key) || out.shown.has(item.key))
			.flatMap((item) => item.reveals);
	const isSmall = (value: number) => value > 0 && value < minimum;
	const isSecret = ({ sum }: { sum: Sum }) => sum.size === 1 && secret.has([...sum.keys()][0]!);

	for (const item of items) {
		const values = item.reveals.map(({ value }) => value);
		if (item.compares === 'difference') values.push(Math.abs(values[0]! - values[1]!));
		if (item.protects && (values.some(isSmall) || item.reveals.some(isSecret))) {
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
	/** The quick check settles nearly everything, and the exact one looks for what it missed. */
	let exact = false;
	const linked = findLinked();
	const targets = findTargets();
	let current = reader.given(withheld);
	for (let changed = true; changed || !exact;) {
		exact ||= !changed;
		changed = false;
		// Each number withheld can leave a new small group behind, so look again until none is left.
		for (const target of [...targets, ...remainders(current)]) {
			if (!current.knows(target, exact) || alreadySent.knows(target, exact, false)) continue;
			const next = chooseNext(target);
			if (!next) continue;
			withheld.set(next.key, { why: 'linked', reveals: target.label });
			current = reader.given(withheld);
			changed = true;
		}
	}
	return withheld;

	/** Someone who has everything on show except what is withheld, and makes these assumptions. */
	function readerOf(assumptions: Equation[]) {
		const smaller = compact(assumptions, items);
		const isOneOrMore = (cell: string) => values.get(cell)! >= 1;
		const least = new Map(
			[...values.keys()].map((cell) => [cell, smaller.countedWith(cell).filter(isOneOrMore).length])
		);
		return {
			given(hidden: ReadonlyMap<string, Withheld>): Reader {
				const solution = solve([...shown(hidden), ...smaller.equations], least);
				return {
					knows(target: { sum: Sum }, exact: boolean, ifUnclear = true) {
						const sum = smaller.translate(target.sum);
						return sum !== null && solution.isKnown(sum, exact, ifUnclear);
					}
				};
			},
			/** Cells that are in a sum with one of these. */
			near: (target: Target) =>
				withNeighbours(new Set(target.sum.keys()), [...shown(withheld), ...assumptions]),
			/** Cells linked by any chain of sums. No other cell can make a difference. */
			related(target: Target) {
				return withChains(new Set(target.sum.keys()), [...shown(withheld), ...assumptions]);
			}
		};
	}

	function chooseNext(target: Target): Item | undefined {
		// A zero is always printed. Otherwise “withheld” would stop meaning “at least one person”.
		// A comparison with a zero in it also shows another number, so that one can be withheld.
		const candidates = items
			.filter((item) => !withheld.has(item.key) && !out.shown.has(item.key) && largest(item) > 0)
			.sort((a, b) => a.rank - b.rank || smallest(a) - smallest(b));
		const using = (cells: ReadonlySet<string>) => (item: Item) =>
			item.reveals.some(({ sum }) => [...sum.keys()].some((cell) => cells.has(cell)));
		const near = candidates.filter(using(reader.near(target)));
		// Those in the same sum are tried first, because they are nearly always enough.
		const useful = [...new Set([...near, ...candidates.filter(using(reader.related(target)))])];
		const enough = useful.find(
			(item) =>
				!reader.given(new Map([...withheld, [item.key, { why: 'linked' }]])).knows(target, exact)
		);
		// If no single item is enough, take the first and look again.
		return enough ?? useful[0];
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

	/** What is left of each total without the parts on show: “everyone else” can be a small group. */
	function remainders(reader: Reader): Target[] {
		const visible = shown(withheld);
		const isKnown = new Map<string, boolean>();
		/** Shown, or easy to work out from what is shown. */
		const isFound = (cell: string) => {
			if (!isKnown.has(cell)) {
				isKnown.set(cell, reader.knows({ sum: new Map([[cell, 1]]) }, false));
			}
			return isKnown.get(cell)!;
		};
		const sums = visible.filter(({ sum }) => sum.size > 1).map(({ sum }) => [...sum.keys()]);
		const wholes = [
			...linked.flatMap(({ parts }) => (parts ? [parts] : [])),
			...items
				.filter((item) => item.protects)
				.flatMap((item) => item.reveals.map(({ sum }) => [...sum.keys()]))
				.filter((cells) => cells.length > 1)
		];
		return wholes.flatMap((whole) => {
			const inWhole = new Set(whole);
			const inside = sums.filter(
				(cells) => cells.length < whole.length && cells.every((cell) => inWhole.has(cell))
			);
			return [[], ...inside].flatMap((taken): Target[] => {
				const rest = whole.filter((cell) => !isFound(cell) && !taken.includes(cell));
				const value = rest.reduce((n, cell) => n + (values.get(cell) ?? 0), 0);
				if (rest.length < 2 || !isSmall(value)) return [];
				const label = rest.map(nameCell).join(' with ');
				return [{ sum: new Map(rest.map((cell) => [cell, 1])), value, label }];
			});
		});
	}
}

/**
 * Makes the assumptions smaller without changing what they say, so that large tables stay quick.
 * Most cells of a table are in no report. A total among them can be replaced by its parts, and
 * cells that always appear together can be counted as one.
 */
function compact(assumptions: Equation[], items: Item[]) {
	const used = new Set(items.flatMap((item) => item.reveals.flatMap((r) => [...r.sum.keys()])));
	const partsOf = new Map<string, Sum>();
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
		for (const [cell, before] of partsOf) {
			if (before.has(total)) partsOf.set(cell, replaceIn(before, total, parts));
		}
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

function replaceIn(sum: Sum, cell: string, parts: Sum): Sum {
	const result = new Map(sum);
	const times = result.get(cell)!;
	result.delete(cell);
	for (const [part, n] of parts) result.set(part, (result.get(part) ?? 0) + n * times);
	return result;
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
