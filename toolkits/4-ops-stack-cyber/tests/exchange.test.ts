import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import schema from 'exchange-format/schema';
import { describe, expect, it } from 'vitest';
import {
	buildExchange,
	factsIn,
	followOn,
	noteChanges,
	readBackup,
	toBackup,
} from '../src/lib/exchange';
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

	/** One export after another. Edits are noted, saved and loaded in between, as the app does. */
	function exportAgain(
		last: ReturnType<typeof buildExchange>,
		from: State,
		to: State,
		role: string,
	) {
		const exported = noteChanges(last.exported, factsIn(from), factsIn(to)) ?? last.exported;
		const state = parseState(JSON.parse(JSON.stringify({ ...to, exported })));
		const result = buildExchange(state, role, later);
		expectValid(result.file);
		return { ...result, saved: JSON.stringify(state) };
	}

	/** The example after one edit. */
	function edited(edit: (state: State) => void): State {
		const state = exampleState();
		edit(state);
		return state;
	}

	it('reuses unchanged records and supersedes changed ones', () => {
		const first = buildExchange(exampleState(), 'Treasurer', now);
		const dearer = edited((state) => (state.tools[0]!.annualCost = 300));
		const second = exportAgain(first, exampleState(), dearer, 'Treasurer');

		const cost = first.file.records.findIndex(
			(r) => r.kind === 'statement' && r.attribute === 'tool.annual_cost',
		);
		expect(second.file.records).toHaveLength(first.file.records.length);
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

	it('keeps nothing of a fact but its id, from the moment it changes', () => {
		const { exported } = buildExchange(exampleState(), 'Treasurer', now);
		const slot = '22222222-2222-4222-8222-222222222222/tool.annual_cost';
		for (const annualCost of [null, 300]) {
			const after = edited((state) => (state.tools[0]!.annualCost = annualCost));
			const noted = noteChanges(exported, factsIn(exampleState()), factsIn(after))!;
			expect(noted).toEqual({
				...exported,
				[slot]: {
					id: exported[slot]!.id,
					status: 'changed',
					supersedes: null,
					confirmedBy: null,
					confirmedAt: null,
				},
			});
		}
		expect(noteChanges(exported, factsIn(exampleState()), factsIn(exampleState()))).toBeNull();
	});

	it('remembers no words from what it exported', () => {
		const { exported } = buildExchange(exampleState(), 'Treasurer', now);
		const kept = JSON.stringify(exported);
		for (const words of ['We back up', 'Test a full restore', 'Larkspur', 'Mailchimp']) {
			expect(kept).not.toContain(words);
		}
	});

	it('withdraws a fact that goes away, and replaces that when it comes back', () => {
		const first = buildExchange(exampleState(), 'Treasurer', now);
		const find = ({ file }: { file: ReturnType<typeof buildExchange>['file'] }) =>
			file.records.find((r) => r.kind === 'statement' && r.attribute === 'control.mfa')!;

		const cleared = edited((state) => (state.suppliers[0]!.answers.mfa!.verdict = null));
		const second = exportAgain(first, exampleState(), cleared, 'Treasurer');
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
		const third = exportAgain(second, cleared, cleared, '');
		expect(find(third)).toEqual(find(second));

		const fourth = exportAgain(third, cleared, exampleState(), 'Treasurer');
		expect(find(fourth)).toMatchObject({
			state: 'confirmed',
			value: 'good',
			supersedes: find(second).id,
		});
	});

	it('withdraws everything about a deleted supplier or tool without its words', () => {
		const first = buildExchange(exampleState(), 'Treasurer', now);
		const emptied = edited((state) => {
			for (const { id } of [...state.suppliers, ...state.tools]) forget(state, id);
		});
		const { file, saved } = exportAgain(first, exampleState(), emptied, 'Treasurer');

		expect(file.records.map((r) => r.supersedes)).toEqual(first.file.records.map((r) => r.id));
		expect(file.records.map((r) => r.kind)).toEqual(first.file.records.map((r) => r.kind));
		expect(new Set(file.records.map((r) => r.state))).toEqual(new Set(['withdrawn']));
		expect(file.sources).toEqual([]);
		for (const text of [JSON.stringify(file), saved]) {
			// Random ids can hold any digits, such as the 240 of the cost.
			const words = text.replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, 'id');
			expect(words).not.toMatch(/larkspur|back up|test a full|mailchimp|brevo|240|treasurer/i);
		}
	});

	it('leaves the other records alone when one supplier is deleted', () => {
		const first = buildExchange(exampleState(), 'Treasurer', now);
		const without = edited((state) => forget(state, state.suppliers[0]!.id));
		const { file } = exportAgain(first, exampleState(), without, '');
		const tools = first.file.records.filter(
			(r) => r.kind === 'statement' && r.subject.startsWith('tool:'),
		);
		expect(file.records.filter((r) => r.state !== 'withdrawn')).toEqual(tools);
	});

	describe('after restoring a backup from before the last export', () => {
		const first = buildExchange(exampleState(), 'Treasurer', now);
		const saved = (state: State, { file, exported }: ReturnType<typeof buildExchange>): State => ({
			...state,
			exported,
			exportedAt: file.exported_at,
		});
		const backup = saved(exampleState(), first);

		/** Edits and exports in this browser, restores the backup, and exports again. */
		function thirdFile(to: State, from = backup) {
			const second = exportAgain(first, exampleState(), to, 'Treasurer');
			const state = followOn(from, saved(to, second));
			const third = buildExchange(state, 'Treasurer', new Date('2026-12-27T10:00:00Z'));
			expectValid(third.file);
			return { second: second.file.records, third: third.file.records, state };
		}
		const ids = (records: { id: string }[]) => records.map(({ id }) => id);

		it('replaces the record in the second file, and repeats those that did not change', () => {
			const { second, third } = thirdFile(edited((s) => (s.tools[0]!.annualCost = 300)));
			second.forEach((record, index) => {
				if (record.supersedes)
					expect(third[index]).toMatchObject({ value: 240, supersedes: record.id });
				else expect(third[index]).toEqual(record);
			});
			expect(ids(third)).not.toEqual(ids(second));
		});

		it('brings withdrawn records back under new ids', () => {
			const { second, third } = thirdFile(
				edited((s) => {
					for (const { id } of [...s.suppliers, ...s.tools]) forget(s, id);
				}),
			);
			expect(new Set(second.map((r) => r.state))).toEqual(new Set(['withdrawn']));
			expect(new Set(third.map((r) => r.state))).toEqual(new Set(['confirmed']));
			expect(third.map((r) => r.supersedes)).toEqual(ids(second));
		});

		it('withdraws the records of a tool that the backup does not have', () => {
			const id = '44444444-4444-4444-8444-444444444444';
			const { second, third } = thirdFile(
				edited((s) => s.tools.push({ ...s.tools[1]!, id, name: 'Added later' })),
			);
			expect(third.at(-1)).toMatchObject({
				state: 'withdrawn',
				supersedes: second.at(-1)!.id,
				subject: 'tool:44444444',
			});
			expect(JSON.stringify(third)).not.toContain('added-later');
		});

		it('carries on with a backup from before the first export', () => {
			const { second, third } = thirdFile(exampleState(), exampleState());
			expect(third).toEqual(second);
		});

		it('leaves the backup alone if this browser has no history, an older one or another', () => {
			const { state: newer } = thirdFile(edited((s) => (s.tools[0]!.annualCost = 300)));
			expect(followOn(newer, backup)).toEqual(newer);
			expect(followOn(backup, emptyState())).toEqual(backup);
			expect(followOn(backup, backup)).toEqual(backup);
			const other = {
				...emptyState(),
				tools: [{ ...exampleState().tools[0]!, id: ids(first.file.records)[0]! }],
			};
			const browser = saved(other, buildExchange(other, '', later));
			expect(followOn(backup, browser)).toEqual(backup);
		});
	});

	describe('after restoring a backup', () => {
		const { exported, file } = buildExchange(exampleState(), 'Treasurer', now);
		const saved: State = { ...exampleState(), exported, exportedAt: file.exported_at };
		const next = (text: string) => buildExchange(readBackup(text), '', later).file.records;

		it('repeats the records if nobody edited the file', () => {
			const text = toBackup(saved);
			expect(readBackup(text)).toEqual(saved);
			expect(next(text)).toEqual(file.records);
			expect(next(JSON.stringify(JSON.parse(text)))).toEqual(file.records);
		});

		it.each([
			['another cost', '"annualCost": 240', '"annualCost": 999'],
			['no checksum', /,\s*"checksum": .*/, ''],
		])('replaces every record after an edit by hand: %s', (_, from, to) => {
			expect(toBackup(saved)).toMatch(from);
			const records = next(toBackup(saved).replace(from, to));
			expect(records.map((r) => r.supersedes)).toEqual(file.records.map((r) => r.id));
			expect(new Set(records.map((r) => r.state))).toEqual(new Set(['proposed']));
		});
	});

	it('leaves out history it cannot place, such as from an edited backup', () => {
		const { exported } = buildExchange(exampleState(), '', now);
		const [record] = Object.values(exported);
		const id = '11111111-1111-4111-8111-111111111111';
		const slots = [
			'Jane',
			`${id}/Jane Smith`,
			`${id}/tool.a-b`,
			`${id}/a.b.9/verdict`,
			`${id}/mfa`,
		];
		const state = {
			...emptyState(),
			exported: Object.fromEntries(slots.map((slot) => [slot, record!])),
		};
		expect(buildExchange(state, '', now).file.records).toEqual([]);
	});

	it('keeps an unchanged record confirmed when the next export gives no role', () => {
		const first = buildExchange(exampleState(), 'Treasurer', now);
		const second = exportAgain(first, exampleState(), exampleState(), '');
		expect(second.file.records).toEqual(first.file.records);
	});

	it('gives a changed record a new id when the next export gives no role', () => {
		const first = buildExchange(exampleState(), 'Treasurer', now);
		const dearer = edited((state) => (state.tools[0]!.annualCost = 300));
		const second = exportAgain(first, exampleState(), dearer, '');
		const cost = ({ file }: { file: ReturnType<typeof buildExchange>['file'] }) =>
			file.records.find((r) => r.kind === 'statement' && r.attribute === 'tool.annual_cost')!;
		expect(cost(second).id).not.toBe(cost(first).id);
		expect(cost(second)).toMatchObject({
			state: 'proposed',
			value: 300,
			supersedes: cost(first).id,
		});
	});

	it('confirms a proposed record once somebody has checked it', () => {
		const first = buildExchange(exampleState(), '', now);
		const second = exportAgain(first, exampleState(), exampleState(), 'Chair');
		second.file.records.forEach((record, index) => {
			expect(record).toMatchObject({
				state: 'confirmed',
				confirmed_by: 'Chair',
				supersedes: first.file.records[index]!.id,
			});
		});
	});

	it('exports a job only when the charity chose it', () => {
		const state = exampleState();
		state.tools[0]!.job = null;
		const { records } = buildExchange(state, 'Treasurer', now).file;
		const jobs = records.filter((r) => r.kind === 'statement' && r.attribute === 'tool.used_for');
		expect(jobs).toHaveLength(1);
	});

	it('gives two entries with one name different subjects', () => {
		const state = exampleState();
		for (const entry of state.tools) entry.name = '工具';
		const { records } = buildExchange(state, '', now).file;
		const subjects = records.flatMap((r) =>
			r.kind === 'statement' && r.subject.startsWith('tool:') ? r.subject : [],
		);
		expect(new Set(subjects).size).toBe(2);
	});

	it('says who owes what, when it was recorded, and which seats are which', () => {
		const { records } = buildExchange(exampleState(), '', now).file;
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

	it('gives the charity’s number, or none when it cannot be right', () => {
		const owner = (charityNumber: string, register: State['register']) => {
			const { file } = buildExchange(
				edited((state) => Object.assign(state, { charityNumber, register })),
				'',
				now,
			);
			expectValid(file);
			const promise = file.records.find((r) => r.kind === 'commitment')!;
			expect(promise).toMatchObject({ creditor: file.owner, debtor: { org_id: null } });
			return file.owner.org_id;
		};
		expect(owner('1234567', 'GB-CHC')).toBe('GB-CHC-1234567');
		expect(owner('SC012345', '')).toBe('GB-SC-SC012345');
		expect(owner('', 'GB-CHC')).toBeNull();
		expect(owner('1234567', '')).toBeNull();
		expect(owner('12', 'GB-CHC')).toBeNull();
	});

	it('replaces a promise when the charity’s number is added, corrected or removed', () => {
		const numbered = (charityNumber: string) =>
			edited((state) => Object.assign(state, { charityNumber, register: 'GB-CHC' }));
		const steps = ['', '1234567', '1234568', ''].map(numbered);
		let last = buildExchange(steps[0]!, 'Treasurer', now);
		for (const [index, to] of steps.entries()) {
			if (!index) continue;
			const next = exportAgain(last, steps[index - 1]!, to, 'Treasurer');
			next.file.records.forEach((record, at) => {
				const old = last.file.records[at]!;
				if (record.kind !== 'commitment') return expect(record).toEqual(old);
				expect(record.id).not.toBe(old.id);
				expect(record).toMatchObject({ supersedes: old.id, creditor: next.file.owner });
			});
			last = next;
		}
	});
});
