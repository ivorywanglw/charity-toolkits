/**
 * Puts the groups in a charity’s file into the groups a funder asks for.
 *
 * Whole groups can be merged, because each person is in one age group and one ethnic group. A group
 * can never be split: “10–17” does not say how many were under 16. When that happens the funder’s
 * group is left unfilled and the reason is given. It is never estimated.
 */
import { countTwice, gaps, isUnstated, readAgeBand, type AgeBand } from '../check/groups';
import { list, plain } from '../check/problem';
import data from './ethnic-groups.json';

export interface Regrouped {
	/** In the funder’s order. `parts` are positions in the names that were passed in. */
	rows: { label: string; parts: number[]; note?: string }[];
	/** Groups the funder asks for that this file cannot give. */
	unfilled: { label: string; why: string }[];
	/** Every name that is not in `rows`. The people in them would be missing, so say so. */
	unplaced: Unplaced[];
	/** Set when two names cover some of the same people. Nothing here can be added until one goes. */
	twice: string | null;
}

export interface Unplaced {
	part: number;
	why: string;
	/** True when the name is only unknown to this tool, so the person can say where it belongs. */
	ask: boolean;
}

/** Where a person put a name that the tool asked about, by its position. */
export type Chosen = ReadonlyMap<number, string>;

export const ETHNIC_HEADINGS: readonly string[] = data.headings.map(({ name }) => name);

const NONE: Chosen = new Map();
const NOT_STATED = 'Not stated';
const COUNTED_TWICE =
	'so adding them could count people twice. If one is a subtotal, leave it out.';
const NO_ROW = 'None of the chosen rows is for this group.';

/** The names must not include totals, which would count everyone twice. */
export function regroupAges(names: string[], wanted: string[], chosen: Chosen = NONE): Regrouped {
	const bands = names.map(ageIn);
	const asked = wanted.flatMap((label) => {
		const band = ageIn(label);
		return band ? [{ label, band }] : [];
	});
	const placing = new Placing(names, wanted, chosen);

	names.forEach((name, part) => {
		const band = bands[part];
		if (isUnstated(name)) return;
		if (!band) {
			placing.ask(part, `“${name}” does not say which ages it covers.`);
			return;
		}
		const touched = asked.filter((g) => sharedAges(g.band, band) > 0);
		const labels = touched.map(({ label }) => label);
		// “Under 18” beside “11–17” is a subtotal, or counts some people twice.
		const twice = names.find(
			(_, other) => other !== part && bands[other] && countTwice(band, bands[other])
		);
		const homes = touched.filter((g) => g.band.from <= band.from && g.band.to >= band.to);
		if (twice !== undefined) {
			placing.block(part, labels, placing.overlap(name, twice));
		} else if (homes.length === 1) {
			placing.put(part, homes[0]!.label);
		} else if (touched.length === 0) {
			placing.leave(part, `The funder has no group for “${name}”.`);
		} else {
			placing.block(
				part,
				labels,
				homes.length > 1
					? `“${name}” fits more than one of the funder’s groups: ${quoted(labels)}.`
					: `“${name}” is not wholly inside one of the funder’s groups. It overlaps ${quoted(labels)}.`,
				homes.length > 1
					? `It shares ages with another of the funder’s groups.`
					: `The file counts “${name}” as one group, and it cannot be split.`
			);
		}
	});

	return placing.result((label, parts) => {
		const band = ageIn(label);
		if (parts.length === 0) {
			return band || isUnstated(label) ? NO_ROW : `“${label}” does not say which ages it covers.`;
		}
		const have = parts.map((part) => bands[part]);
		// A name that a person placed may cover any ages, so nothing can be said about gaps.
		if (!band || have.some((b) => !b)) return undefined;
		const missing = agesWithoutRow(band, have as AgeBand[]);
		return missing.length > 0
			? `The chosen rows leave out ages ${list(missing.map(showBand))}.`
			: undefined;
	});
}

