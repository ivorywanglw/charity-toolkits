/** Reads and writes the document list as CSV, so that a charity can start from the list it has. */
import Papa from 'papaparse';
import { isDate } from '../reviews/dates.js';
import { TOPICS, topicById } from '../rules/topics.js';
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
	'Effort (1 to 3)'
] as const;
type Column = (typeof COLUMNS)[number];

export interface CsvResult {
	items: Item[];
	/** One line for each row that was left out or changed, for the person to read. */
	notes: string[];
}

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

export function readCsv(
	csv: string,
	existing: Item[],
	newId: () => string = () => crypto.randomUUID()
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
		const cell = (column: Column) => (row[normalise(column)] ?? '').trim();
		// Row 1 is the header.
		const where = `Row ${index + 2}`;
		const title = cell('Title').slice(0, LIMITS.title);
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

		const kind: ItemKind = byLabel(KIND_LABELS, cell('Type')) ?? 'policy';
		if (cell('Type') && !byLabel(KIND_LABELS, cell('Type')))
			notes.push(
				`${where}: type “${cell('Type')}” is not known, so it was added as a board policy.`
			);

		const topicId = byLabel(topics, cell('Topic'));
		if (cell('Topic') && !topicId)
			notes.push(`${where}: topic “${cell('Topic')}” is not known, so none was set.`);

		const lastReviewedOn = parseCsvDate(cell('Last reviewed'));
		if (cell('Last reviewed') && !lastReviewedOn)
			notes.push(`${where}: the date “${cell('Last reviewed')}” was not read. Use 31/03/2027.`);

		const months = cell('Review every (months)');
		const validMonths = /^\d{1,3}$/.test(months) && Number(months) >= 1 && Number(months) <= 120;
		if (months && !validMonths)
			notes.push(`${where}: “${months}” is not a number of months from 1 to 120.`);
		if (!validMonths) guessedIntervals += 1;
		const suggested = (topicId && topicById.get(topicId)?.reviewEveryMonths) || 24;

		let ownerRole = cell('Owner role').slice(0, LIMITS.ownerRole);
		const personal = personalDataIn(ownerRole);
		if (personal) {
			notes.push(`${where}: the owner looks like ${personal}, so it was left blank. Use a role.`);
			ownerRole = '';
		}

		const effort = Number(cell('Effort (1 to 3)'));
		taken.add(normalise(title));
		items.push({
			id: newId(),
			kind,
			title,
			topicId,
			says: cell('What it says').slice(0, LIMITS.says),
			ownerRole,
			location: cell('Where it is kept').slice(0, LIMITS.location),
			lastReviewedOn,
			reviewEveryMonths: validMonths ? Number(months) : suggested,
			effort: (effort === 2 || effort === 3 ? effort : 1) as Effort,
			plannedMonth: null,
			onInductionPage: kind !== 'resource',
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
				item.reviewEveryMonths ?? '',
				item.effort
			])
		},
		// A cell that starts with = or + could run as a formula in a spreadsheet.
		{ escapeFormulae: true }
	);
}
