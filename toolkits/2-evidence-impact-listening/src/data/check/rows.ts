import {
	cellName,
	columnCount,
	columnLetter,
	range,
	type CellRef,
	type Source
} from '../../lib/table';
import { readDate } from './dates';
import { readAgeBand } from './groups';
import { blanksUnderGroups, rows as rowNames, type Table } from './layout';
import { guessMeasure } from './measures';
import { list, plain, reading, textAt, type Problem } from './problem';

export function checkRows(table: Table): Problem[] {
	const rows = table.rows.filter((row) => !table.totals.has(row));
	return [
		...checkRepeats(table, rows),
		...checkSimilarNames(table.source, rows),
		...checkPeopleAgainstVisits(table, rows)
	];
}

/** The same row twice, or the same activity and month twice with different numbers. */
function checkRepeats(table: Table, rows: number[]): Problem[] {
	const { source, numbers } = table;
	if (numbers.length === 0) return [];
	const words = range(0, columnCount(source)).filter((col) => !numbers.includes(col));
	const under = new Set(blanksUnderGroups(table).map(({ col }) => col));
	const group = new Map<number, string>();
	const names = new Map<string, number[]>();
	for (const row of rows) {
		if (!numbers.some((col) => reading(source, row, col).kind === 'number')) continue;
		const key = words
			.map((col) => {
				const text = textAt(source, row, col).toLowerCase();
				if (text !== '') group.set(col, text);
				return under.has(col) ? (group.get(col) ?? '') : text;
			})
			.join('|');
		if (key.replaceAll('|', '') === '') continue;
		names.set(key, [...(names.get(key) ?? []), row]);
	}

	const problems: Problem[] = [];
	for (const same of names.values()) {
		if (same.length < 2) continue;
		const byNumbers = new Map<string, number[]>();
		for (const row of same) {
			const key = numbers.map((col) => textAt(source, row, col)).join('|');
			byNumbers.set(key, [...(byNumbers.get(key) ?? []), row]);
		}
		const cells = (found: number[]) => found.map((row) => ({ row, col: source.labelCol }));
		for (const copies of byNumbers.values()) {
			if (copies.length < 2) continue;
			problems.push({
				code: 'copied_row',
				level: 'check',
				message: `${capital(rowNames(copies))} are the same, name and numbers. If one is a copy, delete it, because a total would count it twice.`,
				cells: cells(copies)
			});
		}
		if (byNumbers.size > 1) {
			problems.push({
				code: 'same_name_twice',
				level: 'check',
				message: `“${textAt(source, same[0]!, source.labelCol)}” is in ${rowNames(same)} with different numbers. Check whether one replaces the other or both count.`,
				cells: cells(same)
			});
		}
	}
	return problems;
}

/** “Lunch club” and “Luncheon club” are left alone. Only case, spacing, plurals and one-letter slips match. */
function checkSimilarNames(source: Source, rows: number[]): Problem[] {
	const names = new Map<string, CellRef>();
	for (const row of rows) {
		const text = textAt(source, row, source.labelCol);
		if (text === '' || readDate(text).kind !== 'none' || readAgeBand(text)) continue;
		if (!names.has(text)) names.set(text, { row, col: source.labelCol });
	}
	const entries = [...names];
	const problems: Problem[] = [];
	for (let i = 0; i < entries.length; i += 1) {
		for (let j = i + 1; j < entries.length; j += 1) {
			const [[a, refA], [b, refB]] = [entries[i]!, entries[j]!];
			if (!nearlySame(plain(a), plain(b))) continue;
			problems.push({
				code: 'similar_names',
				level: 'check',
				message: `“${a}” in ${cellName(refA)} and “${b}” in ${cellName(refB)} are spelled almost the same. If they are one thing, use one spelling.`,
				cells: [refA, refB]
			});
		}
	}
	return problems;
}

export function nearlySame(a: string, b: string): boolean {
	if (a === b) return true;
	const [wordsA, wordsB] = [a.split(' '), b.split(' ')];
	if (wordsA.length !== wordsB.length) return a.replaceAll(' ', '') === b.replaceAll(' ', '');
	const different = wordsA.flatMap((word, i) => (word === wordsB[i] ? [] : [[word, wordsB[i]!]]));
	if (different.length !== 1) return false;
	const [x, y] = different[0]! as [string, string];
	// Short words and numbers differ by one character for good reasons: “Year 7” and “Year 8”.
	if (Math.min(x.length, y.length) < 5 || /\d/.test(x + y) || x[0] !== y[0]) return false;
	return oneSlipApart(x, y);
}

