/**
 * Puts the groups in a charity’s file into the groups a funder asks for.
 *
 * Whole groups can be merged, because each person is in one age group and one ethnic group. A group
 * can never be split: “10–17” does not say how many were under 16. When that happens the funder’s
 * group is left unfilled and the reason is given. It is never estimated.
 */
import { gaps, isUnstated, readAgeBand, type AgeBand } from '../check/groups';
import { list, plain } from '../check/problem';
import data from './ethnic-groups.json';

export interface Regrouped {
	/** In the funder’s order. `parts` are positions in the names that were passed in. */
	rows: { label: string; parts: number[]; note?: string }[];
	/** Groups the funder asks for that this file cannot give. */
	unfilled: { label: string; why: string }[];
	/** Every name that is not in `rows`. The people in them would be missing, so say so. */
	unplaced: { part: number; why: string }[];
}

export const ETHNIC_HEADINGS: readonly string[] = data.headings.map(({ name }) => name);

const NOT_STATED = 'Not stated';
const NO_ROW = 'Your file has no row for this group, which is not the same as zero.';

/** The names must not include totals, which would count everyone twice. */
export function regroupAges(names: string[], wanted: string[]): Regrouped {
	const groups = wanted.map((label) => ({ label, band: ageIn(label), parts: [] as number[] }));
	const asked = groups.filter((g): g is typeof g & { band: AgeBand } => g.band !== null);
	const bands = names.map(ageIn);
	const unplaced: Regrouped['unplaced'] = [];
	/** Why a funder’s group cannot be filled. */
	const blocked = new Map<string, string>();

	names.forEach((name, part) => {
		if (isUnstated(name)) return;
		const band = bands[part];
		if (!band) {
			unplaced.push({ part, why: `“${name}” does not say which ages it covers.` });
			return;
		}
		const touched = asked.filter((g) => g.band.from <= band.to && g.band.to >= band.from);
		// “Under 18” beside “11–17” is a subtotal, or counts some people twice. “11–16” and “16–24”
		// share one age by a slip in the label, and each person is still in one of them.
		const twice = names.find(
			(_, other) => other !== part && bands[other] && sharedAges(band, bands[other]) > 1
		);
		if (twice !== undefined) {
			const why = `“${name}” and “${twice}” in your file cover some of the same ages, so adding them could count people twice. If one is a subtotal, leave it out.`;
			for (const { label } of touched) blocked.set(label, why);
			unplaced.push({ part, why });
			return;
		}
		const homes = touched.filter((g) => g.band.from <= band.from && g.band.to >= band.to);
		if (homes.length === 1) {
			homes[0]!.parts.push(part);
			return;
		}
		const split = `Your file counts “${name}” as one group, and it cannot be split.`;
		for (const { label } of touched) if (!blocked.has(label)) blocked.set(label, split);
		const labels = list(
			touched.map(({ label }) => `“${label}”`),
			5
		);
		unplaced.push({
			part,
			why:
				touched.length === 0
					? `The funder has no group for “${name}”.`
					: homes.length > 1
						? `“${name}” fits more than one of the funder’s groups: ${labels}.`
						: `“${name}” is not wholly inside one of the funder’s groups. It overlaps ${labels}.`
		});
	});

	const rows: Regrouped['rows'] = [];
	const unfilled: Regrouped['unfilled'] = [];
	for (const { label, band, parts } of groups) {
		if (isUnstated(label)) continue;
		const why = blocked.get(label);
		if (!band) {
			unfilled.push({ label, why: `“${label}” does not say which ages it covers.` });
		} else if (why) {
			unfilled.push({ label, why });
			unplaced.push(
				...parts.map((part) => ({
					part,
					why: `“${names[part]}” belongs in “${label}”, which cannot be filled.`
				}))
			);
		} else if (parts.length === 0) {
			unfilled.push({ label, why: NO_ROW });
		} else {
			const missing = agesWithoutRow(
				band,
				parts.map((part) => bands[part]!)
			);
			const note = `Your file has no row for ages ${list(missing.map(showBand))}.`;
			rows.push({ label, parts, ...(missing.length > 0 ? { note } : {}) });
		}
	}
	const unstated = unstatedRows(names, wanted.filter(isUnstated));
	return { rows: [...rows, ...unstated], unfilled, unplaced: inOrder(unplaced) };
}

