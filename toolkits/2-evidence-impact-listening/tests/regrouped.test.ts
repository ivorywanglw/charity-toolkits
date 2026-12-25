import { describe, expect, it } from 'vitest';
import type { BreakdownFigure, Figure } from '../src/lib/figures';
import { loadProject, saveProject } from '../src/lib/project';
import { replaceFile } from '../src/lib/replace';
import { buildReport, basisText, figuresShown } from '../src/lib/report';
import { TEMPLATES } from '../src/lib/templates';
import { addSent, decideWithheld, rowKey } from '../src/lib/withholding';
import type { Source } from '../src/lib/table';
import { breakdown, cells, project, source, total } from './helpers';

/** A breakdown whose rows are merged. Each group is a range of cells. */
const merged = (id: string, groups: Record<string, string[]>, sourceId = 's1'): BreakdownFigure => {
	const list = Object.entries(groups).map(([label, ranges]) => ({
		label,
		cells: ranges.flatMap(cells)
	}));
	return {
		...breakdown(id, 'B2', 'people', sourceId),
		cells: list.flatMap((group) => group.cells),
		groups: list
	};
};

const hidden = (sources: Source[], figures: Figure[]) => {
	const withheld = decideWithheld(project({ sources, figures }), figures);
	return figures.flatMap((figure) =>
		figure.kind === 'breakdown'
			? (figure.groups ?? [])
					.filter((group) => withheld.has(rowKey(figure, group.cells)))
					.map((group) => `${figure.id}: ${group.label}`)
			: withheld.has(figure.id)
				? [figure.id]
				: []
	);
};

const ages = source('Age,People\n0-10,40\n11-15,30\n16-17,3\n18-24,25\n25+,60\nTotal,158');

describe('rows merged for a funder', () => {
	it('shows a sum that hides a small row inside it', () => {
		const one = merged('One', { 'Under 18': ['B2:B4'], Adults: ['B5:B6'] });
		expect(hidden([ages], [one])).toEqual([]);
	});

	it('withholds a merged row that is still small, and another that would give it away', () => {
		const small = source('Age,People\n0-5,1\n6-10,2\n11-17,30\n18+,25\nTotal,58');
		const figure = merged('One', { 'Under 11': ['B2:B3'], '11-17': ['B4'], '18+': ['B5'] });
		expect(hidden([small], [figure])).toEqual(['One: Under 11']);
		expect(hidden([small], [figure, total('All', 'B6')])).toHaveLength(2);
	});

	it('does not let two funders’ groups give away the row between them', () => {
		// 73 people under 18 less 70 under 16 leaves the three aged 16 and 17.
		const one = merged('One', { 'Under 18': ['B2:B4'], Adults: ['B5:B6'] });
		const two = merged('Two', { 'Under 16': ['B2:B3'], '16-24': ['B4:B5'], '25+': ['B6'] });
		expect(hidden([ages], [one])).toEqual([]);
		expect(hidden([ages], [two])).toEqual([]);
		expect(hidden([ages], [one, two])).not.toEqual([]);
	});

	it('does not let a merged row beside the plain rows give a small one away', () => {
		const one = merged('One', { 'Under 18': ['B2:B4'], Adults: ['B5:B6'] });
		const rows = breakdown('Rows', 'B2:B6');
		const withheld = decideWithheld(project({ sources: [ages], figures: [one, rows] }), [
			one,
			rows
		]);
		expect(withheld.has('Rows:3:1')).toBe(true);
		expect(withheld.size).toBeGreaterThan(1);
	});

	it('finds a group that takes three sums to work out', () => {
		// 7 in A and B, plus 5 in C and E, less 8 in B and C, leaves four people in A and E.
		const table = source('Area,People\nA,3\nB,4\nC,4\nD,1\nE,1');
		const figures = [
			total('AB', 'B2:B3'),
			merged('One', { BC: ['B3:B4'] }),
			merged('Two', { CE: ['B4', 'B6'] })
		];
		expect(hidden([table], figures)).toHaveLength(1);
	});

	it('remembers that a withheld row has at least one person in it', () => {
		// Five withheld rows that add up to five must be one person each.
		const pairs = Array.from({ length: 5 }, (_, i) => `A${i},1\nB${i},0`).join('\n');
		const table = source(`Area,People\n${pairs}`);
		const five = Array.from({ length: 5 }, (_, i) => [`G${i}`, [`B${2 * i + 2}:B${2 * i + 3}`]]);
		const figures = [merged('One', Object.fromEntries(five)), total('All', 'B2:B11')];
		expect(hidden([table], figures)).toContain('All');
	});

	it('protects a merged row that another table splits up', () => {
		const gender = source('Children,People\nGirls,70\nBoys,3', 's2');
		const one = merged('One', { 'Under 18': ['B2:B4'], Adults: ['B5:B6'] });
		const girls = total('Girls', 'B2', 'people', 's2');
		expect(hidden([ages, gender], [one, girls])).toHaveLength(1);
	});

	it('cannot show a merged row when the file hides part of it', () => {
		const file = source('Age,People\n0-10,40\n11-17,<5\n18+,25\nTotal,68');
		const figure = merged('One', { 'Under 18': ['B2:B3'], Adults: ['B4'] });
		expect(hidden([file], [figure])).toContain('One: Under 18');
		// The total gives back 43 for the merged row. With the 40 on show too, it would give back 3.
		const all = total('All', 'B5');
		expect(hidden([file], [figure, all])).toEqual(['One: Under 18']);
		expect(hidden([file], [figure, all, total('Young', 'B2')]).length).toBeGreaterThan(1);
	});

	it('gives way to a report that was already sent', () => {
		const one = merged('One', { 'Under 18': ['B2:B4'], Adults: ['B5:B6'] });
		const two = merged('Two', { 'Under 16': ['B2:B3'], '16-24': ['B4:B5'], '25+': ['B6'] });
		const before = project({ sources: [ages], figures: [one, two] });
		const report = { templateId: 't', title: 'Sent', figureIds: ['One'] };
		const sent = addSent(before, report, decideWithheld(before, [one]));
		expect(decideWithheld(sent, [two]).size).toBeGreaterThan(0);
	});
});

