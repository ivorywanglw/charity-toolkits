import { readTables } from '../data/check';
import { isPair, rowCells, type Figure } from './figures';
import type { Project } from './project';
import { columnCount, range, type CellRef, type Source } from './table';
import { rowKey, type Published } from './withholding';

/** Moves figures from one version of a file to the next, by row name and column heading. */

export interface Replacement {
	figures: Figure[];
	published: Published[];
	/** Figures with a cell that the new file does not have, or has more than once. */
	lost: Figure[];
	/** Rows that are only in the new file, so no figure uses them yet. */
	added: string[];
}

export function planReplacement(project: Project, old: Source, next: Source): Replacement {
	const rows = matchNames(rowNames(old), rowNames(next));
	const cols = matchNames(colNames(old), colNames(next));
	const moveCell = ({ row, col }: CellRef): CellRef | null => {
		const to = { row: rows.get(row), col: cols.get(col) };
		return to.row === undefined || to.col === undefined ? null : { row: to.row, col: to.col };
	};
	const move = (figure: Figure): Figure | null => {
		if (isPair(figure) || figure.sourceId !== old.id) return figure;
		const moveCells = (cells: CellRef[]) => cells.flatMap((cell) => moveCell(cell) ?? []);
		const cells = moveCells(figure.cells);
		if (cells.length < figure.cells.length) return null;
		const moved = { ...figure, sourceId: next.id, cells };
		if (moved.kind === 'breakdown' && moved.groups) {
			moved.groups = moved.groups.map((group) => ({ ...group, cells: moveCells(group.cells) }));
		}
		return moved;
	};
	const moveAll = (figures: Figure[]) => {
		const moved = new Map(figures.map((figure) => [figure.id, move(figure)]));
		return figures.flatMap((figure) => {
			const to = moved.get(figure.id);
			if (!to || (isPair(to) && !(moved.get(to.partId) && moved.get(to.wholeId)))) return [];
			return [to];
		});
	};

	const figures = moveAll(project.figures);
	const kept = new Set(figures.map((figure) => figure.id));
	const published = project.published.map((report) => {
		// Rows can swap places, so take every old key out before any new one goes in.
		const items = { ...report.items };
		const moved: Published['items'] = {};
		for (const figure of report.figures) {
			if (figure.kind !== 'breakdown' || figure.sourceId !== old.id) continue;
			for (const cells of rowCells(figure)) {
				const [from, to] = [rowKey(figure, cells), cells.map(moveCell)];
				if (!(from in report.items)) continue;
				delete items[from];
				if (to.every((cell) => cell !== null)) moved[rowKey(figure, to)] = report.items[from]!;
			}
		}
		return { ...report, figures: moveAll(report.figures), items: { ...items, ...moved } };
	});

	const known = new Set(rowNames(old).map(([, name]) => name));
	const isTotal = readTables(next).totalRows;
	return {
		figures,
		published,
		lost: project.figures.filter((figure) => !kept.has(figure.id)),
		added: rowNames(next)
			.filter(([row, name]) => name !== '' && !known.has(name) && !isTotal.has(row))
			.map(([row]) => next.rows[row]![next.labelCol]!.value.trim())
	};
}

type Names = [index: number, name: string][];

const clean = (text: string | undefined) => (text ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

const rowNames = (source: Source): Names =>
	range(source.headingRow + 1, source.rows.length).map((row) => [
		row,
		clean(source.rows[row]?.[source.labelCol]?.value)
	]);

const colNames = (source: Source): Names =>
	range(0, columnCount(source)).map((col) => [
		col,
		clean(source.rows[source.headingRow]?.[col]?.value)
	]);

/** A name that repeats is matched in order, and only if it repeats as often in both files. */
function matchNames(from: Names, to: Names): Map<number, number> {
	const places = (names: Names, name: string) => names.filter((n) => n[1] === name);
	const matched = new Map<number, number>();
	for (const [index, name] of from) {
		const [before, after] = [places(from, name), places(to, name)];
		if (name === '' || before.length !== after.length) continue;
		matched.set(index, after[before.findIndex(([i]) => i === index)]![0]);
	}
	return matched;
}