/** Puts ethnic groups under the groups a funder lists, or under the five Census headings. */
export function regroupEthnicity(
	names: string[],
	wanted: readonly string[] = ETHNIC_HEADINGS,
	chosen: Chosen = NONE
): Regrouped {
	const placing = new Placing(names, wanted, chosen);
	const have = readEthnic(names);
	const asked = readEthnic(wanted);
	const claims = asked.map((_, i) => coveredBy(asked, i));
	const touching = (people: string[]) =>
		wanted.filter((_, i) => people.some((kind) => claims[i]!.includes(kind)));

	names.forEach((name, part) => {
		const entry = have[part];
		if (isUnstated(name)) return;
		if (!entry) {
			placing.ask(part, `“${name}” is not in the Census list.`);
			return;
		}
		// “Asian” beside “Indian” is a total or a remainder, and the file does not say which.
		// “Indian” beside “Asian Indian” is the same group twice.
		const clash = names.find(
			(_, i) => i !== part && have[i] && named(have[i]).some((kind) => named(entry).includes(kind))
		);
		if (clash !== undefined) {
			const inside = GROUPS_IN.get(entry.heading)!.flat();
			placing.block(part, touching(inside), placing.overlap(name, clash));
			return;
		}
		const covers = coveredBy(have, part);
		const homes = touching(covers);
		if (homes.length === 0) {
			placing.ask(part, `The funder has no group for “${name}”.`);
		} else if (
			homes.length === 1 &&
			covers.every((kind) => claims[wanted.indexOf(homes[0]!)]!.includes(kind))
		) {
			placing.put(part, homes[0]!);
		} else {
			const extra = entry.isRest ? 'may include' : 'covers';
			const why =
				homes.length === 1
					? `“${name}” ${extra} more people than “${homes[0]}” does.`
					: `“${name}” ${extra} people from more than one of the funder’s groups: ${quoted(homes)}.`;
			placing.block(
				part,
				homes,
				why,
				`The file counts “${name}” as one group, and it cannot be split.`
			);
		}
	});
	return placing.result((label, parts) => {
		if (parts.length > 0) return undefined;
		const isKnown = asked[wanted.indexOf(label)] || isUnstated(label);
		return isKnown ? NO_ROW : `“${label}” is not in the Census list, and no row was put in it.`;
	});
}

/** What these names divide people by, or null when nothing here can regroup them. */
export function dividedBy(names: string[]): 'age' | 'ethnicity' | null {
	const known = names.filter((name) => !isUnstated(name));
	const ethnic = readEthnic(known);
	const isMost = (count: number) => count > known.length / 2;
	if (isMost(known.filter((name) => ageIn(name) || AGE_WORD.test(name.trim())).length))
		return 'age';
	return isMost(ethnic.filter((entry) => entry !== undefined).length) ? 'ethnicity' : null;
}

/** Keeps track of where every name goes, so that none is lost. */
class Placing {
	private readonly home = new Map<number, string>();
	private readonly blocked = new Map<string, string>();
	private readonly unplaced: Unplaced[] = [];
	private twice: string | null = null;

	constructor(
		private readonly names: string[],
		private readonly wanted: readonly string[],
		private readonly chosen: Chosen
	) {
		// The same ages can come up in two tables, one above the other.
		const repeated = names.find((name, i) => names.findIndex((n) => plain(n) === plain(name)) < i);
		if (repeated !== undefined) {
			this.twice = `“${repeated}” is there more than once, ${COUNTED_TWICE}`;
		}
		// People whose answer is missing stay in the table, so that it still adds up.
		const unstated = wanted.filter(isUnstated);
		names.forEach((name, part) => {
			if (!isUnstated(name)) return;
			this.put(part, unstated.find((w) => plain(w) === plain(name)) ?? unstated[0] ?? NOT_STATED);
		});
	}

	/** Two names that cover some of the same people. */
	overlap(name: string, other: string): string {
		const why = `“${name}” and “${other}” cover some of the same people, ${COUNTED_TWICE}`;
		this.twice ??= why;
		return why;
	}

