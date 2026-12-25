import assert from 'node:assert/strict';
import { test } from 'node:test';
import cases from './cases.json' with { type: 'json' };
import { parseAreaCode, parseOrgId, parsePostcode, primaryOrgId, readCharityNumber } from './index.js';

const readers = { org_id: parseOrgId, primary_org_id: primaryOrgId, postcode: parsePostcode, area_code: parseAreaCode };
for (const [name, read] of Object.entries(readers))
	for (const { raw, expect } of cases[name])
		test(`${name}: ${JSON.stringify(raw)}`, () => assert.deepEqual(read(raw), expect));

/** What a person typed, the register they chose, and the ID it gives. */
const typed = [
	['1234567', 'GB-CHC', 'GB-CHC-1234567'],
	[' 234567 ', 'GB-CHC', 'GB-CHC-234567'],
	['19262026', 'GB-CHC', 'GB-CHC-19262026'],
	['1,234,567', 'GB-CHC', 'GB-CHC-1234567'],
	['\u2068123\u00AD4567\u2069', 'GB-CHC', 'GB-CHC-1234567'],
	['1234567–1', 'GB-CHC', 'GB-CHC-1234567-1'],
	['\u200B1234567\u200B', 'GB-CHC', 'GB-CHC-1234567'],
	['012345', 'GB-SC', 'GB-SC-SC012345'],
	['123456', 'GB-NIC', 'GB-NIC-123456'],
	['sc 012345', 'GB-CHC', 'GB-SC-SC012345'],
	['SC-012345', '', 'GB-SC-SC012345'],
	['NIC123456', 'GB-CHC', 'GB-NIC-123456'],
	['gb-chc-1234567', '', 'GB-CHC-1234567'],
	['GB-CHC-SC012345', '', 'GB-SC-SC012345']
];
for (const [text, chosen, id] of typed)
	test(`typed ${JSON.stringify(text)} from ${chosen || 'no register'}`, () => {
		const read = readCharityNumber(text, chosen);
		assert.deepEqual(read, {
			id,
			register: /^GB-[A-Z]+/.exec(id)[0],
			ask_register: /^[^a-z\d]*\d/i.test(text),
			problem: null
		});
	});

const refused = [
	['1234567', '', null, 'choose_register'],
	['Charity 1234567', 'GB-CHC', null, 'not_a_charity_number'],
	['NI123456', '', null, 'not_a_charity_number'], // a company in Northern Ireland
	['GB-COH-01234567', 'GB-CHC', null, 'not_a_charity_number'],
	['01234567', 'GB-CHC', 'GB-CHC', 'company_number'],
	['0 0278257', 'GB-CHC', 'GB-CHC', 'company_number'],
	['GB-CHC-00278257', '', 'GB-CHC', 'company_number'],
	['12345678', 'GB-CHC', 'GB-CHC', 'wrong_for_register'],
	['1234567', 'GB-SC', 'GB-SC', 'wrong_for_register'],
	['SC1', 'GB-CHC', 'GB-SC', 'wrong_for_register'],
	['234567', 'GB-NIC', 'GB-NIC', 'wrong_for_register']
];
for (const [text, chosen, register, problem] of refused)
	test(`typed ${JSON.stringify(text)} from ${chosen || 'no register'}: ${problem}`, () => {
		const { ask_register, ...read } = readCharityNumber(text, chosen);
		assert.deepEqual(read, { id: null, register, problem });
	});

test('nothing typed is no number and no problem', () => {
	const nothing = { id: null, register: null, ask_register: false, problem: null };
	for (const text of ['', ' ', '\u200B', ',']) assert.deepEqual(readCharityNumber(text, 'GB-CHC'), nothing);
});
