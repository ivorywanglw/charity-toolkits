/**
 * How similar a charity on the register looks to the one searched for: purpose, size and location.
 * Size and location only count as far as the purpose matches. Two neighbours of the same size that
 * do unrelated work score nothing.
 *
 * A part that cannot be worked out is `null`, never a middling number. The total is
 * judged on the parts that are known, so a charity with no published income is
 * neither rewarded nor penalised for the gap.
 */
import { stem } from './stem.ts';
import { findTerms, normaliseText } from './terms.ts';

export const PEER_MAX = { purpose: 40, size: 30, location: 30 } as const;

export type PeerScore = {
	purpose: number | null;
	size: number | null;
	location: number | null;
	/** 0 to 100 over the parts that are known. Null when purpose is unknown. */
	total: number | null;
};

const TAG_TERMS = {
	children: ['child', 'children', 'young people', 'youth', 'school', 'pupil'],
	education: ['education*', 'learning', 'training', 'school', 'literacy'],
	health: ['health', 'wellbeing', 'medical', 'nhs'],
	'mental-health': ['mental health', 'counsell*', 'wellbeing', 'anxiety', 'depression'],
	housing: ['housing', 'homeless*', 'tenancy', 'tenancies', 'accommodation'],
	homelessness: ['homeless*', 'rough sleep*', 'hostel'],
	refugees: ['refugee', 'asylum', 'migrant', 'migration'],
	advice: ['advice', 'advocacy', 'information', 'guidance'],
	poverty: ['poverty', 'hardship', 'crisis', 'destitut*'],
	food: ['food', 'meal', 'hunger', 'foodbank'],
	community: ['community', 'communities', 'neighbourhood', 'local'],
	arts: ['art', 'drama', 'theatre', 'creative', 'music'],
	'older-people': [
		'older people',
		'older adult',
		'older person',
		'older men',
		'older women',
		'ageing',
		'elderly',
		'pensioner'
	],
	youth: ['youth', 'teenage*', 'young adult'],
	families: ['family', 'families', 'parent', 'parenting', 'carer'],
	benefits: ['welfare benefit', 'benefits advice', 'universal credit', 'welfare rights'],
	debt: ['debt', 'money advice'],
	digital: ['digital', 'online', 'computer', 'internet'],
	sport: [
		'sport',
		'sporting',
		'football',
		'basketball',
		'cricket',
		'boxing',
		'athletic*',
		'physical activity',
		'recreation'
	],
	disability: [
		'disab*',
		'special needs',
		'special educational needs',
		'learning difficult*',
		'autis*'
	],
	'domestic-abuse': [
		'domestic abuse',
		'domestic violence',
		'domestic sexual',
		'domestic and sexual',
		'sexual violence',
		'gender based violence',
		'violence against women',
		'coercive control'
	],
	environment: [
		'environmental',
		'the environment',
		'natural environment',
		'climate',
		'green space',
		'conservation',
		'surplus food',
		'biodiversity'
	],
	advocacy: ['campaign*', 'advocacy', 'policy'],
	local: ['local', 'borough', 'neighbourhood']
} as const satisfies Record<string, readonly string[]>;

export type Tag = keyof typeof TAG_TERMS;

/** Words nearly every charity uses. They still show as tags but count for little. */
const GENERIC: ReadonlySet<string> = new Set(['community', 'local']);
const GENERIC_WEIGHT = 0.2;

export function inferTags(text: string): Tag[] {
	return findTerms(text, TAG_TERMS);
}

const weight = (tag: string) => (GENERIC.has(tag) ? GENERIC_WEIGHT : 1);

const STOP_WORDS = new Set(
	(
		'a about all an and any are as at be but by both for from in into is it its not of on only or our that the their them they this to we with who which through have has will can also where when ' +
		'charity charities registered support supporting service services provide provides providing people work works working help helping'
	).split(' ')
);

/** Each word once, in the form in which it first appears: "bereaved" and "bereavement" are one word. */
function keywords(text: string): string[] {
	const words = new Map<string, string>();
	for (const word of normaliseText(text).split(' '))
		if (word.length > 2 && !STOP_WORDS.has(word) && !words.has(stem(word)))
			words.set(stem(word), word);
	return [...words.values()];
}

/** Words that charity names and objects are written in, whatever the charity does. */
const LEGAL_WORDS = new Set(
	(
		'activities activity advance advancement advancing area association benefit centre centres charitable cio club clubs community communities education exclusively facilities fit following foundation general group groups ' +
		'including interests law local members need needs object objects organisation other particular particularly participation persons promote promoting promotion ' +
		'project projects provided provision public purpose purposes related relief relieve see society such those time trust trustees ways well within'
	).split(' ')
);

