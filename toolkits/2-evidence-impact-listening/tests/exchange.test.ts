import Ajv from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import schema from 'exchange-format/schema';
import { describe, expect, it } from 'vitest';
import type { Figure, ValueFigure } from '../src/lib/figures';
import type { CellRef } from '../src/lib/table';
import { exampleProject } from '../src/lib/example';
import { buildExchange, forgetChanged } from '../src/lib/exchange';
import { loadProject, saveProject, type Project } from '../src/lib/project';
import { replaceFile } from '../src/lib/replace';
import { buildReport, figuresShown } from '../src/lib/report';
import { TEMPLATES } from '../src/lib/templates';
import { addSent, decideWithheld } from '../src/lib/withholding';
import { breakdown, cells, project, share, source, total } from './helpers';

const ajv = new Ajv({ strict: false });
addFormats(ajv);
const validate = ajv.compile(schema);
const ID = '3f0c9a52-6a0e-4c55-9d0b-0d4f5b1f7a10';
const approval = { role: 'Programme manager', at: '2026-12-25T10:00:00.000Z', digest: '' };

/** Downloads one report as data, and returns the work as it is afterwards. */
function download(before: Project, templateId = before.reports[0]!, role = approval.role) {
	const work = { ...before, approvals: { [templateId]: { ...approval, role } } };
	const template = TEMPLATES.find(({ id }) => id === templateId)!;
	const withheld = decideWithheld(work, figuresShown(work));
	const report = buildReport(work, template, withheld);
	const { file, exported } = buildExchange(work, report, withheld, '0.1.0') as any;
	expect(validate(file), ajv.errorsText(validate.errors)).toBe(true);
	return { file, work: { ...work, exported } as Project };
}
const exported = (full: Project) => download(full).file;
const find = (file: any, attribute: string) =>
	file.records.find((r: any) => r.attribute === attribute);

