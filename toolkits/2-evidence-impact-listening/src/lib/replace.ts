import { readTables } from '../data/check';
import { isPair, type Figure } from './figures';
import type { Project } from './project';
import type { CellRef, Source } from './table';
import { matchByName, rowNames } from './versions';

/**
 * Replaces and removes files. A report that was already sent still says what the old file said, so
 * the old file stays in the saved work, out of sight, for as long as a sent report depends on it.
 */

export interface Replacement {
	project: Project;
	/** Figures with a cell that the new file does not have, or has more than once. */
	lost: Figure[];
	/** Rows that are only in the new file, so no figure uses them yet. */
	added: string[];
}

export function replaceFile(project: Project, oldId: string, next: Source): Replacement {
	const old = project.sources.find((source) => source.id === oldId)!;
	const moveCell = matchByName(old, next).cell;
	const figures = keepWhole(
		project.figures.flatMap((figure): Figure[] => {
			if (isPair(figure) || figure.sourceId !== old.id) return [figure];
			const moveCells = (cells: CellRef[]) => cells.flatMap((cell) => moveCell(cell) ?? []);
			const cells = moveCells(figure.cells);
			if (cells.length < figure.cells.length) return [];
			const moved = { ...figure, sourceId: next.id, cells };
			if (moved.kind === 'breakdown' && moved.groups) {
				moved.groups = moved.groups.map((group) => ({ ...group, cells: moveCells(group.cells) }));
			}
			return [moved];
		})
	);
	const kept = new Set(figures.map((figure) => figure.id));
	const known = new Set(rowNames(old).map(([, name]) => name));
	const isTotal = readTables(next).totalRows;
	return {
		project: dropUnused({
			...project,
			sources: project.sources.map((source) => (source.id === oldId ? next : source)),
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
	return dropUnused({
		...project,
		sources: project.sources.filter((source) => source.id !== id),
		earlier: [...project.earlier, ...project.sources.filter((source) => source.id === id)],
		figures: keepWhole(project.figures.filter((f) => isPair(f) || f.sourceId !== id))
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

/** A comparison cannot stay without the two figures it compares. */
function keepWhole(figures: Figure[]): Figure[] {
	const ids = new Set(figures.map((figure) => figure.id));
	return figures.filter((f) => !isPair(f) || (ids.has(f.partId) && ids.has(f.wholeId)));
}
