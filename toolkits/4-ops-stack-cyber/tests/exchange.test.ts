import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import schema from 'exchange-format/schema';
import { describe, expect, it } from 'vitest';
import { buildExchange, type ExchangeRecord } from '../src/lib/exchange';
import { emptyState, forget, parseState, type State } from '../src/lib/state';
import { exampleState } from './example';

const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
const validate = ajv.compile(schema);
const now = new Date('2026-12-25T10:00:00Z');
const later = new Date('2026-12-26T10:00:00Z');

function expectValid(file: unknown) {
	validate(file);
	expect(validate.errors ?? []).toEqual([]);
}

describe('buildExchange', () => {
	it('matches the shared schema, checked and unchecked', async () => {
		expectValid((await buildExchange(exampleState(), 'Treasurer', now)).file);
		expectValid((await buildExchange(exampleState(), '', now)).file);
		expectValid((await buildExchange(emptyState(), '', now)).file);
	});

	it('writes verdicts with the words behind them, promises and tool facts', async () => {
		const { records, sources } = (await buildExchange(exampleState(), '', now)).file;
		const attributes = records.map((r) => (r.kind === 'statement' ? r.attribute : r.kind));
		// "updates" has a verdict but no reply, and "exit" has a reply but no verdict.
		expect(attributes).toEqual([
			'control.backups_restore',
			'commitment',
			'control.mfa',
			'tool.used_for',
			'tool.annual_cost',
			'tool.seats_paid',
			'tool.seats_used',
			'tool.renewal_date',
			'tool.used_for',
		]);
		expect(records[0]).toMatchObject({
			value: 'concern',
			evidence: [{ quote: 'We back up every night.' }],
		});
		expect(records[1]).toMatchObject({
			debtor: { name: 'Larkspur IT (invented)' },
			consequent: 'Test a full restore and send the result',
			due_date: '2027-01-31',
		});
		const ids = new Set(sources.map((s) => s.id));
		for (const r of records) for (const e of r.evidence) expect(ids).toContain(e.source_id);
	});

	it('is confirmed only when someone gives their role', async () => {
		for (const r of (await buildExchange(exampleState(), ' ', now)).file.records) {
			expect(r).toMatchObject({ state: 'proposed', confirmed_by: null, confirmed_at: null });
		}
		for (const r of (await buildExchange(exampleState(), 'Treasurer', now)).file.records) {
			expect(r).toMatchObject({
				state: 'confirmed',
				confirmed_by: 'Treasurer',
				visibility: 'owner',
			});
		}
	});

	it('reuses unchanged records and supersedes changed ones', async () => {
		const first = await buildExchange(exampleState(), 'Treasurer', now);
		// Go through a save and a load, as the app does.
		const state = parseState(
			JSON.parse(JSON.stringify({ ...exampleState(), exported: first.exported })),
		);
		state.tools[0]!.annualCost = 300;
		const second = await buildExchange(state, 'Treasurer', later);
		expectValid(second.file);

		const cost = first.file.records.findIndex(
			(r) => r.kind === 'statement' && r.attribute === 'tool.annual_cost',
		);
		second.file.records.forEach((record, index) => {
			const old = first.file.records[index]!;
			if (index === cost) {
				expect(record.id).not.toBe(old.id);
				expect(record).toMatchObject({ supersedes: old.id, value: 300 });
			} else {
				expect(record).toEqual(old);
			}
		});
	});

	/** One export after another, saving and loading in between, as the app does. */
	async function exportAgain(before: State, exported: State['exported'], role: string) {
		const state = parseState(JSON.parse(JSON.stringify({ ...before, exported })));
		const result = await buildExchange(state, role, later);
		expectValid(result.file);
		return result;
	}

	it('remembers no words from what it exported', async () => {
		const { exported } = await buildExchange(exampleState(), 'Treasurer', now);
		const kept = JSON.stringify(exported);
		for (const words of ['We back up', 'Test a full restore', 'Larkspur', 'Mailchimp']) {
			expect(kept).not.toContain(words);
		}
	});

	it('withdraws a fact that goes away, and replaces that when it comes back', async () => {
		const state = exampleState();
		const first = await buildExchange(state, 'Treasurer', now);
		const mfa = state.suppliers[0]!.answers.mfa!;
		const find = ({ file }: Awaited<ReturnType<typeof buildExchange>>) =>
			file.records.find((r) => r.kind === 'statement' && r.attribute === 'control.mfa')!;

		mfa.verdict = null;
		const second = await exportAgain(state, first.exported, 'Treasurer');
		expect(find(second)).toEqual({
			id: expect.not.stringContaining(find(first).id),
			kind: 'statement',
			state: 'withdrawn',
			confirmed_by: null,
			confirmed_at: null,
			visibility: 'owner',
			supersedes: find(first).id,
			evidence: [],
			subject: 'supplier:11111111',
			attribute: 'control.mfa',
			value: null,
			unit: null,
			as_of: null,
		});

		// Nothing has changed, so the next file repeats the same record.
		const third = await exportAgain(state, second.exported, '');
		expect(find(third)).toEqual(find(second));

		mfa.verdict = 'good';
		const fourth = await exportAgain(state, third.exported, 'Treasurer');
		expect(find(fourth)).toMatchObject({
			state: 'confirmed',
			value: 'good',
			supersedes: find(second).id,
		});
	});

	it('withdraws everything about a deleted supplier or tool without its words', async () => {
		const state = exampleState();
		const first = await buildExchange(state, 'Treasurer', now);
		state.exported = first.exported;
		for (const { id } of [...state.suppliers, ...state.tools]) forget(state, id);
		const { file } = await exportAgain(state, state.exported, 'Treasurer');

		expect(file.records.map((r) => r.supersedes)).toEqual(first.file.records.map((r) => r.id));
		expect(new Set(file.records.map((r) => r.state))).toEqual(new Set(['withdrawn']));
		expect(file.sources).toEqual([]);
		const text = JSON.stringify(file);
		for (const words of [
			'larkspur',
			'Larkspur',
			'back up',
			'restore and',
			'ailchimp',
			'revo',
			'240',
		]) {
			expect(text).not.toContain(words);
		}
	});

	it('leaves out history it cannot place, such as from an edited backup', async () => {
		const { exported } = await buildExchange(exampleState(), '', now);
		const [record] = Object.values(exported);
		const strange = { Jane: record!, '11111111-1111-4111-8111-111111111111/Jane Smith': record! };
		const { file } = await exportAgain(emptyState(), strange, '');
		expect(file.records).toEqual([]);
	});

	it('keeps an unchanged record confirmed when the next export gives no role', async () => {
		const first = await buildExchange(exampleState(), 'Treasurer', now);
		const second = await exportAgain(exampleState(), first.exported, '');
		expect(second.file.records).toEqual(first.file.records);
	});

	it('confirms a proposed record once somebody has checked it', async () => {
		const first = await buildExchange(exampleState(), '', now);
		const second = await exportAgain(exampleState(), first.exported, 'Chair');
		second.file.records.forEach((record, index) => {
			expect(record).toMatchObject({
				state: 'confirmed',
				confirmed_by: 'Chair',
				supersedes: first.file.records[index]!.id,
			});
		});
	});

	it('exports a job only when the charity chose it', async () => {
		const state = exampleState();
		state.tools[0]!.job = null;
		const { records } = (await buildExchange(state, 'Treasurer', now)).file;
		const jobs = records.filter((r) => r.kind === 'statement' && r.attribute === 'tool.used_for');
		expect(jobs).toHaveLength(1);
	});

	it('gives two entries with one name different subjects', async () => {
		const state = exampleState();
		for (const entry of state.tools) entry.name = '工具';
		const { records } = (await buildExchange(state, '', now)).file;
		const subjects = records.flatMap((r) =>
			r.kind === 'statement' && r.subject.startsWith('tool:') ? r.subject : [],
		);
		expect(new Set(subjects).size).toBe(2);
	});

	it('says who owes what, when it was recorded, and which seats are which', async () => {
		const { records } = (await buildExchange(exampleState(), '', now)).file;
		expect(records[0]).toMatchObject({ as_of: '2026-12-20' });
		expect(records[1]).toMatchObject({
			debtor: { name: 'Larkspur IT (invented)' },
			creditor: { name: 'Riverside Food Bank (invented)' },
			due_text: 'by 2027-01-31',
		});
		const value = (attribute: string) =>
			records.flatMap((r) => (r.kind === 'statement' && r.attribute === attribute ? r.value : []));
		expect([value('tool.seats_paid'), value('tool.seats_used')]).toEqual([[3], [2]]);
	});
});
