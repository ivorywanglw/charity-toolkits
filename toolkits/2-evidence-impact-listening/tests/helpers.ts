import { readCsv } from '../src/lib/csv';
import type { BreakdownFigure, Measure, PairFigure, TotalFigure } from '../src/lib/figures';
import { emptyProject, type Project } from '../src/lib/project';
import { guessHeadingRow, guessLabelCol } from '../src/data/check';
import type { CellRef, Source } from '../src/lib/table';

export function source(text: string, id = 's1'): Source {
	const rows = readCsv(text);
	const headingRow = guessHeadingRow(rows);
	const labelCol = guessLabelCol(rows, headingRow);
	return { id, name: `${id}.csv`, sha256: 'a'.repeat(64), text, rows, headingRow, labelCol };
}

/** Turns “B2:B4” into cell positions. */
export function cells(range: string): CellRef[] {
	const at = (name: string) => ({ col: name.charCodeAt(0) - 65, row: Number(name.slice(1)) - 1 });
	const [from, to = from] = range.split(':').map((name) => at(name)) as [CellRef, CellRef?];
	const result: CellRef[] = [];
	for (let row = from.row; row <= to.row; row += 1) {
		for (let col = from.col; col <= to.col; col += 1) result.push({ row, col });
	}
	return result;
}

export const total = (
	id: string,
	range: string,
	measure: Measure = 'people',
	sourceId = 's1'
): TotalFigure => ({
	id,
	label: id,
	kind: 'total',
	measure,
	sourceId,
	cells: cells(range)
});

export const breakdown = (
	id: string,
	range: string,
	measure: Measure = 'people',
	sourceId = 's1'
): BreakdownFigure => ({
	id,
	label: id,
	kind: 'breakdown',
	measure,
	sourceId,
	cells: cells(range)
});

export const share = (
	id: string,
	partId: string,
	wholeId: string,
	kind: PairFigure['kind'] = 'share'
): PairFigure => ({
	id,
	label: id,
	kind,
	partId,
	wholeId
});

export function project(parts: Partial<Project>): Project {
	return { ...emptyProject(), organisation: 'Elm Street Centre', ...parts };
}