/** The few words that say most about a long description, to search a register with. */
export function searchWords(description: string, most = 6): string[] {
	const counts = new Map<string, { word: string; times: number }>();
	for (const word of normaliseText(description).split(' ')) {
		if (word.length < 4 || STOP_WORDS.has(word) || LEGAL_WORDS.has(word)) continue;
		const seen = counts.get(stem(word));
		if (seen) seen.times++;
		else counts.set(stem(word), { word, times: 1 });
	}
	return [...counts.values()]
		.sort((a, b) => b.times - a.times)
		.slice(0, most)
		.map(({ word }) => word);
}

/** The searcher's words that say something about the work, or all of them if none does. */
export function tellingWords(text: string): string[] {
	const words = keywords(text);
	const telling = words.filter((word) => !LEGAL_WORDS.has(word));
	return telling.length ? telling : words;
}

/** The searcher's own words that the other charity's text repeats, in any form that the register's search also finds. */
export function sharedWords(focusText: string, peerText: string): string[] {
	const found = new Set(keywords(peerText).map(stem));
	return tellingWords(focusText).filter((word) => found.has(stem(word)));
}

/**
 * Share of what the searcher described that the other charity's text also mentions, by theme or by
 * the searcher's own words, whichever finds more. A theme's list of phrases is never complete, so
 * the words must be able to count on their own. Null without text to compare.
 */
export function purposeScore(focusText: string, peerText: string): number | null {
	if (!peerText.trim()) return null;
	const wanted = tellingWords(focusText).length;
	if (!wanted) return null;
	const byWord = sharedWords(focusText, peerText).length / wanted;
	const focusTags = inferTags(focusText);
	let byTheme = 0;
	if (focusTags.some((t) => !GENERIC.has(t))) {
		const peerTags = new Set<string>(inferTags(peerText));
		const possible = focusTags.reduce((sum, t) => sum + weight(t), 0);
		byTheme = focusTags.reduce((sum, t) => sum + (peerTags.has(t) ? weight(t) : 0), 0) / possible;
	}
	return Math.round(Math.max(byTheme, byWord) * PEER_MAX.purpose);
}

/** Ten times the income, or a tenth, loses 12 of the 30 points. */
export function sizeScore(focusIncome: number | null, peerIncome: number | null): number | null {
	if (focusIncome == null || peerIncome == null) return null;
	const gap = Math.abs(Math.log10(focusIncome + 1) - Math.log10(peerIncome + 1));
	return Math.round(Math.max(0, PEER_MAX.size - gap * 12));
}

export function locationScore(distanceMiles: number | null): number | null {
	if (distanceMiles == null) return null;
	if (distanceMiles <= 1) return 30;
	if (distanceMiles <= 3) return 24;
	if (distanceMiles <= 5) return 20;
	if (distanceMiles <= 10) return 14;
	if (distanceMiles <= 25) return 8;
	return 2;
}

export function scorePeer(input: {
	focusText: string;
	peerText: string;
	focusIncome: number | null;
	peerIncome: number | null;
	distanceMiles: number | null;
}): PeerScore {
	const purpose = purposeScore(input.focusText, input.peerText);
	const size = sizeScore(input.focusIncome, input.peerIncome);
	const location = locationScore(input.distanceMiles);
	const parts = { purpose, size, location };
	let earned = 0;
	let possible = 0;
	for (const key of Object.keys(parts) as (keyof typeof parts)[]) {
		const value = parts[key];
		if (value == null) continue;
		earned += value;
		possible += PEER_MAX[key];
	}
	if (purpose == null) return { ...parts, total: null };
	const similar = (earned - purpose + PEER_MAX.purpose) / possible;
	return { ...parts, total: Math.round((purpose / PEER_MAX.purpose) * similar * 100) };
}

type Sortable = { score: PeerScore; distanceMiles: number | null; income: number | null };
export type PeerSort = 'match' | 'distance' | 'income';

const descending = (a: number | null, b: number | null) =>
	a === b ? 0 : a == null ? 1 : b == null ? -1 : b - a;

/** A new array, best first. Unknown values go last in every order. */
export function sortPeers<T extends Sortable>(peers: readonly T[], sort: PeerSort): T[] {
	const byMatch = (a: T, b: T) => descending(a.score.total, b.score.total);
	return [...peers].sort((a, b) => {
		if (sort === 'distance') {
			const left = a.distanceMiles == null ? null : -a.distanceMiles;
			const right = b.distanceMiles == null ? null : -b.distanceMiles;
			return descending(left, right) || byMatch(a, b);
		}
		if (sort === 'income') return descending(a.income, b.income) || byMatch(a, b);
		return byMatch(a, b);
	});
}
