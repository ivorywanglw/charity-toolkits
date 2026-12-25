import { expect, it } from 'vitest';
import { checkFile } from '../../src/data/check';
import { open } from './source';

/**
 * Makes hundreds of invented tables, checks that tidy ones raise nothing, then puts one fault in each
 * and checks that it is found. The same person wrote the faults and the checks, so this shows that
 * the checks do what they say on many shapes of table. It does not show how often real files have
 * other faults.
 */

const TABLES = 300;

/** A small repeatable random number generator (mulberry32), so a failure can be run again. */
function randomFrom(seed: number) {
	let state = seed;
	const next = () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	const whole = (from: number, to: number) => from + Math.floor(next() * (to - from + 1));
	const pick = <T>(from: readonly T[]) => from[whole(0, from.length - 1)]!;
	const some = <T>(from: readonly T[], count: number) =>
		[...from]
			.map((value) => ({ value, order: next() }))
			.sort((a, b) => a.order - b.order)
			.slice(0, count)
			.map(({ value }) => value);
	return { whole, pick, some, chance: (p: number) => next() < p };
}
type Random = ReturnType<typeof randomFrom>;

const ACTIVITIES = [
	'Lunch club',
	'Choir',
	'Walking group',
	'Art class',
	'Youth club',
	'Debt advice',
	'Food bank',
	'Men’s shed',
	'Women’s group',
	'Homework club',
	'IT drop-in',
	'Gardening',
	'Carers’ café',
	'Chair yoga',
	'English class',
	'Befriending',
	'Stay and play',
	'Boxing',
	'Coffee morning'
];
const MONTHS = [
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December',
	'January',
	'February',
	'March'
];
const AGES = ['Under 11', '11-17', '18-24', '25-49', '50-64', '65 and over'];

interface Table {
	rows: string[][];
	/** Rows with data, counted from 0. */
	data: number[];
	total: number | null;
	names: 'activities' | 'months' | 'ages';
	/** A column where every number is a plain count that can be added. */
	col: number;
}

function tidy(random: Random): Table {
	const names = random.pick(['activities', 'months', 'ages'] as const);
	const labels =
		names === 'ages'
			? AGES
			: names === 'months'
				? MONTHS.slice(0, random.whole(5, 12))
				: random.some(ACTIVITIES, random.whole(4, 14));
	const headings =
		names === 'ages'
			? ['Age group', 'People']
			: [
					names === 'months' ? 'Month' : 'Activity',
					'Sessions',
					'Attendances',
					...random.some(['People', 'Volunteer hours', 'Cost'], random.whole(0, 3))
				];
	const values = labels.map(() => {
		const sessions = random.whole(1, 40);
		const visits = sessions * random.whole(4, 30);
		return headings.slice(1).map((heading) => {
			if (heading === 'Sessions') return sessions;
			if (heading === 'Attendances') return visits;
			if (heading === 'People')
				return names === 'ages' ? random.whole(5, 90) : random.whole(4, visits);
			return random.whole(10, 900);
		});
	});
	const show = (value: number, heading: string) =>
		heading === 'Cost'
			? `£${value.toLocaleString('en-GB')}.00`
			: random.chance(0.5)
				? value.toLocaleString('en-GB')
				: String(value);
	const body = labels.map((label, i) => [
		label,
		...values[i]!.map((v, c) => show(v, headings[c + 1]!))
	]);
	const top = random.chance(0.3) ? [['Elm Street Centre (invented)'], ['']] : [];
	const rows = [...top, headings, ...body];
	const first = top.length + 1;
	let total: number | null = null;
	if (random.chance(0.6)) {
		total = rows.length;
		rows.push([
			random.pick(['Total', 'TOTAL', 'Totals', 'Grand total']),
			...headings.slice(1).map((heading, c) => {
				const column = values.map((row) => row[c]!);
				const sum = column.reduce((a, b) => a + b, 0);
				// Some people came to several activities, so a true count of people is lower than the sum.
				const people = heading === 'People' && names !== 'ages';
				return show(people ? Math.max(...column, Math.round(sum * 0.7)) : sum, heading);
			})
		]);
	}
	return { rows, data: labels.map((_, i) => first + i), total, names, col: 1 };
}

