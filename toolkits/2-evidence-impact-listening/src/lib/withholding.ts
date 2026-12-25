import { cellKey, findAssumptions } from './assumptions';
import {
	breakdownRows,
	isPair,
	isProtected,
	numberCells,
	type BreakdownFigure,
	type Figure,
	type TotalFigure
} from './figures';
import type { Project } from './project';
import { decide, type AlreadyOut, type Item, type Withheld } from './suppression';
import { add, heading, numberAt, readAt, rowLabel, type CellRef, type Source } from './table';

/** Turns the figures in reports into the equations that suppression.ts works on. */

/**
 * What one downloaded report gave away. It cannot be taken back, so later reports have to withhold
 * whatever would combine with it to reveal a small number.
 */
export interface Published {
	id: string;
	templateId: string;
	title: string;
	at: string;
	/** The figures it used, including the two behind each comparison. */
	figures: Figure[];
	/** Every number it could have shown, by item key, with the values then. Null means withheld. */
	items: Record<string, number[] | null>;
}

/** One row of a breakdown, by the cells it shows. */
export function rowKey(figure: BreakdownFigure, cells: CellRef[]): string {
	return `${figure.id}:${cells.map(({ row, col }) => `${row}:${col}`).join('+')}`;
}

interface Facts {
	project: Project;
	figures: Map<string, Figure>;
	/** The value of every cell met so far. */
	values: Map<string, number>;
}

function sourceOf({ project }: Facts, figure: TotalFigure | BreakdownFigure): Source {
	return project.sources.find((source) => source.id === figure.sourceId)!;
}

function sumOf(facts: Facts, figure: TotalFigure | BreakdownFigure) {
	const source = sourceOf(facts, figure);
	const sum = new Map<string, number>();
	for (const ref of numberCells(figure, source)) {
		const key = cellKey(source, ref);
		sum.set(key, 1);
		facts.values.set(key, numberAt(source, ref));
	}
	return { sum, value: add([...sum.keys()].map((key) => facts.values.get(key)!)) };
}

/** Volunteers are included because one group of them can give another away. */
export const countsPeople = (figure: TotalFigure | BreakdownFigure) =>
	isProtected(figure) || figure.measure === 'volunteers';

/** The numbers about people that a figure shows, each of which can be withheld by itself. */
function itemsOf(facts: Facts, figure: Figure): Item[] {
	const { key, label } = { key: figure.id, label: figure.label };
	if (isPair(figure)) {
		const part = facts.figures.get(figure.partId) as TotalFigure;
		const base = facts.figures.get(figure.wholeId) as TotalFigure;
		if (!countsPeople(part) && !countsPeople(base)) return [];
		const reveals = [sumOf(facts, part), sumOf(facts, base)];
		return [
			{
				key,
				label,
				reveals,
				rank: 1,
				protects: isProtected(part) || isProtected(base),
				compares: figure.kind
			}
		];
	}
	if (!countsPeople(figure)) return [];
	if (figure.kind === 'total') {
		return [
			{ key, label, reveals: [sumOf(facts, figure)], rank: 2, protects: isProtected(figure) }
		];
	}
	const source = sourceOf(facts, figure);
	return breakdownRows(figure, source).flatMap(({ label: row, cells, reading }): Item[] => {
		// A merged row is the sum of its cells, so that it can be compared with any other use of them.
		const sum = new Map<string, number>();
		for (const ref of cells) {
			const at = cellKey(source, ref);
			const { kind } = readAt(source, ref);
			if (kind === 'number') facts.values.set(at, numberAt(source, ref));
			else if (kind !== 'withheld') continue;
			else if (!facts.values.has(at)) return [];
			sum.set(at, 1);
		}
		if (sum.size === 0) return [];
		return [
			{
				key: rowKey(figure, cells),
				label: `${row} (${label})`,
				reveals: [{ sum, value: add([...sum.keys()].map((at) => facts.values.get(at)!)) }],
				rank: 0,
				protects: true,
				hidden: reading.kind === 'withheld'
			}
		];
	});
}

const valuesOf = (item: Item) => item.reveals.map(({ value }) => value);

