/** Calendar dates as strings, worked out in UTC so that a time zone never moves a day. */

const DAY = 86_400_000;

function toTime(date: string): number {
	return Date.parse(`${date}T00:00:00Z`);
}

function toIso(time: number): string {
	return new Date(time).toISOString().slice(0, 10);
}

export function isDate(value: unknown): value is string {
	return (
		typeof value === 'string' &&
		/^\d{4}-\d{2}-\d{2}$/.test(value) &&
		!Number.isNaN(toTime(value)) &&
		toIso(toTime(value)) === value
	);
}

export function isMonth(value: unknown): value is string {
	return typeof value === 'string' && isDate(`${value}-01`);
}

/** Today where the reader is. */
export function today(now = new Date()): string {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function daysBetween(from: string, to: string): number {
	return Math.round((toTime(to) - toTime(from)) / DAY);
}

export function monthOf(date: string): string {
	return date.slice(0, 7);
}

export function addMonthsToMonth(month: string, count: number): string {
	const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + count;
	return `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}`;
}

export function lastDayOf(month: string): string {
	return toIso(toTime(`${addMonthsToMonth(month, 1)}-01`) - DAY);
}

/** 31 August plus six months is the last day of February. */
export function addMonths(date: string, count: number): string {
	const month = addMonthsToMonth(monthOf(date), count);
	const last = lastDayOf(month);
	const same = `${month}-${date.slice(8)}`;
	return same < last ? same : last;
}

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
	day: 'numeric',
	month: 'short',
	year: 'numeric',
	timeZone: 'UTC'
});
const MONTH_FORMAT = new Intl.DateTimeFormat('en-GB', {
	month: 'long',
	year: 'numeric',
	timeZone: 'UTC'
});

export function formatDate(date: string): string {
	return DATE_FORMAT.format(toTime(date));
}

export function formatMonth(month: string): string {
	return MONTH_FORMAT.format(toTime(`${month}-01`));
}
