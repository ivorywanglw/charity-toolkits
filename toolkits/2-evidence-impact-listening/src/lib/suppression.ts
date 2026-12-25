/**
 * Decides which numbers to withhold so that no reader can learn a small count of people.
 *
 * Hiding the small number alone is not enough: with a total and every other row on the page, a
 * reader can subtract. So this treats everything the reports will show as a set of equations and
 * asks whether a small count can still be worked out. While it can, one more number is withheld.
 *
 * The approach is standard primary and secondary suppression. Limits are listed in the README.
 */

import { solve, type Solution } from './solver';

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

export function decide(
	items: Item[],
	values: ReadonlyMap<string, number>,
	assumptions: Equation[],
	minimum: number,
	nameCell: (key: string) => string,
	out: AlreadyOut = { shown: new Set(), withheld: new Set() },
	/** Cells to protect whatever their size, because the file hides them itself. */
	secret: ReadonlySet<string> = new Set()
): Map<string, Withheld> {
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

	const smaller = compact(assumptions, items);
	const solveWithout = (hidden: ReadonlyMap<string, Withheld>) =>
		solve([...shown(hidden), ...smaller.equations], atLeastOne(items, hidden, out));
	/** The quick check settles nearly everything, and the exact one then looks for what it missed. */
	let exact = false;
	const reveals = (solution: Solution, target: Target) => {
		const sum = smaller.translate(target.sum);
		return sum !== null && solution.isKnown(sum, exact);
	};

	const targets = findTargets();
	// Reports already sent may give something away by themselves, and then nothing here can help.
	const leastShown = solveWithout(new Map(items.map((item) => [item.key, { why: 'linked' }])));
	let current = solveWithout(withheld);
	for (let changed = true; changed || !exact;) {
		exact ||= !changed;
		changed = false;
		// Each number withheld can leave a new small group behind, so look again until none is left.
		for (const target of [...targets, ...remainders()]) {
			if (!reveals(current, target) || reveals(leastShown, target)) continue;
			const next = chooseNext(target);
			if (!next) continue;
			withheld.set(next.key, { why: 'linked', reveals: target.label });
			current = solveWithout(withheld);
			changed = true;
		}
	}
	return withheld;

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
		for (const { sum } of linked()) addCells(sum);
		return [...found.values()];
	}

	/** Assumptions about cells that a protected item uses. */
	function linked(): Equation[] {
		const cells = new Set(
			items
				.filter((item) => item.protects)
				.flatMap((item) => item.reveals.flatMap(({ sum }) => [...sum.keys()]))
		);
		return assumptions.filter(({ sum }) => [...sum.keys()].some((cell) => cells.has(cell)));
	}

	/** What is left of each total without the parts on show: “everyone else” can be a small group. */
	function remainders(): Target[] {
		const visible = shown(withheld);
		const single = new Set(
			visible.filter(({ sum }) => sum.size === 1).flatMap(({ sum }) => [...sum.keys()])
		);
		const sums = visible.filter(({ sum }) => sum.size > 1).map(({ sum }) => [...sum.keys()]);
		const wholes = [
			...linked().flatMap(({ parts }) => (parts ? [parts] : [])),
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
				const rest = whole.filter((cell) => !single.has(cell) && !taken.includes(cell));
				const value = rest.reduce((n, cell) => n + (values.get(cell) ?? 0), 0);
				if (rest.length < 2 || !isSmall(value)) return [];
				const label = rest.map(nameCell).join(' with ');
				return [{ sum: new Map(rest.map((cell) => [cell, 1])), value, label }];
			});
		});
	}

	function chooseNext(target: Target): Item | undefined {
		// Zeros are always printed. Otherwise “withheld” would stop meaning “at least one person”.
		const candidates = items
			.filter((item) => !withheld.has(item.key) && !out.shown.has(item.key) && smallest(item) > 0)
			.sort((a, b) => a.rank - b.rank || smallest(a) - smallest(b));
		// Only an item in the same set of equations can make a difference.
		const sum = smaller.translate(target.sum)!;
		const related = relatedCells(sum, [...shown(withheld), ...smaller.equations]);
		const useful = candidates.filter((item) =>
			item.reveals.some(({ sum }) => [...sum.keys()].some((cell) => related.has(cell)))
		);
		const enough = useful.find(
			(item) =>
				!reveals(solveWithout(new Map([...withheld, [item.key, { why: 'linked' }]])), target)
		);
		// If no single item is enough, take the first and look again.
		return enough ?? useful[0];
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
		translate
	};
}

function replaceIn(sum: Sum, cell: string, parts: Sum): Sum {
	const result = new Map(sum);
	const times = result.get(cell)!;
	result.delete(cell);
	for (const [part, n] of parts) result.set(part, (result.get(part) ?? 0) + n * times);
	return result;
}

/** Readers know a withheld single cell is at least 1, because zeros are printed as zeros. */
function atLeastOne(
	items: Item[],
	withheld: ReadonlyMap<string, Withheld>,
	out: AlreadyOut
): Set<string> {
	const cells = new Set<string>();
	for (const item of items) {
		if (!withheld.has(item.key) || out.shown.has(item.key)) continue;
		if (item.reveals.length !== 1) continue;
		const { sum } = item.reveals[0]!;
		if (sum.size === 1) cells.add([...sum.keys()][0]!);
	}
	return cells;
}

function smallest(item: Item): number {
	return Math.min(...item.reveals.map((r) => r.value));
}

function relatedCells(from: Sum, equations: Equation[]): Set<string> {
	const related = new Set(from.keys());
	for (let grew = true; grew;) {
		grew = false;
		for (const { sum } of equations) {
			const cells = [...sum.keys()];
			if (!cells.some((cell) => related.has(cell))) continue;
			for (const cell of cells) {
				if (!related.has(cell)) grew = true;
				related.add(cell);
			}
		}
	}
	return related;
}