/** Each returns the table with one fault in it, or null when that fault does not suit the table. */
const FAULTS: Record<string, (t: Table, random: Random) => string[][] | null> = {
	total_differs: ({ rows, total, col }, random) =>
		total === null
			? null
			: set(rows, total, col, String(number(rows[total]![col]!) + random.whole(1, 9) * 10)),
	copied_row: ({ rows, data, total }, random) => {
		if (total !== null) return null;
		const row = random.pick(data);
		return [...rows.slice(0, row + 1), [...rows[row]!], ...rows.slice(row + 1)];
	},
	missing_month: ({ rows, data, names }, random) => {
		if (names !== 'months') return null;
		const row = random.pick(data.slice(1, -1));
		return rows
			.filter((_, i) => i !== row)
			.map((cells) => (/total/i.test(cells[0]!) ? null : cells))
			.filter((cells) => cells !== null);
	},
	waiting_for_number: ({ rows, data, col, total }, random) =>
		total !== null
			? null
			: set(
					rows,
					random.pick(data),
					col,
					random.pick(['tbc', 'TBC', '?', 'awaiting figures', 'not collected'])
				),
	number_with_words: ({ rows, data, col, total }, random) => {
		if (total !== null) return null;
		const row = random.pick(data);
		return set(
			rows,
			row,
			col,
			rows[row]![col]! + random.pick([' people', ' (3 online)', '*', ' sessions'])
		);
	},
	formula_error: ({ rows, data, col, total }, random) =>
		total !== null
			? null
			: set(rows, random.pick(data), col, random.pick(['#REF!', '#DIV/0!', '#N/A', '#VALUE!'])),
	missing_numbers: ({ rows, data, col, total }, random) =>
		total !== null ? null : set(rows, random.pick(data), col, ''),
	negative_count: ({ rows, data, col, total }, random) => {
		if (total !== null) return null;
		const row = random.pick(data);
		return set(rows, row, col, `-${rows[row]![col]!}`);
	},
	similar_names: ({ rows, data, names }, random) => {
		if (names !== 'activities') return null;
		const row = random.pick(data);
		const name = rows[row]![0]!;
		const changed = random.pick([
			name.toUpperCase(),
			`${name} `.replace(' ', '  '),
			`${name.replace(/’/g, "'")}s`
		]);
		if (changed.trim() === name) return null;
		return [
			...rows.slice(0, row + 1),
			[changed, ...rows[row]!.slice(1).map((v) => `${v}`)],
			...rows.slice(row + 1)
		];
	},
	more_people_than_possible: ({ rows, data }, random) => {
		const headings = rows[data[0]! - 1]!;
		const [people, visits] = [headings.indexOf('People'), headings.indexOf('Attendances')];
		if (people < 0 || visits < 0) return null;
		const row = random.pick(data);
		return set(rows, row, people, String(number(rows[row]![visits]!) + random.whole(1, 50)));
	},
	repeated_headings: ({ rows, data }, random) => {
		const row = random.pick(data.slice(1));
		return [...rows.slice(0, row), rows[data[0]! - 1]!, ...rows.slice(row)];
	},
	several_tables: ({ rows }) => [
		...rows,
		[''],
		['Where people live', 'People', 'Share'],
		['North', '30', '60%'],
		['South', '20', '40%']
	]
};

function set(rows: string[][], row: number, col: number, value: string): string[][] {
	return rows.map((cells, r) =>
		r === row ? cells.map((cell, c) => (c === col ? value : cell)) : cells
	);
}

const number = (text: string) => Number(text.replace(/[£,]/g, ''));
const csv = (rows: string[][]) =>
	rows
		.map((cells) => cells.map((cell) => (/[",]/.test(cell) ? `"${cell}"` : cell)).join(','))
		.join('\r\n');

it('raises nothing on tidy tables', () => {
	const alarms: string[] = [];
	for (let seed = 1; seed <= TABLES; seed += 1) {
		const text = csv(tidy(randomFrom(seed)).rows);
		const problems = checkFile(open(text));
		if (problems.length > 0)
			alarms.push(`${seed}: ${problems.map((p) => p.message).join(' | ')}\n${text}`);
	}
	expect(alarms.slice(0, 3), `${alarms.length} of ${TABLES}`).toEqual([]);
});

it.each(Object.keys(FAULTS))('finds %s wherever it is put', (code) => {
	const missed: string[] = [];
	let tried = 0;
	for (let seed = 1; seed <= TABLES; seed += 1) {
		const random = randomFrom(seed);
		const rows = FAULTS[code]!(tidy(random), random);
		if (!rows) continue;
		tried += 1;
		const found = checkFile(open(csv(rows))).map((problem) => problem.code);
		if (!found.includes(code))
			missed.push(`${seed}: found ${found.join(', ') || 'nothing'}\n${csv(rows)}`);
	}
	expect(tried).toBeGreaterThan(20);
	expect(missed.slice(0, 2), `missed ${missed.length} of ${tried}`).toEqual([]);
});
