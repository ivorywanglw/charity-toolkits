import { expect, it } from 'vitest';
import { emptyState, forget, isEmpty, LIMITS, parseState, StateError } from '../src/lib/state';
import { exampleState } from './example';

it('returns our own data unchanged', () => {
	const state = exampleState();
	expect(parseState(JSON.parse(JSON.stringify(state)))).toEqual(state);
	expect(parseState(emptyState())).toEqual(emptyState());
});

it('opens data from before a charity could give its number, and refuses an unknown register', () => {
	const { charityNumber: _, register: __, ...older } = exampleState();
	expect(parseState(older)).toEqual(exampleState());
	expect(isEmpty(parseState({ version: 1, charity: '', suppliers: [], tools: [] }))).toBe(true);
	const { charityNumber, register } = parseState({
		...exampleState(),
		charityNumber: '1234567',
		register: 'GB-COH',
	});
	expect([charityNumber, register]).toEqual(['1234567', '']);
});

it('refuses files that are not ours', () => {
	for (const value of [
		null,
		[],
		'text',
		{},
		{ version: 2 },
		{ version: 1, suppliers: 'x', tools: [] },
	]) {
		expect(() => parseState(value)).toThrow(StateError);
	}
	const tooMany = { ...emptyState(), tools: Array(LIMITS.tools + 1).fill({}) };
	expect(() => parseState(tooMany)).toThrow(StateError);
});

it('blanks bad values and replaces bad or repeated ids', () => {
	const id = '11111111-1111-4111-8111-111111111111';
	const { suppliers, tools } = parseState({
		version: 1,
		suppliers: [
			{ id, name: 5, answers: { mfa: { reply: 'Yes', verdict: 'great', promiseDue: 'soon' } } },
		],
		tools: [
			{ id, name: 'Zoom', job: 'nonsense', annualCost: -1, seatsPaid: 1.5, renews: '2027-02-30' },
			{ id: '<script>', name: 'Xero' },
		],
	});
	expect(suppliers[0]).toMatchObject({ id, name: '' });
	expect(suppliers[0]!.answers.mfa).toMatchObject({ reply: 'Yes', verdict: null, promiseDue: '' });
	expect(tools[0]).toMatchObject({ job: null, annualCost: null, seatsPaid: null, renews: '' });
	expect(new Set([id, tools[0]!.id, tools[1]!.id]).size).toBe(3);
});

it('cuts restored text to its limit and refuses impossible amounts', () => {
	const { charity, tools } = parseState({
		...emptyState(),
		charity: 'x'.repeat(LIMITS.name + 1),
		tools: [{ name: 'Zoom', annualCost: 1e300 }],
	});
	expect(charity).toHaveLength(LIMITS.name);
	expect(tools[0]!.annualCost).toBeNull();
});

it('keeps only what it needs from an export history', () => {
	const id = '44444444-4444-4444-8444-444444444444';
	const { exported } = parseState({
		...emptyState(),
		exported: {
			a: {
				id,
				status: 'current',
				evidence: [{ quote: 'Ask Jane Smith' }],
				confirmedBy: 'Treasurer',
			},
			b: { id: 'not-an-id' },
			d: {
				id,
				status: 'current',
				confirmedBy: 'Dr Jane Example',
				confirmedAt: '2026-12-25T10:00:00Z',
			},
			// An older version kept a hash and no status.
			c: { id, hash: 'abc', confirmedBy: 'Treasurer', confirmedAt: '2026-12-25T10:00:00Z' },
		},
	});
	// A role with no date is not a confirmation.
	const kept = { id, supersedes: null, confirmedBy: null, confirmedAt: null };
	expect(exported).toEqual({
		a: { ...kept, status: 'current' },
		c: { ...kept, status: 'changed' },
		// A role that names a person is dropped, so the record needs a new id.
		d: { ...kept, status: 'changed' },
	});
});

it('takes a supplier or tool off the list and keeps the rest', () => {
	const state = exampleState();
	const [first, second] = state.tools;
	forget(state, first!.id);
	expect(state.tools).toEqual([second]);
	expect(state.suppliers).toHaveLength(1);
	forget(state, state.suppliers[0]!.id);
	expect(state.suppliers).toEqual([]);
});
