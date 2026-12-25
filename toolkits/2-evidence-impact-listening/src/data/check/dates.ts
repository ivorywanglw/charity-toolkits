/**
 * Reads the dates and periods charities write in tables: “3/4/26”, “Apr-26”, “Q1 2026/27”.
 *
 * UK order (day first) is assumed for one date on its own. Whether a whole column agrees with that
 * is checked in periods.ts, because one date cannot show it.
 */

/** A stretch of days, both ends included, as ISO dates. */
export interface Span {
	from: string;
	to: string;
	grain: 'day' | 'month' | 'quarter' | 'year';
}

export type DateReading =
	| { kind: 'date'; span: Span; /** Day and month could be swapped. */ swappable: boolean }
	/** A date with something wrong that a person has to settle. */
	| { kind: 'unclear'; why: 'impossible' | 'month_first' | 'no_year' | 'which_quarter' }
	| { kind: 'none' };

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH =
	'(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const WEEKDAY = /^(mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?|sun)(day)?,?\s+/i;

const ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ]\d{1,2}:\d{2}.*)?$/;
const NUMERIC = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?:\s+\d{1,2}:\d{2}.*)?$/;
const DAY_MONTH_YEAR = new RegExp(
	`^(\\d{1,2})(?:st|nd|rd|th)?[\\s-]+(?:of\\s+)?${MONTH}\\.?,?[\\s-]+'?(\\d{4}|\\d{2})$`,
	'i'
);
const MONTH_DAY_YEAR = new RegExp(
	`^${MONTH}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})$`,
	'i'
);
const MONTH_YEAR = new RegExp(`^${MONTH}\\.?[\\s/-]*'?(\\d{4}|\\d{2})$`, 'i');
const DAY_MONTH = new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?[\\s-]+${MONTH}\\.?$`, 'i');
const MONTH_ONLY = new RegExp(`^${MONTH}\\.?$`, 'i');
const ISO_MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const SPLIT_YEAR = /^(?:fy\s*)?(\d{4})\s*[/–-]\s*(\d{4}|\d{2})$/i;
const QUARTER =
	/^(?:q|quarter\s*)([1-4])(?:[\s,/-]+(?:fy\s*)?(\d{4}|\d{2})(?:\s*[/–-]\s*(\d{4}|\d{2}))?)?$/i;

export function readDate(value: string): DateReading {
	const text = value.trim().replace(WEEKDAY, '');
	let m: RegExpExecArray | null;

	if ((m = ISO.exec(text))) return day(+m[1]!, +m[2]!, +m[3]!, false);
	if ((m = NUMERIC.exec(text))) {
		const [first, second, y] = [+m[1]!, +m[2]!, year(m[3]!)];
		if (second > 12 && first <= 12) {
			return day(y, first, second, false).kind === 'date'
				? { kind: 'unclear', why: 'month_first' }
				: { kind: 'unclear', why: 'impossible' };
		}
		return day(y, second, first, first <= 12 && first !== second);
	}
	if ((m = DAY_MONTH_YEAR.exec(text))) return day(year(m[3]!), month(m[2]!), +m[1]!, false);
	if ((m = MONTH_DAY_YEAR.exec(text))) return day(+m[3]!, month(m[1]!), +m[2]!, false);
	if ((m = MONTH_YEAR.exec(text))) return months(year(m[2]!), month(m[1]!), 1, 'month');
	if ((m = ISO_MONTH.exec(text))) return months(+m[1]!, +m[2]!, 1, 'month');
	if (DAY_MONTH.test(text) || MONTH_ONLY.test(text)) return { kind: 'unclear', why: 'no_year' };
	if ((m = SPLIT_YEAR.exec(text)) && follows(m[1]!, m[2]!)) return months(+m[1]!, 4, 12, 'year');
	if ((m = QUARTER.exec(text))) {
		// “Q1 2026/27” is April to June. “Q1 2026” could be January or April.
		if (!m[2] || !m[3] || !follows(m[2], m[3])) return { kind: 'unclear', why: 'which_quarter' };
		const quarter = +m[1]!;
		const start = year(m[2]) + (quarter === 4 ? 1 : 0);
		return months(start, quarter === 4 ? 1 : 1 + quarter * 3, 3, 'quarter');
	}
	return { kind: 'none' };
}

/** 1 to 12 for a month written on its own or with a year, otherwise null. */
export function monthOf(value: string): number | null {
	const text = value.trim();
	const m = MONTH_ONLY.exec(text) ?? MONTH_YEAR.exec(text);
	if (m) return month(m[1]!);
	const iso = ISO_MONTH.exec(text);
	return iso ? +iso[2]! : null;
}

/** 1 to 4 for a quarter, with or without a year, otherwise null. */
export function quarterOf(value: string): number | null {
	const m = QUARTER.exec(value.trim());
	return m ? +m[1]! : null;
}

function month(name: string): number {
	return MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
}

function year(text: string): number {
	return text.length === 4 ? +text : 2000 + +text;
}

function follows(first: string, second: string): boolean {
	return (year(first) + 1) % 100 === +second % 100;
}

function day(y: number, m: number, d: number, swappable: boolean): DateReading {
	const date = new Date(Date.UTC(y, m - 1, d));
	const real = m >= 1 && m <= 12 && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
	if (!real) return { kind: 'unclear', why: 'impossible' };
	const iso = date.toISOString().slice(0, 10);
	return { kind: 'date', span: { from: iso, to: iso, grain: 'day' }, swappable };
}

function months(y: number, m: number, count: number, grain: Span['grain']): DateReading {
	const iso = (date: number) => new Date(date).toISOString().slice(0, 10);
	return {
		kind: 'date',
		span: { from: iso(Date.UTC(y, m - 1, 1)), to: iso(Date.UTC(y, m - 1 + count, 0)), grain },
		swappable: false
	};
}
