/**
 * Whole-word term matching for charity descriptions.
 *
 * Substring matching reads "art" in "partner", "green" in "Greenwich" and "reading" in the town of
 * Reading. Here a term matches whole words only. A trailing `*` matches a word stem ("disab*" finds
 * "disabled" and "disability"); other terms also match a plain plural.
 */

/** Lower case and without accents, with every run of punctuation or space reduced to one space. */
export function normaliseText(text: string): string {
	return text
		.toLowerCase()
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.replace(/['’]/g, '')
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim();
}

const cache = new Map<string, RegExp>();

function pattern(term: string): RegExp {
	let re = cache.get(term);
	if (!re) {
		const stem = term.endsWith('*');
		const body = normaliseText(term);
		re = new RegExp(` ${body}${stem ? '[^ ]*' : '(?:s|es)?'} `, 'u');
		cache.set(term, re);
	}
	return re;
}

/** The keys of `dictionary` with at least one term in `text`, in dictionary order. */
export function findTerms<K extends string>(
	text: string,
	dictionary: Record<K, readonly string[]>
): K[] {
	const padded = ` ${normaliseText(text)} `;
	return (Object.keys(dictionary) as K[]).filter((key) =>
		dictionary[key].some((term) => pattern(term).test(padded))
	);
}
