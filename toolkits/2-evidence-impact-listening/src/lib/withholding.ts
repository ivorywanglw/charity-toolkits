import { cellKey, findAssumptions, type KeyOf } from './assumptions';
import {
	breakdownRows,
	isPair,
	isProtected,
	numberCells,
	rowCells,
	type BreakdownFigure,
	type CellFigure,
	type Figure,
	type TotalFigure
} from './figures';
import type { Project } from './project';
import { matchCells } from './replace';
import { decide, type AlreadyOut, type Item, type Sum, type Withheld } from './suppression';
import { add, heading, numberAt, read, readAt, rowLabel, type CellRef, type Source } from './table';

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
	/** Copies of the figures it used, including the two behind each comparison. */
	figures: Figure[];
	/** Every number it could have shown, by item key. False means that it was withheld. */
	shown: Record<string, boolean>;
}

/** One row of a breakdown, by the cells it shows. */
export function rowKey(figure: BreakdownFigure, cells: CellRef[]): string {
	return `${figure.id}:${cells.map(({ row, col }) => `${row}:${col}`).join('+')}`;
}

interface Facts {
	sources: Map<string, Source>;
	keyOf: KeyOf;
	figures: Map<string, Figure>;
	/** The value of every cell met so far. */
	values: Map<string, number>;
}

function sourceOf({ sources }: Facts, figure: TotalFigure | BreakdownFigure): Source {
	return sources.get(figure.sourceId)!;
}

function sumOf(facts: Facts, figure: TotalFigure | BreakdownFigure) {
	const source = sourceOf(facts, figure);
	const sum = new Map<string, number>();
	for (const ref of numberCells(figure, source)) {
		const key = facts.keyOf(source, ref);
		sum.set(key, 1);
		facts.values.set(key, numberAt(source, ref));
	}
	return { sum, value: add([...sum.keys()].map((key) => facts.values.get(key)!)) };
}

/** With more than this, working out what to withhold would freeze the page for many seconds. */
export const MOST_NUMBERS = 1000;

/** How many numbers of people the figures hold, each of which might have to be withheld. */
export const countNumbers = (figures: Figure[]) =>
	figures
		.filter((figure) => !isPair(figure))
		.filter(countsPeople)
		.reduce((n, figure) => n + (figure.kind === 'breakdown' ? rowCells(figure).length : 1), 0);

/** Volunteers are included because one group of them can give another away. */
export const countsPeople = (figure: CellFigure): figure is TotalFigure | BreakdownFigure =>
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
			const at = facts.keyOf(source, ref);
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

/**
 * Gives a cell the same key in every version of a file, if its names and its number are the same.
 * Then a new report built on the new version is compared with a report sent from the old one.
 */
function sameCells({ sources, earlier }: Project): KeyOf {
	const keys = new Map<string, string>();
	const versions = [...earlier, ...sources];
	const keyOf: KeyOf = (source, ref) => {
		const key = cellKey(source, ref);
		return keys.get(key) ?? key;
	};
	earlier.forEach((old, i) => {
		for (const next of versions.slice(i + 1)) {
			const find = matchCells(old, next);
			old.rows.forEach((cells, row) =>
				cells.forEach((cell, col) => {
					const to = find({ row, col });
					if (!to || keys.has(cellKey(next, to))) return;
					const [before, after] = [read(cell.value), readAt(next, to)];
					const isSame =
						(before.kind === 'number' && after.kind === 'number' && before.value === after.value) ||
						(before.kind === 'withheld' && after.kind === 'withheld');
					if (isSame) keys.set(cellKey(next, to), keyOf(old, { row, col }));
				})
			);
		}
	});
	return keyOf;
}

const signature = (sum: Sum) =>
	[...sum]
		.map(([cell, times]) => `${cell}×${times}`)
		.sort()
		.join('+');

