import { cellKey, findAssumptions, ownNames, type NamesOf } from './assumptions';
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
import { decide, type AlreadyOut, type Item, type Sum, type Withheld } from './suppression';
import { add, heading, readAt, rowLabel, type CellRef, type Source } from './table';
import {
	areVersions,
	isEqual,
	isSameCell,
	isSameMatch,
	matchByContent,
	matchByName,
	type Match
} from './versions';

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

interface Place {
	source: Source;
	ref: CellRef;
}

/** Says which cell stands for this one, when two versions of a file have the same cell. */
type Resolve = (source: Source, ref: CellRef) => Place | null;

const itself: Resolve = (source, ref) => ({ source, ref });

interface Facts {
	sources: Map<string, Source>;
	resolve: Resolve;
	figures: Map<string, Figure>;
	/** The value of every cell met so far. */
	values: Map<string, number>;
}

function sourceOf({ sources }: Facts, figure: TotalFigure | BreakdownFigure): Source {
	return sources.get(figure.sourceId)!;
}

interface Shown {
	sum: Map<string, number>;
	value: number;
	/** What the report itself says, which another version can put differently. */
	own: number | null;
}

/** The cells that these stand for, or null if one of them is not there or has no known number. */
function sumOf(facts: Facts, source: Source, cells: CellRef[]): Shown | null {
	const sum = new Map<string, number>();
	let own: number | null = 0;
	for (const ref of cells) {
		const here = readAt(source, ref);
		if (here.kind !== 'number' && here.kind !== 'withheld') continue;
		own = here.kind === 'number' && own !== null ? add([own, here.value]) : null;
		const place = facts.resolve(source, ref);
		if (!place) return null;
		const reading = readAt(place.source, place.ref);
		const key = cellKey(place.source, place.ref);
		// Another version can hide the number that this one gives, unless it has been corrected since.
		const isSame = isSameCell(source, ref, place.source, place.ref);
		const known = reading.kind !== 'number' && isSame ? here : reading;
		if (known.kind === 'number') facts.values.set(key, known.value);
		else if (!facts.values.has(key)) return null;
		sum.set(key, 1);
	}
	return { sum, value: add([...sum.keys()].map((key) => facts.values.get(key)!)), own };
}

/** What a total or a row says. A total leaves out cells that the file hides, and says so. */
const sumOfNumbers = (facts: Facts, figure: TotalFigure | BreakdownFigure) => {
	const source = sourceOf(facts, figure);
	return sumOf(facts, source, numberCells(figure, source));
};

/**
 * A total with a number in it that the file hides is printed without it. A reader who saw that nothing
 * else was withheld beside it would know that the hidden number is not none.
 */
function asIfWhole(facts: Facts, figure: TotalFigure, { sum, value }: Shown) {
	const source = sourceOf(facts, figure);
	const whole = { sum: new Map(sum), value };
	for (const ref of figure.cells) {
		const place = facts.resolve(source, ref);
		if (!place || readAt(source, ref).kind !== 'withheld') continue;
		const key = cellKey(place.source, place.ref);
		if (whole.sum.has(key)) continue;
		whole.sum.set(key, 1);
		whole.value += facts.values.get(key) ?? 1;
	}
	return whole;
}

/** With more than this, working out what to withhold would freeze the page for many seconds. */
export const MOST_NUMBERS = 500;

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
function itemsOf(facts: Facts, figure: Figure): (Item & { reveals: Shown[] })[] {
	const { key, label } = { key: figure.id, label: figure.label };
	const wholes = (figures: TotalFigure[], sums: Shown[]) => {
		const all = figures.map((figure, i) => asIfWhole(facts, figure, sums[i]!));
		return all.some(({ sum }, i) => sum.size > sums[i]!.sum.size) ? all : undefined;
	};
	if (isPair(figure)) {
		const part = facts.figures.get(figure.partId) as TotalFigure;
		const base = facts.figures.get(figure.wholeId) as TotalFigure;
		if (!countsPeople(part) && !countsPeople(base)) return [];
		const reveals = [sumOfNumbers(facts, part), sumOfNumbers(facts, base)];
		if (!reveals.every((sum) => sum !== null)) return [];
		return [
			{
				key,
				label,
				reveals,
				asIfWhole: wholes([part, base], reveals),
				rank: 1,
				protects: isProtected(part) || isProtected(base),
				compares: figure.kind
			}
		];
	}
	if (!countsPeople(figure)) return [];
	if (figure.kind === 'total') {
		const total = sumOfNumbers(facts, figure);
		if (!total) return [];
		return [
			{
				key,
				label,
				reveals: [total],
				asIfWhole: wholes([figure], [total]),
				rank: 2,
				protects: isProtected(figure)
			}
		];
	}
	const source = sourceOf(facts, figure);
	return breakdownRows(figure, source).flatMap(({ label: row, cells, reading }) => {
		// A merged row is the sum of its cells, so that it can be compared with any other use of them.
		const sum = sumOf(facts, source, cells);
		if (!sum || sum.sum.size === 0) return [];
		return [
			{
				key: rowKey(figure, cells),
				label: `${row} (${label})`,
				reveals: [sum],
				rank: 0,
				protects: true,
				hidden: reading.kind === 'withheld'
			}
		];
	});
}

