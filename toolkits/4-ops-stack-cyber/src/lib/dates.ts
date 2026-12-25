/** Dates are plain ISO days (2027-03-31) in the user's own time zone. No times are kept. */

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isIsoDate(value: string): boolean {
	const match = ISO_DAY.exec(value);
	if (!match) return false;
	const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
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

/** Reads the date formats UK spreadsheets use. Returns null when it is not a real day. */
export function parseUkDate(value: string): string | null {
	const text = value.trim();
	if (isIsoDate(text)) return text;
	const match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(text);
	if (!match) return null;
	const year = match[3]!.length === 2 ? `20${match[3]}` : match[3];
	const iso = `${year}-${pad(Number(match[2]))}-${pad(Number(match[1]))}`;
	return isIsoDate(iso) ? iso : null;
}