describe('exchange file', () => {
	it('gives the value of volunteer time as pounds, and quotes only the report for it', () => {
		const table = source('Month,Volunteer hours\nMay 2026,41\nJune 2026,60', ID);
		const figure: ValueFigure = {
			...total('Value', 'B2:B3', 'hours', ID),
			kind: 'value',
			measure: 'hours',
			rates: [{ pounds: 15, basis: 'a rate from Elm Fund, 2026/27', cells: cells('B2:B3') }]
		};
		const file = exported(
			project({
				sources: [table],
				reports: ['small-grant-end'],
				figures: [figure],
				answers: { story: { text: 'Worth {Value}', figures: [] } }
			})
		);
		const record = find(file, 'metric.value');
		expect(record).toMatchObject({ value: 1515, unit: 'GBP' });
		expect(record.evidence).toHaveLength(1);
		expect(record.evidence[0].quote).toBe('an estimated £1,515');
		expect(record.evidence[0].locator).toContain('An estimate: 101 hours at £15 an hour');
		expect(file.sources.map((s: any) => s.kind)).toEqual(['document']);
	});

	it('never quotes withheld volunteer counts', () => {
		const table = source('Group,Volunteers\nDisabled,2\nNot disabled,9', ID);
		const file = exported(
			project({
				sources: [table],
				reports: ['small-grant-end'],
				figures: [
					breakdown('Groups', 'B2:B3', 'volunteers', ID),
					total('Volunteers', 'B2:B3', 'volunteers', ID)
				],
				answers: { story: { text: '{Volunteers}', figures: ['Groups'] } }
			})
		);
		expect(JSON.stringify(file)).not.toMatch(/"quote":"(2|9)"/);
	});

	it('gives no position, because it shows how long the numbers before it are', () => {
		const table = source('Area,People\nEast,10\nNorth,300\nWest,1\nSouth,200\nTotal,511', ID);
		const file = exported(
			project({
				sources: [table],
				reports: ['small-grant-end'],
				figures: [breakdown('Areas', 'B2:B5', 'people', ID), total('All', 'B6', 'people', ID)],
				answers: { story: { text: '{All}', figures: ['Areas'] } }
			})
		);
		expect(JSON.stringify(file)).not.toContain('characters');
		expect(find(file, 'metric.areas_north').evidence[0]).toMatchObject({
			quote: '300'
		});
	});

	it('gives no fingerprint for a file with a small number that no report shows', () => {
		const table = source('Gender,People\nWomen,47\nMen,3\nTotal,50', ID);
		const file = exported(
			project({
				sources: [table],
				reports: ['small-grant-end'],
				figures: [total('All', 'B4', 'people', ID)],
				answers: { story: { text: '{All}', figures: [] } }
			})
		);
		expect(file.sources[0].sha256).toBeNull();
	});

	it('follows the shared schema', async () => {
		const example = await exampleProject();
		const file = exported(example);
		const people = find(file, 'metric.people_supported');
		expect(people).toMatchObject({
			value: 165,
			unit: 'people, rounded to the nearest 5',
			state: 'confirmed',
			visibility: 'owner'
		});
		expect(people.evidence[0]).toMatchObject({ quote: '165' });
		expect(people.evidence[0].locator).toContain('cell B9');
	});

	it('leaves out withheld numbers and the fingerprint that could confirm a guess', async () => {
		const { file } = download(await exampleProject(), 'council-revenue-grant');
		expect(find(file, 'metric.people_by_age_group_under_11').value).toBe(40);
		expect(find(file, 'metric.people_by_age_group_over_25')).toBeUndefined();
		expect(find(file, 'metric.people_by_age_group_19_to_25')).toBeUndefined();
		const spreadsheets = file.sources.filter((s: any) => s.kind === 'spreadsheet');
		expect(spreadsheets.every((s: any) => s.sha256 === null)).toBe(true);
	});

	it('does not quote the parts of a total when a report does not print them', () => {
		const table = source('Area,People\nEast,41\nWest,3\nNorth,22', ID);
		const base = { sources: [table], reports: ['small-grant-end'] };
		const file = exported(
			project({
				...base,
				figures: [total('People', 'B2:B4', 'people', ID)],
				answers: { story: { text: '{People}', figures: [] } }
			})
		);
		const people = find(file, 'metric.people');
		expect(people.value).toBe(65);
		expect(people.evidence.map((e: any) => e.quote)).toEqual(['65']);
		expect(JSON.stringify(file)).not.toMatch(/"quote":"(3|41|22)"/);
	});

	it('does not quote the rows behind a merged one', () => {
		const table = source('Age,People\n0-10,41\n11-17,22\n18+,30', ID);
		const [children, teenagers, adults] = [2, 3, 4].map((row) => ({ row: row - 1, col: 1 }));
		const merged = {
			...breakdown('Ages', 'B2:B4', 'people', ID),
			groups: [
				{ label: 'Under 18', cells: [children!, teenagers!] },
				{ label: '18+', cells: [adults!] },
				{ label: '65+', cells: [], note: 'None of the chosen rows is for this group.' }
			]
		};
		const file = exported(
			project({
				sources: [table],
				reports: ['small-grant-end'],
				figures: [merged, breakdown('Rows', 'B2:B4', 'people', ID)],
				answers: { story: { text: '', figures: ['Ages', 'Rows'] } }
			})
		);
		const people = find(file, 'metric.ages_under_18');
		expect(people.value).toBe(65);
		expect(people.evidence.map((e: any) => e.quote)).toEqual(['65']);
		expect(find(file, 'metric.ages_18').evidence[0].quote).toBe('30');
		expect(find(file, 'metric.ages_65')).toBeUndefined();
	});

	it.each([
		['includes the fingerprint when it says nothing about people', 'activity', true],
		['leaves out the fingerprint of exact numbers that a report rounds', 'people', false]
	] as const)('%s', (_, measure, isGiven) => {
		const table = source('Area,Sessions,Number\nEast,41,8\nWest,30,9', ID);
		const file = exported(
			project({
				sources: [table],
				reports: ['small-grant-end'],
				figures: [
					breakdown('Areas', 'B2:B3', measure, ID),
					breakdown('Sessions', 'C2:C3', 'activity', ID)
				],
				answers: { story: { text: '', figures: ['Areas', 'Sessions'] } }
			})
		);
		expect(file.sources[0].sha256).toBe(isGiven ? table.sha256 : null);
	});

	it('leaves out the fingerprint after a report rounded a number that is no longer a figure', () => {
		const table = source('Area,Sessions,People\nEast,41,8\nWest,30,9', ID);
		const sessions = breakdown('Areas', 'B2:B3', 'activity', ID);
		const people = breakdown('People', 'C2:C3', 'people', ID);
		const base = { sources: [table], reports: ['small-grant-end'] };
		const sent = addSent(
			project({ ...base, figures: [people] }),
			{ templateId: 'small-grant-end', title: 'A', figureIds: ['People'] },
			new Map()
		);
		const answers = { story: { text: '', figures: ['Areas'] } };
		expect(exported({ ...sent, figures: [sessions], answers }).sources[0].sha256).toBeNull();
	});

	it('gives no exact number of people that the report rounds', () => {
		const table = source('Area,People\nEast,41\nWest,33', ID);
		const { file } = download(
			project({
				sources: [table],
				reports: ['small-grant-end'],
				figures: [breakdown('Areas', 'B2:B3', 'people', ID), total('All', 'B2:B3', 'people', ID)],
				answers: { story: { text: '{All}', figures: ['Areas'] } }
			})
		);
		expect(find(file, 'metric.areas_east').value).toBe(40);
		expect(JSON.stringify(file.records)).not.toMatch(/\b(41|33|74)\b/);
	});
});