/** One letter added, missing, changed or swapped with its neighbour. */
function oneSlipApart(a: string, b: string): boolean {
	if (Math.abs(a.length - b.length) > 1) return false;
	let i = 0;
	while (i < a.length && a[i] === b[i]) i += 1;
	const [restA, restB] = [a.slice(i), b.slice(i)];
	return (
		restA.slice(1) === restB.slice(1) ||
		restA.slice(1) === restB ||
		restA === restB.slice(1) ||
		(restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2))
	);
}

/** There cannot be more different people than visits, or more new people than people. */
function checkPeopleAgainstVisits({ source, block, numbers }: Table, rows: number[]): Problem[] {
	const columns = numbers.map((col) => {
		const heading = textAt(source, block.headingRow, col);
		const guess = guessMeasure(heading);
		const isNew = /\b(new|first[ -]time)\b/i.test(heading);
		return { col, heading, isNew, ...guess };
	});
	const only = <T>(found: T[]) => (found.length === 1 ? found[0] : undefined);
	const people = only(
		columns.filter((c) => c.measure === 'people' && !c.isNew && c.adding === 'people')
	);
	const visits = only(
		columns.filter((c) => c.measure === 'attendances' && !c.isNew && c.adding === 'yes')
	);
	const fresh = only(columns.filter((c) => c.measure === 'people' && c.isNew));
	// “Attendances” and “Referrals” both count events, but only the first covers the same people.
	const comparable =
		visits && /attend|visit|footfall|sign[ -]?in|check[ -]?in/i.test(visits.heading);

	const problems: Problem[] = [];
	const compare = (
		small: (typeof columns)[number] | undefined,
		large: (typeof columns)[number] | undefined,
		says: string
	) => {
		if (!small || !large) return;
		const wrong = rows.filter((row) => {
			const [s, l] = [reading(source, row, small.col), reading(source, row, large.col)];
			return s.kind === 'number' && l.kind === 'number' && s.value > l.value;
		});
		if (wrong.length === 0) return;
		problems.push({
			code: 'more_people_than_possible',
			level: 'check',
			message: `In ${rowNames(wrong)}, “${small.heading}” (column ${columnLetter(small.col)}) is higher than “${large.heading}” (column ${columnLetter(large.col)}). ${says} Check whether the numbers are in the wrong columns.`,
			cells: wrong.flatMap((row) => [
				{ row, col: small.col },
				{ row, col: large.col }
			])
		});
	};
	compare(
		people,
		comparable ? visits : undefined,
		'Each person attends at least once, so that cannot be right.'
	);
	compare(fresh, people, 'New people are part of all the people, so that cannot be right.');
	return problems;
}

const ATTRIBUTE: { what: string; pattern: RegExp }[] = [
	{ what: 'age', pattern: /^age( \(?(years|yrs)\)?| at .*)?$/i },
	{ what: 'gender', pattern: /^(gender|sex)( identity)?$/i },
	{ what: 'ethnicity', pattern: /^ethnic(ity| group| origin| background)$/i },
	{
		what: 'disability',
		pattern:
			/^(disab(ility|led)|((long[- ]term )?(health |medical )?conditions?)|diagnosis|support needs?)\??$/i
	},
	{ what: 'religion', pattern: /^(religion|faith)( or belief)?$/i },
	{ what: 'sexual orientation', pattern: /^sexual(ity| orientation)$/i },
	{ what: 'home postcode', pattern: /^(home )?post ?code$/i },
	{
		what: 'nationality',
		pattern: /^(nationality|country of birth|first language|immigration status)$/i
	}
];
const PERSON_ID =
	/^((client|participant|member(ship)?|beneficiary|service user|person|case|learner|pupil|user) ?(id|no\.?|number|ref(erence)?|code)|initials|urn|uln|upn)$/i;
const PERSON =
	/^(attendee|participant|client|member|beneficiary|service user|volunteer|learner|pupil|young person|child)$/i;
