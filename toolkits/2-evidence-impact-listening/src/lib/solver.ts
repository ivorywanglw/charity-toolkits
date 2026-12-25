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

/** What is left of a row when a reader fills in the numbers they see, and which those were. */
interface OpenRow extends Row {
	seen: string[];
}

export interface Solution {
	/**
	 * True when only one value is possible for this sum. The quick answer can miss a few. The exact
	 * one is `ifUnclear` when the numbers contradict each other, which proves nothing either way.
	 */
	isKnown(target: Sum, exact: boolean, ifUnclear: boolean): boolean;
	/** The same equations for a reader who does not see these numbers either. */
	without(names: string[]): Solution;
	/**
	 * A test that rules out, at almost no cost, numbers that would not hide a known target. It is
	 * precise when the target can be worked out by adding and subtracting alone.
	 */
	waysToHide(target: Sum): { couldHide(names: string[]): boolean; isPrecise: boolean };
}

/**
 * `sums` are the sums that a reader may see, by name. `shown` holds the numbers that they do see,
 * and `least` the lowest that any other can be, if that is not zero.
 */
export function solve(
	facts: Equation[],
	sums: ReadonlyMap<string, Sum>,
	shown: ReadonlyMap<string, number>,
	least: ReadonlyMap<string, number>
): Solution {
	const equations = [
		...facts,
		...[...sums].map(([name, sum]) => ({ sum: new Map(sum).set(name, -1), value: 0 }))
	];
	const all = [...shown.keys(), ...equations.flatMap(({ sum }) => [...sum.keys()])];
	const cells = [...new Set(all)].filter((name) => !sums.has(name));
	const names = [...cells, ...sums.keys()];
	const columns = new Map(names.map((name, i) => [name, i]));
	const start = startGrid(equations, columns, cells.length);
	names.forEach((name, i) => {
		if (!shown.has(name)) start.open(i);
	});
	return solutionOf(start, shown);

	function solutionOf(grid: Grid, shown: ReadonlyMap<string, number>): Solution {
		let solvedRows: ReturnType<Grid['solved']> | undefined;
		let limits: ReturnType<typeof tighten<OpenRow>> | undefined;
		const solved = () => (solvedRows ??= grid.solved(names, shown));
		const limitsOf = () => {
			const usable = equations.filter(({ sum }) =>
				[...sum.keys()].every((name) => !sums.has(name) || shown.has(name))
			);
			return (limits ??= tighten([...openPart(usable, shown), ...solved().rows], least));
		};
		const isFixed = (name: string) => {
			const { low, high } = limitsOf();
			return low.has(name) && low.get(name) === high.get(name);
		};
		const openIn = (target: Sum) => [...target].filter(([name]) => !shown.has(name));
		let programme: ReturnType<typeof startProgramme> | undefined;
		/** What the reader still has to find out for this sum, or null if nothing says any of it. */
		const restOf = (target: Sum) => {
			const row = new Float64Array(names.length);
			for (const [name, times] of target) {
				const column = columns.get(name);
				if (column === undefined) return null;
				row[column] = times;
			}
			grid.reduce(row);
			return row;
		};
		const isSettled = (rest: Float64Array) => !grid.isOpen.some((open, i) => open && rest[i] !== 0);
		return {
			isKnown(target, exact, ifUnclear) {
				const rest = restOf(target);
				if (!rest) return false;
				if (isSettled(rest)) return true;
				const unknown = openIn(target);
				if (unknown.every(([name]) => isFixed(name))) return true;
				// A cell in no equation could be anything.
				if (!exact || unknown.some(([name]) => !limitsOf().low.has(name))) return false;
				programme ??= startProgramme(solved(), least);
				return programme.hasOneValue(new Map(unknown)) ?? ifUnclear;
			},
			without(hidden) {
				const next = grid.copy();
				const left = new Map(shown);
				for (const name of hidden) if (left.delete(name)) next.open(columns.get(name)!);
				return solutionOf(next, left);
			},
			waysToHide(target) {
				const rest = restOf(target);
				if (rest && isSettled(rest)) {
					const columnsOf = (hidden: string[]) => hidden.map((name) => columns.get(name)!);
					return { isPrecise: true, couldHide: (hidden) => grid.needs(rest, columnsOf(hidden)) };
				}
				const cells = openIn(target).map(([name]) => name);
				// If only the exact answer gives the number away, nothing less can rule out an item.
				if (!cells.every(isFixed)) return { isPrecise: false, couldHide: () => true };
				const rows = limitsOf().because(cells);
				const used = new Set(rows.flatMap(({ seen }) => seen));
				return { isPrecise: false, couldHide: (hidden) => hidden.some((name) => used.has(name)) };
			}
		};
	}
}