describe('one data file after another', () => {
	const COUNCIL = 'council-revenue-grant';
	const SMALL = 'small-grant-end';
	const areas = source('Area,People\nEast,41\nWest,30\nNorth,22', ID);
	const start = (parts: Partial<Project> = {}) =>
		project({
			sources: [areas],
			reports: [SMALL],
			figures: [breakdown('Areas', 'B2:B4', 'people', ID), total('West', 'B3', 'people', ID)],
			answers: { story: { text: '{West}', figures: ['Areas'] } },
			...parts
		});
	const corrected = (work: Project, text: string) =>
		replaceFile(work, work.sources[0]!.id, source(text, crypto.randomUUID())).project;
	const withdrawnIn = (file: any) => file.records.filter((r: any) => r.state === 'withdrawn');

	it('repeats a record that still says the same, with who confirmed it first', () => {
		const first = download(start());
		const second = download(first.work, SMALL, 'Trustee');
		expect(second.file.records).toEqual(first.file.records);
		expect(second.work.exported).toEqual(first.work.exported);
		const reopened = download(loadProject(saveProject(second.work)));
		expect(reopened.file.records).toEqual(first.file.records);
	});

	it('names the record that a corrected figure replaces', () => {
		const first = download(start());
		const next = corrected(first.work, 'Area,People\nEast,46\nWest,30\nNorth,22');
		const second = download(next);
		const [before, after] = [first.file, second.file].map((f) => find(f, 'metric.areas_east'));
		expect([before.value, after.value]).toEqual([40, 45]);
		expect(after.supersedes).toBe(before.id);
		expect(withdrawnIn(second.file)).toEqual([]);
	});

	it('replaces merged rows and the value of volunteer time as well', () => {
		const text = (children: number, teenagers: number, hours: number) =>
			`Group,Number\n0-10,${children}\n11-17,${teenagers}\n18+,22\nVolunteer hours,${hours}`;
		const [a, b, c] = cells('B2:B4') as [CellRef, CellRef, CellRef];
		const figures: Figure[] = [
			{
				...breakdown('Ages', 'B2:B4', 'people', ID),
				groups: [
					{ label: 'Under 18', cells: [a, b] },
					{ label: 'Adults', cells: [c] }
				]
			},
			{
				...total('Value', 'B5', 'hours', ID),
				kind: 'value',
				measure: 'hours',
				rates: [{ pounds: 15, basis: 'a rate from Elm Fund', cells: cells('B5') }]
			}
		];
		const answers = { story: { text: '{Value}', figures: ['Ages'] } };
		const first = download(start({ sources: [source(text(41, 30, 10), ID)], figures, answers }));
		expect(download(first.work).file.records).toEqual(first.file.records);
		const second = download(corrected(first.work, text(46, 30, 12)));
		for (const [name, was, now] of [
			['metric.ages_under_18', 70, 75],
			['metric.value', 150, 180]
		] as const) {
			const [before, after] = [first.file, second.file].map((file) => find(file, name));
			expect([before.value, after.value]).toEqual([was, now]);
			expect(after.supersedes).toBe(before.id);
		}
		// Now there are 3 people under 18, and no hours to put a value on.
		const last = download(corrected(second.work, text(2, 1, 0)));
		expect(withdrawnIn(last.file)).toHaveLength(2);
	});

	it('follows a new name, and gives a figure one record however many reports show it', () => {
		const both = start({ reports: [SMALL, COUNCIL] });
		both.answers.volunteers = { text: '', figures: ['West'] };
		const first = download(both);
		const second = download(first.work, COUNCIL);
		expect(find(second.file, 'metric.west')).toEqual(find(first.file, 'metric.west'));

		const renamed = structuredClone(second.work);
		renamed.figures[1]!.label = 'West side';
		renamed.answers.story!.text = '{West side}';
		expect(find(download(renamed).file, 'metric.west_side').supersedes).toBe(
			find(first.file, 'metric.west').id
		);
	});

	it('says nothing about a figure that another report still gives', () => {
		const both = start({ reports: [SMALL, COUNCIL] });
		both.answers.volunteers = { text: '', figures: ['West'] };
		const sent = download(download(both).work, COUNCIL).work;
		const without = {
			...sent,
			answers: { ...sent.answers, story: { text: '', figures: ['Areas'] } }
		};
		const second = download(without);
		expect(withdrawnIn(second.file)).toEqual([]);
		const last = {
			...second.work,
			answers: { ...without.answers, volunteers: { text: '', figures: [] } }
		};
		expect(withdrawnIn(download(last, COUNCIL).file)).toHaveLength(1);
	});

	it('withdraws a figure in the same words, whether it was taken out or became too small', () => {
		const first = download(start());
		const { id } = find(first.file, 'metric.west');
		const without = { ...first.work, answers: { story: { text: 'None', figures: ['Areas'] } } };
		const small = corrected(first.work, 'Area,People\nEast,41\nWest,3\nNorth,22');
		const [takenOut, tooSmall] = [without, small].map((work) => {
			const { file } = download(work);
			expect(file.sources.every(({ sha256 }: any) => sha256 === null)).toBe(true);
			return withdrawnIn(file).find((r: any) => r.supersedes === id);
		});
		expect(takenOut).toMatchObject({ value: null, evidence: [], confirmed_by: null });
		expect({ ...tooSmall, id: '' }).toEqual({ ...takenOut, id: '' });
		expect(JSON.stringify(takenOut)).not.toMatch(/west/i);
	});

	it('repeats a withdrawal, and replaces it when the figure comes back', () => {
		const first = download(start());
		const without = { ...first.work, answers: { story: { text: 'None', figures: ['Areas'] } } };
		const second = download(without);
		const third = download(second.work);
		expect(withdrawnIn(third.file)).toEqual(withdrawnIn(second.file));
		const back = download({ ...third.work, answers: first.work.answers });
		expect(find(back.file, 'metric.west').supersedes).toBe(withdrawnIn(third.file)[0].id);
		expect(withdrawnIn(back.file)).toEqual([]);
	});

	it('keeps nothing in the saved work about a number that has changed or is now withheld', () => {
		const { work } = download(start());
		const small = corrected(work, 'Area,People\nEast,41\nWest,3\nNorth,22');
		const withheld = decideWithheld(small, figuresShown(small));
		const { records } = forgetChanged(small, withheld);
		expect(Object.keys(records)).toEqual([
			'report:small-grant-end',
			'Areas/0',
			'Areas/1',
			'Areas/2',
			'West'
		]);
		const said = Object.entries(records).filter(([, record]) => record.said !== null);
		expect(said.map(([slot]) => slot)).toEqual(['report:small-grant-end']);
		const same = forgetChanged(work, decideWithheld(work, figuresShown(work)));
		expect(same).toEqual(work.exported);
	});

	it('is refused when its history is damaged', () => {
		const { work } = download(start());
		const damage = (change: object) => {
			const records = { West: { ...work.exported.records.West!, ...change } };
			return saveProject({ ...work, exported: { ...work.exported, records } });
		};
		expect(loadProject(damage({})).exported.records.West).toBeDefined();
		for (const change of [
			{ id: 'West' },
			{ supersedes: 3 },
			{ reports: null },
			{ said: 41 },
			{ confirmed: { by: ' ', at: approval.at } },
			{ confirmed: { by: 'Manager', at: 'today' } },
			{ confirmed: { by: 'Manager', at: '2026' } },
			{ confirmed: { by: ['Manager'], at: approval.at } }
		]) {
			expect(() => loadProject(damage(change)), JSON.stringify(change)).toThrow('damaged');
		}
	});
});

