import { describe, expect, it } from 'vitest';
import type { Figure } from '../src/lib/figures';
import { addSent, decideWithheld } from '../src/lib/withholding';
import type { Source } from '../src/lib/table';
import { breakdown, project, share, source, total } from './helpers';

function withhold(sources: Source[], figures: Figure[], published = figures, minimum = 5) {
	return decideWithheld(project({ sources, figures, minimum }), published);
}
const why = (result: ReturnType<typeof withhold>) =>
	Object.fromEntries([...result].map(([key, { why }]) => [key, why]));

describe('small numbers', () => {
	const ages = source('Age,People\nUnder 18,40\n18 to 64,97\n65 and over,3\nTotal,140');

	it('withholds a small count and one more, so the total does not give it away', () => {
		const result = withhold([ages], [breakdown('ages', 'B2:B4'), total('all', 'B5')]);
		expect(why(result)).toEqual({ 'ages:3:1': 'small', 'ages:1:1': 'linked' });
		expect(result.get('ages:1:1')?.reveals).toBe('65 and over (ages)');
	});

	it('withholds only the small count when nothing else gives it away', () => {
		expect(why(withhold([ages], [breakdown('ages', 'B2:B4')]))).toEqual({ 'ages:3:1': 'small' });
	});

	it('spots two totals that differ by a small group', () => {
		const result = withhold([ages], [total('all', 'B2:B4'), total('under65', 'B2:B3')]);
		expect(why(result)).toEqual({ under65: 'linked' });
	});

	it('links a breakdown to a matching total elsewhere in the data', () => {
		const other = source('Measure,Number\nPeople supported,140\nSessions,12', 's2');
		const result = withhold(
			[ages, other],
			[breakdown('ages', 'B2:B4'), total('all', 'B2', 'people', 's2')]
		);
		expect(Object.values(why(result)).sort()).toEqual(['linked', 'small']);
	});

	it('withholds a percentage that gives away a small count, or its opposite', () => {
		const small = [total('part', 'B4'), total('all', 'B5'), share('percent', 'part', 'all')];
		expect(why(withhold([ages], small, [small[1]!, small[2]!]))).toEqual({ percent: 'small' });
		const opposite = [
			total('part', 'B2:B3'),
			total('all', 'B2:B4'),
			share('percent', 'part', 'all')
		];
		expect(why(withhold([ages], opposite, [opposite[2]!]))).toEqual({ percent: 'small' });
	});

	it('publishes money and activity counts', () => {
		const table = source('Item,Number\nSessions,3\nSpend,£4\nTrips,0');
		const figures = [
			total('sessions', 'B2', 'activity'),
			total('spend', 'B3', 'money'),
			total('trips', 'B4', 'activity')
		];
		expect(withhold([table], figures).size).toBe(0);
	});

	it('hides none like a few, so that a withheld number is not known to be at least one', () => {
		const table = source('Group,People\nYes,40\nNo,0\nOther,0\nLast year,40');
		const people = [total('yes', 'B2'), total('no', 'B3'), total('before', 'B5')];
		const everyone = total('everyone', 'B2:B4');
		const cases: [string, Figure, Figure[]][] = [
			['a total', people[1]!, []],
			['0%', share('0%', 'no', 'everyone'), [people[1]!, everyone]],
			['100%', share('100%', 'yes', 'everyone'), [people[0]!, everyone]],
			['no change', share('none', 'yes', 'before', 'difference'), [people[0]!, people[2]!]]
		];
		for (const [name, figure, others] of cases) {
			expect(why(withhold([table], [figure, ...others], [figure])), name).toEqual({
				[figure.id]: 'small'
			});
		}
		// Rows that were merged for a funder, and volunteers, who are protected in a breakdown.
		const merged = {
			...breakdown('m', 'B2:B4', 'volunteers'),
			groups: [
				{ label: 'Yes', cells: [{ row: 1, col: 1 }] },
				{ label: 'Rest', cells: [2, 3].map((row) => ({ row, col: 1 })) }
			]
		};
		expect(why(withhold([table], [merged]))).toEqual({ 'm:2:1+3:1': 'small' });
	});

	it('withholds as much beside none as beside one, so that a reader cannot tell which it is', () => {
		const people = (rows: string, total: number) =>
			source(`Group,People\n${rows}\nTotal,${total}`, 'people');
		const areas = (n: number) => source(`Area,People\nEast,30\nWest,${n}`, 'areas');
		const keys = (tables: Source[], last = 'B5') => {
			const figures = [
				...tables.map(({ id }) => breakdown(id, id === 'people' ? 'B2:B4' : 'B2:B3', 'people', id)),
				total('all', last, 'people', 'people')
			];
			return [...withhold(tables, figures).keys()].sort();
		};
		const none = keys([people('Yes,40\nNo,35\nNot stated,0', 75)]);
		expect(none).toEqual(['people:2:1', 'people:3:1']);
		expect(keys([people('Yes,40\nNo,35\nNot stated,1', 76)])).toEqual(none);
		// 40 and 35 add up to the areas too, but only because nobody is left. That must not prove it.
		const both = keys([people('Yes,40\nNo,35\nNot stated,0', 75), areas(45)]);
		expect(both).toEqual(none);
		expect(keys([people('Yes,40\nNo,35\nNot stated,1', 76), areas(46)])).toEqual(both);
	});

	it('withholds as much beside none in a second report that splits up one row of the first', () => {
		const keys = (men: number) => {
			const tables = [
				source(`Gender,People\nWomen,36\nMen,${men}\nTotal,${36 + men}`, 'gender'),
				source('Area,Women\nNorth,18\nSouth,18', 'areas')
			];
			const first = [
				breakdown('gender', 'B2:B3', 'people', 'gender'),
				total('all', 'B4', 'people', 'gender')
			];
			const second = [breakdown('areas', 'B2:B3', 'people', 'areas')];
			const before = project({ sources: tables, figures: [...first, ...second], minimum: 5 });
			const sent = decideWithheld(before, first);
			const ids = first.map(({ id }) => id);
			const after = addSent(before, { templateId: 'one', title: 'One', figureIds: ids }, sent);
			return [sent, decideWithheld(after, second)].map((result) => [...result.keys()].sort());
		};
		// The areas add up to the women and, with no men, to the total as well. The heading says which.
		expect(keys(0)).toEqual(keys(1));
		expect(keys(0)[1]).toHaveLength(1);
	});

	it('does not let the choice of the second number say how large it is', () => {
		const keys = (rows: number[]) => {
			const table = source(
				`Age,People\n${rows.map((n, i) => `Group ${i},${n}`).join('\n')}\nTotal,18`
			);
			return [...withhold([table], [breakdown('ages', 'B2:B4'), total('all', 'B5')]).keys()].sort();
		};
		// If the smaller of the first two were withheld, 7, 7 and 4 would be the only table that fits.
		expect(keys([7, 7, 4])).toEqual(['ages:1:1', 'ages:3:1']);
		expect(keys([8, 7, 3])).toEqual(keys([7, 7, 4]));
	});

	it('withholds as much beside a number that the file hides as beside none or a few', () => {
		const linked = (west: string) => {
			const table = source(`Area,People\nEast,30\nNorth,20\nWest,${west}`);
			const result = withhold([table], [breakdown('areas', 'B2:B4'), total('all', 'B2:B4')]);
			return [...result].filter(([, { why }]) => why === 'linked').map(([key]) => key);
		};
		// The total leaves out what the file hides. Without a second [c], a reader would know that.
		for (const west of ['3', '0', '<5']) expect(linked(west), west).toEqual(['areas:1:1']);
	});

	it('withholds a sum that puts each of its small groups at the limit', () => {
		// If nothing else explains the two [c], both are below 5, and with 8 between them they are 4 and 4.
		const linked = (north: number, south: number) => {
			const women = north + south;
			const tables = [
				source(`Area,Women\nNorth,${north}\nSouth,${south}`, 'areas'),
				source(`Gender,People\nWomen,${women}\nMen,14\nTotal,${women + 14}`, 'gender')
			];
			const figures = [
				breakdown('areas', 'B2:B3', 'people', 'areas'),
				breakdown('gender', 'B2:B3', 'people', 'gender'),
				total('all', 'B4', 'people', 'gender')
			];
			return [...withhold(tables, figures).keys()].sort();
		};
		expect(linked(4, 4)).toEqual(['areas:1:1', 'areas:2:1', 'gender:1:1', 'gender:2:1']);
		expect(linked(4, 3)).toEqual(['areas:1:1', 'areas:2:1']);
	});

	it('protects volunteers only when they are split into groups', () => {
		const table = source('Volunteers,Number\nDisabled,2\nNot disabled,9');
		expect(withhold([table], [total('v', 'B2', 'volunteers')]).size).toBe(0);
		expect(why(withhold([table], [breakdown('v', 'B2:B3', 'volunteers')]))).toEqual({
			'v:1:1': 'small'
		});
	});

	it('follows a higher minimum', () => {
		const table = source('Area,People\nEast,8\nWest,30');
		expect(withhold([table], [breakdown('a', 'B2:B3')]).size).toBe(0);
		expect(why(withhold([table], [breakdown('a', 'B2:B3')], undefined, 10))).toEqual({
			'a:1:1': 'small'
		});
	});

	/**
	 * An attacker who knows every zero and tries every whole number: for random tables and random choices of figures, no
	 * small count may have only one value that fits everything published.
	 */
	it('leaves an attacker who tries every possibility unsure of every small count', () => {
		let seed = 11;
		const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
		let checked = 0;
		for (let round = 0; round < 400; round += 1) {
			const size = 3 + random(2);
			const counts = Array.from({ length: size }, () => random(9));
			const sum = counts.reduce((a, b) => a + b, 0);
			const table = source(
				`Group,People\n${counts.map((n, i) => `g${i},${n}`).join('\n')}\nTotal,${sum}`
			);
			const last = size + 1;
			const from = 2 + random(size - 1);
			const figures: Figure[] = [breakdown('rows', `B2:B${last}`)];
			if (random(3)) figures.push(total('all', `B${last + 1}`));
			if (random(2)) figures.push(total('some', `B${from}:B${last}`));
			if (random(2)) figures.push(total('pair', 'B2:B3'));
			const result = withhold([table], figures);

			const seen = (guess: number[]) => {
				const add = (a: number, b: number) => guess.slice(a, b).reduce((x, y) => x + y, 0);
				// This reader sees which rows are withheld, and was told which of those are not zero.
				const isHidden = (i: number) => result.has(`rows:${i + 1}:1`) && counts[i] !== 0;
				const rows = guess.map((n, i) => (isHidden(i) ? (n > 0 ? 'c' : 'x') : n));
				const shown: (string | number)[] = [...rows];
				if (figures.some((f) => f.id === 'all') && !result.has('all')) shown.push(add(0, size));
				if (figures.some((f) => f.id === 'some') && !result.has('some'))
					shown.push(add(from - 2, size));
				if (figures.some((f) => f.id === 'pair') && !result.has('pair')) shown.push(add(0, 2));
				return shown.join('|');
			};
			const truth = seen(counts);
			const possible: Set<number>[] = counts.map(() => new Set());
			const guess = counts.map(() => 0);
			const top = sum + 3;
			const unknown = counts
				.map((_, i) => i)
				.filter((i) => counts[i] !== 0 && result.has(`rows:${i + 1}:1`));
			counts.forEach((n, i) => (guess[i] = n));
			const tryAll = (depth: number) => {
				if (depth === unknown.length) {
					if (seen(guess) === truth) guess.forEach((n, i) => possible[i]!.add(n));
					return;
				}
				for (let n = 1; n <= top; n += 1) {
					guess[unknown[depth]!] = n;
					tryAll(depth + 1);
				}
			};
			if (unknown.length > 3 && top > 25) continue;
			tryAll(0);
			counts.forEach((n, i) => {
				if (n < 1 || n > 4) return;
				checked += 1;
				expect(possible[i]!.size, `${counts} ${JSON.stringify(why(result))}`).toBeGreaterThan(1);
			});
		}
		expect(checked).toBeGreaterThan(200);
	});

	it('stays quick on the largest table it accepts', () => {
		const rows = Array.from({ length: 498 }, (_, i) => `Area ${i},${(i * 7) % 23},${(i * 5) % 19}`);
		const table = source(`Area,Women,Men\n${rows.join('\n')}`);
		const started = performance.now();
		withhold(
			[table],
			[breakdown('w', 'B2:B499'), total('all', 'B2:B499'), total('men', 'C2:C499')]
		);
		expect(performance.now() - started).toBeLessThan(2000);
	});
});
