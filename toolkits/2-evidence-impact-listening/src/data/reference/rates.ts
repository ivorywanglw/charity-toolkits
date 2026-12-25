/**
 * What an hour of volunteering is worth, for the few funders who ask. There is no official answer.
 * The National Living Wage is used because it is the least a paid adult could have been given, it
 * is set in law for the whole UK, and it says which dates it covers.
 */
import { add } from '../../lib/table';
import { readDate } from '../check/dates';
import data from './wage-rates.json';

export interface WageYear {
	from: string;
	to: string;
	hourly: number;
	age: string;
}

/** Newest first. */
export const WAGE_YEARS: readonly WageYear[] = data.rates.toReversed();

/**
 * The rate a figure was made with. It is stored with the figure and not looked up again, so a
 * report from last year still says the same thing after the list is updated.
 */
export interface HourlyRate {
	pounds: number;
	/** Where it comes from, in words for the report’s notes. */
	basis: string;
}

/** The years that hours could already have been given in, newest first. */
export function wageYearsSoFar(today: string): WageYear[] {
	return WAGE_YEARS.filter((year) => year.from <= today);
}

/**
 * The rate for hours in a row and column with these names, such as “March 2026” or “Q1 2026/27”. It is
 * “no date” when the names do not settle it, because then only the charity knows when the hours were
 * given. “2026” alone could be a calendar year or a financial one, so it does not settle it.
 */
export function wageYearFor(names: string[]): WageYear | 'no date' | 'no rate' {
	const spans = names.map(readDate).flatMap((date) => (date.kind === 'date' ? [date.span] : []));
	const from = spans
		.map((span) => span.from)
		.sort()
		.at(-1);
	const to = spans.map((span) => span.to).sort()[0];
	if (!from || !to || from > to) return 'no date';
	if (from > WAGE_YEARS[0]!.to || to < WAGE_YEARS.at(-1)!.from) return 'no rate';
	return WAGE_YEARS.find((year) => year.from <= from && year.to >= to) ?? 'no date';
}

/** What a row or column says time is counted in. Days and minutes cannot have an hourly rate. */
export function timeUnit(names: string[]): 'hours' | 'other' | 'unknown' {
	const says = (unit: RegExp) => names.some((name) => unit.test(name));
	const hours = says(/\b(hours?|hrs?)\b/i);
	const other = says(/\b(days?|minutes?|mins?)\b/i);
	// “Volunteer days (7 hours)” names both, so only a person can say which it is.
	if (hours === other) return 'unknown';
	return hours ? 'hours' : 'other';
}

export function livingWage(year: WageYear): HourlyRate {
	return {
		pounds: year.hourly,
		basis: `the National Living Wage for people aged ${year.age}, ${yearName(year)} (${data.source.publisher})`
	};
}

/** “April 2026 to March 2027”. */
export function yearName({ from, to }: WageYear): string {
	return `${monthOf(from)} to ${monthOf(to)}`;
}

/** Whole pounds, because hours are an estimate and pennies would suggest that they are not. */
export function valueOfHours(parts: { hours: number; pounds: number }[]): number {
	return Math.round(add(parts.map(({ hours, pounds }) => hours * pounds)));
}

function monthOf(date: string): string {
	return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
}
