import { checkTotals, readTables } from '../data/check';
import {
	breakdownRows,
	isProtected,
	type BreakdownFigure,
	type BreakdownRow,
	type Figure,
	type TotalFigure
} from './figures';
import type { Project } from './project';
import {
	add,
	cellAt,
	cellName,
	heading,
	mostHidden,
	rowLabel,
	readAt,
	type CellRef,
	type Source
} from './table';
import { cleanName, MOST_HIDDEN } from './versions';

/**
 * One table can split up rows of another: the areas that the boys and girls come from. A reader sees
 * that from the headings. When several sets of rows add up to the same number, this page cannot, so it
 * asks.
 */

interface Cells {
	sourceId: string;
	cells: CellRef[];
}

/** The rows of `whole` whose people `part` counts again. No rows means that it counts others. */
export interface Cover {
	part: Cells;
	whole: Cells;
	rows: CellRef[];
}

/** A figure that may count some rows of another table again. */
interface Part extends Cells {
	figure: BreakdownFigure | TotalFigure;
	rows: BreakdownRow[];
}

export interface CoverQuestion {
	key: string;
	part: Part;
	whole: BreakdownFigure;
	/** Rows of `whole` to choose from. */
	rows: BreakdownRow[];
	/** What the person said, or null when they still have to. */
	answer: CellRef[] | null;
}

/** With more rows than this, some of them nearly always add up to any other table. */
const MOST_ROWS = 14;

/** More tables than this could freeze the page, and nobody would answer so many questions well. */
const MOST_COVERS = 40;

const nameOf = ({ sourceId, cells }: Cells) => `${sourceId}:${cells.map(cellName).sort().join()}`;
export const coverKey = ({ part, whole }: { part: Cells; whole: Cells }) =>
	`${nameOf(part)}|${nameOf(whole)}`;

type Files = Pick<Project, 'sources' | 'earlier' | 'minimum'>;
const sourceIn = ({ sources, earlier }: Files, id: string) =>
	[...sources, ...earlier].find((source) => source.id === id)!;

/** Finds which tables split up others, as far as the numbers say, and what the person has to say. */
export function findCovers(
	project: Files & Pick<Project, 'published' | 'covers'>,
	chosen: Figure[]
): { known: Cover[]; questions: CoverQuestion[]; isTooMuch: boolean } {
	const sent = project.published.flatMap((report) => report.figures);
	const isNow = new Set(chosen.map(({ id }) => id));
	const wholes = new Map<string, BreakdownFigure>();
	const parts = new Map<string, Part>();
	for (const figure of [...chosen, ...sent]) {
		if (figure.kind === 'breakdown' && isProtected(figure)) {
			// The rows of the file say more than those that were merged for a funder.
			const name = nameOf(figure);
			if (!wholes.has(name) || (wholes.get(name)!.groups && !figure.groups)) {
				wholes.set(name, figure);
			}
		}
		if ((figure.kind !== 'breakdown' && figure.kind !== 'total') || !isProtected(figure)) continue;
		const part = partOf(figure, sourceIn(project, figure.sourceId));
		const before = parts.get(nameOf(part));
		if (!before || (before.figure.kind === 'total' && figure.kind === 'breakdown')) {
			parts.set(nameOf(part), part);
		}
	}
	const answers = new Map(project.covers.map((cover) => [coverKey(cover), cover]));

	const known: Cover[] = [];
	const questions: CoverQuestion[] = [];
	for (const part of parts.values()) {
		for (const whole of wholes.values()) {
			if (!isNow.has(part.figure.id) && !isNow.has(whole.id)) continue;
			const [a, b] = [part, whole].map((f) => sourceIn(project, f.sourceId)) as [Source, Source];
			const rows = breakdownRows(whole, b);
			if (areApart(part, a, whole, rows, b)) continue;
			if (![...part.rows, ...rows].some((row) => isSmall(row, project.minimum))) continue;

			const cover = { part: cellsOf(part), whole: cellsOf(whole) };
			const fits = rowsThatFit(sizeOf(part, a, project.minimum), rows, b, project.minimum);
			if (fits.length === 0) continue;
			if (fits.length === 1) {
				known.push({ ...cover, rows: fits[0]!.flatMap(({ cells }) => cells) });
				continue;
			}
			const answer = answers.get(coverKey(cover)) ?? null;
			if (answer) known.push(answer);
			questions.push({ key: coverKey(cover), part, whole, rows, answer: answer?.rows ?? null });
		}
	}
	const isTooMuch = known.length + questions.length > MOST_COVERS;
	// Then no report can be downloaded, so there is nothing to work out.
	return {
		known: isTooMuch ? [] : known.filter(({ rows }) => rows.length > 0),
		questions,
		isTooMuch
	};
}

type Table = ReturnType<typeof readTables>['tables'][number];
const tableOf = (source: Source, { row }: CellRef) =>
	readTables(source).tables.find(({ rows, totals }) => rows.includes(row) || totals.has(row));

const cellsOf = ({ sourceId, cells }: Cells): Cells => ({ sourceId, cells });

/** A table counts as many people as its own total says, also if the file hides one of its numbers. */
function partOf(figure: BreakdownFigure | TotalFigure, source: Source): Part {
	const { sourceId, cells } = figure;
	const rows =
		figure.kind === 'breakdown'
			? breakdownRows(figure, source)
			: breakdownRows({ ...figure, kind: 'breakdown' }, source);
	const own = checkTotals(source).find(
		({ parts, without, verdict }) =>
			(verdict === 'matches' || verdict === 'hidden') &&
			nameOf({ sourceId, cells: [...parts, ...without] }) === nameOf(figure)
	);
	return { figure, sourceId, cells: own ? [own.total] : cells, rows };
}

