/** Checks data that comes from outside the running app: a saved file or the browser's storage. */
import { isDate, isMonth } from '../reviews/dates.js';
import { topicById } from '../rules/topics.js';
import { parseExportLog, type ExportLog } from './exchange-log.js';
import {
	EFFORT_LABELS,
	EMPTY_CHARITY,
	INCOME_LABELS,
	KIND_LABELS,
	LIMITS,
	STRUCTURE_LABELS,
	type CharityData,
	type Effort,
	type IncomeBand,
	type Item,
	type ItemKind,
	type Profile,
	type ReviewRecord,
	type Structure
} from './types.js';

export const FILE_FORMAT = 'board-toolkit/1';

const TEXTS = {
	title: 'Title',
	says: 'What it says',
	ownerRole: 'Owner role',
	location: 'Where it is kept'
};

export interface SavedCharity extends CharityData {
	exportLog: ExportLog;
}

export type ParseResult =
	/** `notes` has a line for each text that was cut and each review date that was left out. */
	{ ok: true; data: SavedCharity; notes: string[] } | { ok: false; error: string };

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isKeyOf<T extends object>(labels: T, value: unknown): value is keyof T {
	return (typeof value === 'string' || typeof value === 'number') && Object.hasOwn(labels, value);
}

function text(value: unknown, limit: number): string {
	return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

function wholeNumber(value: unknown, min: number, max: number): number | null {
	return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
		? value
		: null;
}

function parseProfile(value: unknown): Profile {
	if (!isRecord(value)) return { ...EMPTY_CHARITY.profile };
	return {
		name: text(value.name, LIMITS.name),
		number: text(value.number, LIMITS.number),
		purposes: text(value.purposes, LIMITS.purposes),
		structure: isKeyOf(STRUCTURE_LABELS, value.structure) ? (value.structure as Structure) : null,
		registered: typeof value.registered === 'boolean' ? value.registered : null,
		incomeBand: isKeyOf(INCOME_LABELS, value.incomeBand) ? (value.incomeBand as IncomeBand) : null
	};
}

function parseHistory(value: unknown): ReviewRecord[] {
	if (!Array.isArray(value)) return [];
	return value.flatMap((entry) =>
		isRecord(entry) &&
		isDate(entry.on) &&
		(entry.outcome === 'no-change' || entry.outcome === 'updated')
			? [{ on: entry.on, outcome: entry.outcome }]
			: []
	);
}

function parseItem(value: unknown): Item | null {
	if (!isRecord(value) || typeof value.id !== 'string' || !/^[\w-]{1,64}$/.test(value.id))
		return null;
	const title = text(value.title, LIMITS.title);
	if (!title || !isKeyOf(KIND_LABELS, value.kind)) return null;
	const topicId = typeof value.topicId === 'string' && topicById.has(value.topicId);
	return {
		id: value.id,
		kind: value.kind as ItemKind,
		title,
		topicId: topicId ? (value.topicId as string) : null,
		says: text(value.says, LIMITS.says),
		ownerRole: text(value.ownerRole, LIMITS.ownerRole),
		location: text(value.location, LIMITS.location),
		lastReviewedOn: isDate(value.lastReviewedOn) ? value.lastReviewedOn : null,
		reviewEveryMonths: wholeNumber(value.reviewEveryMonths, 1, LIMITS.reviewEveryMonths),
		effort: isKeyOf(EFFORT_LABELS, value.effort) ? (Number(value.effort) as Effort) : 1,
		plannedMonth: isMonth(value.plannedMonth) ? value.plannedMonth : null,
		onInductionPage: value.onInductionPage === true,
		history: parseHistory(value.history)
	};
}

const startsWithZero = ({ number }: Profile) => number.startsWith('0');

/**
 * An earlier version dropped the 0 and exported what was left as the charity's number. Only a
 * planned review names the charity. `zeroRefused` in what we save says that this has been done.
 */
const reviewsChanged = (log: ExportLog): ExportLog => ({
	...log,
	entries: log.entries.map((entry) =>
		entry.outline.kind === 'commitment' ? { ...entry, changed: true } : entry
	)
});

/** Refuses the whole file rather than drop an item without saying so. */
export function parseCharity(value: unknown): ParseResult {
	if (!isRecord(value) || value.format !== FILE_FORMAT) {
		return { ok: false, error: 'This is not a file saved by this tool.' };
	}
	if (!Array.isArray(value.items))
		return { ok: false, error: 'The file has no list of documents.' };
	if (value.items.length > LIMITS.items) {
		return { ok: false, error: `The file has more than ${LIMITS.items} documents.` };
	}
	const items: Item[] = [];
	const notes: string[] = [];
	for (const [index, entry] of value.items.entries()) {
		const item = parseItem(entry);
		if (!item) return { ok: false, error: `Document ${index + 1} in the file cannot be read.` };
		if (items.some((other) => other.id === item.id)) {
			return {
				ok: false,
				error: `Document ${index + 1} in the file is a repeat of an earlier one.`
			};
		}
		items.push(item);
		const given = entry as Record<string, unknown>;
		for (const [key, label] of Object.entries(TEXTS) as [keyof typeof TEXTS, string][]) {
			const full = given[key];
			if (typeof full === 'string' && full.trim().length > LIMITS[key])
				notes.push(`“${item.title}”: “${label}” was cut to ${LIMITS[key]} characters.`);
		}
		if (given.lastReviewedOn && !item.lastReviewedOn)
			notes.push(
				`“${item.title}”: the date of the last review cannot be read, so it was left blank.`
			);
		const lost = Array.isArray(given.history) ? given.history.length - item.history.length : 0;
		if (lost > 0)
			notes.push(`“${item.title}”: recorded reviews that cannot be read were left out: ${lost}.`);
	}
	const profile = parseProfile(value.profile);
	const exportLog = parseExportLog(value.exportLog);
	return {
		ok: true,
		data: {
			profile,
			items,
			monthlyCapacity:
				wholeNumber(value.monthlyCapacity, 1, LIMITS.monthlyCapacity) ??
				EMPTY_CHARITY.monthlyCapacity,
			exportLog:
				startsWithZero(profile) && !value.zeroRefused ? reviewsChanged(exportLog) : exportLog
		},
		notes
	};
}

export function parseCharityJson(json: string): ParseResult {
	try {
		return parseCharity(JSON.parse(json));
	} catch {
		return { ok: false, error: 'This is not a file saved by this tool.' };
	}
}

export function toJson(data: SavedCharity): string {
	const mark = startsWithZero(data.profile) ? { zeroRefused: true } : {};
	return JSON.stringify({ format: FILE_FORMAT, ...data, ...mark }, null, 2);
}

const checksumOf = (content: object) =>
	[...JSON.stringify(content)].reduce(
		(sum, char) => (Math.imul(sum, 31) + char.codePointAt(0)!) | 0,
		0
	);

/** The file for "Save a copy". Its checksum shows later whether somebody has edited it. */
export function toCopy(data: SavedCharity): string {
	const content = JSON.parse(toJson(data));
	return JSON.stringify({ ...content, checksum: checksumOf(content) }, null, 2);
}

/** What a copy says, or null if it was edited or comes from before copies had a checksum. */
export function readUnedited(copy: string): CharityData | null {
	const { checksum, ...content } = JSON.parse(copy);
	return checksum === checksumOf(content) ? content : null;
}
