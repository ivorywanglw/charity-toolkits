import type { Equation, Sum } from './suppression';

/**
 * Works out what a reader can learn from a set of equations about whole numbers of people. The
 * quick answer uses elimination and simple limits, and finds nearly everything. The exact answer
 * asks for the lowest and highest value that a sum can have, which is a small linear programme.
 */

const TINY = 1e-7;

interface Row {
	sum: Map<string, number>;
	value: number;
}

export interface Solution {
	/**
	 * True when only one value is possible for this sum. The quick answer can miss a few. The exact
	 * one is `ifUnclear` when the numbers contradict each other, which proves nothing either way.
	 */
	isKnown(target: Sum, exact: boolean, ifUnclear: boolean): boolean;
}

/** `least` is the lowest number that each cell can be, if it is not zero. */
export function solve(all: Equation[], least: ReadonlyMap<string, number>): Solution {
	const { known, equations } = substitute(all);
	const { rows, pivots } = reduce(equations);
	let limits: ReturnType<typeof tighten> | undefined;
	let programme: ReturnType<typeof startProgramme> | undefined;
	return {
		isKnown(target, exact, ifUnclear) {
			const unknown = [...target].filter(([cell]) => !known.has(cell));
			if (unknown.length === 0) return true;
			const rest: Row = { sum: new Map(unknown), value: 0 };
			for (const [cell] of unknown) {
				const row = rows[pivots.get(cell) ?? -1];
				if (row) subtract(rest, row, rest.sum.get(cell) ?? 0);
			}
			if (rest.sum.size === 0) return true;
			limits ??= tighten([...equations, ...rows], least);
			const { low, high } = limits;
			if (unknown.every(([cell]) => low.has(cell) && low.get(cell) === high.get(cell))) return true;
			// A cell in no equation could be anything.
			if (!exact || unknown.some(([cell]) => !low.has(cell))) return false;
			programme ??= startProgramme({ rows, pivots }, least);
			return programme.hasOneValue(new Map(unknown)) ?? ifUnclear;
		}
	};
}

/**
 * Finds the small groups that a reader can count by adding and subtracting what they know. With two
 * ways of grouping the same people, that can be four people who are in no row by themselves.
 *
 * Elimination takes out the largest cells first. Whatever is then left of a row holds small cells
 * only, and any small group that can be worked out is a sum of a few of those rows.
 */
export function findSmallGroups(
	all: Equation[],
	least: ReadonlyMap<string, number>,
	valueOf: (cell: string) => number,
	minimum: number
): string[][] {
	let { equations, known: single } = substitute(all);
	const { low, high } = tighten(equations, least);
	const fixed = [...low].filter(([cell, value]) => value === high.get(cell));
	({ equations, known: single } = substitute([
		...[...single, ...fixed].map(([cell, value]) => ({ sum: new Map([[cell, 1]]), value })),
		...equations
	]));
	const { rows, pivots } = reduce(equations, (a, b) => valueOf(a) > valueOf(b));
	const small = [...pivots].flatMap(([cell, i]) =>
		valueOf(cell) < minimum ? [{ sum: rows[i]!.sum, value: valueOf(cell) }] : []
	);
	const rowsWith = new Map<string, number[]>();
	small.forEach(({ sum }, i) => {
		for (const cell of sum.keys()) rowsWith.set(cell, [...(rowsWith.get(cell) ?? []), i]);
	});
	// One cell here can stand for several that always appear together.
	const found = new Map(
		// A wrong guess can give a cell the wrong number here, so its size comes from the file.
		[...single.keys()]
			.filter((cell) => valueOf(cell) > 0 && valueOf(cell) < minimum)
			.map((cell): [string, string[]] => [cell, [cell]])
	);
	const seen = new Set<string>();
	small.forEach((_, i) => add({ sum: new Map(), value: 0 }, [], i));
	return [...found.values()];

	function add(before: Row, used: number[], i: number) {
		// The group has at least the people in these cells, and perhaps more in the rest of each row.
		const atLeast = before.value + small[i]!.value;
		const now = [...used, i].sort((a, b) => a - b);
		if (atLeast >= minimum || seen.has(now.join())) return;
		seen.add(now.join());
		const next = { sum: new Map(before.sum), value: atLeast };
		subtract(next, { sum: small[i]!.sum, value: 0 }, -1);
		// Each cell has to be counted once. If one is not, only another row that uses it can help.
		const wrong = [...next.sum].find(([, times]) => Math.abs(times - 1) > TINY);
		if (wrong) {
			for (const j of rowsWith.get(wrong[0])!) if (!now.includes(j)) add(next, now, j);
			return;
		}
		const cells = [...next.sum.keys()].sort();
		const people = cells.reduce((n, cell) => n + valueOf(cell), 0);
		if (people > 0 && people < minimum) found.set(cells.join('+'), cells);
	}
}