/** What is left of each equation when the reader fills in the numbers they see. */
function openPart(equations: Equation[], shown: ReadonlyMap<string, number>): OpenRow[] {
	return equations.flatMap(({ sum, value }) => {
		const open: OpenRow = { sum: new Map(), value, seen: [] };
		for (const [name, times] of sum) {
			const known = shown.get(name);
			if (known === undefined) open.sum.set(name, times);
			else {
				open.value -= times * known;
				open.seen.push(name);
			}
		}
		return open.sum.size > 0 ? [open] : [];
	});
}

type Grid = ReturnType<typeof startGrid>;

/**
 * Gauss-Jordan elimination on the columns that a reader cannot see. A row either has a pivot, which
 * is an open column that no other row has, or it is spare and has no open column at all. Opening
 * one more column then takes a single step, instead of solving everything again.
 */
function startGrid(
	equations: Equation[],
	columns: ReadonlyMap<string, number>,
	/** Sums that a reader can see or not come after the single cells. */
	firstSum: number
) {
	const width = columns.size + 1;
	const cells = new Float64Array(equations.length * width);
	equations.forEach(({ sum, value }, i) => {
		for (const [name, times] of sum) cells[i * width + columns.get(name)!] = times;
		cells[i * width + width - 1] = value;
	});
	const isOpen = Array.from({ length: columns.size }, () => false);
	const pivots = equations.map(() => -1);
	return gridOf(cells, isOpen, pivots);

	function gridOf(cells: Float64Array, isOpen: boolean[], pivots: number[]) {
		return {
			isOpen,
			copy: () => gridOf(cells.slice(), [...isOpen], [...pivots]),
			open(column: number) {
				isOpen[column] = true;
				let at = rowWith(column, (pivot) => pivot === -1);
				// A sum that nobody sees says nothing about its parts, so it gets a row to itself.
				if (at === -1 && column >= firstSum) at = rowWith(column, (pivot) => pivot < firstSum);
				if (at === -1) return;
				pivots[at] = column;
				const row = cells.subarray(at * width, (at + 1) * width);
				const scale = row[column]!;
				const used: number[] = [];
				row.forEach((times, i) => {
					if (times === 0) return;
					row[i] = times / scale;
					used.push(i);
				});
				for (let start = column, i = 0; start < cells.length; start += width, i += 1) {
					if (i !== at && cells[start] !== 0) take(cells, i * width, row, used, cells[start]!);
				}
			},
			/** Takes out the pivots, so that only numbers nothing gives away are left. */
			reduce(target: Float64Array) {
				pivots.forEach((column, i) => {
					if (column === -1 || target[column] === 0) return;
					const times = target[column]!;
					for (let c = 0; c < width - 1; c += 1) {
						const left = target[c]! - times * cells[i * width + c]!;
						target[c] = Math.abs(left) < TINY ? 0 : left;
					}
				});
			},
			/** Whether the reader cannot do without all of these columns to work out the target. */
			needs(target: Float64Array, hidden: number[]) {
				const rows = pivots.flatMap((column, i) =>
					column === -1 ? [Float64Array.from(hidden, (c) => cells[i * width + c]!)] : []
				);
				const rest = Float64Array.from(hidden, (c) => target[c]!);
				return hidden.some((_, c) => {
					const with_ = rows.findIndex((row) => row[c] !== 0);
					if (with_ === -1) return rest[c] !== 0;
					const [row] = rows.splice(with_, 1) as [Float64Array];
					const all = hidden.map((_, i) => i);
					for (const other of [...rows, rest]) take(other, 0, row, all, other[c]! / row[c]!);
					return false;
				});
			},
			/** The rows with a pivot, without the columns that the reader sees. */
			solved(names: string[], shown: ReadonlyMap<string, number>) {
				const rows: OpenRow[] = [];
				const pivotOf = new Map<string, number>();
				pivots.forEach((pivot, i) => {
					if (pivot === -1 || pivot >= firstSum) return;
					const row: OpenRow = { sum: new Map(), value: cells[(i + 1) * width - 1]!, seen: [] };
					names.forEach((name, c) => {
						const times = cells[i * width + c]!;
						if (times === 0) return;
						if (isOpen[c]) row.sum.set(name, times);
						else {
							row.value -= times * shown.get(name)!;
							row.seen.push(name);
						}
					});
					pivotOf.set(names[pivot]!, rows.length);
					rows.push(row);
				});
				return { rows, pivots: pivotOf };
			}
		};

		function rowWith(column: number, canUse: (pivot: number) => boolean): number {
			let [best, most] = [-1, 0];
			pivots.forEach((pivot, i) => {
				const size = canUse(pivot) ? Math.abs(cells[i * width + column]!) : 0;
				if (size > most) [best, most] = [i, size];
			});
			return best;
		}
	}
}