/** Puts ethnic groups under the five Census headings. */
export function regroupEthnicity(names: string[]): Regrouped {
	const unplaced: Regrouped['unplaced'] = [];
	const found = names.map((name) => ETHNIC.get(wordsIn(name)));
	// The Census has “Any other ethnic group” inside “Other ethnic group”. On its own, either is a group.
	const others = names.filter((name) => wordsIn(name) === 'other').length;
	const isHeading = (part: number) =>
		wordsIn(names[part]!) === 'other'
			? others > 1 && !/^any\b/i.test(names[part]!.trim())
			: found[part]!.isHeading;

	const rows = ETHNIC_HEADINGS.map((label) => {
		const parts = names.map((_, part) => part).filter((part) => found[part]?.heading === label);
		const heading = parts.find(isHeading);
		// “Asian” beside “Indian” is a total or a remainder, and the file does not say which.
		if (heading === undefined || parts.every(isHeading)) return { label, parts };
		const why = `Your file has both “${names[heading]}” and groups that belong inside it. If that row is their total, leave it out.`;
		unplaced.push(...parts.map((part) => ({ part, why })));
		return { label, parts: [], why };
	});
	names.forEach((name, part) => {
		if (found[part] || isUnstated(name)) return;
		unplaced.push({ part, why: `“${name}” is not in the Census list, so choose a group for it.` });
	});
	return {
		rows: [
			...rows.filter(({ parts }) => parts.length > 0).map(({ label, parts }) => ({ label, parts })),
			...unstatedRows(names, [])
		],
		unfilled: rows
			.filter(({ parts }) => parts.length === 0)
			.map(({ label, why }) => ({ label, why: why ?? NO_ROW })),
		unplaced: inOrder(unplaced)
	};
}

function inOrder(unplaced: Regrouped['unplaced']): Regrouped['unplaced'] {
	return unplaced.toSorted((a, b) => a.part - b.part);
}

/** People whose answer is missing stay in the table, so that it still adds up. */
function unstatedRows(names: string[], wanted: string[]): Regrouped['rows'] {
	const rows = new Map<string, number[]>();
	names.forEach((name, part) => {
		if (!isUnstated(name)) return;
		const label = wanted.find((w) => plain(w) === plain(name)) ?? wanted[0] ?? NOT_STATED;
		rows.set(label, [...(rows.get(label) ?? []), part]);
	});
	return [...rows].map(([label, parts]) => ({ label, parts }));
}

/** “Children (0-5 years)” and “Adults: 18 to 64” give the ages after a word. */
function ageIn(name: string): AgeBand | null {
	const inside = /\(([^)]+)\)\s*$|:\s*(.+)$/.exec(name);
	return (
		readAgeBand(name.replace(/\s+/g, ' ')) ??
		readAgeBand((inside?.[1] ?? inside?.[2] ?? '').replace(/\s+/g, ' '))
	);
}

function sharedAges(a: AgeBand, b: AgeBand): number {
	return Math.min(a.to, b.to) - Math.max(a.from, b.from) + 1;
}

function agesWithoutRow(band: AgeBand, have: AgeBand[]): AgeBand[] {
	const edges = [
		{ from: band.from - 1, to: band.from - 1 },
		...have,
		...(band.to === Infinity
			? have.some(({ to }) => to === Infinity)
				? []
				: [{ from: Infinity, to: Infinity }]
			: [{ from: band.to + 1, to: band.to + 1 }])
	];
	return gaps(edges);
}

function showBand({ from, to }: AgeBand): string {
	if (to === Infinity) return `${from} and over`;
	return from === to ? String(from) : `${from} to ${to}`;
}

/** The same words in any order, without the ones that forms add or leave out. */
function wordsIn(name: string): string {
	const words = plain(name)
		.split(' ')
		.filter((word) => !/^(or|and|any|ethnic|group|background|please|describe)$/.test(word));
	return [...new Set(words)].sort().join(' ');
}

const ETHNIC = new Map<string, { heading: string; isHeading: boolean }>(
	data.headings.flatMap((heading) => [
		...heading.groups.flatMap(({ name, also }) =>
			[name, ...also].map((n) => [wordsIn(n), { heading: heading.name, isHeading: false }] as const)
		),
		...[heading.name, ...heading.also].map(
			(n) => [wordsIn(n), { heading: heading.name, isHeading: true }] as const
		)
	])
);
