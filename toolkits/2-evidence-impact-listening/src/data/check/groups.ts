/**
 * Works out whether a set of row or column names splits people into separate groups, such as age
 * bands. Separate groups can be added together. Activities and months cannot, because one person
 * can be in several.
 */
import { plain } from './problem';

/** Ages in whole years, both ends included. */
export interface AgeBand {
	from: number;
	to: number;
}

const BAND =
	/^(?:aged? )?(\d{1,3}) ?(?:-|–|—|to) ?(\d{1,3})(?: ?(?:years?|yrs?)(?: old)?| ?year olds)?$/i;
const UP_TO =
	/^(?:aged? )?(under|below|<|up to|less than) ?(\d{1,3})s?(?: ?(?:years?|yrs?)(?: old)?)?$/i;
const FROM =
	/^(?:aged? )?(?:(over|>) ?(\d{1,3})s?|(\d{1,3}) ?(?:\+|plus|and (?:over|above|older)|or (?:over|above|older)))(?: ?(?:years?|yrs?)(?: old)?)?$/i;

export function readAgeBand(value: string): AgeBand | null {
	const text = value.trim().replace(/^ages? /i, '');
	let m = BAND.exec(text);
	if (m) return +m[1]! < +m[2]! && +m[2]! <= 120 ? { from: +m[1]!, to: +m[2]! } : null;
	if ((m = UP_TO.exec(text))) {
		return { from: 0, to: /up to/i.test(m[1]!) ? +m[2]! : +m[2]! - 1 };
	}
	if ((m = FROM.exec(text))) return { from: m[2] ? +m[2] + 1 : +m[3]!, to: Infinity };
	return null;
}

const UNSTATED =
	/^(not (known|stated|given|recorded|disclosed|provided|specified)|unknown|unspecified|undisclosed|prefer not to (say|answer)|no (answer|response|reply)|blank|missing|declined)\b/;
const REMAINDER = /^(other|another)\b/;

/** “Prefer not to say”, “Unknown”: people whose answer is missing. */
export function isUnstated(name: string): boolean {
	return UNSTATED.test(plain(name));
}

const EXCLUSIVE: RegExp[] = [
	/^(male|female|man|men|woman|women|boy|girl|non binary|nonbinary|transgender|m|f|self describe[d]?|another gender( identity)?|gender (fluid|queer))$/,
	/^(yes|no|y|n)$/,
	/^(disabled|not disabled|non disabled|no disability|disability)$/,
	/^(new|returning|existing|already known|new people|returning people|existing people)$/,
	/^(asian|black|mixed|white|arab|other ethnic|any other|chinese|indian|pakistani|bangladeshi)\b/
];

/**
 * Headings that say the names below describe who people are or where they live. The whole heading
 * has to match, because “Age UK project” and “Employment support” name things people go to. One
 * person can have several disabilities, so that heading is left out.
 */
const DESCRIBES_PEOPLE =
	/^((age|gender|sex|ethnic(ity)?|religion|faith|religion or belief|sexual orientation|sexuality|(housing )?tenure|employment status|(home |electoral )?(ward|borough|district|local authority|town|area)( of residence)?|(home )?post ?code|(where )?(people|they|participants?) live|lives? in)( (group|band|bracket|range|origin|background|identity|category|area|district|sector))?|home area)s?$/i;

/**
 * True when no one can belong to two of these groups at the same time. The heading over the names
 * helps: people live in one ward, though they can go to several sites.
 */
export function areSeparateGroups(names: string[], heading = ''): boolean {
	if (DESCRIBES_PEOPLE.test(heading.trim()) && !names.some((name) => readAgeBand(name)))
		return true;
	const known = names.filter((name) => !isUnstated(name) && !REMAINDER.test(plain(name)));
	if (known.length < 2) return false;
	const bands = known.map(readAgeBand);
	if (bands.every((band) => band !== null)) {
		return !bands.some((a, i) => bands.slice(i + 1).some((b) => countTwice(a, b)));
	}
	return EXCLUSIVE.some((pattern) => known.every((name) => pattern.test(plain(name))));
}

/**
 * True when someone could be counted in both bands. “11–16” and “16–24” share an age by a slip in the
 * label, and each person is still in one of them. “65” and “65+” also share one age, but the first is
 * wholly inside the second.
 */
export function countTwice(a: AgeBand, b: AgeBand): boolean {
	const shared = Math.min(a.to, b.to) - Math.max(a.from, b.from) + 1;
	const narrower = Math.min(a.to - a.from, b.to - b.from) + 1;
	return shared > 1 || shared === narrower;
}

interface Overlap {
	/** The youngest age in both bands, and how many ages are in both. */
	shared: number;
	ages: number;
	between: [number, number];
}

/** Pairs of age bands that share an age, such as 11–16 and 16–24. */
export function overlaps(bands: AgeBand[]): Overlap[] {
	const found: Overlap[] = [];
	const order = bands.map((band, i) => ({ ...band, i })).sort((a, b) => a.from - b.from);
	for (let n = 1; n < order.length; n += 1) {
		const [before, after] = [order[n - 1]!, order[n]!];
		if (after.from <= before.to) {
			const ages = Math.min(before.to, after.to) - after.from + 1;
			found.push({ shared: after.from, ages, between: [before.i, after.i] });
		}
	}
	return found;
}

/** Ages that no band covers, between the youngest and oldest band. */
export function gaps(bands: AgeBand[]): AgeBand[] {
	const order = [...bands].sort((a, b) => a.from - b.from);
	const found: AgeBand[] = [];
	let reached = order[0]?.to ?? 0;
	for (const band of order.slice(1)) {
		if (band.from > reached + 1) found.push({ from: reached + 1, to: band.from - 1 });
		reached = Math.max(reached, band.to);
	}
	return found;
}
