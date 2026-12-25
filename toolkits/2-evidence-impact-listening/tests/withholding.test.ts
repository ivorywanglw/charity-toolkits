import { describe, expect, it } from 'vitest';
import type { Figure } from '../src/lib/figures';
import { addSent, decideWithheld } from '../src/lib/withholding';
import { replaceFile } from '../src/lib/replace';
import type { Source } from '../src/lib/table';
import { breakdown, project, share, source, total } from './helpers';

const hidden = (sources: Source[], figures: Figure[], shown = figures) => [
	...decideWithheld(project({ sources, figures }), shown).keys()
];

describe('totals a reader can recognise by adding up', () => {
	it.each([
		['with the total first', 'Gender,People\nTotal,50\nWomen,47\nMen,3', 'B2', 'B3'],
		['with a total under another name', 'Gender,People\nWomen,47\nMen,3\nEveryone,50', 'B4', 'B2'],
		[
			'when two small rows are left out',
			'Gender,People\nWomen,47\nMen,2\nNB,1\nTotal,50',
			'B5',
			'B2'
		],
		[
			'when the file hides the small row',
			'Area,People\nEast,40\nWest,30\nNorth,<5\nAll of them,73',
			'B5',
			'B2:B3'
		]
	])('protects the group %s', (_, text, all, rest) => {
		expect(hidden([source(text)], [total('All', all), total('Rest', rest)])).not.toEqual([]);
	});

	it('protects groups when the total is in another file', () => {
		const groups = source('Area,People\nEast,40\nWest,30\nNorth,3', 'a');
		const secret = source('Area,People\nEast,40\nWest,30\nNorth,<5', 'a');
		const other = source('Measure,Number\nPeople helped,73', 'b');
		for (const file of [groups, secret]) {
			const figures = [
				total('All', 'B2', 'people', 'b'),
				breakdown('Areas', 'B2:B4', 'people', 'a')
			];
			// The small row and one more. A row the file hides counts as withheld already.
			expect(hidden([file, other], figures)).toHaveLength(2);
			expect(
				hidden([file, other], [figures[0]!, total('Two', 'B2:B3', 'people', 'a')])
			).toHaveLength(1);
		}
	});

	it('is not misled by a row that matches the hidden rows’ total by chance', () => {
		// 8 could also be the sum of the hidden rows, and that guess would make the hidden ones 8.
		const table = source('Area,People\nEast,<5\nWest,8\nNorth,<5\nTotal,11');
		expect(hidden([table], [total('All', 'B5'), total('West', 'B3')])).not.toEqual([]);
	});

	it('protects a two-way table shown in two halves', () => {
		const table = source('Area,Women,Men,Total\nNorth,20,3,23\nSouth,30,25,55\nTotal,50,28,78');
		expect(hidden([table], [breakdown('All', 'D2:D3'), breakdown('Women', 'B2:B3')])).not.toEqual(
			[]
		);
	});

	it('protects the few people a percentage leaves out', () => {
		const table = source('Question,Number\nAnswered,92\nFelt better,90');
		const figures = [
			total('Answered', 'B2'),
			total('Better', 'B3'),
			share('Share', 'Better', 'Answered')
		];
		expect(hidden([table], figures, [figures[2]!])).toEqual(['Share']);
	});

	it('withholds a difference that is itself a small number of people', () => {
		const table = source('Group,People\nOne,60\nTwo,57\nThree,80');
		const figures = [
			total('One', 'B2'),
			total('Two', 'B3'),
			share('Left', 'One', 'Two', 'difference')
		];
		expect(hidden([table], figures, [figures[2]!])).toEqual(['Left']);
	});
});

