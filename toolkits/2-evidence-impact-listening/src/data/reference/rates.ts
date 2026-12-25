/**
 * What an hour of volunteering is worth, for the few funders who ask. There is no official answer.
 * The National Living Wage is used because it is the least a paid adult could have been given, it
 * is set in law for the whole UK, and it says which dates it covers.
 */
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

/** The rates that applied between two dates. Hours either side of 1 April need a figure for each. */
export function wageYearsDuring(from: string, to: string): WageYear[] {
	return WAGE_YEARS.filter((year) => year.from <= to && year.to >= from);
}

/**
 * The rate for a row or column named “March 2026” or “Q1 2026/27”. Null when the name has no date, or
 * covers both sides of 1 April, because then only the charity knows which hours were when.
 */
export function wageYearFor(name: string): WageYear | null {
	const date = readDate(name);
	if (date.kind !== 'date') return null;
	const { from, to } = date.span;
	return WAGE_YEARS.find((year) => year.from <= from && year.to >= to) ?? null;
}

/** “Volunteer days” cannot be multiplied by an hourly rate. */
export function countsDays(heading: string): boolean {
	return /\bdays?\b/i.test(heading) && !/\b(hours?|hrs?)\b/i.test(heading);
}

export function livingWage(year: WageYear): HourlyRate {
	return {
		pounds: year.hourly,
		basis: `the National Living Wage for people aged ${year.age}, ${monthOf(year.from)} to ${monthOf(year.to)} (${data.source.publisher})`
	};
}

/** Whole pounds, because hours are an estimate and pennies would suggest that they are not. */
export function valueOfHours(parts: { hours: number; pounds: number }[]): number {
	return Math.round(parts.reduce((sum, { hours, pounds }) => sum + hours * pounds, 0));
}

function monthOf(date: string): string {
	return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
}
