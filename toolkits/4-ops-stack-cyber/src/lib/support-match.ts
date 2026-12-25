/**
 * Finds the support date for the name a charity typed. The app and data/scripts/check-data.mjs both
 * use this file, and Node runs it as it is, so it must not import anything.
 */
export interface SupportDate {
	id: string;
	name: string;
	/** These must be in what the charity typed, in this order, and none of `unlessWords`. */
	words: string[];
	unlessWords: string[];
	/** ISO date the maker stops free security updates. */
	supportEnds: string;
	/** ISO date paid security updates stop, where the maker sells them. */
	paidUpdatesUntil: string | null;
	note: string | null;
	url: string;
	checked: string;
}

/** Words that can stand between a product's name and its version, as in "Office Home and Business 2021". */
const FILLER = new Set(
	(
		'home pro professional enterprise education ultimate standard plus small business student ' +
		'essentials starter datacenter server and for mac r'
	).split(' '),
);
/**
 * Words just before a name that show it is something else: "WPS Office 2019", "Stock Exchange 2019". Anything else may come first, such as a make or a room. A missed warning is
 * worse than an extra one, so a word belongs here only if it can hardly come before the software.
 */
const OTHER_MEANING: Record<string, Set<string>> = {
	windows: new Set('glazed glazing sash upvc'.split(' ')),
	office: new Set('wps libre open polaris softmaker box post'.split(' ')),
	exchange: new Set('stock corn needle syringe student youth cultural currency'.split(' ')),
};
/** "Head office 2016 lease" is a building. "Head office 2016 licences" may well be the software. */
const PLACE = new Set('head main branch regional registered'.split(' '));
const BUILDING = new Set(
	'lease rent rental rates insurance cleaning refurbishment repairs furniture'.split(' '),
);
/**
 * "Norton for Windows 10" is Norton, but "Licences for Windows 10" is Windows 10. So "for" counts as
 * something else unless every word before it is one of these.
 */
const ABOUT_THE_PRODUCT = new Set(
	(
		'licence licences license licenses licensing subscription subscriptions renewal renewals ' +
		'support maintenance extended security update updates updating upgrade upgrades patch patches ' +
		'contract contracts plan plans fee fees cost costs technical product software ' +
		'esu cal cals key keys user users seat seats device devices paid annual yearly monthly volume ' +
		'microsoft ms it and x'
	).split(' '),
);
/** A product with a one-word name is too easy to confuse, so only these may come before it. */
const MAKER = new Set(['microsoft', 'ms']);
/** Software that has "Server" and a year in its own name, and is not Windows Server. */
const OTHER_SERVER = new Set(
	'windows sql exchange sharepoint project report filemaker foundation'.split(' '),
);
const TAIL = new Set(
	'licence licences license licenses user users seat seats subscription'.split(' '),
);
/** Punctuation that starts a new thought, so "Windows Pro, 10 licences" is not Windows 10. */
const BREAK = '|';

const isNumber = (word: string) => /^\d/.test(word);

/** "Win10 Pro" becomes windows, 10, pro. "MSOffice2010" becomes office, 2010. */
function wordsIn(name: string): string[] {
	const text = name
		.toLowerCase()
		.replace(/\bwin(?:dows)?(?=[\s\d-]|xp|vista|server|$)/g, 'windows ')
		.replace(/\bms(?=office|exchange)/g, '')
		// People often leave out "Windows" before "Server 2012".
		.replace(
			/(?:\b([a-z]+)\s+)?\bserver\s+(?=(?:(?:standard|datacenter|essentials)\s+)?20\d\d)/g,
			(all, before) => (OTHER_SERVER.has(before) ? all : `${before ?? ''} windows server `),
		)
		.replace(/[&/+]/g, ' and ')
		.replace(/[,;:()[\]–—]|\s-+\s/g, ` ${BREAK} `);
	return text.match(/[a-z]+|\d+(?:\.\d+)*|\|/g) ?? [];
}

/** True for "5 licences" or "Extended support", the words before "for". */
function isAboutTheProduct(words: string[]): boolean {
	return (
		words.some((word) => ABOUT_THE_PRODUCT.has(word)) &&
		words.every((word) => isNumber(word) || ABOUT_THE_PRODUCT.has(word))
	);
}

/** True when the product starts at `start`: its words in order, with only filler between them. */
function startsAt(typed: string[], start: number, words: string[]): boolean {
	if (typed[start] !== words[0]) return false;
	const before = typed[start - 1];
	if (before && typed[start + 1] !== 'server') {
		if (OTHER_MEANING[words[0] ?? '']?.has(before)) return false;
		const isPlace = words[0] === 'office' && PLACE.has(before);
		if (isPlace && typed.some((word) => BUILDING.has(word))) return false;
	}
	if (before === 'for') {
		const phrase = typed.slice(0, start - 1);
		if (!isAboutTheProduct(phrase.slice(phrase.lastIndexOf(BREAK) + 1))) return false;
	}
	if (words.length === 1 && before && before !== BREAK && !MAKER.has(before)) return false;
	let at = start + 1;
	for (const word of words.slice(1)) {
		while (typed[at] !== word) {
			const next = typed[at];
			if (next === undefined) return false;
			// A year is clear wherever it stands. A short number after a comma may be a quantity.
			const skipBreak = next === BREAK && /^\d{4}$/.test(word);
			// "Windows 11 and 10" is both.
			const oneOfSeveral = isNumber(next) && typed[at + 1] === 'and';
			if (!FILLER.has(next) && !skipBreak && !oneOfSeveral) return false;
			at += 1;
		}
		at += 1;
	}
	// One word is weak evidence, so nothing else may follow: "Publisher licence for songs".
	return (
		words.length > 1 ||
		typed.slice(at).every((w) => w === BREAK || isNumber(w) || FILLER.has(w) || TAIL.has(w))
	);
}

/** Every product the entry names. "Windows 10 and Office 2016" is two. */
export function findSupportIn<T extends Pick<SupportDate, 'words' | 'unlessWords'>>(
	products: T[],
	name: string,
): T[] {
	const typed = wordsIn(name);
	return products
		.filter(({ words }) => typed.some((_, start) => startsAt(typed, start, words)))
		.filter(({ unlessWords }) => !unlessWords.some((word) => typed.includes(word)));
}