describe('comparisons in a data file', () => {
	const file = (part: number, whole: number, kind: 'share' | 'difference') => {
		const table = source(`Measure,Sessions\nOutdoors,${part}\nAll,${whole}`, ID);
		const figures = [
			total('Outdoors', 'B2', 'activity', ID),
			total('All', 'B3', 'activity', ID),
			share('Compared', 'Outdoors', 'All', kind)
		];
		const answers = { story: { text: '{Compared}', figures: [] } };
		return exported(project({ sources: [table], reports: ['small-grant-end'], figures, answers }));
	};
	const compared = (...of: Parameters<typeof file>) => {
		const { value, unit, evidence } = find(file(...of), 'metric.compared');
		return [value, unit, evidence[0].quote];
	};

	it('are numbers, no more exact than the report', () => {
		expect(compared(13, 27, 'share')).toEqual([48, 'percent', '48%']);
		expect(compared(1300, 2700, 'difference')).toEqual([-1400, 'activities', '−1,400']);
	});

	it('stay in words when the report gives no number', () => {
		expect(compared(1, 900, 'share')).toEqual(['under 1%', 'percent', 'under 1%']);
	});
});

describe('the charity’s number', () => {
	const areas = source('Area,Sessions\nEast,41\nWest,30', ID);
	const work = (parts: Partial<Project>) =>
		project({
			sources: [areas],
			reports: ['small-grant-end'],
			figures: [breakdown('Areas', 'B2:B3', 'activity', ID)],
			answers: { story: { text: '', figures: ['Areas'] } },
			...parts
		});

	it.each([
		['', '', null],
		['1069833', 'GB-CHC', 'GB-CHC-1069833'],
		[' SC002327 ', '', 'GB-SC-SC002327'],
		['100041', 'GB-NIC', 'GB-NIC-100041'],
		['1069833', '', null],
		['06874729', 'GB-CHC', null],
		['Elm Street 12', 'GB-CHC', null]
	] as const)('“%s” with the register “%s” is given as %s', (charityNumber, register, id) => {
		expect(exported(work({ charityNumber, register })).owner.org_id).toBe(id);
	});

	it.each([
		['1069833', '', 'Choose the register'],
		['06874729', 'GB-CHC', 'company number'],
		['12', 'GB-NIC', 'six digits starting with 1'],
		['Elm Street', '', 'Enter only the number']
	] as const)('says why “%s” is left out', (charityNumber, register, reason) => {
		const full = work({ charityNumber, register });
		const { problems } = buildReport(
			full,
			TEMPLATES.find((t) => t.id === 'small-grant-end')!,
			new Map()
		);
		const about = problems.filter(({ text }) => text.includes('leaves out your charity number'));
		expect(about).toHaveLength(1);
		expect(about[0]).toMatchObject({ level: 'check', text: expect.stringContaining(reason) });
	});

	it('replaces no record when it is added', () => {
		const first = download(work({}));
		const second = download({ ...first.work, charityNumber: '1069833', register: 'GB-CHC' });
		expect(second.file.owner.org_id).toBe('GB-CHC-1069833');
		expect(second.file.records).toEqual(first.file.records);
	});

	it('is kept in saved work, which also opens without it', () => {
		const full = work({ charityNumber: '1069833', register: 'GB-CHC' });
		expect(loadProject(saveProject(full))).toMatchObject({
			charityNumber: '1069833',
			register: 'GB-CHC'
		});
		const { charityNumber: _, register: __, ...older } = JSON.parse(saveProject(full));
		expect(loadProject(JSON.stringify(older))).toMatchObject({ charityNumber: '', register: '' });
		const damaged = { ...JSON.parse(saveProject(full)), register: 'GB-COH' };
		expect(() => loadProject(JSON.stringify(damaged))).toThrow('damaged');
	});
});
