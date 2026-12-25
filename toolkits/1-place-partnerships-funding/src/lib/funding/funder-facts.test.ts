import { expect, it } from 'vitest';
import type { FunderFacts } from '../place/real/funders.js';
import { funderCaution, unusualRequest } from './funder-facts.ts';

const register = {
	status: 'registered' as const,
	removed_on: null,
	same_name_now_registered: null,
	insolvent: false,
	in_administration: false,
	says_no_unsolicited_requests: null
};
const funder = (changes: Partial<NonNullable<FunderFacts['register']>>): FunderFacts => ({
	id: 'GB-CHC-1',
	name: 'Example Trust',
	typical_award: null,
	register: { ...register, ...changes }
});

it('warns only when the register gives a reason', () => {
	expect(funderCaution(undefined)).toBeNull();
	expect(funderCaution({ ...funder({}), register: null })).toBeNull();
	expect(funderCaution(funder({}))).toBeNull();
	expect(funderCaution(funder({ status: 'removed', removed_on: '2026-03-01' }))).toBe(
		'This charity left the register on 1 Mar 2026.'
	);
	expect(
		funderCaution(funder({ status: 'removed', same_name_now_registered: 'GB-CHC-2' }))
	).toMatch(/same name is registered now/);
	expect(funderCaution(funder({ in_administration: true }))).toMatch(
		/this charity is in administration\.$/
	);
	expect(funderCaution(funder({ insolvent: true }))).toMatch(/this charity is insolvent\.$/);
	expect(funderCaution(funder({ insolvent: true, in_administration: true }))).toMatch(
		/insolvent and in administration/
	);
	expect(
		funderCaution(funder({ says_no_unsolicited_requests: 'No unsolicited applications.' }))
	).toContain('“No unsolicited applications.”');
});

it('asks about a request only when it is far from the usual award', () => {
	const usual = { low: 5000, middle: 10000, high: 20000 };
	for (const amount of [null, 2500, 10000, 40000]) expect(unusualRequest(amount, usual)).toBeNull();
	expect(unusualRequest(40001, usual)).toMatch(/much more .* between £5,000 and £20,000/);
	expect(unusualRequest(2499, usual)).toMatch(/much less/);
	expect(unusualRequest(1, null)).toBeNull();
});