const isSmall = ({ reading }: BreakdownRow, minimum: number) =>
	reading.kind === 'withheld' ||
	(reading.kind === 'number' && reading.value > 0 && reading.value < minimum);

/** Whether two lists have at least half of their names in common. */
function shareNames(a: string[], b: string[]): boolean {
	const names = new Set(b.map(cleanName));
	const shared = a.filter((name) => names.has(cleanName(name))).length;
	return shared > 0 && shared * 2 >= Math.min(a.length, b.length);
}

/**
 * Whether the headings say that this figure does not split up the other one. They can be columns of one
 * table, versions of a table, the same table for another year, or different columns of tables alike.
 */
function areApart(part: Part, a: Source, whole: BreakdownFigure, rows: BreakdownRow[], b: Source) {
	const labels = (all: BreakdownRow[]) => all.map(({ label }) => label);
	if (shareNames(labels(part.rows), labels(rows))) return true;
	const [here, there] = [tableOf(a, part.cells[0]!), tableOf(b, whole.cells[0]!)];
	if (!here || !there) return false;
	if (a === b && here === there) return true;
	const isAcross = ({ cells }: Cells) =>
		cells.length > 1 && cells.every((c) => c.row === cells[0]!.row);
	if (isAcross(whole) || isAcross(part.figure)) return false;
	const rowsOf = (table: Table) =>
		table.rows.filter((row) => !table.totals.has(row)).map((row) => rowLabel(table.source, row));
	if (shareNames(rowsOf(here), rowsOf(there))) return true;
	const colsOf = (table: Table) =>
		new Set(table.numbers.map((col) => cleanName(heading(table.source, col))));
	const [mine, theirs] = [
		cleanName(heading(a, part.cells[0]!.col)),
		cleanName(heading(b, whole.cells[0]!.col))
	];
	// “Spring” of the one table goes with “Spring” of the other, and not with “Summer”.
	return mine !== theirs && (colsOf(there).has(mine) || colsOf(here).has(theirs));
}

/** What a row can stand for. A file that hides a number still says how large it can be. */
function spanOf({ cells, reading }: BreakdownRow, source: Source, minimum: number) {
	if (reading.kind === 'number') return { from: reading.value, to: reading.value };
	if (reading.kind !== 'withheld') return { from: 0, to: 0 };
	const each = cells.map((ref) => {
		const text = cellAt(source, ref)?.value ?? '';
		return Math.max(minimum - 1, mostHidden(text) ?? MOST_HIDDEN);
	});
	return { from: cells.length, to: add(each) };
}

type Spans = { from: number; to: number }[];
const isFit = (rows: Spans, pieces: Spans) =>
	add(rows.map((s) => s.from)) <= add(pieces.map((s) => s.to)) &&
	add(rows.map((s) => s.to)) >= add(pieces.map((s) => s.from));

const sizeOf = ({ cells }: Cells, source: Source, minimum: number): Spans =>
	cells.map((cell) =>
		spanOf({ label: '', cells: [cell], reading: readAt(source, cell) }, source, minimum)
	);

/** Sets of rows that add up to the other table, up to two. Then the person has to say which. */
function rowsThatFit(
	part: Spans,
	rows: BreakdownRow[],
	source: Source,
	minimum: number
): BreakdownRow[][] {
	const some = rows
		.map((row) => ({ row, ...spanOf(row, source, minimum) }))
		.filter((span) => span.to > 0);
	const chosenIn = (n: number) => some.filter((_, i) => n & (1 << i));
	if (some.length === 0) return [];
	// If all rows together are exactly as many, there is nothing to ask.
	const isExact = [...part, ...some].every(({ from, to }) => from === to);
	if (isExact && isFit(some, part)) return [rows];
	const least = add(part.map((s) => s.from));
	if (some.length > MOST_ROWS) return add(some.map((s) => s.to)) >= least ? [rows, rows] : [];
	const fits: BreakdownRow[][] = [];
	for (let n = 1; n < 2 ** some.length && fits.length < 2; n += 1) {
		if (isFit(chosenIn(n), part)) fits.push(chosenIn(n).map(({ row }) => row));
	}
	return fits;
}

/** Whether the rows that the person chose can add up to the other table. */
export function doTheyFit(project: Files, { part, whole }: CoverQuestion, chosen: BreakdownRow[]) {
	const [a, b] = [part, whole].map((f) => sourceIn(project, f.sourceId)) as [Source, Source];
	const spans = chosen.map((row) => spanOf(row, b, project.minimum));
	return isFit(spans, sizeOf(part, a, project.minimum));
}

/** Records what the person said, or takes it back. No rows means that the table counts others. */
export function answerCover(
	covers: Cover[],
	{ key, part, whole }: CoverQuestion,
	rows: BreakdownRow[] | null
): Cover[] {
	const others = covers.filter((cover) => coverKey(cover) !== key);
	if (rows === null) return others;
	const cells = rows.flatMap((row) => row.cells);
	return [...others, { part: cellsOf(part), whole: cellsOf(whole), rows: cells }];
}

/** Whether every cell of a row was chosen. */
export const isCovered = (answer: CellRef[], { cells }: BreakdownRow) =>
	cells.length > 0 &&
	cells.every(({ row, col }) => answer.some((ref) => ref.row === row && ref.col === col));
