import { expect, it } from 'vitest';
import type { Figure } from '../src/lib/figures';
import { replaceFile } from '../src/lib/replace';
import { addSent, countNumbers, decideWithheld, MOST_NUMBERS } from '../src/lib/withholding';
import { breakdown, project, source, total } from './helpers';

/** The page stands still while it works this out, so the largest set of figures must be quick. */
const LONGEST = 5000;

const sumOf = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
const table = (rows: number, cols: number, below: number, first = 0) => {
	const numbers = Array.from({ length: rows }, (_, i) =>
		Array.from({ length: cols }, (_, j) => {
			const number = (i * 7 + j * 5 + ((i * j) % 11) + ((i * i) % 7)) % below;
			return i === 0 && j === 0 ? number + first : number;
		})
	);
	const totals = Array.from({ length: cols }, (_, j) => sumOf(numbers.map((row) => row[j]!)));
	return [
		['Area', ...totals.map((_, j) => `Group ${j}`), 'Total'],
		...numbers.map((row, i) => [`Area ${i}`, ...row, sumOf(row)]),
		['Total', ...totals, sumOf(totals)]
	]
		.map((row) => row.join())
		.join('\n');
};
const everything = (rows: number, cols: number): Figure[] =>
	[...'BCDEFGHI'.slice(0, cols + 1)].flatMap((col) => [
		breakdown(col, `${col}2:${col}${rows + 1}`),
		total(`All ${col}`, `${col}${rows + 2}`)
	]);
const timed = <T>(work: () => T): [T, number] => {
	const start = performance.now();
	return [work(), performance.now() - start];
};

it('takes a few seconds at most for many rows, also after the file was corrected', () => {
	const figures = everything(124, 3);
	expect(countNumbers(figures)).toBe(MOST_NUMBERS);
	const work = project({ sources: [source(table(124, 3, 23))], figures });
	const [withheld, first] = timed(() => decideWithheld(work, figures));
	expect(first).toBeLessThan(LONGEST);

	const sent = addSent(
		work,
		{ templateId: 't', title: 'A', figureIds: figures.map(({ id }) => id) },
		withheld
	);
	const { project: after } = replaceFile(sent, 's1', source(table(124, 3, 23, 1), 's2'));
	expect(after.figures).toHaveLength(figures.length);
	const [, second] = timed(() => decideWithheld(after, after.figures));
	expect(second).toBeLessThan(LONGEST);
});

it('takes a few seconds at most when the same small rows are merged in three ways', () => {
	const rows = 225;
	const merged = [(i: number) => i % 7, (i: number) => Math.floor(i / 9), (i: number) => i % 11];
	const figures = [
		...everything(rows, 1),
		...merged.map((groupOf, i) => {
			const figure = breakdown(`Merged ${i}`, `B2:B${rows + 1}`);
			const groups = [...new Set(figure.cells.map((_, row) => groupOf(row)))].map((group) => ({
				label: `${group}`,
				cells: figure.cells.filter((_, row) => groupOf(row) === group)
			}));
			return { ...figure, groups };
		})
	];
	expect(countNumbers(figures)).toBeGreaterThan(MOST_NUMBERS * 0.95);
	const work = project({ sources: [source(table(rows, 1, 4))], figures });
	expect(timed(() => decideWithheld(work, figures))[1]).toBeLessThan(LONGEST);
});

it('is quick when a table has a column of zeros', () => {
	const rows = Array.from({ length: 360 }, (_, i) => `Area ${i},${7 + (i % 40)},0`);
	const work = project({ sources: [source(`Area,People,Under 5\n${rows.join('\n')}`)] });
	const figures = [breakdown('Areas', 'B2:B20')];
	expect(timed(() => decideWithheld({ ...work, figures }, figures))[1]).toBeLessThan(LONGEST);
});

it.each([
	['two files that have nothing in common', false],
	['a file replaced by one with other names everywhere', true]
])('is quick for %s', (_, isReplaced) => {
	const [old, other] = [table(480, 8, 60), table(480, 8, 53, 9).replace(/Area |Group /g, 'New ')];
	const figures = [breakdown('Areas', 'B2:B6'), total('One', 'B2')];
	const first = project({ sources: [source(old)], figures });
	const report = { templateId: 't', title: 'A', figureIds: ['Areas', 'One'] };
	const sent = addSent(first, report, decideWithheld(first, figures));
	const next = [breakdown('New', 'B2:B6', 'people', 's2')];
	const work = isReplaced
		? replaceFile(sent, 's1', source(other, 's2')).project
		: { ...sent, sources: [...sent.sources, source(other, 's2')] };
	expect(timed(() => decideWithheld({ ...work, figures: next }, next))[1]).toBeLessThan(LONGEST);
});