/** What a report shows about some of the cells: their sum, or null when it is withheld. */
interface Shown {
	which: number[];
	value: number | null;
}

const sumOf = (list: number[], which: number[]) => which.reduce((n, i) => n + list[i]!, 0);

/** Small groups whose size is the same in every table that fits what the reports show. */
function givenAway(values: number[], shown: Shown[]): number[][] {
	const all = values.map((_, i) => i);
	let certain = Array.from({ length: 2 ** values.length - 1 }, (_, n) =>
		all.filter((i) => (n + 1) & (1 << i))
	).filter((which) => sumOf(values, which) > 0 && sumOf(values, which) < 5);
	const guess = values.map(() => 0);
	const tryFrom = (i: number) => {
		if (certain.length === 0) return;
		if (i === values.length) {
			const fits = shown.every(({ which, value }) =>
				value === null ? sumOf(guess, which) > 0 : sumOf(guess, which) === value
			);
			if (fits) certain = certain.filter((which) => sumOf(guess, which) === sumOf(values, which));
			return;
		}
		for (guess[i] = 0; guess[i]! < 14; guess[i]! += 1) {
			if (shown.some(({ which, value }) => value !== null && sumOf(guess, which) > value)) break;
			tryFrom(i + 1);
		}
		guess[i] = 0;
	};
	tryFrom(0);
	return certain;
}

describe('groupings of the same people, found by trying every possibility', () => {
	/** Publishes several groupings of one table, each a list of rows added together. */
	function publish(values: number[], groupings: number[][][], withTotal: boolean) {
		const all = values.map((_, i) => i);
		const lines = [
			...values.map((value, i) => `Group ${i},${value}`),
			`Total,${sumOf(values, all)}`
		];
		const cell = (i: number) => ({ row: i + 1, col: 1 });
		const breakdowns = groupings.map((blocks, n) => ({
			...breakdown(`F${n}`, 'B2'),
			cells: blocks.flat().map(cell),
			groups: blocks.map((block, i) => ({ label: `${i}`, cells: block.map(cell) }))
		}));
		const figures: Figure[] = [...breakdowns];
		if (withTotal) figures.push({ ...total('All', 'B2'), cells: [cell(values.length)] });
		const sources = [source(['Group,People', ...lines].join('\n'))];
		const withheld = decideWithheld(project({ sources, figures }), figures);
		const show = (which: number[], key: string): Shown => ({
			which,
			// This reader was told which groups are empty, although a report does not say so.
			value: withheld.has(key) && sumOf(values, which) > 0 ? null : sumOf(values, which)
		});
		const shown = groupings.flatMap((blocks, n) =>
			blocks.map((block) => show(block, rowKey(breakdowns[n]!, block.map(cell))))
		);
		if (withTotal) shown.push(show(all, 'All'));
		return { shown, count: withheld.size };
	}

	it('never leave a small group with only one possible size', () => {
		let seed = 77;
		const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
		let withheldSomething = 0;
		for (let round = 0; round < 500; round += 1) {
			const size = 4 + random(3);
			const values = Array.from({ length: size }, () => (random(2) ? 5 + random(4) : random(5)));
			const all = values.map((_, i) => i);
			const groupings = Array.from({ length: 2 + random(2) }, () => {
				const used = all.filter(() => random(8) > 0);
				// Half are runs of neighbours, as ages are. Half are any mix.
				let run = 0;
				const runs = all.map(() => (run += random(2)));
				const home = random(2) ? runs : all.map(() => random(size));
				const names = [...new Set(used.map((i) => home[i]))];
				return names.map((name) => used.filter((i) => home[i] === name));
			}).filter((blocks) => blocks.length > 0);
			const { shown, count } = publish(values, groupings, random(3) === 0);
			withheldSomething += count > 0 ? 1 : 0;
			expect(givenAway(values, shown), JSON.stringify({ values, shown })).toEqual([]);
		}
		expect(withheldSomething).toBeGreaterThan(200);
	}, 60_000);

	it('are safe when several sums have to be combined at once', () => {
		const groupings = [
			[
				[0, 1, 4],
				[2, 3]
			],
			[[0], [1, 2, 3], [4]],
			[[0], [2], [3, 4]]
		];
		expect(givenAway([5, 2, 1, 8, 2], publish([5, 2, 1, 8, 2], groupings, false).shown)).toEqual(
			[]
		);
	});
});

