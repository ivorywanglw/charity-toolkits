import { readCsv } from '../../src/lib/csv';
import { guessHeadingRow, guessLabelCol } from '../../src/data/check/headings';
import type { CellRef, Source } from '../../src/lib/table';

/** Opens invented CSV text the way the app does. */
export function open(text: string): Source {
	const rows = readCsv(text);
	const headingRow = guessHeadingRow(rows);
	return {
		id: 'invented',
		name: 'invented.csv',
		sha256: '',
		text,
		rows,
		headingRow,
		labelCol: guessLabelCol(rows, headingRow)
	};
}

/** “B2” to a cell, so tests read like the spreadsheet. */
export function at(...names: string[]): CellRef[] {
	return names.map((name) => ({ row: Number(name.slice(1)) - 1, col: name.charCodeAt(0) - 65 }));
}
