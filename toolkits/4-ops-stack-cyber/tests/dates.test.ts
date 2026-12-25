import { expect, it } from 'vitest';
import { isIsoDate, parseUkDate } from '../src/lib/dates';

it('accepts only real days in this century', () => {
	expect(['2000-01-01', '2028-02-29', '2099-12-31'].every(isIsoDate)).toBe(true);
	for (const bad of [
		'2027-02-29',
		'2027-13-01',
		'2027-00-10',
		'2027-01-00',
		'0027-03-31',
		'1999-12-31',
		'2100-01-01',
		'22027-01-01',
	]) {
		expect(isIsoDate(bad), bad).toBe(false);
	}
});

it('reads UK dates and refuses to guess', () => {
	for (const text of ['31/3/27', '31.03.2027', '31-Mar-27', '31 March 2027', '2027-03-31 00:00']) {
		expect(parseUkDate(text), text).toBe('2027-03-31');
	}
	expect(parseUkDate('1 Sept 2027')).toBe('2027-09-01');
	for (const text of ['03/31/2027', '31 Marble 2027', '1 Foo 2027', '31/03/2027 14:30', '46477']) {
		expect(parseUkDate(text), text).toBeNull();
	}
});
