import type { ExchangeRecord } from './exchange.js';

/** The last version of each record that the charity exported, by item and kind of record. */
export interface ExportLog {
	/** The id of the "register" source, the same in every export. */
	sourceId: string | null;
	entries: ExportLogEntry[];
}

export interface ExportLogEntry {
	/** `<item id>/<kind of record>` */
	key: string;
	itemId: string;
	record: ExchangeRecord;
	/** How many reviews the item had when this was exported, to tell "done" from "dropped". */
	reviewCount: number;
}

export const EMPTY_LOG: ExportLog = { sourceId: null, entries: [] };

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null;

/** A damaged log only loses the link to earlier exports, so it is dropped rather than refused. */
export function parseExportLog(value: unknown): ExportLog {
	if (!isObject(value) || !Array.isArray(value.entries)) return structuredClone(EMPTY_LOG);
	const sound = value.entries.every(
		(entry) =>
			isObject(entry) &&
			typeof entry.key === 'string' &&
			typeof entry.itemId === 'string' &&
			typeof entry.reviewCount === 'number' &&
			isObject(entry.record) &&
			typeof entry.record.id === 'string'
	);
	if (!sound) return structuredClone(EMPTY_LOG);
	return {
		sourceId: typeof value.sourceId === 'string' ? value.sourceId : null,
		entries: value.entries as ExportLogEntry[]
	};
}
