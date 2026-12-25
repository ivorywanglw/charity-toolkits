import { describe, expect, it } from 'vitest';
import { readDate } from '../../src/data/check';

const span = (from: string, to: string, grain: string, swappable = false) => ({
	kind: 'date',
	span: { from, to, grain },
	swappable
});

describe('readDate', () => {
	it.each([
		['3/4/26', span('2026-04-03', '2026-04-03', 'day', true)],
		['25/04/2026', span('2026-04-25', '2026-04-25', 'day')],
		['2026-04-03', span('2026-04-03', '2026-04-03', 'day')],
		['Fri 3rd April 2026', span('2026-04-03', '2026-04-03', 'day')],
		['Apr-26', span('2026-04-01', '2026-04-30', 'month')],
		['Feb 2028', span('2028-02-01', '2028-02-29', 'month')],
		['2026/27', span('2026-04-01', '2027-03-31', 'year')],
		['Q1 2026/27', span('2026-04-01', '2026-06-30', 'quarter')],
		['Q4 2026-27', span('2027-01-01', '2027-03-31', 'quarter')],
		['04/25/2026', { kind: 'unclear', why: 'month_first' }],
		['29/02/2026', { kind: 'unclear', why: 'impossible' }],
		['3 April', { kind: 'unclear', why: 'no_year' }],
		['Q1 2026', { kind: 'unclear', why: 'which_quarter' }],
		['2024/26', { kind: 'none' }],
		['Lunch club', { kind: 'none' }],
		['12', { kind: 'none' }]
	])('%s', (text, expected) => {
		expect(readDate(text)).toEqual(expected);
	});
});
