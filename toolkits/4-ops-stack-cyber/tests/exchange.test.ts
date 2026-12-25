import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import schema from 'exchange-format/schema';
import { describe, expect, it } from 'vitest';
import { buildExchange } from '../src/lib/exchange';
import { emptyState, parseState } from '../src/lib/state';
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
	it('matches the shared schema, checked and unchecked', () => {
		expectValid(buildExchange(exampleState(), 'Treasurer', now).file);
		expectValid(buildExchange(exampleState(), '', now).file);
		expectValid(buildExchange(emptyState(), '', now).file);
	});

	it('writes verdicts with the words behind them, promises and tool facts', () => {
		const { records, sources } = buildExchange(exampleState(), '', now).file;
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

	it('is confirmed only when someone gives their role', () => {
		for (const r of buildExchange(exampleState(), ' ', now).file.records) {
			expect(r).toMatchObject({ state: 'proposed', confirmed_by: null, confirmed_at: null });
		}
		for (const r of buildExchange(exampleState(), 'Treasurer', now).file.records) {
			expect(r).toMatchObject({
				state: 'confirmed',
				confirmed_by: 'Treasurer',
				visibility: 'owner',
			});
		}
	});

	it('reuses unchanged records and supersedes changed ones', () => {
		const first = buildExchange(exampleState(), 'Treasurer', now);
		// Go through a save and a load, as the app does.
		const state = parseState(
			JSON.parse(JSON.stringify({ ...exampleState(), exported: first.exported })),
		);
		state.tools[0]!.annualCost = 300;
		const second = buildExchange(state, 'Treasurer', later);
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
});