	put(part: number, label: string) {
		this.home.set(part, label);
	}

	leave(part: number, why: string) {
		this.unplaced.push({ part, why, ask: false });
	}

	ask(part: number, why: string) {
		const label = this.chosen.get(part);
		if (label !== undefined && this.wanted.includes(label)) this.put(part, label);
		else this.unplaced.push({ part, why, ask: true });
	}

	/** This name belongs partly in each of these groups, so none of them can be filled. */
	block(part: number, labels: readonly string[], why: string, whyEmpty = why) {
		for (const label of labels) if (!this.blocked.has(label)) this.blocked.set(label, whyEmpty);
		this.leave(part, why);
	}

	/** `noteFor` says why a group is empty, or what is missing from one that is not. */
	result(noteFor: (label: string, parts: number[]) => string | undefined): Regrouped {
		const rows: Regrouped['rows'] = [];
		const unfilled: Regrouped['unfilled'] = [];
		const labels = [...new Set([...this.wanted, ...this.home.values()])];
		for (const label of labels) {
			const parts = this.names.flatMap((_, part) => (this.home.get(part) === label ? [part] : []));
			const why = this.blocked.get(label);
			if (why) {
				unfilled.push({ label, why });
				for (const part of parts) {
					this.leave(part, `“${this.names[part]}” belongs in “${label}”, which cannot be filled.`);
				}
			} else if (parts.length === 0) {
				unfilled.push({ label, why: noteFor(label, parts)! });
			} else {
				const note = noteFor(label, parts);
				rows.push({ label, parts, ...(note ? { note } : {}) });
			}
		}
		const unplaced = this.unplaced.toSorted((a, b) => a.part - b.part);
		return { rows, unfilled, unplaced, twice: this.twice };
	}
}

function quoted(labels: readonly string[]): string {
	return list(
		labels.map((label) => `“${label}”`),
		5
	);
}

/**
 * The widest age groups that would fill every one of these lists. Few files can be regrouped from one
 * funder’s ages to another’s, so this is what to count in next time.
 */
export function agesToCount(...lists: (readonly string[])[]): string[] {
	const bands = lists.flat().flatMap((label) => ageIn(label) ?? []);
	const starts = new Set([0, ...bands.flatMap(({ from, to }) => [from, to + 1])]);
	const edges = [...starts].filter(Number.isFinite).sort((a, b) => a - b);
	return edges.map((from, i) => {
		const next = edges[i + 1];
		return next === undefined ? `${from}+` : next === from + 1 ? `${from}` : `${from}-${next - 1}`;
	});
}

/** Not any word, because “Years 7-9” and “Room 10-12” are not ages. */
const WORDS =
	'babies|toddlers|children|teenagers|young people|(?:young |older )?adults|older people|pensioners';
/** A name that is about age and does not say which ages, so the page has to ask. */
const AGE_WORD = new RegExp(`^(?:${WORDS})$`, 'i');
const AFTER_WORD = new RegExp(`^(?:${WORDS}|people),? (.+)$`, 'i');

/**
 * “Children (0-5 years)”, “Adults: 18 to 64” and “Adults 18+” give the ages after a word. One age,
 * such as “16”, is read here because the names are known to be ages.
 */
