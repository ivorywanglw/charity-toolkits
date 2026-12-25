import { describe, expect, it } from 'vitest';
import {
	livingWage,
	valueOfHours,
	WAGE_YEARS,
	countsDays,
	wageYearFor,
	wageYearsDuring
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

	it('gives both rates for a project that runs across 1 April', () => {
		const during = wageYearsDuring('2026-01-01', '2026-06-30');
		expect(during.map(({ hourly }) => hourly)).toEqual([12.71, 12.21]);
		expect(wageYearsDuring('2026-03-31', '2026-03-31')).toHaveLength(1);
	});

	it('gives nothing outside the dates it covers', () => {
		expect(wageYearsDuring('2015-04-01', '2016-03-31')).toEqual([]);
		expect(wageYearsDuring('2040-04-01', '2041-03-31')).toEqual([]);
	});

	it('names the rate, its dates and its source, and rounds to whole pounds', () => {
		const rate = livingWage(wageYearsDuring('2026-05-01', '2026-05-01')[0]!);
		expect(rate).toEqual({
			pounds: 12.71,
			basis:
				'the National Living Wage for people aged 21 and over, April 2026 to March 2027 (GOV.UK)'
		});
		expect(valueOfHours([{ hours: 520, pounds: rate.pounds }])).toBe(6609);
	});

	it('uses the rate of each month when a project runs across 1 April', () => {
		const months = [
			['Feb 2026', 100],
			['March 2026', 100],
			['Apr-26', 100]
		] as const;
		const rates = months.map(([name, hours]) => ({
			hours,
			pounds: wageYearFor(name)!.hourly
		}));
		expect(rates.map(({ pounds }) => pounds)).toEqual([12.21, 12.21, 12.71]);
		expect(valueOfHours(rates)).toBe(3713);
	});

	it.each(['2026', 'Jan 2030', 'April', 'Lunch club', 'Total'])(
		'does not guess a rate for “%s”',
		(name) => expect(wageYearFor(name)).toBeNull()
	);

	it('reads a financial year or quarter as one rate', () => {
		expect(wageYearFor('2025/26')?.hourly).toBe(12.21);
		expect(wageYearFor('Q1 2026/27')?.hourly).toBe(12.71);
	});

	it('knows a column of days from a column of hours', () => {
		expect(['Volunteer days', 'Days given'].map(countsDays)).toEqual([true, true]);
		expect(['Volunteer hours', 'Hours (7 per day)', 'Hours on open days'].map(countsDays)).toEqual([
			false,
			false,
			false
		]);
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
