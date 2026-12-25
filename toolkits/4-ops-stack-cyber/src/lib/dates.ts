/** Dates are plain ISO days (2027-03-31) in the user's own time zone. No times are kept. */

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Nothing here is about another century, so any other year is a typing slip such as 0027. */
const YEARS = { first: 2000, last: 2099 };
export const DATE_PROBLEM = `Enter a full date with a year from ${YEARS.first} to ${YEARS.last}.`;

export function isIsoDate(value: string): boolean {
	const match = ISO_DAY.exec(value);
	if (!match) return false;
	const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
	if (year < YEARS.first || year > YEARS.last) return false;
	const date = new Date(Date.UTC(year, month - 1, day));
	// 2026-02-30 rolls over to March, so check that nothing moved.
	return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function pad(n: number): string {
	return String(n).padStart(2, '0');
}

export function today(now: Date = new Date()): string {
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Whole days from one ISO day to another. Negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
	return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

const long = new Intl.DateTimeFormat('en-GB', {
	day: 'numeric',
	month: 'long',
	year: 'numeric',
	timeZone: 'UTC',
});

export function formatDate(iso: string): string {
	return long.format(new Date(`${iso}T00:00:00Z`));
}

const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');

/**
 * Reads the date formats UK spreadsheets use: 31/03/2027, 31-Mar-27, 31 March 2027 and
 * 2027-03-31, each with or without a time of midnight. Returns null when it is not a real day.
 */
export function parseUkDate(value: string): string | null {
	const text = value.trim().replace(/[ T]00:00(:00)?$/, '');
	if (isIsoDate(text)) return text;
	const match = /^(\d{1,2})[/. -](\d{1,2}|[a-z]{3,9})[/. -](\d{4}|\d{2})$/i.exec(text);
	if (!match) return null;
	const [, day, middle, end] = match as unknown as [string, string, string, string];
	const year = end.length === 2 ? `20${end}` : end;
	const month = /^\d/.test(middle) ? Number(middle) : monthNumber(middle);
	const iso = `${year}-${pad(month)}-${pad(Number(day))}`;
	return isIsoDate(iso) ? iso : null;
}

/** "Mar", "March" or "Sept" to a month from 1 to 12. Zero for any other word. */
function monthNumber(word: string): number {
	const name = word.toLowerCase();
	const index = MONTHS.indexOf(name.slice(0, 3));
	if (index === -1) return 0;
	const full = new Date(Date.UTC(2000, index)).toLocaleString('en-GB', {
		month: 'long',
		timeZone: 'UTC',
	});
	return full.toLowerCase().startsWith(name) || name === 'sept' ? index + 1 : 0;
}