const REFERENCE = /^(ref(erence)?\.?|id|code|no\.?|#)$/i;
/** “P001”, “MW-12” or “7”. */
const CODE = /^[a-z]{0,4}[-/ ]?\d{1,6}$/i;
const PRESENT = /^(yes|no|y|n|x|p|a|[01]|true|false|present|absent|attended|dna|✓|✔|✗|✘)?$/i;
const ATTENDED = /^(attend(ed|ance)?|present|came|turned up|signed in|here)\??$/i;

/**
 * Removing names does not make a list of people safe. A row for each person, with an age and a
 * gender, is still personal data, so this looks at the shape of the table and not only for names.
 */
export function checkOneRowPerPerson(table: Table): Problem[] {
	const { source, block, numbers } = table;
	const rows = table.rows.filter((row) => !table.totals.has(row));
	const cols = range(0, columnCount(source));
	const heading = (col: number) => textAt(source, block.headingRow, col);
	const values = (col: number) => rows.map((row) => textAt(source, row, col)).filter(Boolean);
	const eachDifferent = (col: number) => {
		const all = values(col);
		return all.length > 0 && new Set(all).size === all.length;
	};

	const attributes = cols.flatMap((col) => {
		const found = ATTRIBUTE.find(({ pattern }) => pattern.test(heading(col)));
		return found && values(col).length > 0 ? [{ col, what: found.what }] : [];
	});
	const singleAges = attributes.some(
		({ col, what }) => what === 'age' && values(col).every((v) => /^\d{1,3}$/.test(v) && +v <= 120)
	);
	// “Participant number” over 12, 40 and 25 is a count. Over 1, 2 and 3, or 20418, it is a reference.
	const couldBeCounts = (col: number) =>
		/ (number|no\.?)$/i.test(heading(col)) &&
		attributes.length === 0 &&
		values(col).every((v, i) => /^\d{1,3}$/.test(v) && (rows.length === 1 || +v !== i + 1));
	const isPerson = (col: number) => PERSON.test(heading(col)) && eachDifferent(col);
	const ids = cols.filter(
		(col) =>
			(PERSON_ID.test(heading(col)) && eachDifferent(col) && !couldBeCounts(col)) ||
			// “Participant” over 12, 25 and 40 counts people. Over P001 and P002, or 1, 2 and 3, it lists them.
			(isPerson(col) &&
				values(col).every((v) => CODE.test(v)) &&
				values(col).every((v, i) => /[a-z]/i.test(v) || +v === i + 1))
	);
	const names = cols.filter(
		(col) =>
			(isPerson(col) || (/^names?$/i.test(heading(col)) && eachDifferent(col))) &&
			values(col).every((v) => !/\d/.test(v))
	);
	// “Ref” can number anything, so it lists people only beside details about them and no counts.
	const hasReferences = cols.some(
		(col) => REFERENCE.test(heading(col)) && values(col).length > 1 && eachDifferent(col)
	);
	// A register: a tick for each date, or one column that says who came.
	const dates = cols.filter((col) => readDate(heading(col)).kind !== 'none');
	const isTicks = (col: number) =>
		values(col).length > 0 && values(col).every((v) => PRESENT.test(v));
	const isRegister =
		names.length > 0 &&
		(cols.some((col) => ATTENDED.test(heading(col)) && isTicks(col)) ||
			(dates.length > 1 && dates.every(isTicks)));
	const attributeCols = attributes.map(({ col }) => col);
	const counts = numbers.filter(
		(col) =>
			!attributeCols.includes(col) &&
			!ids.includes(col) &&
			guessMeasure(heading(col)).measure === 'people'
	);

	// “Gender, Age group, People” is a table of totals, because a column says how many people.
	const listsPeople =
		counts.length === 0 &&
		(isRegister ||
			(singleAges && (attributes.length > 1 || names.length > 0)) ||
			(ids.length > 0 && (rows.length > 1 || attributes.length > 0)) ||
			(names.length > 0 && attributes.length > 0) ||
			(hasReferences && attributes.length > 0 && numbers.length === 0) ||
			attributes.length > 2);
	if (!listsPeople) return [];
	const cells = [...new Set([...names, ...ids, ...attributeCols])].map((col) => ({
		row: block.headingRow,
		col
	}));
	return [
		{
			code: 'one_row_per_person',
			level: 'stop',
			message: `Each row looks like one person (${cells.length === 1 ? 'column' : 'columns'} ${list(
				cells.map(({ col }) => columnLetter(col)),
				5
			)}). Even without names, that can identify someone. In your spreadsheet, count the people in each group and save only the totals.`,
			cells
		}
	];
}

function capital(text: string): string {
	return text[0]!.toUpperCase() + text.slice(1);
}
