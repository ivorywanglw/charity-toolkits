import type { Source } from '../../lib/table';
import { checkCells } from './cells';
import { checkLayout } from './layout';
import { checkPeriods } from './periods';
import type { Problem } from './problem';
import { checkOneRowPerPerson, checkRows } from './rows';
import { totalProblems } from './totals';
import { readTables } from './tables';

export type { Problem } from './problem';
export { checkAdding, type AddingCheck } from './adding';
export { fullHeadings, headingRowFor, type Block, type Table } from './layout';
export { guessMeasure, type Guess } from './measures';
export { readDate, type DateReading, type Span } from './dates';
export { checkTotals, isTotalCol, isTotalRow, readTables } from './tables';
export type { TotalCheck } from './totals';
export { guessHeadingRow, guessLabelCol } from './headings';

const ORDER: Problem['level'][] = ['stop', 'check', 'note'];

/** Everything a person should look at before using this file, most serious first. */
export function checkFile(source: Source): Problem[] {
	const { tables, repeats } = readTables(source);
	const problems = [
		...tables.flatMap(checkOneRowPerPerson),
		...checkLayout(source, tables, repeats),
		...tables.flatMap((table) => [
			...checkCells(table),
			...totalProblems(table),
			...checkPeriods(table),
			...checkRows(table)
		])
	];
	return problems.sort((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level));
}

/** True when each row looks like one person, even without a name. Such a file should not be used. */
export function listsPeople(source: Source): boolean {
	return readTables(source).tables.some((table) => checkOneRowPerPerson(table).length > 0);
}
