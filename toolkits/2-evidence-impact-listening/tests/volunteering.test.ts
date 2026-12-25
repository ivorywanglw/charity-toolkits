import { describe, expect, it } from 'vitest';
import { exampleProject } from '../src/lib/example';
import { printable } from '../src/lib/document';
import { explainRates, valueOf, type ValueFigure } from '../src/lib/figures';
import { loadProject, saveProject, type Project } from '../src/lib/project';
import { replaceFile } from '../src/lib/replace';
import { basisText, buildReport, figuresShown } from '../src/lib/report';
import type { Source } from '../src/lib/table';
import { TEMPLATES } from '../src/lib/templates';
import {
	atFunderRate,
	atLivingWage,
	mightNotBeHours,
	problemWithHours
} from '../src/lib/volunteering';
import { addSent, decideWithheld } from '../src/lib/withholding';
import { cells, project, source } from './helpers';

const none = new Map<string, string>();
const months = source(
	'Month,Volunteer hours\nFeb 2026,100\nMarch 2026,\nApr-26,120.5\nMay 2026,80'
);

const price = (file: Source, range: string, answers = none) =>
	atLivingWage({ cells: cells(range) }, file, answers);

const value = (rates: ValueFigure['rates'], range: string, sourceId = 's1'): ValueFigure => ({
	id: 'value',
	label: 'Value of volunteer time',
	kind: 'value',
	measure: 'hours',
	sourceId,
	cells: cells(range),
	rates
});

const NOW =
	'the National Living Wage for people aged 21 and over, April 2026 to March 2027 (GOV.UK)';
const BEFORE =
	'the National Living Wage for people aged 21 and over, April 2025 to March 2026 (GOV.UK)';

describe('the National Living Wage for hours', () => {
	it('gives hours on either side of 1 April the rate of their own year', () => {
		const { rates, asked, problem } = price(months, 'B2:B5');
		expect({ asked, problem }).toEqual({ asked: [], problem: null });
		// 100 at 12.21, and 200.5 at 12.71
		expect(valueOf({ rates }, months)).toBe(3769);
		expect(explainRates({ rates }, months)).toBe(
			`100 hours at £12.21 an hour, ${BEFORE}; and 200.5 hours at £12.71 an hour, ${NOW}`
		);
	});

	it('reads the dates when months are the columns', () => {
		const table = source('Measure,Mar 2026,Apr 2026\nSessions,4,5\nVolunteer hours,10,20');
		expect(price(table, 'B3:C3').rates.map(({ pounds, cells }) => [pounds, cells])).toEqual([
			[12.21, cells('B3')],
			[12.71, cells('C3')]
		]);
	});

	it('asks about hours with no date, and does not guess', () => {
		const table = source('Activity,Volunteer hours\nLunch club,300\nGarden,200\nMay 2026,10');
		const { asked, rates } = price(table, 'B2:B4');
		expect(asked).toEqual([
			{ cell: 'B2', name: 'Lunch club' },
			{ cell: 'B3', name: 'Garden' }
		]);
		expect(rates.map((rate) => rate.cells)).toEqual([cells('B4')]);

		const told = price(
			table,
			'B2:B4',
			new Map([
				['B2', '2025-04-01'],
				['B3', '2026-04-01']
			])
		);
		expect(told.rates.map(({ pounds, cells }) => [pounds, cells.length])).toEqual([
			[12.21, 1],
			[12.71, 2]
		]);
	});

	it('says when it has no rate for the dates', () => {
		const old = source('Year,Volunteer hours\n2017/18,500\n2025/26,90');
		expect(price(old, 'B2:B3').problem).toContain('no rate for “2017/18”');
	});
});

describe('hours that cannot have an hourly rate', () => {
	it.each([
		['days', 'Month,Volunteer days\nMay 2026,40'],
		['days in a row', 'Measure,Number\nVolunteer days,40'],
		['minutes', 'Month,Volunteer minutes\nMay 2026,4000']
	])('are refused when they are %s', (_, text) => {
		expect(problemWithHours({ cells: cells('B2') }, source(text))).toContain('days or minutes');
	});

	it.each([
		['pounds', 'Measure,Volunteer hours\nCost,£400'],
		['nothing', 'Measure,Volunteer hours\nMay 2026,0']
	])('are refused when they are %s', (_, text) => {
		expect(problemWithHours({ cells: cells('B2') }, source(text))).not.toBeNull();
	});

	it('are asked about when the file does not say what they are', () => {
		const table = source('Measure,Number\nTime volunteers gave,40\nVolunteer hours,40');
		expect(problemWithHours({ cells: cells('B2') }, table)).toBeNull();
		expect(mightNotBeHours({ cells: cells('B2') }, table)).toBe(true);
		expect(mightNotBeHours({ cells: cells('B3') }, table)).toBe(false);
	});
});

