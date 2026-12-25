import { describe, expect, it } from 'vitest';
import { findInRows, findInText, isNhsNumber } from '../src/lib/identifiers';
import { source } from './helpers';

const inFile = (text: string) => {
	const table = source(text);
	return findInRows(table.rows, table.headingRow).map((f) => `${f.level} ${f.where} ${f.what}`);
};

describe('personal details', () => {
	it('checks the last digit of an NHS number', () => {
		// 943 476 5919 is the NHS Data Dictionary's published example.
		expect(isNhsNumber('943 476 5919')).toBe(true);
		expect(isNhsNumber('943 476 5918')).toBe(false);
		expect(isNhsNumber('0000000000')).toBe(false);
	});

	it.each([
		['Call 07700 900123', 'a phone number'],
		['Call +44 20 7946 0958', 'a phone number'],
		['QQ 12 34 56 C and AB 12 34 56 C', 'a National Insurance number'],
		['Write to sam@example.org', 'an email address'],
		['We met at E2 7DG', 'a full postcode'],
		['ref 943-476-5919', 'an NHS number']
	])('finds %s', (text, what) => {
		expect(findInText(text).map((f) => f.what)).toEqual([what]);
	});

	it.each([
		'We reached 1,204 people for £12,500.00',
		'2025/26 budget: 0.45',
		'Q4 2026',
		'104,000,000'
	])('leaves “%s” alone', (text) => expect(findInText(text)).toEqual([]));

	it('stops a list of people and says where the problem is without repeating it', () => {
		expect(inFile('First name,DOB,Sessions\nAda,01/02/2001,4\nBen,03/04/2002,5')).toEqual([
			'stop A1 people’s names',
			'stop B1 dates of birth'
		]);
	});

	it('allows ordinary summary headings', () => {
		expect(inFile('Project name,People,Email enquiries,Phone calls\nLunch club,40,12,30')).toEqual(
			[]
		);
	});
});
