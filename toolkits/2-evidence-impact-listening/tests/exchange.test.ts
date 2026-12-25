import Ajv from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import schema from 'exchange-format/schema';
import { describe, expect, it } from 'vitest';
import { exampleProject } from '../src/lib/example';
import { buildExchange } from '../src/lib/exchange';
import { templatesInUse, type Project } from '../src/lib/project';
import { buildReport, decideWithheld, figuresShown } from '../src/lib/report';
import { breakdown, project, source, total } from './helpers';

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
	it('follows the shared schema and points at exact characters', async () => {
		const example = await exampleProject();
		const file = exported(example);
		const people = find(file, 'metric.people_supported');
		expect(people).toMatchObject({
			value: 165,
			unit: 'people',
			state: 'confirmed',
			visibility: 'owner'
		});
		const { locator, quote, source_id } = people.evidence[0];
		const [from, to] = locator.match(/\d+(?= to| *\))|(?<=to )\d+/g).map(Number);
		const { text } = example.sources.find((s) => s.id === source_id)!;
		expect([...text].slice(from, to).join('')).toBe(quote);
		expect(quote).toBe('165');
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
