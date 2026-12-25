/** Reads and writes the document list as CSV, so that a charity can start from the list it has. */
import Papa from 'papaparse';
import { newId as randomId } from '../new-id.js';
import { isDate } from '../reviews/dates.js';
import { TOPICS, topicById } from '../rules/topics.js';
import { lowerFirst } from '../ui/text.js';
import { personalDataIn } from './personal-data.js';
import { KIND_LABELS, LIMITS, type Effort, type Item, type ItemKind } from './types.js';

const COLUMNS = [
	'Title',
	'Type',
	'Topic',
	'What it says',
	'Owner role',
	'Where it is kept',
	'Last reviewed',
	'Review every (months)',
	'Effort (1 to 3)',
	'On the induction page'
] as const;
type Column = (typeof COLUMNS)[number];

export interface CsvResult {
	items: Item[];
	/** One line for each row that was left out or changed, for the person to read. */
	notes: string[];
}

/** What the review column says for a document that needs no regular review. */
const NO_REVIEW = 'none';

const normalise = (text: string) => text.trim().toLowerCase();

/** Accepts 2027-03-31 and the UK's 31/03/2027. */
export function parseCsvDate(text: string): string | null {
	const uk = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
	const date = uk ? `${uk[3]}-${uk[2]!.padStart(2, '0')}-${uk[1]!.padStart(2, '0')}` : text.trim();
	return isDate(date) ? date : null;
}

function byLabel<K extends string>(labels: Record<K, string>, text: string): K | null {
	const wanted = normalise(text);
	const keys = Object.keys(labels) as K[];
	return keys.find((key) => normalise(labels[key]) === wanted || key === wanted) ?? null;
}

/** Excel's plain "CSV" is saved as Windows-1252, where “£” and “’” are not valid UTF-8. */
export function decodeCsv(bytes: ArrayBuffer): string {
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		return new TextDecoder('windows-1252').decode(bytes);
	}
}

export function readCsv(
	csv: string,
	existing: Item[],
	today: string,
	newId: () => string = randomId
): CsvResult {
	const parsed = Papa.parse<Record<string, string>>(csv.replace(/^\uFEFF/, ''), {
		header: true,
		skipEmptyLines: 'greedy',
		transformHeader: normalise
	});
	if (!parsed.meta.fields?.includes('title')) {
		return { items: [], notes: ['The file needs a column called “Title”. Nothing was added.'] };
	}

	const taken = new Set(existing.map((item) => normalise(item.title)));
	const topics = Object.fromEntries(TOPICS.map((topic) => [topic.id, topic.title]));
	const items: Item[] = [];
	const notes: string[] = [];
	let guessedIntervals = 0;

	for (const [index, row] of parsed.data.entries()) {
		const cell = (column: Column) =>
			// writeCsv puts an apostrophe before a formula character. Take it off again.
			(row[normalise(column)] ?? '').trim().replace(/^'(?=[=+\-@])/, '');
		// Row 1 is the header.
		const where = `Row ${index + 2}`;
		const cut = (column: Column, limit: number) => {
			const text = cell(column);
			if (text.length > limit) notes.push(`${where}: “${column}” was cut to ${limit} characters.`);
			return text.slice(0, limit).trim();
		};
		const title = cut('Title', LIMITS.title);
		if (!title) {
			notes.push(`${where}: left out, because it has no title.`);
			continue;
		}
		if (taken.has(normalise(title))) {
			notes.push(`${where}: left out, because “${title}” is already on the list.`);
			continue;
		}
		if (existing.length + items.length >= LIMITS.items) {
			notes.push(`${where} and after: left out, because the list is full.`);
			break;
		}

		const topicId = byLabel(topics, cell('Topic'));
		const known = byLabel(KIND_LABELS, cell('Type'));
		const kind: ItemKind =
			known ?? (topicId === 'governing-document' ? 'governing-document' : 'policy');
		if (cell('Type') && !known)
			notes.push(
				`${where}: type “${cell('Type')}” is not known, so it was added as a ${lowerFirst(KIND_LABELS[kind])}.`
			);

		if (cell('Topic') && !topicId)
			notes.push(`${where}: topic “${cell('Topic')}” is not known, so none was set.`);

		let lastReviewedOn = parseCsvDate(cell('Last reviewed'));
		if (cell('Last reviewed') && !lastReviewedOn)
			notes.push(`${where}: the date “${cell('Last reviewed')}” was not read. Use 31/03/2027.`);

		if (lastReviewedOn && lastReviewedOn > today) {
			notes.push(`${where}: the last review is in the future, so its date was left blank.`);
			lastReviewedOn = null;
		}

		const months = cell('Review every (months)');
		const noReview = normalise(months) === NO_REVIEW;
		const validMonths = /^\d{1,3}$/.test(months) && Number(months) >= 1 && Number(months) <= 120;
		if (months && !validMonths && !noReview)
			notes.push(`${where}: “${months}” is not a number of months from 1 to 120.`);
		if (!validMonths && !noReview) guessedIntervals += 1;
		const suggested = (topicId && topicById.get(topicId)?.reviewEveryMonths) || 24;

		let ownerRole = cut('Owner role', LIMITS.ownerRole);
		const personal = personalDataIn(ownerRole);
		if (personal) {
			notes.push(`${where}: the owner looks like ${personal}, so it was left blank. Use a role.`);
			ownerRole = '';
		}
		let says = cut('What it says', LIMITS.says);
		const personalSays = personalDataIn(says);
		if (personalSays) {
			notes.push(`${where}: what it says holds ${personalSays}, so it was left blank.`);
			says = '';
		}

		const effort = Number(cell('Effort (1 to 3)'));
		taken.add(normalise(title));
		items.push({
			id: newId(),
			kind,
			title,
			topicId,
			says,
			ownerRole,
			location: cut('Where it is kept', LIMITS.location),
			lastReviewedOn,
			reviewEveryMonths: noReview ? null : validMonths ? Number(months) : suggested,
			effort: (effort === 2 || effort === 3 ? effort : 1) as Effort,
			plannedMonth: null,
			onInductionPage: kind !== 'resource' && normalise(cell('On the induction page')) !== 'no',
			history: []
		});
	}
	if (guessedIntervals > 0) {
		notes.push(
			`${guessedIntervals} had no review interval, so we suggested one. Check them in the list.`
		);
	}
	return { items, notes };
}

export function writeCsv(items: Item[]): string {
	return Papa.unparse(
		{
			fields: [...COLUMNS],
			data: items.map((item) => [
				item.title,
				KIND_LABELS[item.kind],
				item.topicId ? (topicById.get(item.topicId)?.title ?? '') : '',
				item.says,
				item.ownerRole,
				item.location,
				item.lastReviewedOn ?? '',
				item.reviewEveryMonths ?? NO_REVIEW,
				item.effort,
				item.onInductionPage ? 'yes' : 'no'
			])
		},
		// A cell that starts with = or + could run as a formula in a spreadsheet.
		{ escapeFormulae: true }
	);
}
