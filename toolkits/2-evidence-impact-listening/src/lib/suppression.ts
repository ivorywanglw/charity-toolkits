/**
 * Decides which numbers to withhold so that no reader can learn a small count of people.
 *
 * Hiding the small number alone is not enough: with a total and every other row on the page, a
 * reader can subtract. So this treats everything the reports will show as a set of equations and
 * asks whether a small count can still be worked out. While it can, one more number is withheld.
 *
 * The approach is standard primary and secondary suppression. Limits are listed in the README.
 */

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

	assumptions = worthKeeping(assumptions, items);
	const targets = findTargets();
	const isRevealed = (target: Target, hidden: ReadonlyMap<string, Withheld>) =>
		isKnown(target, shown(hidden), assumptions, atLeastOne(items, hidden, out));
	const everything = new Map(items.map((item) => [item.key, { why: 'linked' } as Withheld]));
	for (let changed = true; changed;) {
		changed = false;
		// Each number withheld can leave a new small group behind, so look again until none is left.
		for (const target of [...targets, ...remainders()]) {
			// Reports already sent may give this away by themselves, and then nothing here can help.
			if (!isRevealed(target, withheld) || isRevealed(target, everything)) continue;
			const next = chooseNext(target);
			if (!next) continue;
			withheld.set(next.key, { why: 'linked', reveals: target.label });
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
		const enough = candidates.find(
			(item) => !isRevealed(target, new Map([...withheld, [item.key, { why: 'linked' }]]))
		);
		if (enough) return enough;
		// No single item is enough, so take the first that shares a cell with the target's equations.
		const related = relatedCells(target.sum, [...shown(withheld), ...assumptions]);
		return candidates.find((item) =>
			item.reveals.some(({ sum }) => [...sum.keys()].some((cell) => related.has(cell)))
		);
	}
}

/**
 * Drops assumptions that cannot help a reader: those with a cell nobody else mentions and at most
 * one cell a report uses. Without this, a large table with a total column would be slow.
 */
function worthKeeping(assumptions: Equation[], items: Item[]): Equation[] {
	const used = new Set(items.flatMap((item) => item.reveals.flatMap((r) => [...r.sum.keys()])));
	let kept = assumptions;
	for (;;) {
		const mentions = new Map<string, number>();
		for (const { sum } of kept) {
			for (const cell of sum.keys()) mentions.set(cell, (mentions.get(cell) ?? 0) + 1);
		}
		const next = kept.filter(({ sum }) => {
			const cells = [...sum.keys()];
			const free = cells.some((cell) => !used.has(cell) && mentions.get(cell) === 1);
			return !free || cells.filter((cell) => used.has(cell)).length > 1;
		});
		if (next.length === kept.length) return kept;
		kept = next;
	}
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

const TINY = 1e-7;

/** True when the equations leave only one possible value for the target. */
export function isKnown(
	target: { sum: Sum },
	published: Equation[],
	assumptions: Equation[],
	atLeastOne: ReadonlySet<string>
): boolean {
	const { known, equations } = substitute([...published, ...assumptions]);
	const unknown = [...target.sum].filter(([cell]) => !known.has(cell));
	if (unknown.length === 0) return true;

	const related = relatedCells(new Map(unknown), equations);
	const cells = [...related];
	const column = new Map(cells.map((cell, i) => [cell, i]));
	const toRow = (sum: Iterable<[string, number]>, value: number) => {
		const row = new Array<number>(cells.length + 1).fill(0);
		for (const [cell, times] of sum) row[column.get(cell)!] = times;
		row[cells.length] = value;
		return row;
	};

	const original = equations
		.filter(({ sum }) => [...sum.keys()].some((cell) => related.has(cell)))
		.map(({ sum, value }) => toRow(sum, value));
	const { rows, pivots } = reduce(
		original.map((row) => [...row]),
		cells.length
	);

	const rest = toRow(unknown, 0);
	rows.forEach((row, i) => {
		const times = rest[pivots[i]!]!;
		if (Math.abs(times) > TINY)
			for (let c = 0; c < rest.length; c += 1) rest[c]! -= times * row[c]!;
	});
	if (rest.slice(0, cells.length).every((n) => Math.abs(n) < TINY)) return true;

	const low = cells.map((cell) => (atLeastOne.has(cell) ? 1 : 0));
	const high = cells.map(() => Infinity);
	tighten([...original, ...rows], low, high);
	return unknown.every(([cell]) => low[column.get(cell)!] === high[column.get(cell)!]);
}

/** Fills in cells that are published on their own, which leaves far smaller sums to solve. */
function substitute(all: Equation[]) {
	const known = new Map<string, number>();
	let equations = all;
	for (let grew = true; grew;) {
		grew = false;
		const left: Equation[] = [];
		for (const { sum, value } of equations) {
			const open = [...sum].filter(([cell]) => !known.has(cell));
			const remaining = [...sum].reduce((n, [cell, t]) => n - t * (known.get(cell) ?? 0), value);
			if (open.length === 0) continue;
			if (open.length === 1) {
				known.set(open[0]![0], remaining / open[0]![1]);
				grew = true;
			} else left.push({ sum: new Map(open), value: remaining });
		}
		equations = left;
	}
	return { known, equations };
}

/** Gauss-Jordan elimination with partial pivoting. */
function reduce(rows: number[][], width: number) {
	const pivots: number[] = [];
	let at = 0;
	for (let col = 0; col < width && at < rows.length; col += 1) {
		let best = at;
		for (let r = at + 1; r < rows.length; r += 1) {
			if (Math.abs(rows[r]![col]!) > Math.abs(rows[best]![col]!)) best = r;
		}
		if (Math.abs(rows[best]![col]!) < TINY) continue;
		[rows[at], rows[best]] = [rows[best]!, rows[at]!];
		const pivot = rows[at]!;
		const scale = pivot[col]!;
		for (let c = 0; c <= width; c += 1) pivot[c]! /= scale;
		for (let r = 0; r < rows.length; r += 1) {
			const times = rows[r]![col]!;
			if (r === at || Math.abs(times) < TINY) continue;
			for (let c = 0; c <= width; c += 1) rows[r]![c]! -= times * pivot[c]!;
		}
		pivots.push(col);
		at += 1;
	}
	return { rows: rows.slice(0, at), pivots };
}

/** Narrows each cell's range using whole numbers: two hidden cells adding to 2 must both be 1. */
function tighten(rows: number[][], low: number[], high: number[]) {
	for (let pass = 0; pass < 50; pass += 1) {
		let changed = false;
		for (const row of rows) {
			const used = low.map((_, c) => c).filter((c) => Math.abs(row[c]!) > TINY);
			const total = row[low.length]!;
			for (const c of used) {
				let least = 0;
				let most = 0;
				for (const other of used) {
					if (other === c) continue;
					const times = row[other]!;
					least += times > 0 ? times * low[other]! : times * high[other]!;
					most += times > 0 ? times * high[other]! : times * low[other]!;
				}
				const ends = [(total - most) / row[c]!, (total - least) / row[c]!];
				const from = Math.ceil(Math.min(...ends) - TINY);
				const to = Math.floor(Math.max(...ends) + TINY);
				if (from > low[c]!) {
					low[c] = from;
					changed = true;
				}
				if (to < high[c]!) {
					high[c] = to;
					changed = true;
				}
			}
		}
		if (!changed) return;
	}
}
