import { readTables } from '../data/check';
import { hoursWithoutRate, isPair, problemWith, totalOf, type Figure } from './figures';
import type { Project } from './project';
import { columnCount, heading, range, type CellRef, type Source } from './table';
import { problemWithHours } from './volunteering';

/**
 * Replaces and removes files. A report that was already sent still says what the old file said, so
 * the old file stays in the saved work, out of sight, for as long as a sent report depends on it.
 */

export interface Replacement {
	project: Project;
	/** Figures that the new file cannot give, because a cell or its number is missing or has changed kind. */
	lost: Figure[];
	/** Rows that are only in the new file, so no figure uses them yet. */
	added: string[];
}

export function replaceFile(project: Project, oldId: string, next: Source): Replacement {
	const old = project.sources.find((source) => source.id === oldId)!;
	const moveCell = matchCells(old, next);
	const sources = project.sources.map((source) => (source.id === oldId ? next : source));
	const figures = keepWhole(
		sources,
		project.figures.flatMap((figure): Figure[] => {
			if (isPair(figure) || figure.sourceId !== old.id) return [figure];
			const moveCells = (cells: CellRef[]) => cells.flatMap((cell) => moveCell(cell) ?? []);
			const cells = moveCells(figure.cells);
			if (cells.length < figure.cells.length) return [];
			const moved = { ...figure, sourceId: next.id, cells };
			if (moved.kind === 'breakdown' && moved.groups) {
				moved.groups = moved.groups.map((group) => ({ ...group, cells: moveCells(group.cells) }));
			}
			if (moved.kind === 'value') {
				moved.rates = moved.rates.map((rate) => ({ ...rate, cells: moveCells(rate.cells) }));
				// Hours that were missing before have no rate, and only a person can say which one.
				const isPriced = hoursWithoutRate(moved, next).length === 0;
				return isPriced && !problemWithHours(moved, next) ? [moved] : [];
			}
			return problemWith(moved, next) ? [] : [moved];
		})
	);
	const kept = new Set(figures.map((figure) => figure.id));
	const known = new Set(rowNames(old).map(([, name]) => name));
	const isTotal = readTables(next).totalRows;
	return {
		project: dropUnused({
			...project,
			sources,
			earlier: [...project.earlier, old],
			figures
		}),
		lost: project.figures.filter((figure) => !kept.has(figure.id)),
		added: rowNames(next)
			.filter(([row, name]) => name !== '' && !known.has(name) && !isTotal.has(row))
			.map(([row]) => next.rows[row]![next.labelCol]!.value.trim())
	};
}

export function removeFile(project: Project, id: string): Project {
	const sources = project.sources.filter((source) => source.id !== id);
	return dropUnused({
		...project,
		sources,
		earlier: [...project.earlier, ...project.sources.filter((source) => source.id === id)],
		figures: keepWhole(
			sources,
			project.figures.filter((f) => isPair(f) || f.sourceId !== id)
		)
	});
}

/** For a report that nobody else has seen, so its numbers do not count as public. */
export function forgetSent(project: Project, id: string): Project {
	return dropUnused({ ...project, published: project.published.filter((r) => r.id !== id) });
}

/** Keeps an old file only while a sent report uses it. */
function dropUnused(project: Project): Project {
	const used = new Set(
		project.published.flatMap((r) => r.figures.flatMap((f) => (isPair(f) ? [] : [f.sourceId])))
	);
	return { ...project, earlier: project.earlier.filter((source) => used.has(source.id)) };
}

/** A comparison cannot stay without the two figures it compares, or as a percentage of zero. */
function keepWhole(sources: Source[], figures: Figure[]): Figure[] {
	const byId = new Map(figures.map((figure) => [figure.id, figure]));
	return figures.filter((figure) => {
		if (!isPair(figure)) return true;
		const whole = byId.get(figure.wholeId);
		if (!byId.has(figure.partId) || whole?.kind !== 'total') return false;
		const source = sources.find(({ id }) => id === whole.sourceId)!;
		return figure.kind === 'difference' || totalOf(whole, source).value > 0;
	});
}

/** Finds the same cell in another version of a file, by row name and column heading. */
export function matchCells(from: Source, to: Source): (ref: CellRef) => CellRef | null {
	const rows = matchNames(rowNames(from), rowNames(to));
	const cols = matchNames(colNames(from), colNames(to));
	return (ref) => {
		const [row, col] = [rows.get(ref.row), cols.get(ref.col)];
		return row === undefined || col === undefined ? null : { row, col };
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
	range(0, columnCount(source)).map((col) => [col, clean(heading(source, col))]);

/** A name that repeats is matched in order, and only if it repeats as often in both files. */
function matchNames(from: Names, to: Names): Map<number, number> {
	const group = (names: Names) => {
		const places = new Map<string, number[]>();
		for (const [i, name] of names) places.set(name, [...(places.get(name) ?? []), i]);
		return places;
	};
	const [before, after] = [group(from), group(to)];
	const matched = new Map<number, number>();
	for (const [name, places] of before) {
		const others = after.get(name);
		if (name === '' || others?.length !== places.length) continue;
		places.forEach((place, i) => matched.set(place, others[i]!));
	}
	return matched;
}
