import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import schema from 'exchange-format/schema' with { type: 'json' };
import { describe, expect, it } from 'vitest';
import { EMPTY_LOG, type ExportLog } from '#lib/charity/exchange-log.js';
import { buildExchange, canExport, type ExchangeRecord } from '#lib/charity/exchange.js';
import { exampleCharity } from '#lib/charity/example.js';
import type { CharityData, Item } from '#lib/charity/types.js';
import { item, TODAY } from './helpers.js';

const ajv = new Ajv2020({ allErrors: true });
addFormats.default(ajv);
const matchesSchema = ajv.compile(schema);

const example = exampleCharity(TODAY);
const charity = (items: Item[]): CharityData => ({ ...example, items });

function run(
	data: CharityData,
	log: ExportLog = EMPTY_LOG,
	confirmedBy: string | null = 'Secretary'
) {
	const result = buildExchange(data, log, {
		now: new Date('2026-12-25T10:00:00Z'),
		version: '0.1.0',
		confirmedBy
	});
	expect(matchesSchema(result.file), JSON.stringify(matchesSchema.errors, null, 1)).toBe(true);
	return result;
}

const byAttribute = (records: ExchangeRecord[], attribute: string) =>
	records.filter((record) => record.kind === 'statement' && record.attribute === attribute);

describe('buildExchange', () => {
	it('matches the shared schema, as a draft and when confirmed', () => {
		expect(run(example).file.records.every((record) => record.state === 'confirmed')).toBe(true);
		const draft = run(example, EMPTY_LOG, null).file.records;
		expect(draft.every((record) => record.state === 'proposed' && !record.confirmed_by)).toBe(true);
	});

	it('says who set each rule and when it needs a review', () => {
		const { records } = run(charity([item()])).file;
		expect(byAttribute(records, 'governance.rule_basis')).toMatchObject([
			{ value: 'board_policy' }
		]);
		expect(byAttribute(records, 'governance.review_due')).toMatchObject([
			{ value: '2027-06-01', as_of: '2026-06-01' }
		]);
	});

	it('keeps every record private to the charity, and names no person', () => {
		const { file } = run(example);
		expect(file.records.every((record) => record.visibility === 'owner')).toBe(true);
		const posts = file.records.flatMap((r) => (r.kind === 'commitment' ? [r.debtor.post] : []));
		expect(posts).toEqual(['Safeguarding lead']);
	});

	it('repeats an unchanged record and points a changed one back', () => {
		const first = run(charity([item()]));
		const second = run(charity([item()]), first.log);
		expect(second.file.records).toEqual(first.file.records);

		const third = run(charity([item({ reviewEveryMonths: 24 })]), second.log);
		const [before] = byAttribute(first.file.records, 'governance.review_due');
		const [after] = byAttribute(third.file.records, 'governance.review_due');
		expect(after).toMatchObject({ value: '2028-06-01', supersedes: before!.id });
		expect(after!.id).not.toBe(before!.id);
	});

	it('turns a finished review into a completion of the planned one', () => {
		const planned = run(charity([item({ plannedMonth: '2027-02' })]));
		const commitment = planned.file.records.find((record) => record.kind === 'commitment')!;
		expect(commitment).toMatchObject({ due_date: '2027-02-28' });

		const reviewed = item({
			lastReviewedOn: '2027-02-10',
			history: [{ on: '2027-02-10', outcome: 'updated' }]
		});
		const done = run(charity([reviewed]), planned.log);
		expect(done.file.records).toContainEqual(commitment);
		expect(done.file.records).toContainEqual(
			expect.objectContaining({
				event: 'claims_completion',
				commitment_id: commitment.id,
				event_date: '2027-02-10'
			})
		);

		// Next year's plan is a new commitment, and the finished one is still finished.
		const nextYear = run(charity([{ ...reviewed, plannedMonth: '2028-02' }]), done.log);
		const commitments = nextYear.file.records.filter((record) => record.kind === 'commitment');
		expect(commitments.map((record) => record.supersedes)).toEqual([null, null]);
	});

	it('withdraws a plan that was dropped, and a document that was removed', () => {
		const planned = run(charity([item({ plannedMonth: '2027-02' })]));
		const dropped = run(charity([item()]), planned.log).file.records;
		expect(dropped.find((record) => record.kind === 'commitment')?.state).toBe('withdrawn');

		const removed = run(charity([]), planned.log);
		expect(removed.file.records.every((record) => record.state === 'withdrawn')).toBe(true);
		expect(run(charity([]), removed.log).file.records).toEqual(removed.file.records);
	});

	it('gives the charity’s register number only when it is a valid one', () => {
		const owner = (number: string, registered: boolean | null = true) =>
			run({ ...example, profile: { ...example.profile, number, registered } }).file.owner.org_id;
		expect(owner('1069833')).toBe('GB-CHC-1069833');
		expect(owner('123')).toBeNull();
		expect(owner('')).toBeNull();
		expect(owner('1069833', false)).toBeNull();
	});

	it('needs a name and a document', () => {
		expect(canExport(example)).toBe(true);
		expect(canExport(charity([]))).toBe(false);
		expect(canExport({ ...example, profile: { ...example.profile, name: ' ' } })).toBe(false);
	});
});