/** Fills in cells that are published on their own, which leaves far smaller sums to solve. */
function substitute(all: Equation[]) {
	const known = new Map<string, number>();
	const open: Row[] = [];
	const rowsWith = new Map<string, Row[]>();
	const found: string[] = [];
	const learn = ({ sum, value }: Equation) => {
		const [cell, times] = [...sum][0]!;
		if (known.has(cell)) return;
		known.set(cell, value / times);
		found.push(cell);
	};
	for (const equation of all) {
		if (equation.sum.size === 1) learn(equation);
		if (equation.sum.size < 2) continue;
		const row = { sum: new Map(equation.sum), value: equation.value };
		open.push(row);
		for (const cell of row.sum.keys()) {
			if (!rowsWith.has(cell)) rowsWith.set(cell, []);
			rowsWith.get(cell)!.push(row);
		}
	}
	for (let cell = found.pop(); cell !== undefined; cell = found.pop()) {
		for (const row of rowsWith.get(cell) ?? []) {
			row.value -= row.sum.get(cell)! * known.get(cell)!;
			row.sum.delete(cell);
			if (row.sum.size === 1) learn(row);
		}
	}
	return { known, equations: open.filter(({ sum }) => sum.size > 1) };
}

function subtract(from: Row, row: Row, times: number) {
	if (Math.abs(times) < TINY) return;
	for (const [cell, n] of row.sum) {
		const left = (from.sum.get(cell) ?? 0) - times * n;
		if (Math.abs(left) < TINY) from.sum.delete(cell);
		else from.sum.set(cell, left);
	}
	from.value -= times * row.value;
}

/** Rows that can be rewritten so that a chosen cell is left in only one of them. */
function table(rows: Row[]) {
	const rowsWith = new Map<string, Set<number>>();
	rows.forEach(({ sum }, i) => {
		for (const cell of sum.keys()) {
			if (!rowsWith.has(cell)) rowsWith.set(cell, new Set());
			rowsWith.get(cell)!.add(i);
		}
	});
	function pivot(i: number, cell: string) {
		const row = rows[i]!;
		const scale = row.sum.get(cell)!;
		for (const [other, times] of row.sum) row.sum.set(other, times / scale);
		row.value /= scale;
		for (const j of [...rowsWith.get(cell)!]) {
			if (j === i) continue;
			const target = rows[j]!;
			subtract(target, row, target.sum.get(cell)!);
			for (const other of row.sum.keys()) {
				if (target.sum.has(other)) rowsWith.get(other)!.add(j);
				else rowsWith.get(other)!.delete(j);
			}
		}
	}
	return { rows, rowsWith, pivot };
}

/** Gauss-Jordan elimination. Each finished row has one cell, its pivot, that no other row has. */
function reduce(equations: Equation[], isBetter?: (cell: string, than: string) => boolean) {
	const { rows, rowsWith, pivot } = table(
		equations.map(({ sum, value }) => ({ sum: new Map(sum), value }))
	);
	const pivots = new Map<string, number>();
	rows.forEach(({ sum }, i) => {
		// The cell in the fewest other rows costs least to remove from them.
		const inFewer = (a: string, b: string) => rowsWith.get(a)!.size < rowsWith.get(b)!.size;
		let best: string | undefined;
		for (const cell of sum.keys()) {
			if (best === undefined || (isBetter ?? inFewer)(cell, best)) best = cell;
		}
		if (best === undefined) return;
		pivots.set(best, i);
		pivot(i, best);
	});
	return { rows, pivots };
}

/** Narrows each cell's range using whole numbers: two hidden cells adding to 2 must both be 1. */
function tighten(rows: Equation[], lowest: ReadonlyMap<string, number>) {
	const low = new Map<string, number>();
	const high = new Map<string, number>();
	for (const { sum } of rows) {
		for (const cell of sum.keys()) {
			low.set(cell, lowest.get(cell) ?? 0);
			high.set(cell, Infinity);
		}
	}
	for (let pass = 0; pass < 50; pass += 1) {
		let changed = false;
		for (const { sum, value } of rows) {
			// The least and most that the whole row can add up to. No limit is counted separately.
			let [least, most, noLeast, noMost] = [0, 0, 0, 0];
			const ends = [...sum].map(([cell, times]) => {
				const [a, b] = [times * low.get(cell)!, times * high.get(cell)!];
				const end = { cell, times, min: Math.min(a, b), max: Math.max(a, b) };
				if (end.min === -Infinity) noLeast += 1;
				else least += end.min;
				if (end.max === Infinity) noMost += 1;
				else most += end.max;
				return end;
			});
			for (const { cell, times, min, max } of ends) {
				const othersLeast =
					noLeast > (min === -Infinity ? 1 : 0) ? -Infinity : least - (min === -Infinity ? 0 : min);
				const othersMost =
					noMost > (max === Infinity ? 1 : 0) ? Infinity : most - (max === Infinity ? 0 : max);
				const range = [(value - othersMost) / times, (value - othersLeast) / times];
				const from = Math.ceil(Math.min(...range) - TINY);
				const to = Math.floor(Math.max(...range) + TINY);
				if (from > low.get(cell)!) {
					low.set(cell, from);
					changed = true;
				}
				if (to < high.get(cell)!) {
					high.set(cell, to);
					changed = true;
				}
			}
		}
		if (!changed) break;
	}
	return { low, high };
}

