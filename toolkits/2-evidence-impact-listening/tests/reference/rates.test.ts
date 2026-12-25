import { describe, expect, it } from 'vitest';
import {
	livingWage,
	valueOfHours,
	WAGE_YEARS,
	timeUnit,
	wageYearFor,
	wageYearsSoFar,
	type WageYear
} from '../../src/data/reference/rates';
import { readRates } from '../../scripts/update-wage-rates';

describe('wage rates', () => {
	it('covers every day once, from the first rate to the last', () => {
		const years = WAGE_YEARS.toReversed();
		years.slice(1).forEach((year, i) => {
			const next = new Date(`${years[i]!.to}T12:00:00Z`);
			next.setUTCDate(next.getUTCDate() + 1);
			expect(year.from).toBe(next.toISOString().slice(0, 10));
		});
	});

	it('names the rate, its dates and its source, and rounds to whole pounds', () => {
		const rate = livingWage(wageYearFor(['May 2026']) as WageYear);
		expect(rate).toEqual({
			pounds: 12.71,
			basis:
				'the National Living Wage for people aged 21 and over, April 2026 to March 2027 (GOV.UK)'
		});
		expect(valueOfHours([{ hours: 520, pounds: rate.pounds }])).toBe(6609);
	});

	const hourly = (...names: string[]) => {
		const year = wageYearFor(names);
		return typeof year === 'string' ? year : year.hourly;
	};

	it('uses the rate of each month when a project runs across 1 April', () => {
		const names = ['Feb 2026', '31/03/2026', '1 April 2026', 'Apr-26'];
		expect(names.map((name) => hourly(name))).toEqual([12.21, 12.21, 12.71, 12.71]);
	});

	it('reads a financial year or quarter as one rate', () => {
		expect(hourly('2025/26')).toBe(12.21);
		expect(hourly('Q1 2026/27')).toBe(12.71);
	});

	it('uses the row and the column together', () => {
		expect(hourly('Volunteer hours', 'May 2026')).toBe(12.71);
		expect(hourly('Jan 2026', '2025/26')).toBe(12.21);
	});

	it.each([['2026'], ['April'], ['Q1 2026'], ['Lunch club'], ['Total'], ['Jan 2026', '2024/25']])(
		'does not guess a rate for %s',
		(...names) => expect(hourly(...names)).toBe('no date')
	);

	it('has no rate for dates outside the list', () => {
		expect(['2017/18', 'March 2019', 'Jan 2030'].map((name) => hourly(name))).toEqual([
			'no rate',
			'no rate',
			'no rate'
		]);
	});

	it('offers only years that have begun', () => {
		expect(wageYearsSoFar('2026-12-25')[0]?.hourly).toBe(12.71);
		expect(wageYearsSoFar('2027-04-01')[0]?.hourly).toBe(13.21);
	});

	it.each([
		['hours', ['Volunteer hours']],
		['other', ['Volunteer days', 'Number']],
		['other', ['Volunteer minutes']],
		['unknown', ['Time given', '2025/26']],
		['unknown', ['Volunteer days (7 hours)']],
		['unknown', ['Volunteer days', 'Hours']]
	])('knows that time is in “%s” for %j', (unit, names) => expect(timeUnit(names)).toBe(unit));

	it('rounds the exact value, not one that a computer stored slightly low', () => {
		expect(valueOfHours([{ hours: 4.1, pounds: 15 }])).toBe(62);
		expect(valueOfHours([{ hours: 8.2, pounds: 12.5 }])).toBe(103);
	});
});

describe('reading the GOV.UK page', () => {
	const table = (age: string, ...rows: [string, string][]) =>
		`<table><thead><tr><td></td><th scope="col">${age}</th><th scope="col">18 to 20</th></tr></thead><tbody>${rows
			.map(([p, r]) => `<tr><th scope="row">${p}</th><td>${r}</td><td>£1</td></tr>`)
			.join('')}</tbody></table>`;
	const page = (...tables: string[]) =>
		`<p>The rates change on 1 April every year.</p>${tables.join('')}`;

	it('joins the current and previous tables', () => {
		const html = page(
			table('21 and over', ['April 2026', '£12.71'], ['April 2027', '£13.21\u00a0']),
			table('21 and over', ['April 2025 to March 2026', '£12.21'])
		);
		expect(readRates(html).map(({ from, hourly }) => [from, hourly])).toEqual([
			['2025-04-01', 12.21],
			['2026-04-01', 12.71],
			['2027-04-01', 13.21]
		]);
	});

	it.each([
		['a new date for changes', table('21 and over', ['April 2026', '£12.71'])],
		['a missing year', page(table('21 and over', ['April 2024', '£11'], ['April 2026', '£12']))],
		['a year twice', page(table('21 and over', ['April 2026', '£12'], ['April 2026', '£12']))],
		['the wrong column', page(table('Apprentice', ['April 2025', '£8'], ['April 2026', '£8']))],
		[
			'a slipped decimal',
			page(table('21 and over', ['April 2025', '£12.2'], ['April 2026', '£13']))
		],
		['an unlikely rise', page(table('21 and over', ['April 2025', '£8'], ['April 2026', '£12']))],
		['no tables', page()]
	])('stops at %s', (_, html) => {
		expect(() => readRates(html)).toThrow();
	});
});