describe('a merged breakdown elsewhere', () => {
	const figure: BreakdownFigure = {
		...merged('Ages', { 'Under 18': ['B2:B4'], '18 to 64': ['B5:B6'] }),
		label: 'People by age'
	};
	figure.groups!.push({
		label: 'Over 64',
		cells: [],
		note: 'None of the chosen rows is for this group.'
	});
	const template = TEMPLATES[0]!;
	const topic = template.questions[0]!.topic;
	const work = project({
		sources: [ages],
		figures: [figure],
		reports: [template.id],
		answers: { [topic]: { text: '', figures: ['Ages'] } }
	});

	it('shows the sums, and a group that cannot be filled as not available', () => {
		const report = buildReport(work, template, decideWithheld(work, figuresShown(work)));
		expect(report.answers[0]!.figures[0]!.rows).toEqual([
			{ label: 'Under 18', value: '75' },
			{ label: '18 to 64', value: '85' },
			{ label: 'Over 64', value: 'Not available' }
		]);
	});

	it('says which rows were added and why a group is empty', () => {
		expect(basisText(work, figure)).toBe(
			's1.csv, cells B2:B6. “Under 18” is 0-10 + 11-15 + 16-17. “18 to 64” is 18-24 + 25+. “Over 64”: None of the chosen rows is for this group'
		);
	});

	it('is opened as it was saved, and refused if people were left out or counted twice', () => {
		expect(loadProject(saveProject(work)).figures).toEqual([figure]);
		for (const wrong of [cells('B2:B3'), cells('B2:B5')]) {
			const damaged = structuredClone(work);
			(damaged.figures[0] as BreakdownFigure).groups![0]!.cells = wrong;
			expect(() => loadProject(saveProject(damaged))).toThrow('damaged');
		}
	});

	it('moves to a newer file by its row names, with what was already sent', () => {
		const small = source('Age,People\n0-5,1\n6-10,2\n11+,30', 'old');
		const one = merged('One', { 'Under 11': ['B2:B3'], '11+': ['B4'] }, 'old');
		const before = project({ sources: [small], figures: [one] });
		const report = { templateId: 't', title: 'Sent', figureIds: ['One'] };
		const sent = addSent(before, report, decideWithheld(before, [one]));
		const next = source('Age,Hours,People\n11+,9,30\n0-5,1,1\n6-10,3,2', 'new');
		const { project: after } = replaceFile(sent, 'old', next);
		const moved = after.figures[0] as BreakdownFigure;
		expect(moved.groups).toEqual([
			{ label: 'Under 11', cells: cells('C3:C4') },
			{ label: '11+', cells: cells('C2') }
		]);
		// The sent report showed 30. A total of 33 would now give away the three it withheld.
		const all = total('All', 'C2:C4', 'people', 'new');
		expect(decideWithheld(after, [all]).has('All')).toBe(true);
	});

	it('is removed when a row it adds has a new name, so nobody is lost unnoticed', () => {
		const next = source('Age,People\n0-10,40\n11-14,20\n15-17,13\n18-24,25\n25+,60', 'new');
		const plan = replaceFile(work, 's1', next);
		expect(plan.lost.map((f) => f.id)).toEqual(['Ages']);
	});
});