function ageIn(name: string): AgeBand | null {
	const text = name.replace(/\s+/g, ' ').trim();
	const inside = /\(([^)]+)\)$|: ?(.+)$/.exec(text);
	const read = (value: string) => {
		const one = /^(?:aged? )?(\d{1,3})(?: ?(?:years?|yrs?)(?: old)?)?$/i.exec(value);
		return one && +one[1]! <= 120 ? { from: +one[1]!, to: +one[1]! } : readAgeBand(value);
	};
	return (
		read(text) ??
		read(inside?.[1] ?? inside?.[2] ?? '') ??
		readAgeBand(AFTER_WORD.exec(text)?.[1] ?? '')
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

interface Ethnic {
	heading: string;
	/**
	 * Everyone the name covers. “White English” is one part of the Census group “English, Welsh,
	 * Scottish, Northern Irish or British”, so that group covers its parts and whoever is in none.
	 */
	covers: string[];
	/** “Any other Asian background” and the like. */
	isRest: boolean;
}

/** The people that a name covers whatever else is in the list. */
const named = ({ covers, isRest }: Ethnic) => (isRest ? covers.slice(0, 1) : covers);

/**
 * “White other” is everyone under White whom the list does not name. In a file with no Irish row it
 * may hold Irish people, so it is not the same as “White other” in a list that has one.
 */
function coveredBy(list: (Ethnic | undefined)[], i: number): string[] {
	const entry = list[i];
	if (!entry?.isRest) return entry?.covers ?? [];
	const groups = GROUPS_IN.get(entry.heading)!;
	const others = list.flatMap((other, j) =>
		i !== j && other && !isHeading(other) ? named(other) : []
	);
	const unseen = groups.filter((group) => !group.some((kind) => others.includes(kind)));
	const own = entry.covers.filter((kind, k) => k === 0 || !others.includes(kind));
	return [...new Set([...own, ...unseen.flat()])];
}

const isHeading = ({ heading, covers }: Ethnic) =>
	covers.length === GROUPS_IN.get(heading)!.flat().length;

/** The same words in any order, without the ones that forms add or leave out. */
function wordsIn(name: string): string {
	const words = plain(name)
		.split(' ')
		.filter((word) => !/^(or|and|any|ethnic|group|background|please|describe)$/.test(word));
	return [...new Set(words)].sort().join(' ');
}

interface Listed {
	name: string;
	/** Other names for the same people. */
	also: string[];
	/** Names for some of the people in a group. */
	parts?: string[];
}

interface Heading extends Listed {
	groups: Listed[];
	/** Names for several groups or parts at once, such as “Gypsy, Roma or Traveller”. */
	joined?: { name: string; covers: string[] }[];
}

const HEADINGS: Heading[] = data.headings;

/** The name of a group also stands for the people in it who are in none of its parts. */
const kindsIn = ({ name, parts = [] }: Listed) => [name, ...parts];

/** The kinds of people in each group under a heading. */
const GROUPS_IN = new Map(HEADINGS.map((h) => [h.name, h.groups.map(kindsIn)]));

const ETHNIC = new Map<string, Ethnic>(
	HEADINGS.flatMap((heading) => {
		const entry = (name: string, covers: string[], isRest = false): [string, Ethnic] => [
			wordsIn(name),
			{ heading: heading.name, covers, isRest }
		];
		const all = GROUPS_IN.get(heading.name)!.flat();
		// The groups come last, because “Other ethnic group” and “Any other ethnic group” read the same.
		return [
			...[heading.name, ...heading.also].map((name) => entry(name, all)),
			...heading.groups.flatMap((group) => {
				const isRest = /^any other/i.test(group.name);
				return [
					...[group.name, ...group.also].map((name) => entry(name, kindsIn(group), isRest)),
					...(group.parts ?? []).map((name) => entry(name, [name]))
				];
			}),
			...(heading.joined ?? []).map(({ name, covers }) => entry(name, covers))
		];
	})
);

/** The Census has “Any other ethnic group” inside “Other ethnic group”. Only a list with both means the heading. */
function readEthnic(names: readonly string[]): (Ethnic | undefined)[] {
	const both = names.filter((name) => wordsIn(name) === 'other').length > 1;
	return names.map((name) => {
		const entry = ETHNIC.get(wordsIn(name));
		const isWhole = both && wordsIn(name) === 'other' && !/^any\b/i.test(name.trim());
		if (!entry || !isWhole) return entry;
		return { ...entry, covers: GROUPS_IN.get(entry.heading)!.flat(), isRest: false };
	});
}
