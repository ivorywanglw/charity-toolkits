import Ajv from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import schema from 'exchange-format/schema';
import { describe, expect, it } from 'vitest';
import type { ValueFigure } from '../src/lib/figures';
import { exampleProject } from '../src/lib/example';
import { buildExchange } from '../src/lib/exchange';
import { templatesInUse, type Project } from '../src/lib/project';
import { buildReport, figuresShown } from '../src/lib/report';
import { decideWithheld } from '../src/lib/withholding';
import { breakdown, cells, project, source, total } from './helpers';

const ajv = new Ajv({ strict: false });
addFormats(ajv);
const validate = ajv.compile(schema);
const ID = '3f0c9a52-6a0e-4c55-9d0b-0d4f5b1f7a10';
const approval = { role: 'Programme manager', at: '2026-12-25T10:00:00.000Z', digest: '' };

function exported(full: Project) {
	const withheld = decideWithheld(full, figuresShown(full));
	const checked = templatesInUse(full).map((template) => ({
		report: buildReport(full, template, withheld),
		approval
	}));
	const file = buildExchange(full, checked, withheld, '0.1.0') as any;
	expect(validate(file), ajv.errorsText(validate.errors)).toBe(true);
	return file;
}
const find = (file: any, attribute: string) =>
	file.records.find((r: any) => r.attribute === attribute);

describe('exchange file', () => {
	it('points at exact characters when the file has no small numbers', () => {
		const table = source('Area,People\nEast,41\nWest,30\nTotal,71', ID);
		const file = exported(
			project({
				sources: [table],
				reports: ['small-grant-end'],
				figures: [total('People', 'B4', 'people', ID)],
				answers: { story: { text: '{People}', figures: [] } }
			})
		);
		const { locator, quote } = find(file, 'metric.people').evidence[0];
		const [, from, to] = locator.match(/characters (\d+) to (\d+)/).map(Number);
		expect([...table.text].slice(from, to).join('')).toBe(quote);
		expect(quote).toBe('71');
	});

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

	it('gives no positions for a file with a small number, because they show its length', () => {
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
			locator: 'B3',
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
			unit: 'people',
			state: 'confirmed',
			visibility: 'owner'
		});
		expect(people.evidence[0]).toMatchObject({ locator: 'B9', quote: '165' });
	});

	it('leaves out withheld numbers and the fingerprint that could confirm a guess', async () => {
		const file = exported(await exampleProject());
		expect(find(file, 'metric.people_by_age_group_under_11').value).toBe(38);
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
		expect(people.value).toBe(66);
		expect(people.evidence.map((e: any) => e.quote)).toEqual(['66']);
		expect(JSON.stringify(file)).not.toMatch(/"quote":"(3|41|22)"/);
	});

	it('does not quote the rows behind a merged one, unless a report prints them', () => {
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
		const send = (figures: string[]) =>
			exported(
				project({
					sources: [table],
					reports: ['small-grant-end'],
					figures: [merged, breakdown('Rows', 'B2:B4', 'people', ID)],
					answers: { story: { text: '', figures } }
				})
			);
		const quotes = (file: any) =>
			find(file, 'metric.ages_under_18').evidence.map((e: any) => e.quote);
		const alone = send(['Ages']);
		expect(find(alone, 'metric.ages_under_18').value).toBe(63);
		expect(quotes(alone)).toEqual(['63']);
		expect(find(alone, 'metric.ages_18').evidence[0].quote).toBe('30');
		expect(find(alone, 'metric.ages_65')).toBeUndefined();
		expect(quotes(send(['Ages', 'Rows']))).toEqual(['41', '22']);
	});

	it('includes the fingerprint when nothing is withheld', () => {
		const table = source('Area,People\nEast,41\nWest,30', ID);
		const file = exported(
			project({
				sources: [table],
				reports: ['small-grant-end'],
				figures: [breakdown('Areas', 'B2:B3', 'people', ID)],
				answers: { story: { text: '', figures: ['Areas'] } }
			})
		);
		expect(file.sources[0].sha256).toBe(table.sha256);
	});
});
