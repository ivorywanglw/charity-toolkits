import { describe, expect, it } from 'vitest';
import { answerCover, doTheyFit, findCovers } from '../src/lib/covers';
import type { Figure } from '../src/lib/figures';
import { loadProject, saveProject, type Project } from '../src/lib/project';
import { replaceFile } from '../src/lib/replace';
import { buildReport } from '../src/lib/report';
import { TEMPLATES } from '../src/lib/templates';
import { addSent, decideWithheld } from '../src/lib/withholding';
import { breakdown, project, source, total } from './helpers';

const AGES = 'Age,People\nUnder 25,7\n25 to 64,17\nOver 64,17';
const GENDER = 'Under 65 by gender,People\nWomen,23\nMen,1';

/** Two tables, each shown row by row. */
const both = (one: string, two: string): Project => {
	const rows = (text: string) =>
		text.split('\n').filter((line) => !line.startsWith('Total')).length;
	return project({
		sources: [source(one, 'a'), source(two, 'b')],
		figures: [
			breakdown('One', `B2:B${rows(one)}`, 'people', 'a'),
			breakdown('Two', `B2:B${rows(two)}`, 'people', 'b')
		]
	});
};
const asked = (work: Project, chosen: Figure[] = work.figures) =>
	findCovers(work, chosen).questions;
/** Answers the only question with these rows of the table it is about. */
const answered = (work: Project, ...rows: number[]): Project => {
	const [question] = asked(work);
	const chosen = question!.rows.filter((_, i) => rows.includes(i));
	return { ...work, covers: answerCover(work.covers, question!, chosen) };
};
const withheld = (work: Project) => [...decideWithheld(work, work.figures).keys()].sort();

describe('which rows of another table a table splits up', () => {
	it('is asked when more than one set of rows fits', () => {
		const [question, ...others] = asked(both(AGES, GENDER));
		expect(others).toEqual([]);
		expect(question).toMatchObject({ part: { figure: { id: 'Two' } }, whole: { id: 'One' } });
		expect(question!.answer).toBeNull();
	});

	it('decides what is withheld', () => {
		const work = both(AGES, GENDER);
		// 7 and 17 less the 23 women would leave the one man.
		expect(withheld(work)).toEqual(['Two:2:1']);
		expect(withheld(answered(work, 0, 1))).toHaveLength(2);
		expect(withheld(answered(work))).toEqual(['Two:2:1']);
	});

	it('is about a number that the file hides as well', () => {
		const work = both(AGES, GENDER.replace('Men,1', 'Men,<5'));
		expect(asked(work)).toHaveLength(1);
		expect(withheld(answered(work, 0, 1))).not.toEqual([]);
	});

	it('is about a total too', () => {
		const work = both('Group,People\nBoys,23\nGirls,1\nAdults,23', 'Area,Boys\nNorth,5\nSouth,18');
		work.figures[1] = total('Two', 'B2:B3', 'people', 'b');
		expect(asked(work).map(({ part }) => part.figure.id)).toEqual(['Two']);
	});

	it.each([
		['no number is small', AGES, GENDER.replace('23', '18').replace('Men,1', 'Men,6')],
		['only one set of rows fits', AGES.replace('Over 64,17', 'Over 64,30'), GENDER],
		['both count everyone', AGES, GENDER.replace('23', '40')],
		['nothing fits', AGES, GENDER.replace('23', '26')],
		['it is another year of the same table', AGES, AGES.replace('7', '1').replace('17', '16')]
	])('is not asked when %s', (_, one, two) => {
		expect(asked(both(one, two))).toEqual([]);
	});

	it('is not asked about columns of one table', () => {
		const work = project({
			sources: [source('Age,People,New people\nUnder 25,7,2\n25 to 64,17,3\nOver 64,17,19', 'a')],
			figures: [breakdown('All', 'B2:B4', 'people', 'a'), breakdown('New', 'C2:C4', 'people', 'a')]
		});
		expect(asked(work)).toEqual([]);
	});

	it('is asked again about a new file, and not about the two versions of it', () => {
		const work = answered(both(AGES, GENDER), 0, 1);
		const sent = addSent(
			work,
			{ templateId: 't', title: 'A', figureIds: ['One'] },
			decideWithheld(work, work.figures)
		);
		const { project: after } = replaceFile(sent, 'a', source(AGES, 'new'));
		const open = asked(after).filter(({ answer }) => answer === null);
		expect(open.map(({ part, whole }) => [part.sourceId, whole.sourceId])).toEqual([['b', 'new']]);
	});

	it('stops a report until there is an answer', () => {
		const template = TEMPLATES.find(({ id }) => id === 'small-grant-end')!;
		const work = {
			...both(AGES, GENDER),
			reports: [template.id],
			answers: { story: { text: '', figures: ['One', 'Two'] } }
		};
		const stops = (work: Project) =>
			buildReport(work, template, decideWithheld(work, work.figures))
				.problems.filter(({ level }) => level === 'stop')
				.map(({ text }) => text);
		expect(stops(work)).toEqual([expect.stringContaining('Say which rows of “One”')]);
		expect(stops(answered(work, 0, 2))).toEqual([]);
		expect(stops(answered(work))).toEqual([]);
	});

	it('only takes rows that add up', () => {
		const work = both(AGES, GENDER);
		const [question] = asked(work);
		const [young, middle, old] = question!.rows;
		expect(doTheyFit(work, question!, [young!, middle!])).toBe(true);
		expect(doTheyFit(work, question!, [middle!, old!])).toBe(false);
	});

	it('is kept in saved work, which also opens without it', () => {
		const work = answered(both(AGES, GENDER), 0, 1);
		expect(loadProject(saveProject(work)).covers).toEqual(work.covers);
		const { covers: _, ...older } = JSON.parse(saveProject(work));
		expect(loadProject(JSON.stringify(older)).covers).toEqual([]);
		const damaged = { ...JSON.parse(saveProject(work)), covers: [{ part: 1 }] };
		expect(() => loadProject(JSON.stringify(damaged))).toThrow('damaged');
	});

	it('stops the reports when there are too many tables to ask about', () => {
		const names = Array.from({ length: 41 }, (_, i) => `Kind ${i}`);
		const places = Array.from({ length: 16 }, (_, i) => `Place ${i},${5 + i}`);
		const tables = [
			source(`Place,People\n${places.join('\n')}`, 'places'),
			...names.map((name, i) => source(`${name},Number\n${name}a,${20 + i}\n${name}b,1`, name))
		];
		const figures = [
			breakdown('Places', 'B2:B17', 'people', 'places'),
			...names.map((name) => breakdown(name, 'B2:B3', 'people', name))
		];
		const template = TEMPLATES.find(({ id }) => id === 'small-grant-end')!;
		const answers = { story: { text: '', figures: figures.map(({ id }) => id) } };
		const work = project({ sources: tables, figures, answers, reports: [template.id] });
		const { problems } = buildReport(work, template, decideWithheld(work, figures));
		expect(problems).toContainEqual({
			level: 'stop',
			questionKey: null,
			text: expect.stringContaining('so many tables')
		});
	});
});
