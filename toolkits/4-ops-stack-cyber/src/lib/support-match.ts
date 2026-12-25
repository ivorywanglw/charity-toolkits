/**
 * Finds the support date for the name a charity typed. The app and data/scripts/check-data.mjs both
 * use this file, and Node runs it as it is, so it must not import anything.
 */
export interface SupportDate {
	id: string;
	name: string;
	/** Every one of these must be in what the charity typed, and none of `unlessWords`. */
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

const EDITIONS = new Set(['home', 'pro', 'professional', 'enterprise', 'education', 'ultimate']);

/** "Win10 Pro" and "Windows 10" both become windows, 10. "MSOffice2010" becomes office, 2010. */
function wordsIn(name: string): string[] {
	const text = name
		.toLowerCase()
		.replace(/\bwin(?:dows)?(?=[\s\d-]|xp|vista|server|$)/g, 'windows ')
		.replace(/\bms(?=office|exchange)/g, '');
	return (text.match(/[a-z]+|\d+(?:\.\d+)*/g) ?? []).filter((word) => !EDITIONS.has(word));
}

/** A year can be anywhere, but a short number must follow its name: "Windows 11, 10 licences". */
function hasWord(typed: string[], word: string, before: string | undefined): boolean {
	if (!/^\d{1,3}(\.\d+)?$/.test(word)) return typed.includes(word);
	return typed.some((found, index) => found === word && typed[index - 1] === before);
}

/** If several products match, the one with the most words wins. */
export function findSupportIn<T extends Pick<SupportDate, 'words' | 'unlessWords'>>(
	products: T[],
	name: string,
): T | undefined {
	const typed = wordsIn(name);
	return products
		.filter(({ words }) => words.every((word, index) => hasWord(typed, word, words[index - 1])))
		.filter(({ unlessWords }) => !unlessWords.some((word) => typed.includes(word)))
		.sort((a, b) => b.words.length - a.words.length)[0];
}
