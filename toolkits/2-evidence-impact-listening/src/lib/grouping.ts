import { checkAdding, isTotalName } from '../data/check';
import { agesToCount, dividedBy, regroupAges, regroupEthnicity } from '../data/reference/regroup';
import { namesOf, type BreakdownFigure, type Figure, type Measure, type RowGroup } from './figures';
import type { CellRef, Source } from './table';

/** Fills the groups that a funder asks for from the rows someone chose. */

/** The row for people who fit in no group the funder asks for. Without it nobody would miss them. */
export const LEFT_OUT = 'In none of these groups';

export interface Grouping {
	groups: RowGroup[];
	/** Rows that this page cannot place, for the person to decide. The answer is null until then. */
	asked: { name: string; part: number; why: string; answer: string | null }[];
	/** Why no figure can be made from these rows as they are. */
	problem: string | null;
}

/** What the chosen rows divide people by, when a funder’s groups can be made from them. */
export function groupedBy(cells: CellRef[], source: Source): 'age' | 'ethnicity' | null {
	const inOneLine = ['row', 'col'].some((way) =>
		cells.every((ref) => ref[way as keyof CellRef] === cells[0]![way as keyof CellRef])
	);
	return cells.length > 1 && inOneLine ? dividedBy(namesOf(cells, source)) : null;
}

/** One group on each line, as pasted from a form. A total is not a group, so it is kept apart. */
export function readGroups(text: string): { wanted: string[]; totals: string[] } {
	const lines = text.split('\n').map((line) => line.replace(/^\s*[-–•▪●○☐□*]\s+/, '').trim());
	const names = [...new Set(lines)].filter(Boolean);
	return {
		wanted: names.filter((name) => !isTotalName(name)),
		totals: names.filter(isTotalName)
	};
}

export function groupRows(
	cells: CellRef[],
	source: Source,
	measure: Measure,
	wanted: string[],
	/** Where the person put each row that was asked about, by its place in `cells`. */
	placed: ReadonlyMap<number, string>
): Grouping {
	const names = namesOf(cells, source);
	const regroup = dividedBy(names) === 'age' ? regroupAges : regroupEthnicity;
	const { rows, unfilled, unplaced, twice } = regroup(names, wanted, placed);
	const labels = [...new Set([...wanted, ...rows.map(({ label }) => label)])];
	const groups = labels.map((label): RowGroup => {
		const row = rows.find((r) => r.label === label);
		if (!row) return { label, cells: [], note: unfilled.find((r) => r.label === label)!.why };
		const note = row.note === undefined ? {} : { note: row.note };
		return { label, cells: row.parts.map((part) => cells[part]!), ...note };
	});
	if (unplaced.length > 0) {
		groups.push({
			label: LEFT_OUT,
			cells: unplaced.map(({ part }) => cells[part]!),
			note: unplaced.map(({ why }) => why).join(' ')
		});
	}
	const added = groups.filter((group) => group.cells.length > 1);
	const wrong = added
		.flatMap((group) => checkAdding(source, group.cells, measure).problems)
		.find(({ level }) => level === 'stop');
	const isFilled = rows.some(({ label }) => wanted.includes(label));
	const answers = [...wanted, LEFT_OUT];
	return {
		groups,
		asked: regroup(names, wanted)
			.unplaced.filter(({ ask }) => ask)
			.map(({ part, why }) => {
				const answer = answers.find((label) => label === placed.get(part)) ?? null;
				return { part, why, name: names[part]!, answer };
			}),
		problem:
			(names.some(isTotalName)
				? 'Your choice includes a total and the groups it already covers. Leave the total out.'
				: null) ??
			twice ??
			wrong?.message ??
			(isFilled ? null : 'None of these groups can be filled from the rows you chose.')
	};
}

/** Ages to count people in from now on, so that every group asked for so far can be filled. */
export function agesForNextTime(wanted: string[], figures: Figure[]): string[] {
	const others = figures.flatMap((figure) =>
		figure.kind === 'breakdown' ? [labelsOf(figure)] : []
	);
	return agesToCount(wanted, ...others);
}

const labelsOf = ({ groups = [] }: BreakdownFigure) => groups.map(({ label }) => label);
