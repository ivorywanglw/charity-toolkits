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
/** Words that can stand before a product's name. "WPS Office" and "Norton for Windows" are neither. */
const LEAD = new Set(
	'microsoft ms our old x with on running laptop laptops pc pcs computer computers desktop desktops'.split(
		' ',
	),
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
		.replace(/^((?:microsoft|ms) )?server (?=(?:[a-z]+ )*20\d\d)/, 'windows server ')
		.replace(/[&/+]/g, ' and ')
		.replace(/[,;:()[\]–—]|\s-+\s/g, ` ${BREAK} `);
	return text.match(/[a-z]+|\d+(?:\.\d+)*|\|/g) ?? [];
}

/** True when the product starts at `start`: its words in order, with only filler between them. */
function startsAt(typed: string[], start: number, words: string[]): boolean {
	const before = typed[start - 1];
	const canStart = before === undefined || before === BREAK || LEAD.has(before) || isNumber(before);
	if (!canStart || typed[start] !== words[0]) return false;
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
		typed
			.slice(at)
			.every((w) => w === BREAK || isNumber(w) || FILLER.has(w) || LEAD.has(w) || TAIL.has(w))
	);
}

/** If several products match, the one with the most words wins. */
export function findSupportIn<T extends Pick<SupportDate, 'words' | 'unlessWords'>>(
	products: T[],
	name: string,
): T | undefined {
	const typed = wordsIn(name);
	return products
		.filter(({ words }) => typed.some((_, start) => startsAt(typed, start, words)))
		.filter(({ unlessWords }) => !unlessWords.some((word) => typed.includes(word)))
		.sort((a, b) => b.words.length - a.words.length)[0];
}
