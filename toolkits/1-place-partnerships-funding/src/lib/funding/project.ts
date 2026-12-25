/** What the charity has told us about the work it wants funded. Every field is optional. */
import {
	countries,
	expenses,
	focuses,
	type Country,
	type Expense,
	type Focus
} from './programme-conditions.ts';
import { isDay } from './board.ts';

export type SavedProject = {
	amount: number | null;
	startDate: string | null;
	focus: Focus | null;
	expense: Expense | null;
	/** Null until chosen: the England and Wales register does not say which country. */
	country: Country | null;
	/** Null until typed: the income on the register is used when there is one. */
	annualIncome: number | null;
};

const positive = (value: unknown, min: number) =>
	typeof value === 'number' && Number.isFinite(value) && value >= min ? value : null;

export function parseProject(raw: unknown): SavedProject {
	const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const key = <T extends string>(value: unknown, allowed: readonly string[]) =>
		typeof value === 'string' && allowed.includes(value) ? (value as T) : null;
	return {
		amount: positive(p.amount, 0.01),
		startDate: isDay(p.startDate) ? p.startDate : null,
		focus: key<Focus>(p.focus, Object.keys(focuses)),
		expense: key<Expense>(p.expense, Object.keys(expenses)),
		country: key<Country>(p.country, countries),
		annualIncome: positive(p.annualIncome, 0)
	};
}

/**
 * The answers we can check. A start date that has passed, or a number that cannot be right, counts
 * as not known: one odd field must not empty the whole list.
 */
export function usableProject(saved: SavedProject, now: Date): SavedProject {
	const project = parseProject(saved);
	return {
		...project,
		startDate: hasPassed(project.startDate, now) ? null : project.startDate
	};
}

export const hasPassed = (day: string | null, now: Date) =>
	day !== null && day < now.toISOString().slice(0, 10);

/** Where the postcode is, or else the register: England and Wales share one. */
export function defaultCountry(register: string, postcodeCountry?: string | null): Country {
	const known = countries.find((c) => c === postcodeCountry);
	if (known) return known;
	if (register === 'sc') return 'Scotland';
	if (register === 'ni') return 'Northern Ireland';
	return 'England';
}
