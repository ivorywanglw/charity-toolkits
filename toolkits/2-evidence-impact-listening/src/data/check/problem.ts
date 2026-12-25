import type { CellRef, Source } from '../../lib/table';
import { read, type Reading } from '../../lib/table';

export interface Problem {
	code: string;
	/**
	 * “stop”: the file should not be used as it is.
	 * “check”: a figure in the report could be wrong.
	 * “note”: worth knowing, and the figures still stand.
	 */
	level: 'stop' | 'check' | 'note';
	/** Shown as it is. It says what was found, what it does to a figure and what to do next. */
	message: string;
	cells: CellRef[];
}

/** Every module here works on plain strings, so it can be tested without a CSV file. */
export function textAt(source: Pick<Source, 'rows'>, row: number, col: number): string {
	return source.rows[row]?.[col]?.value.trim() ?? '';
}

export function reading(source: Pick<Source, 'rows'>, row: number, col: number): Reading {
	return read(source.rows[row]?.[col]?.value);
}

export function isEmptyRow(source: Pick<Source, 'rows'>, row: number): boolean {
	return (source.rows[row] ?? []).every((cell) => cell.value.trim() === '');
}

/** “B2”, “B2 and B5”, “B2, B5 and 4 more”. */
export function list(names: string[], most = 3): string {
	if (names.length <= most) {
		return names.length < 2
			? (names[0] ?? '')
			: `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
	}
	return `${names.slice(0, most - 1).join(', ')} and ${names.length - most + 1} more`;
}

/** Lower case, without punctuation, spare spaces or a plural “s”, so small slips still match. */
export function plain(text: string): string {
	return text
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/&/g, ' and ')
		.replace(/['’]/g, '')
		.replace(/[^\p{L}\p{N}%£+<>]+/gu, ' ')
		.trim()
		.split(' ')
		.map((word) => (word.length > 3 && /[^s]s$/.test(word) ? word.slice(0, -1) : word))
		.join(' ');
}