/** Ways to look at the same figures, each of which could give a small number away. */
interface View {
	sources: Source[];
	resolve: Resolve;
	names: NamesOf;
}

/** Gives the lines of a file the names that they have in other versions as well. */
function namesIn(matches: { source: Source; other: Source; match: Match }[]): NamesOf {
	const more = (kind: 'rows' | 'cols', source: Source, line: number) =>
		matches.flatMap(({ source: from, other, match }) => {
			const there = from === source ? match[kind].get(line) : undefined;
			return there === undefined ? [] : ownNames[kind](other, there);
		});
	return {
		rows: (source, row) => [...ownNames.rows(source, row), ...more('rows', source, row)],
		cols: (source, col) => [...ownNames.cols(source, col), ...more('cols', source, col)]
	};
}

/**
 * A file that was corrected, renamed or added twice still counts nearly the same people. So every
 * report is judged with the versions side by side, matched by name and then by content, and once for
 * each version as if all of them came from that one.
 */

function viewsOf(project: Project, used: ReadonlySet<string>): View[] {
	const all = [...project.earlier, ...project.sources];
	const isEarlier = new Set(project.earlier);
	const versions = all.map((source) => {
		const others = all.filter((other) => {
			if (other === source || !used.has(other.id)) return false;
			return areVersions(other, source, !isEarlier.has(other) && !isEarlier.has(source));
		});
		return { source, others };
	});
	const asOne = versions
		.filter(({ others }) => others.length > 0)
		.map(({ source, others }): View => {
			const finds = new Map(others.map((other) => [other, matchByContent(other, source)]));
			return {
				sources: all.filter((other) => !finds.has(other)),
				names: namesIn(
					others.map((other) => ({ source, other, match: matchByContent(source, other) }))
				),
				resolve(from, ref) {
					const match = finds.get(from);
					if (!match) return { source: from, ref };
					const to = match.cell(ref);
					return to && { source, ref: to };
				}
			};
		});
	if (asOne.length === 0) return [{ sources: all, resolve: itself, names: ownNames }];
	const matchers = [
		matchByName,
		(from: Source, to: Source) => matchByContent(from, to, isEqual),
		// Two rows with new names and the same number could be either way round.
		(from: Source, to: Source) => matchByContent(from, to, isEqual, true)
	];
	const pairs = versions.flatMap(({ source, others }) => others.map((other) => [source, other]));
	const isNew = (match: (typeof matchers)[number], i: number) =>
		!matchers
			.slice(0, i)
			.some((before) =>
				pairs.every(([from, to]) => isSameMatch(match(from!, to!), before(from!, to!)))
			);
	return [...matchers.filter(isNew).map((match) => linked(all, versions, match)), ...asOne];
}

/** Keeps every version, and joins the cells that match and have the same number. */
function linked(
	all: Source[],
	versions: { source: Source; others: Source[] }[],
	match: (from: Source, to: Source) => Match
): View {
	const olderOf = new Map(
		versions.map(({ source, others }) => [
			source,
			others
				.filter((other) => all.indexOf(other) < all.indexOf(source))
				.map((other): [Source, Match] => [other, match(source, other)])
		])
	);
	const matches = [...olderOf].flatMap(([source, older]) =>
		older.map(([other, match]) => ({ source, other, match }))
	);
	return {
		sources: all,
		names: namesIn(matches),
		resolve(source, ref) {
			for (const [older, match] of olderOf.get(source)!) {
				const to = match.cell(ref);
				if (to && isSameCell(source, ref, older, to)) return { source: older, ref: to };
			}
			return { source, ref };
		}
	};
}

const signature = (sum: Sum) =>
	[...sum]
		.map(([cell, times]) => `${cell}×${times}`)
		.sort()
		.join('+');

/** Works out which numbers to withhold if these figures are published together. */
export function decideWithheld(project: Project, chosen: Figure[]): Map<string, Withheld> {
	const figures = [...chosen, ...project.published.flatMap((report) => report.figures)];
	const used = new Set(figures.flatMap((figure) => (isPair(figure) ? [] : [figure.sourceId])));
	for (const figure of chosen.filter(isPair)) {
		for (const part of project.figures) {
			if (isPair(part) || ![figure.partId, figure.wholeId].includes(part.id)) continue;
			used.add(part.sourceId);
		}
	}
	// What one view withholds stays withheld in the next, which then has little left to do.
	return viewsOf(project, used).reduce(
		(withheld, view) => decideIn(view, project, chosen, withheld),
		new Map<string, Withheld>()
	);
}