/** Subtracts a row from the one that starts here, in the columns that it uses. */
function take(from: Float64Array, start: number, row: Float64Array, used: number[], times: number) {
	for (const i of used) {
		const left = from[start + i]! - times * row[i]!;
		from[start + i] = Math.abs(left) < TINY ? 0 : left;
	}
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
		if (atLeast >= minimum) return;
		const now = [...used, i].sort((a, b) => a - b);
		const name = now.join();
		if (seen.has(name)) return;
		seen.add(name);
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

/**
 * Finds sums of small cells that a reader can work out when each cell is as large as a small one can
 * be. Two withheld areas with 8 women between them are 4 and 4, unless one is 5 or more and withheld
 * for another reason. A reader can often tell that there is none, so this always assumes it.
 */
export function findFullGroups(all: Equation[], isFull: (cell: string) => boolean): string[][] {
	const { equations, known } = substitute(all);
	const { rows } = reduce(equations, (a, b) => !isFull(a) && isFull(b));
	const sums = [...rows.map(({ sum }) => sum), ...[...known.keys()].map((c) => new Map([[c, 1]]))];
	return sums
		.filter((sum) => sum.size > 0 && [...sum.keys()].every(isFull))
		.filter((sum) => new Set(sum.values()).size === 1)
		.map((sum) => [...sum.keys()].sort());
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
function tighten<R extends Equation>(rows: R[], lowest: ReadonlyMap<string, number>) {
	const low = new Map<string, number>();
	const high = new Map<string, number>();
	const usedFor = new Map<string, Set<R>>();
	for (const { sum } of rows) {
		for (const cell of sum.keys()) {
			low.set(cell, lowest.get(cell) ?? 0);
			high.set(cell, Infinity);
			usedFor.set(cell, new Set());
		}
	}
	for (let pass = 0; pass < 50; pass += 1) {
		let changed = false;
		for (const row of rows) {
			const { sum, value } = row;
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
					usedFor.get(cell)!.add(row);
					changed = true;
				}
				if (to < high.get(cell)!) {
					high.set(cell, to);
					usedFor.get(cell)!.add(row);
					changed = true;
				}
			}
		}
		if (!changed) break;
	}
	return {
		low,
		high,
		/** Every row that helped to narrow these cells, directly or through another cell. */
		because(cells: string[]): R[] {
			const found = new Set<R>();
			const seen = new Set(cells);
			for (const cell of seen) {
				for (const row of usedFor.get(cell)!) {
					found.add(row);
					for (const other of row.sum.keys()) seen.add(other);
				}
			}
			return [...found];
		}
	};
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
	const names = [...new Set(solved.rows.flatMap(({ sum }) => [...sum.keys()]))];
	const columns = new Map(names.map((name, i) => [name, i]));
	// Count from each cell's lowest value, so that nothing goes below zero.
	const start = [...solved.pivots].map(([cell, i]) => {
		const { sum, value } = solved.rows[i]!;
		const above = [...sum].reduce(
			(left, [other, times]) => left - times * (lowestOf.get(other) ?? 0),
			value
		);
		return { cell, sum, above, isShort: above < -TINY };
	});
	// A row that is short needs a stand-in, which the first run then brings down to zero.
	const standIns = start.filter(({ isShort }) => isShort).length;
	const width = names.length + standIns + 1;
	const last = width - 1;
	const basis: number[] = [];
	const rows = start.map(({ cell, sum, above, isShort }) => {
		const row = new Float64Array(width);
		for (const [other, times] of sum) row[columns.get(other)!] = isShort ? -times : times;
		row[last] = Math.abs(above);
		const standIn = names.length + basis.filter((column) => column >= names.length).length;
		basis.push(isShort ? standIn : columns.get(cell)!);
		row[basis.at(-1)!] = 1;
		return row;
	});
	/** The people still missing from short rows. Only when there are none do the corners count. */
	let missing: number | null | undefined;
	/** The least and most that each cell has been at any corner, which settles most of them. */
	const least = new Float64Array(width).fill(Infinity);
	const most = new Float64Array(width).fill(-Infinity);
	function visit() {
		const corner = new Float64Array(width);
		basis.forEach((column, i) => (corner[column] = rows[i]![last]!));
		for (let column = 0; column < last; column += 1) {
			if (corner[column]! < least[column]!) least[column] = corner[column]!;
			if (corner[column]! > most[column]!) most[column] = corner[column]!;
		}
	}

	function pivot(i: number, column: number, cost?: Float64Array) {
		const row = rows[i]!;
		const scale = row[column]!;
		const used: number[] = [];
		row.forEach((times, c) => {
			if (times === 0) return;
			row[c] = times / scale;
			used.push(c);
		});
		for (const other of cost ? [...rows, cost] : rows) {
			if (other !== row && other[column] !== 0) take(other, 0, row, used, other[column]!);
		}
		basis[i] = column;
	}

	/**
	 * Returns the lowest value, or null if it takes too many steps. It can stop at the first value
	 * that is low enough.
	 */
	function lowest(goal: Float64Array, isEnough = (_: number) => false): number | null {
		const cost = goal.slice();
		const all = Array.from({ length: width }, (_, i) => i);
		basis.forEach((column, i) => {
			if (cost[column] !== 0) take(cost, 0, rows[i]!, all, cost[column]!);
		});
		for (let steps = 0; steps < MOST_STEPS; steps += 1) {
			let enter = -1;
			for (let column = 0; column < last; column += 1) {
				if (cost[column]! >= -TINY) continue;
				// Taking the first one in order is slower, but it cannot go round in circles.
				if (enter === -1 || (steps < 200 && cost[column]! < cost[enter]!)) enter = column;
			}
			if (enter === -1 || isEnough(-cost[last]!)) return -cost[last]!;
			let leave = -1;
			let step = Infinity;
			rows.forEach((row, i) => {
				const times = row[enter]!;
				if (times < TINY) return;
				const ratio = row[last]! / times;
				const isTie = Math.abs(ratio - step) < TINY;
				if (isTie ? basis[i]! < basis[leave]! : ratio < step) [leave, step] = [i, ratio];
			});
			if (leave === -1) return -Infinity;
			pivot(leave, enter, cost);
			if (missing !== undefined) visit();
		}
		return null;
	}

	const isStandIn = (column: number) => column >= names.length && column < last;
	missing =
		standIns > 0 ? lowest(Float64Array.from({ length: width }, (_, i) => +isStandIn(i))) : 0;
	const works = missing !== null && Math.abs(missing) < 1e-5;
	rows.forEach((row, i) => {
		if (!works || !isStandIn(basis[i]!)) return;
		const column = row.findIndex((times, c) => times !== 0 && c < names.length);
		if (column !== -1) pivot(i, column);
	});
	for (const row of rows) row.fill(0, names.length, last);
	visit();

	return {
		hasOneValue(target: Sum): boolean | null {
			if (!works) return null;
			const goal = new Float64Array(width);
			for (const [cell, times] of target) goal[columns.get(cell)!] = times;
			const column = target.size === 1 ? columns.get([...target.keys()][0]!)! : last;
			if (wholeNumbers(least[column]!, most[column]!) > 1) return false;
			// Two values are enough to know that there is not one.
			const start = basis.reduce((n, c, i) => n + goal[c]! * rows[i]![last]!, 0);
			const from = lowest(goal, (value) => wholeNumbers(value, start) > 1);
			if (from === null) return null;
			if (wholeNumbers(from, start) > 1) return false;
			const to = lowest(
				goal.map((times) => -times),
				(value) => wholeNumbers(from, -value) > 1
			);
			return to === null ? null : wholeNumbers(from, -to) <= 1;
		}
	};
}