describe('leaks found by checking random tables with a separate solver', () => {
	const at = (...names: string[]) => ({
		...breakdown('f', 'A1'),
		cells: names.map((name) => ({ row: Number(name[0]), col: Number(name[1]) }))
	});

	it('protects a small row that only the other rows and columns give away', () => {
		const table = source('Group,P0,P1,Total\nEveryone,24,13,37\nG0,4,9,13\nG1,1,2,3\nG2,19,2,21');
		// 37 people less 13 and 21 leaves 3 in G1, although no figure uses its total.
		expect(hidden([table], [at('11', '12', '21', '23', '31', '43')]).length).toBeGreaterThan(2);
	});

	it('protects a cell that several limits together pin down', () => {
		const table = source(
			'Group,P0,P1,P2,P3,Total\nG0,1,28,1,4,34\nG1,4,5,4,34,47\nG2,10,15,3,10,38\nTotal,15,48,8,48,119'
		);
		const shown = at('11', '12', '13', '15', '23', '24', '31', '41', '42', '44', '45');
		const sum = { ...total('sum', 'A1'), cells: at('11', '13', '21', '22', '34', '35').cells };
		const withheld = hidden([table], [shown, sum]);
		expect(withheld.length).toBeGreaterThan(4);
	});
});

it('is not misled by a hidden number that could make any other one a total', () => {
	const list = source('Group,People\nA,1\nB,6\nC,x', 'list');
	const all = source('Measure,Number\nPeople supported,8\nSessions,777', 'all');
	const figures = [
		breakdown('Groups', 'B2:B4', 'people', 'list'),
		total('All', 'B2', 'people', 'all')
	];
	// 8 less 6 leaves 2 for two groups that are not zero, so both would be 1.
	expect(hidden([list, all], figures).length).toBeGreaterThan(2);
});

describe('any small group, found by trying every possibility', () => {
	it('is never the only one that fits what the reports show', () => {
		let seed = 11;
		const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
		let withheldSomething = 0;
		for (let round = 0; round < 250; round += 1) {
			const size = 3 + random(2);
			const values = Array.from({ length: size }, () => (random(3) ? 5 + random(6) : random(5)));
			const totalAt = random(size + 1);
			const lines = values.map((value, i) => `Group ${'abcd'[i]},${value}`);
			const sum = values.reduce((a, b) => a + b, 0);
			lines.splice(totalAt, 0, `${['Total', 'Everyone', 'All people'][random(3)]},${sum}`);
			const table = source(['Group,People', ...lines].join('\n'));
			const rowOf = (i: number) => (i < totalAt ? i : i + 1) + 1;
			const cell = (i: number) => ({ row: rowOf(i), col: 1 });

			const some = values.map((_, i) => i).filter(() => random(3) > 0);
			const pair = values.map((_, i) => i).filter(() => random(2) > 0);
			const figures: Figure[] = [];
			if (random(4)) figures.push({ ...total('All', 'B2'), cells: [{ row: totalAt + 1, col: 1 }] });
			if (some.length) figures.push({ ...breakdown('Rows', 'B2'), cells: some.map(cell) });
			if (pair.length > 1) figures.push({ ...total('Pair', 'B2'), cells: pair.map(cell) });
			const withheld = decideWithheld(project({ sources: [table], figures }), figures);
			withheldSomething += withheld.size > 0 ? 1 : 0;

			// The reader knows the shape of the table and which of the withheld rows are zero.
			const facts: ((guess: number[]) => boolean)[] = [];
			const add = (guess: number[], which: number[]) => which.reduce((n, i) => n + guess[i]!, 0);
			const everyone = values.map((_, i) => i);
			for (const figure of figures) {
				if (figure.id === 'Rows') {
					for (const i of some) {
						if (withheld.has(`Rows:${rowOf(i)}:1`) && values[i] !== 0)
							facts.push((guess) => guess[i]! > 0);
						else facts.push((guess) => guess[i] === values[i]);
					}
				} else if (!withheld.has(figure.id)) {
					const which = figure.id === 'All' ? everyone : pair;
					facts.push((guess) => add(guess, which) === add(values, which));
				}
			}
			const most = Math.max(...values) + 3;
			const possible: number[][] = [];
			const guess = values.map(() => 0);
			for (let n = 0; n < (most + 1) ** size; n += 1) {
				for (let i = 0, left = n; i < size; i += 1) {
					guess[i] = left % (most + 1);
					left = Math.floor(left / (most + 1));
				}
				if (facts.every((fits) => fits(guess))) possible.push([...guess]);
			}
			for (let group = 1; group < 2 ** size; group += 1) {
				const which = everyone.filter((i) => group & (1 << i));
				const size = add(values, which);
				if (size < 1 || size > 4) continue;
				const isCertain = possible.every((guess) => add(guess, which) === size);
				expect(isCertain, `${table.text}\n${JSON.stringify([figures, [...withheld.keys()]])}`).toBe(
					false
				);
			}
		}
		expect(withheldSomething).toBeGreaterThan(50);
	}, 30_000);
});

