import { isDate } from '../reviews/dates.js';

/**
 * What we remember of the records that the charity exported, so that a later file can point back
 * to them. It holds nothing that comes from a document's words, not even a hash: a title is short
 * enough to guess, and a deleted document must not live on in here.
 */
export interface ExportLog {
	/** The id of the "register" source, the same in every export. */
	sourceId: string | null;
	/** When the last export was made, to tell which of two logs is the newer one. */
	exportedAt: string | null;
	entries: ExportLogEntry[];
}

export interface ExportLogEntry {
	/** `<item id>/<kind of record>` */
	key: string;
	itemId: string;
	/** The id of the last version. */
	id: string;
	supersedes: string | null;
	state: 'proposed' | 'confirmed' | 'withdrawn';
	/** A role. */
	confirmedBy: string | null;
	confirmedAt: string | null;
	/** Whether the charity's data has changed since, so that the next file needs a new version. */
	changed: boolean;
	outline: Outline;
}

/** The parts of a record that hold no words the charity typed. */
export type Outline =
	| { kind: 'statement'; attribute: string }
	/** `round` is how many reviews the document had when this one was planned. */
	| { kind: 'commitment'; round: number }
	| { kind: 'chain_event'; event_date: string; commitment_id: string };

export const EMPTY_LOG: ExportLog = { sourceId: null, exportedAt: null, entries: [] };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null;
const isId = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);
const isShort = (value: unknown): value is string =>
	typeof value === 'string' && value.trim() !== '' && value.length <= 100;
const isTime = (value: unknown): value is string =>
	typeof value === 'string' && !Number.isNaN(Date.parse(value)) && value.includes('T');

function parseOutline(value: unknown): Outline | null {
	if (!isObject(value)) return null;
	const { kind, attribute, round, event_date, commitment_id } = value;
	if (
		kind === 'statement' &&
		typeof attribute === 'string' &&
		/^governance\.[a-z_]+$/.test(attribute)
	)
		return { kind, attribute };
	if (kind === 'commitment' && Number.isInteger(round) && Number(round) >= 0)
		return { kind, round: Number(round) };
	if (kind === 'chain_event' && isDate(event_date) && isId(commitment_id))
		return { kind, event_date, commitment_id };
	return null;
}

function parseEntry(value: unknown): ExportLogEntry | null {
	if (!isObject(value)) return null;
	const { key, itemId, id, supersedes, state, confirmedBy, confirmedAt } = value;
	const outline = parseOutline(value.outline);
	const confirmed = isShort(confirmedBy) && isTime(confirmedAt);
	if (
		!outline ||
		!isShort(key) ||
		!isShort(itemId) ||
		!isId(id) ||
		!(supersedes === null || isId(supersedes)) ||
		!(state === 'confirmed' ? confirmed : state === 'proposed' || state === 'withdrawn')
	)
		return null;
	return {
		key,
		itemId,
		id,
		supersedes,
		state: state as ExportLogEntry['state'],
		confirmedBy: confirmed ? confirmedBy : null,
		confirmedAt: confirmed ? confirmedAt : null,
		changed: value.changed !== false,
		outline
	};
}

/** A damaged log only loses the link to earlier exports, so it is dropped rather than refused. */
export function parseExportLog(value: unknown): ExportLog {
	if (!isObject(value) || !Array.isArray(value.entries) || !isId(value.sourceId))
		return structuredClone(EMPTY_LOG);
	const entries = value.entries.map(parseEntry);
	if (!entries.every((entry) => entry !== null)) return structuredClone(EMPTY_LOG);
	const exportedAt = isTime(value.exportedAt) ? value.exportedAt : null;
	return { sourceId: value.sourceId, exportedAt, entries };
}