/** Works out which numbers to withhold if these figures are published together. */
export function decideWithheld(project: Project, chosen: Figure[]): Map<string, Withheld> {
	const earlier = project.published.flatMap((report) => report.figures);
	const figures = new Map([...earlier, ...project.figures].map((f) => [f.id, f]));
	const isChosen = new Set(chosen.map((figure) => figure.id));
	const past = [...new Map(earlier.map((f) => [f.id, f])).values()].filter(
		(figure) => !isChosen.has(figure.id)
	);
	const facts: Facts = { project, figures, values: new Map() };

	const whole = [...chosen, ...past]
		.flatMap((f) => (isPair(f) ? [figures.get(f.partId)!, figures.get(f.wholeId)!] : [f]))
		.filter((figure) => !isPair(figure))
		.filter(countsPeople)
		.flatMap((figure) => [
			{ ...sumOf(facts, figure), breakdown: figure.kind === 'breakdown' },
			// A merged row can be the total of another table, as any other total can.
			...(figure.kind === 'breakdown' ? (figure.groups ?? []) : [])
				.filter(({ cells }) => cells.length > 1)
				.map(({ cells }) => ({ ...sumOf(facts, { ...figure, cells }), breakdown: false }))
		]);
	const { equations, values, secret } = findAssumptions(project.sources, whole, project.minimum);
	for (const [cell, value] of values) facts.values.set(cell, value);
	// A breakdown also adds up to any figure with the same total, wherever that came from.
	for (const [i, a] of whole.entries()) {
		for (const b of whole.slice(i + 1)) {
			if (a.value !== b.value || !(a.breakdown || b.breakdown)) continue;
			const sum = new Map(a.sum);
			for (const [cell, times] of b.sum) {
				const left = (sum.get(cell) ?? 0) - times;
				if (left === 0) sum.delete(cell);
				else sum.set(cell, left);
			}
			if (sum.size > 0) equations.push({ sum, value: 0 });
		}
	}

	const recorded = new Set(project.published.flatMap(({ items }) => Object.keys(items)));
	const items = [
		...chosen.flatMap((figure) => itemsOf(facts, figure)),
		// Some figures are recorded only because a comparison used them.
		...past.flatMap((figure) => itemsOf(facts, figure)).filter(({ key }) => recorded.has(key))
	];
	const out = { shown: new Set<string>(), withheld: new Set<string>() } satisfies AlreadyOut;
	const pastIds = new Set(past.map((figure) => figure.id));
	for (const item of items) {
		const now = JSON.stringify(valuesOf(item));
		// If the file was corrected and the number changed, the new number is not out yet.
		if (project.published.some(({ items: then }) => JSON.stringify(then[item.key]) === now)) {
			out.shown.add(item.key);
		} else if (pastIds.has(item.key.split(':')[0]!)) out.withheld.add(item.key);
	}

	const nameCell = (key: string) => {
		const [id, row, col] = key.split(':');
		const source = project.sources.find((s) => s.id === id)!;
		return `${rowLabel(source, Number(row))}, ${heading(source, Number(col))}`;
	};
	return decide(items, facts.values, equations, project.minimum, nameCell, out, secret);
}

/** Records what a report shows at the moment it is downloaded. */
export function recordPublished(
	project: Project,
	report: { templateId: string; title: string; figureIds: string[] },
	withheld: ReadonlyMap<string, Withheld>
): Published {
	const figures = new Map(project.figures.map((figure) => [figure.id, figure]));
	const facts: Facts = { project, figures, values: new Map() };
	for (const [cell, value] of findAssumptions(project.sources, [], project.minimum).values) {
		facts.values.set(cell, value);
	}
	const shown = report.figureIds.map((id) => figures.get(id)!);
	const parts = shown.filter(isPair).flatMap((f) => [f.partId, f.wholeId]);
	const items = shown
		.flatMap((figure) => itemsOf(facts, figure))
		.map((item) => [item.key, withheld.has(item.key) ? null : valuesOf(item)]);
	return {
		id: crypto.randomUUID(),
		templateId: report.templateId,
		title: report.title,
		at: new Date().toISOString(),
		figures: [...new Set([...report.figureIds, ...parts])].map((id) => figures.get(id)!),
		items: Object.fromEntries(items)
	};
}