describe('a table that splits up several rows of another together', () => {
	const shown = (one: string, two: string) => {
		const sources = [source(one, 'a'), source(two, 'b')];
		const [first, second] = [one, two].map((text) => text.split('\n').length);
		const figures = [
			breakdown('One', `B2:B${first}`, 'people', 'a'),
			breakdown('Two', `B2:B${second}`, 'people', 'b')
		];
		return decideWithheld(project({ sources, figures }), figures);
	};
	const areas = 'Area,Boys and girls\nNorth,8\nSouth,8\nEast,5';

	it('gives nobody away who is in neither of them', () => {
		// 22 less the 21 boys and girls leaves the one of no stated gender, even in rounded numbers.
		const sources = [
			source('Group,People\nBoys,13\nGirls,8\nNot stated,1\nTotal,22', 'a'),
			source(areas, 'b')
		];
		const figures = [
			breakdown('Groups', 'B2:B4', 'people', 'a'),
			total('All', 'B5', 'people', 'a'),
			breakdown('Areas', 'B2:B4', 'people', 'b')
		];
		expect([...decideWithheld(project({ sources, figures }), figures).keys()]).toContain('All');
	});

	it('does not give a small part of them away', () => {
		const ages = 'Age,People\nUnder 18,60\n18 to 64,84\n65 and over,41';
		const withheld = shown(ages, 'Adults by gender,People\nWomen,122\nMen,3');
		// 84 and 41 less 122 women would leave the 3 men.
		expect(withheld.size).toBeGreaterThan(1);
	});

	it('withholds nothing when no number is small', () => {
		expect(shown('Group,People\nBoys,13\nGirls,8\nNot stated,6', areas).size).toBe(0);
	});
});

describe('reports that were already downloaded', () => {
	const table = source('Gender,People\nWomen,30\nNB,17\nMen,3\nTotal,50');
	const rows = breakdown('Gender', 'B2:B4');
	const all = total('All', 'B5');
	const figures = [rows, all];
	const before = project({ sources: [table], figures });
	const report = { templateId: 't', title: 'First', figureIds: ['Gender'] };
	const after = addSent(before, report, decideWithheld(before, [rows]));

	it('are left as they are, and the new report gives way', () => {
		expect([...decideWithheld(before, figures).keys()]).toEqual(['Gender:3:1', 'Gender:2:1']);
		expect([...decideWithheld(after, figures).keys()].sort()).toEqual(['All', 'Gender:3:1']);
	});

	it('still count when they are no longer chosen', () => {
		expect(decideWithheld(after, [all]).has('All')).toBe(true);
	});

	it('are recorded once, however often they are downloaded', () => {
		expect(addSent(after, report, decideWithheld(after, [rows])).published).toHaveLength(1);
	});

	it('do not stop a corrected number from being withheld', () => {
		const corrected = source('Gender,People\nWomen,30\nNB,18\nMen,3\nTotal,51', 'new');
		const { project: next } = replaceFile(after, 's1', corrected);
		const withheld = decideWithheld(next, next.figures);
		expect(withheld.has('Gender:3:1')).toBe(true);
		// The first report showed 30 and 17, so a total of 51 would leave about 4.
		expect(withheld.has('All')).toBe(true);
	});
});
