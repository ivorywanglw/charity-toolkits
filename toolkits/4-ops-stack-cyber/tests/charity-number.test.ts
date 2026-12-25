import { expect, it } from 'vitest';
import { readCharityNumber } from '../src/lib/charity-number';

it.each([
	['1234567', 'GB-CHC', 'GB-CHC-1234567'],
	[' 234567 ', 'GB-CHC', 'GB-CHC-234567'],
	['1234567-1', 'GB-CHC', 'GB-CHC-1234567-1'],
	['\u200B1234567\u200B', 'GB-CHC', 'GB-CHC-1234567'],
	['1,234,567', 'GB-CHC', 'GB-CHC-1234567'],
	['1234567–1', 'GB-CHC', 'GB-CHC-1234567-1'],
	['SC-012345', '', 'GB-SC-SC012345'],
	['nic – 123456', '', 'GB-NIC-123456'],
	// The one charity whose number has eight digits.
	['19262026', 'GB-CHC', 'GB-CHC-19262026'],
	['012345', 'GB-SC', 'GB-SC-SC012345'],
	['123456', 'GB-NIC', 'GB-NIC-123456'],
	// These say which register they come from, whatever the page was told before.
	['SC012345', '', 'GB-SC-SC012345'],
	['sc 012345', 'GB-CHC', 'GB-SC-SC012345'],
	['NIC123456', '', 'GB-NIC-123456'],
	['NIC 123456', 'GB-SC', 'GB-NIC-123456'],
	['gb-chc-1234567', '', 'GB-CHC-1234567'],
	['GB-SC-SC012345', 'GB-CHC', 'GB-SC-SC012345'],
] as const)('reads “%s” from register “%s” as %s', (number, register, id) => {
	expect(readCharityNumber(number, register)).toMatchObject({ id, problem: null });
});

it('gives no number and no problem when there is none', () => {
	expect(readCharityNumber(' ', 'GB-CHC')).toEqual({ id: null, askRegister: false, problem: null });
});

it('asks for the register only when the number does not say', () => {
	expect(readCharityNumber('1234567', '')).toMatchObject({
		id: null,
		askRegister: true,
		problem: { field: 'register' },
	});
	expect(readCharityNumber('1234567', 'GB-CHC').askRegister).toBe(true);
	expect(readCharityNumber('SC012345', '').askRegister).toBe(false);
});

it.each([
	['12345678', 'GB-CHC', /Charity Commission/],
	['123456', 'GB-CHC', /Charity Commission/],
	// Company numbers, which would otherwise pass as another charity's number.
	['01234567', 'GB-CHC', /company number/],
	['00278257', 'GB-CHC', /company number/],
	['GB-CHC-00278257', '', /company number/],
	['1234567', 'GB-SC', /Scottish/],
	['234567', 'GB-NIC', /Northern Ireland/],
	['SC1', '', /Scottish/],
	['GB-COH-01234567', '', /only your charity’s number/],
	['NI123456', '', /only your charity’s number/],
	['GB-CHC-SC1', '', /Charity Commission/],
	['Charity 1234567', 'GB-CHC', /only your charity’s number/],
	['none', '', /only your charity’s number/],
] as const)('refuses “%s” from register “%s” with a reason', (number, register, reason) => {
	const { id, problem } = readCharityNumber(number, register);
	expect(id).toBeNull();
	expect(problem).toEqual({ field: 'number', text: expect.stringMatching(reason) });
});
