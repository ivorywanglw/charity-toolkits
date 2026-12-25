import { expect, it } from 'vitest';
import { emptyState, LIMITS, parseState, StateError } from '../src/lib/state';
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