const MOST_STEPS = 2000;

/** How many whole numbers lie between two values. Halves of a person do not count. */
const wholeNumbers = (from: number, to: number) =>
	Math.floor(to + 1e-5) - Math.ceil(from - 1e-5) + 1;

/** The simplex method, started from equations that elimination has already solved. */
function startProgramme(
	solved: { rows: Row[]; pivots: ReadonlyMap<string, number> },
	lowestOf: ReadonlyMap<string, number>
) {
	// Count from each cell's lowest value, so that nothing goes below zero.
	const basis: string[] = [];
	const start: Row[] = [];
	const shortfall = new Map<string, number>();
	for (const [cell, i] of solved.pivots) {
		const sum = new Map(solved.rows[i]!.sum);
		let value = solved.rows[i]!.value;
		for (const [other, times] of sum) value -= times * (lowestOf.get(other) ?? 0);
		if (value < -TINY) {
			// This row needs a stand-in, which the first run then brings down to zero.
			for (const [other, times] of sum) sum.set(other, -times);
			const standIn = `short:${i}`;
			sum.set(standIn, 1);
			shortfall.set(standIn, 1);
			basis.push(standIn);
			value = -value;
		} else basis.push(cell);
		start.push({ sum, value });
	}
	const { rows, rowsWith, pivot } = table(start);
	/** Values at the corners visited. Two that differ prove that a sum is not known. */
	const seen: Map<string, number>[] = [];

	/** Returns the lowest value, or null if it takes too many steps. */
	function lowest(goal: Sum): number | null {
		const cost: Row = { sum: new Map(goal), value: 0 };
		basis.forEach((cell, i) => subtract(cost, rows[i]!, cost.sum.get(cell) ?? 0));
		for (let step = 0; step < MOST_STEPS; step += 1) {
			let enter: string | undefined;
			for (const [cell, n] of cost.sum) {
				if (n >= -TINY) continue;
				// Taking the first name in order is slower, but it cannot go round in circles.
				const isBetter =
					enter === undefined || (step < 200 ? n < cost.sum.get(enter)! : cell < enter);
				if (isBetter) enter = cell;
			}
			if (enter === undefined) return -cost.value;
			let leave = -1;
			let least = Infinity;
			for (const i of rowsWith.get(enter)!) {
				const times = rows[i]!.sum.get(enter)!;
				if (times < TINY) continue;
				const ratio = rows[i]!.value / times;
				const isTie = Math.abs(ratio - least) < TINY;
				if (isTie ? basis[i]! < basis[leave]! : ratio < least) [leave, least] = [i, ratio];
			}
			if (leave === -1) return -Infinity;
			pivot(leave, enter);
			basis[leave] = enter;
			subtract(cost, rows[leave]!, cost.sum.get(enter) ?? 0);
			seen.push(new Map(basis.map((cell, i) => [cell, rows[i]!.value])));
			if (seen.length > 12) seen.shift();
		}
		return null;
	}

	const missing = shortfall.size > 0 ? lowest(shortfall) : 0;
	seen.length = 0;
	const works = missing !== null && Math.abs(missing) < 1e-5;
	rows.forEach(({ sum }, i) => {
		if (!works || !shortfall.has(basis[i]!)) return;
		const cell = [...sum.keys()].find((other) => !shortfall.has(other));
		if (cell) {
			pivot(i, cell);
			basis[i] = cell;
		}
	});
	for (const { sum } of rows) for (const standIn of shortfall.keys()) sum.delete(standIn);

	return {
		hasOneValue(target: Sum): boolean | null {
			if (!works) return null;
			const values = seen.map((corner) =>
				[...target].reduce((n, [cell, times]) => n + times * (corner.get(cell) ?? 0), 0)
			);
			if (values.length > 1 && wholeNumbers(Math.min(...values), Math.max(...values)) > 1)
				return false;
			const least = lowest(target);
			const most = lowest(new Map([...target].map(([cell, times]) => [cell, -times])));
			if (least === null || most === null) return null;
			return wholeNumbers(least, -most) <= 1;
		}
	};
}