function decideIn(
	view: View,
	project: Project,
	chosen: Figure[],
	before: ReadonlyMap<string, Withheld>
): Map<string, Withheld> {
	const all = [...project.earlier, ...project.sources];
	const facts: Facts = {
		sources: new Map(all.map((source) => [source.id, source])),
		resolve: view.resolve,
		figures: new Map(project.figures.map((f) => [f.id, f])),
		values: new Map()
	};
	const sent = project.published.map((report) => ({
		report,
		facts: { ...facts, figures: new Map(report.figures.map((f) => [f.id, f])) }
	}));

	const partsOf = (figures: Figure[], among: Facts) =>
		figures
			.flatMap((f) =>
				isPair(f) ? [among.figures.get(f.partId)!, among.figures.get(f.wholeId)!] : [f]
			)
			.filter((figure) => !isPair(figure))
			.filter(countsPeople)
			.map((figure) => ({ figure, among }));
	const parts = [
		...partsOf(chosen, facts),
		...sent.flatMap(({ report, facts }) => partsOf(report.figures, facts))
	];
	const rows = parts.flatMap(({ figure, among }) => {
		if (figure.kind !== 'breakdown') return [];
		const source = sourceOf(among, figure);
		return breakdownRows(figure, source).flatMap(({ label, cells }) => {
			const sum = sumOf(among, source, cells);
			const isMerged = cells.length > 1;
			const names = [label, ...(cells.length === 1 ? view.names.rows(source, cells[0]!.row) : [])];
			return sum && sum.sum.size > 0 ? [{ ...sum, names, isMerged }] : [];
		});
	});
	const everySum = [
		...parts.flatMap(({ figure, among }) => {
			const sum = sumOfNumbers(among, figure);
			return sum ? [{ ...sum, breakdown: figure.kind === 'breakdown' }] : [];
		}),
		// A merged row can be the total of another table, as any other total can.
		...rows.filter(({ isMerged }) => isMerged).map((row) => ({ ...row, breakdown: false }))
	];
	const whole = [
		...new Map(everySum.map((w) => [`${w.breakdown} ${signature(w.sum)}`, w])).values()
	];
	const named = new Map<string, Shown & { names: string[] }>();
	for (const { names, sum, value, own } of rows) {
		const key = signature(sum);
		if (!named.has(key)) named.set(key, { sum, value, own, names: [] });
		named.get(key)!.names.push(...names);
	}
	const { equations, values, secret } = findAssumptions(
		view.sources,
		whole,
		project.minimum,
		(source, ref) => {
			const place = facts.resolve(source, ref) ?? { source, ref };
			return cellKey(place.source, place.ref);
		},
		[...named.values()],
		view.names
	);
	for (const [cell, value] of values) if (!facts.values.has(cell)) facts.values.set(cell, value);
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

	const isSmall = (value: number) => value > 0 && value < project.minimum;
	/** A number that is small only in this version says nothing about the small one. */
	const isUseful = ({ reveals }: { reveals: Shown[] }) =>
		!reveals.some(({ value, own }) => own !== null && isSmall(value) && !isSmall(own));
	const out = { shown: new Set<string>(), withheld: new Set<string>() } satisfies AlreadyOut;
	const isPublic = new Set<string>();
	const sentItems = sent.flatMap(({ report, facts }) =>
		report.figures
			.flatMap((figure) => itemsOf(facts, figure))
			// Some figures are recorded only because a comparison used them.
			.filter(({ key }) => key in report.shown)
			.filter(isUseful)
			.map((item) => {
				const key = `${report.id}/${item.key}`;
				if (report.shown[item.key]) {
					out.shown.add(key);
					item.reveals.forEach(({ sum }) => isPublic.add(signature(sum)));
				} else out.withheld.add(key);
				return { ...item, key };
			})
	);
	const items = chosen.flatMap((figure) => itemsOf(facts, figure)).filter(isUseful);
	for (const { key, reveals } of items) {
		if (reveals.every(({ sum }) => isPublic.has(signature(sum)))) out.shown.add(key);
	}

	const nameCell = (key: string) => {
		const [id, row, col, others] = key.split(':');
		const source = facts.sources.get(id!)!;
		const name = `${rowLabel(source, Number(row))}, ${heading(source, Number(col))}`;
		return others ? `people in no group of “${name}”` : name;
	};
	const withheld = decide(
		[...items, ...sentItems],
		facts.values,
		equations,
		project.minimum,
		nameCell,
		out,
		secret,
		before
	);
	const keys = new Set(items.map(({ key }) => key));
	return new Map([...before, ...[...withheld].filter(([key]) => keys.has(key))]);
}

/** Records what a report shows at the moment it is downloaded or copied. */
export function addSent(
	project: Project,
	report: { templateId: string; title: string; figureIds: string[] },
	withheld: ReadonlyMap<string, Withheld>
): Project {
	const figures = new Map(project.figures.map((figure) => [figure.id, figure]));
	const sources = new Map(project.sources.map((source) => [source.id, source]));
	const facts: Facts = { sources, resolve: itself, figures, values: new Map() };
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
