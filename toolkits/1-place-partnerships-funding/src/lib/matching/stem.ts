/**
 * The Porter stemmer (https://tartarus.org/martin/PorterStemmer/), so that "bereaved" and
 * "bereavement" count as one word. The register's search index stems with SQLite's own version.
 * Both must agree, or the search would find a charity that the match score then calls unrelated.
 */
const CONSONANTS = '[^aeiou][^aeiouy]*';
const VOWELS = '[aeiouy][aeiou]*';
/** A word can start with a vowel, but a "y" there is a consonant. */
const START = `^(?:${CONSONANTS}|(?!y))`;
const HAS_VOWEL = new RegExp(`${START}[aeiouy]`);
/** A vowel run then a consonant run is one "measure". */
const ONE_OR_MORE = new RegExp(`${START}${VOWELS}${CONSONANTS}`);
const EXACTLY_ONE = new RegExp(`${START}${VOWELS}${CONSONANTS}(?:${VOWELS})?$`);
const TWO_OR_MORE = new RegExp(`${START}${VOWELS}${CONSONANTS}${VOWELS}${CONSONANTS}`);
/** Like "hop": consonant, vowel, consonant, where the last is not w, x or y. */
const SHORT = new RegExp(`^${CONSONANTS}[aeiouy][^aeiouwxy]$`);

const STEP_2: Record<string, string> = {
	ational: 'ate',
	tional: 'tion',
	enci: 'ence',
	anci: 'ance',
	izer: 'ize',
	logi: 'log',
	bli: 'ble',
	alli: 'al',
	entli: 'ent',
	eli: 'e',
	ousli: 'ous',
	ization: 'ize',
	ation: 'ate',
	ator: 'ate',
	alism: 'al',
	iveness: 'ive',
	fulness: 'ful',
	ousness: 'ous',
	aliti: 'al',
	iviti: 'ive',
	biliti: 'ble'
};
const STEP_3: Record<string, string> = {
	icate: 'ic',
	ative: '',
	alize: 'al',
	iciti: 'ic',
	ical: 'ic',
	ful: '',
	ness: ''
};
const endings = (list: string[]) => new RegExp(`^(.+?)(${list.join('|')})$`);
const ENDS_2 = endings(Object.keys(STEP_2));
const ENDS_3 = endings(Object.keys(STEP_3));
const ENDS_4 =
	/^(.+?)(al|ance|ence|er|ic|able|ible|ant|ement|ment|ent|ou|ism|ate|iti|ous|ive|ize|(?<=[st])ion)$/;

function swap(word: string, ends: RegExp, to: Record<string, string>): string {
	const [, stem, ending] = ends.exec(word) ?? [];
	return stem && ONE_OR_MORE.test(stem) ? stem + to[ending] : word;
}

/** `word` is lower case, without accents, as `normaliseText` gives it. */
export function stem(word: string): string {
	if (word.length < 3) return word;
	let w = word.replace(/(ss|i)es$/, '$1').replace(/([^s])s$/, '$1');

	const past = /^(.+)(ed|ing)$/.exec(w);
	if (w.endsWith('eed')) {
		if (ONE_OR_MORE.test(w.slice(0, -3))) w = w.slice(0, -1);
	} else if (past && HAS_VOWEL.test(past[1])) {
		w = past[1];
		if (/(?:at|bl|iz)$/.test(w) || SHORT.test(w)) w += 'e';
		else if (/([^aeioulsz])\1$/.test(w)) w = w.slice(0, -1);
	}
	if (w.endsWith('y') && HAS_VOWEL.test(w.slice(0, -1))) w = `${w.slice(0, -1)}i`;

	w = swap(swap(w, ENDS_2, STEP_2), ENDS_3, STEP_3);
	const [, rest] = ENDS_4.exec(w) ?? [];
	if (rest && TWO_OR_MORE.test(rest)) w = rest;

	if (w.endsWith('e')) {
		const before = w.slice(0, -1);
		if (TWO_OR_MORE.test(before) || (EXACTLY_ONE.test(before) && !SHORT.test(before))) w = before;
	}
	return w.endsWith('ll') && TWO_OR_MORE.test(w) ? w.slice(0, -1) : w;
}
