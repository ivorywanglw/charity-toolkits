/**
 * Reads a CSV file and remembers where every cell sits in the text, so a figure can point back to
 * the exact characters it came from. PapaParse does not report cell positions, which is why this
 * small parser exists; the tests compare its output with PapaParse.
 */

export interface Cell {
	/** The value a spreadsheet would show. */
	value: string;
	/** Position of the cell's content in the decoded text, excluding surrounding quotes. */
	start: number;
	end: number;
}

export const MAX_BYTES = 1024 * 1024;
export const MAX_ROWS = 500;
export const MAX_COLUMNS = 60;

/** A problem the person can fix. The message is shown as it is. */
export class FileProblem extends Error {}

export function decode(bytes: Uint8Array): string {
	if (bytes.length === 0) throw new FileProblem('This file is empty.');
	if (bytes.length > MAX_BYTES) {
		throw new FileProblem(
			'This file is larger than 1 MB. Use a summary table of totals, not a list of records.'
		);
	}
	// Newer spreadsheets (.xlsx, .ods, .numbers) start with “PK”, and older Excel files with D0 CF.
	if ((bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) {
		throw new FileProblem(
			'This is a spreadsheet, not a CSV file. Open the sheet with your totals, choose File, then Save As (or Export), and pick CSV. In Excel, pick “CSV UTF-8”. Then add that file here.'
		);
	}
	if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
	if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
	if (bytes.includes(0)) {
		throw new FileProblem(
			'This does not look like a CSV file. Save your table as CSV and try again.'
		);
	}
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		// Excel's plain “CSV” option on Windows writes this older encoding.
		return new TextDecoder('windows-1252').decode(bytes);
	}
}

export function parse(text: string, delimiter: string): Cell[][] {
	const rows: Cell[][] = [];
	let row: Cell[] = [];
	let at = 0;

	while (at <= text.length) {
		const cell =
			text[at] === '"'
				? quotedCell(text, at, delimiter, rows.length)
				: plainCell(text, at, delimiter);
		row.push(cell.cell);
		at = cell.next;
		if (text[at] === delimiter) {
			at += 1;
			continue;
		}
		rows.push(row);
		row = [];
		if (at >= text.length) break;
		at += text[at] === '\r' && text[at + 1] === '\n' ? 2 : 1;
		if (at === text.length) break;
	}
	return rows;
}

function isBreak(char: string | undefined): boolean {
	return char === undefined || char === '\n' || char === '\r';
}

function plainCell(text: string, start: number, delimiter: string) {
	let end = start;
	while (!isBreak(text[end]) && text[end] !== delimiter) end += 1;
	return { cell: { value: text.slice(start, end), start, end }, next: end };
}

function quotedCell(text: string, open: number, delimiter: string, row: number) {
	let close = open + 1;
	for (;;) {
		close = text.indexOf('"', close);
		if (close === -1) {
			throw new FileProblem(`Row ${row + 1} has an opening quotation mark that is never closed.`);
		}
		if (text[close + 1] !== '"') break;
		close += 2;
	}
	const next = close + 1;
	if (!isBreak(text[next]) && text[next] !== delimiter) {
		throw new FileProblem(`Row ${row + 1} has text after a closing quotation mark.`);
	}
	const start = open + 1;
	return {
		cell: { value: text.slice(start, close).replaceAll('""', '"'), start, end: close },
		next
	};
}

/** Picks the separator that splits the opening rows most evenly. */
export function detectDelimiter(text: string): string {
	let best = { delimiter: ',', score: 0 };
	for (const delimiter of [',', ';', '\t', '|']) {
		let rows: Cell[][];
		try {
			rows = parse(text, delimiter);
		} catch {
			continue;
		}
		const widths = rows.slice(0, 50).map((row) => row.length);
		const counts = new Map<number, number>();
		for (const width of widths) if (width > 1) counts.set(width, (counts.get(width) ?? 0) + 1);
		const score = Math.max(0, ...counts.values()) / widths.length;
		if (score > best.score) best = { delimiter, score };
	}
	return best.delimiter;
}

export function readCsv(text: string): Cell[][] {
	const rows = parse(text, detectDelimiter(text));
	while (rows.at(-1)?.every((cell) => cell.value.trim() === '')) rows.pop();
	if (rows.length === 0) throw new FileProblem('This file has no rows with anything in them.');
	if (rows.length > MAX_ROWS) {
		throw new FileProblem(
			`This file has ${rows.length.toLocaleString('en-GB')} rows. This tool works from summary tables of up to ${MAX_ROWS} rows. If each row is one person, add the rows up in your spreadsheet first and save only the totals.`
		);
	}
	const columns = Math.max(...rows.map((row) => row.length));
	if (columns > MAX_COLUMNS) {
		throw new FileProblem(
			`This file has ${columns} columns. The most this tool can read is ${MAX_COLUMNS}.`
		);
	}
	return rows;
}

/** Converts a JavaScript string position to a count of characters, which is what Python uses. */
export function codePoints(text: string, position: number): number {
	let count = 0;
	for (let i = 0; i < position; i += 1) {
		const unit = text.charCodeAt(i);
		if (unit < 0xdc00 || unit > 0xdfff) count += 1;
	}
	return count;
}
