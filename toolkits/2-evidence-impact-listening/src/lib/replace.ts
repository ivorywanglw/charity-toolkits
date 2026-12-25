import { readTables } from '../data/check';
import { hoursWithoutRate, isPair, problemWith, totalOf, type Figure } from './figures';
import type { Project } from './project';
import type { CellRef, Source } from './table';
import { matchByName, rowNames } from './versions';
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
	const moveCell = matchByName(old, next).cell;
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
