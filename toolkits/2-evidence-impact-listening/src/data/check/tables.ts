import { range, type Source } from '../../lib/table';
import { blocksIn, numberColumns, repeatedHeadingRows, type Table } from './layout';
import { totalColsIn, totalRowsIn, type TotalCheck, totalChecksIn } from './totals';

interface Sheet {
	tables: Table[];
	/** Rows where the headings are printed again. */
	repeats: number[];
	totalRows: ReadonlySet<number>;
}

/** A file is read once, so its cells never change. Which row holds the headings can. */
const read = new WeakMap<Source['rows'], { shape: string; sheet: Sheet }>();

/** Reads the shape of every table in a sheet, and keeps it until the headings or names move. */
export function readTables(source: Source): Sheet {
	const shape = `${source.headingRow}:${source.labelCol}`;
	const known = read.get(source.rows);
	if (known?.shape === shape) return known.sheet;

	const blocks = blocksIn(source);
	const repeats = repeatedHeadingRows(source, blocks);
	const tables = blocks.map((block) => {
		const rows = range(block.firstRow, block.lastRow + 1).filter((row) => !repeats.includes(row));
		const table = { source, block, rows, numbers: numberColumns(source, block) };
		return { ...table, totals: totalRowsIn(table), totalCols: totalColsIn(table) };
	});
	const sheet = { tables, repeats, totalRows: new Set(tables.flatMap((t) => [...t.totals])) };
	read.set(source.rows, { shape, sheet });
	return sheet;
}

export function isTotalRow(source: Source, row: number): boolean {
	return readTables(source).totalRows.has(row);
}

export function isTotalCol(source: Source, col: number): boolean {
	return readTables(source).tables.some((table) => table.totalCols.has(col));
}

/** Every total in a file, compared with the cells it covers. */
export function checkTotals(source: Source): TotalCheck[] {
	return readTables(source).tables.flatMap(totalChecksIn);
}