/** Works out which numbers to withhold if these figures are published together. */
export function decideWithheld(project: Project, chosen: Figure[]): Map<string, Withheld> {
	const versions = [...project.earlier, ...project.sources];
	const facts: Facts = {
		sources: new Map(versions.map((source) => [source.id, source])),
		keyOf: sameCells(project),
		figures: new Map(project.figures.map((f) => [f.id, f])),
		values: new Map()
	};
	const sent = project.published.map((report) => ({
		report,
		facts: { ...facts, figures: new Map(report.figures.map((f) => [f.id, f])) }
	}));

	const parts = (figures: Figure[], among: Facts) =>
		figures
			.flatMap((f) =>
				isPair(f) ? [among.figures.get(f.partId)!, among.figures.get(f.wholeId)!] : [f]
			)
			.filter((figure) => !isPair(figure))
			.filter(countsPeople)
			.flatMap((figure) => [
				{ ...sumOf(among, figure), breakdown: figure.kind === 'breakdown' },
				// A merged row can be the total of another table, as any other total can.
				...(figure.kind === 'breakdown' ? (figure.groups ?? []) : [])
					.filter(({ cells }) => cells.length > 1)
					.map(({ cells }) => ({ ...sumOf(among, { ...figure, cells }), breakdown: false }))
			]);
	const everySum = [
		...parts(chosen, facts),
		...sent.flatMap(({ report, facts }) => parts(report.figures, facts))
	];
	const whole = [
		...new Map(everySum.map((w) => [`${w.breakdown} ${signature(w.sum)}`, w])).values()
	];
	const { equations, values, secret } = findAssumptions(
		versions,
		whole,
		project.minimum,
		facts.keyOf
	);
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

	const out = { shown: new Set<string>(), withheld: new Set<string>() } satisfies AlreadyOut;
	const isPublic = new Set<string>();
	const sentItems = sent.flatMap(({ report, facts }) =>
		report.figures
			.flatMap((figure) => itemsOf(facts, figure))
			// Some figures are recorded only because a comparison used them.
			.filter(({ key }) => key in report.shown)
			.map((item) => {
				const key = `${report.id}/${item.key}`;
				if (report.shown[item.key]) {
					out.shown.add(key);
					item.reveals.forEach(({ sum }) => isPublic.add(signature(sum)));
				} else out.withheld.add(key);
				return { ...item, key };
			})
	);
	const items = chosen.flatMap((figure) => itemsOf(facts, figure));
	for (const { key, reveals } of items) {
		if (reveals.every(({ sum }) => isPublic.has(signature(sum)))) out.shown.add(key);
	}

	const nameCell = (key: string) => {
		const [id, row, col] = key.split(':');
		const source = facts.sources.get(id!)!;
		return `${rowLabel(source, Number(row))}, ${heading(source, Number(col))}`;
	};
	const withheld = decide(
		[...items, ...sentItems],
		facts.values,
		equations,
		project.minimum,
		nameCell,
		out,
		secret
	);
	const keys = new Set(items.map(({ key }) => key));
	return new Map([...withheld].filter(([key]) => keys.has(key)));
}

/** Records what a report shows at the moment it is downloaded or copied. */
export function addSent(
	project: Project,
	report: { templateId: string; title: string; figureIds: string[] },
	withheld: ReadonlyMap<string, Withheld>
): Project {
	const figures = new Map(project.figures.map((figure) => [figure.id, figure]));
	const sources = new Map(project.sources.map((source) => [source.id, source]));
	const facts: Facts = { sources, keyOf: cellKey, figures, values: new Map() };
	const { values } = findAssumptions(project.sources, [], project.minimum, cellKey);
	for (const [cell, value] of values) facts.values.set(cell, value);

	const used = report.figureIds.map((id) => figures.get(id)!);
	const parts = used.filter(isPair).flatMap((f) => [f.partId, f.wholeId]);
	const record: Published = {
		id: crypto.randomUUID(),
		templateId: report.templateId,
		title: report.title,
		at: new Date().toISOString(),
		figures: [...new Set([...report.figureIds, ...parts])].map((id) => figures.get(id)!),
		shown: Object.fromEntries(
			used.flatMap((figure) => itemsOf(facts, figure)).map(({ key }) => [key, !withheld.has(key)])
		)
	};
	const content = ({ templateId, figures, shown }: Published) =>
		JSON.stringify([templateId, figures, shown]);
	const isRepeat = project.published.some((other) => content(other) === content(record));
	return isRepeat ? project : { ...project, published: [...project.published, record] };
}
