import { expect, it } from 'vitest';
import { emptyState, forget, isEmpty, LIMITS, parseState, StateError } from '../src/lib/state';
import { buildExchange } from '../src/lib/exchange';
import { exampleState } from './example';

it('returns our own data unchanged', () => {
	const state = exampleState();
	expect(parseState(JSON.parse(JSON.stringify(state)))).toEqual(state);
	expect(parseState(emptyState())).toEqual(emptyState());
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
			a: { id, hash: 'abc', evidence: [{ quote: 'Ask Jane Smith' }], confirmedBy: 'Treasurer' },
			b: { id: 'not-an-id' },
		},
	});
	// A role with no date is not a confirmation.
	expect(exported).toEqual({
		a: {
			id,
			hash: 'abc',
			supersedes: null,
			confirmedBy: null,
			confirmedAt: null,
			withdrawn: false,
		},
	});
});

it('forgets everything about a supplier or tool but the ids it exported', async () => {
	const state = exampleState();
	const before = (await buildExchange(state, 'Treasurer', new Date())).exported;
	state.exported = { ...before };
	for (const { id } of [...state.suppliers, ...state.tools]) forget(state, id);
	expect([state.suppliers, state.tools]).toEqual([[], []]);
	expect(state.exported).toEqual(
		Object.fromEntries(
			Object.entries(before).map(([slot, { id }]) => [
				slot,
				{
					id,
					hash: '',
					supersedes: null,
					confirmedBy: null,
					confirmedAt: null,
					withdrawn: false,
				},
			]),
		),
	);
});