describe('a value in a report', () => {
	const template = TEMPLATES[0]!;
	const topic = template.questions[0]!.topic;
	const work = (figure: ValueFigure, file = months, text = 'Worth {Value of volunteer time}.') =>
		project({
			sources: [file],
			figures: [figure],
			reports: [template.id],
			answers: { [topic]: { text, figures: [] } }
		});
	const report = (full: Project) =>
		buildReport(full, template, decideWithheld(full, figuresShown(full)));
	const byLaw = value(price(months, 'B2:B5').rates, 'B2:B5');

	it('calls itself an estimate, and gives the rate, its dates and its source', () => {
		const full = work(byLaw);
		const { answers, notes, typed } = report(full);
		const rates = `100 hours at £12.21 an hour, ${BEFORE}; and 200.5 hours at £12.71 an hour, ${NOW}`;
		// A copied answer has no notes with it, so the rate is in the answer too.
		expect(answers[0]!.plain).toBe(
			`Worth an estimated £3,769.\n\n“Value of volunteer time” is an estimate: ${rates}.`
		);
		expect(notes[0]!.basis).toBe(
			`s1.csv, cells B2, B4:B5 added together. There was no number in B3, which is not the same as zero. An estimate: ${rates}`
		);
		expect(typed).toEqual([]);
		const approval = { role: 'Manager', at: '2026-12-25T10:00:00.000Z', digest: '' };
		expect(printable(report(full), approval).answers[0]!.estimates).toHaveLength(1);
	});

	it('shows the same below the text, and says it once', () => {
		const full = work(byLaw);
		full.answers[topic] = { text: '{Value of volunteer time}', figures: ['value'] };
		const [answer] = report(full).answers;
		expect(answer!.figures[0]!.value).toBe('an estimated £3,769');
		expect(answer!.estimates).toHaveLength(1);
	});

	it('uses a funder’s own rate, and says where that came from', () => {
		const rates = [atFunderRate(cells('B2:B5'), 15, ' from Elm Fund guidance, 2026/27. ')];
		const full = work(value(rates, 'B2:B5'));
		expect(report(full).answers[0]!.plain).toContain('Worth an estimated £4,508.');
		expect(basisText(full, full.figures[0]!)).toContain(
			'300.5 hours at £15 an hour, a rate from Elm Fund guidance, 2026/27'
		);
		expect(basisText(full, full.figures[0]!)).not.toContain('National Living Wage');
	});

	it('stays the same when the list of rates changes', () => {
		const old = {
			pounds: 9.99,
			basis: 'the National Living Wage, as an older list had it',
			cells: cells('B2:B5')
		};
		const opened = loadProject(saveProject(work(value([old], 'B2:B5'))));
		expect(report(opened).answers[0]!.plain).toContain(
			'an estimated £3,002.\n\n“Value of volunteer time” is an estimate: 300.5 hours at £9.99 an hour, the National Living Wage, as an older list had it.'
		);
	});

	it('does not change what is withheld, and can be sent', async () => {
		const example = await exampleProject();
		const hours = example.figures.find((f) => f.id === 'hours') as unknown as ValueFigure;
		const rates = [atFunderRate(hours.cells, 15, 'Elm Fund')];
		const figure = { ...value(rates, 'B4', hours.sourceId), cells: hours.cells };
		const more = { ...example, figures: [...example.figures, figure] };
		const before = decideWithheld(example, example.figures);
		expect(decideWithheld(more, more.figures)).toEqual(before);
		const sent = addSent(more, { templateId: 't', title: 'T', figureIds: ['value'] }, before);
		expect(sent.published[0]!.figures).toEqual([figure]);
		expect(loadProject(saveProject(sent)).published).toEqual(sent.published);
	});

	it('is opened only if every hour has one rate', () => {
		const wrong: Partial<ValueFigure>[] = [
			{ rates: [] },
			{ rates: [{ ...byLaw.rates[0]!, cells: cells('B2') }] },
			{ rates: [...byLaw.rates, byLaw.rates[0]!] },
			{ rates: byLaw.rates.map((rate) => ({ ...rate, pounds: -1 })) },
			{ rates: [{ ...byLaw.rates[0]!, cells: cells('A2:B5') }] },
			...['12.21', true, [12], 12.12345].map((pounds) => ({
				rates: byLaw.rates.map((rate) => ({ ...rate, pounds: pounds as number }))
			})),
			{ rates: byLaw.rates.map((rate) => ({ ...rate, basis: ' ' })) },
			{ measure: 'people' as 'hours' }
		];
		expect(loadProject(saveProject(work(byLaw))).figures).toEqual([byLaw]);
		for (const change of wrong) {
			const damaged = saveProject(work({ ...byLaw, ...change }));
			expect(() => loadProject(damaged)).toThrow('damaged');
		}
		const endless = saveProject(work(byLaw)).replace('"pounds": 12.21', '"pounds": 1e999');
		expect(() => loadProject(endless)).toThrow('damaged');
	});

	it('moves to a corrected file with its rates', () => {
		const next = source(
			'Month,Sessions,Volunteer hours\nFeb 2026,3,100\nMarch 2026,2,50\nApr-26,2,120.5\nMay 2026,1,80',
			'new'
		);
		const { project: after, lost } = replaceFile(work(byLaw), 's1', next);
		expect(lost).toEqual([]);
		// March was empty before. It has a date, so its rate was already known.
		expect(valueOf(after.figures[0] as ValueFigure, next)).toBe(4380);
	});

	it.each(['', '<5', 'TBC', '0', '£100'])('is removed when all its hours are now “%s”', (cell) => {
		const rows = ['Feb 2026', 'March 2026', 'Apr-26', 'May 2026'].map((m) => `${m},${cell}`);
		const next = source(`Month,Volunteer hours\n${rows.join('\n')}`, 'new');
		expect(replaceFile(work(byLaw), 's1', next).lost.map(({ id }) => id)).toEqual(['value']);
	});

	it('is removed when a corrected file has new hours and nobody has said when they were', () => {
		const file = source('Activity,Volunteer hours\nLunch club,300\nGarden,');
		const { rates } = price(file, 'B2:B3', new Map([['B2', '2025-04-01']]));
		const full = work(value(rates, 'B2:B3'), file);
		const next = source('Activity,Volunteer hours\nLunch club,300\nGarden,40', 'new');
		expect(replaceFile(full, 's1', next).lost.map(({ id }) => id)).toEqual(['value']);
	});
});
