export interface SearchEntry {
	id: string;
	title: string;
	source: string;
	text: string;
	/** Questions this entry answers, in trustees' words. Searched like a title. */
	questions?: string[];
}

export interface SearchHit {
	id: string;
	title: string;
	source: string;
	snippet: string;
}

const STOP_WORDS = new Set(
	`a about am an and any are as at be been but by can charities charity could did do does for from get
	got had has have how i if in into is it its just may me must my need no not of on one or our out
	should so some someone somebody something that the their them then there they this to trustee trustees
	up us want was we were what when where which who will with would you your`.split(/\s+/)
);

/** Everyday words, and the words the guidance uses for the same thing. */
const ALSO: Record<string, string> = {
	aims: 'purposes',
	articles: 'governing document',
	bankrupt: 'disqualified',
	bills: 'payments',
	borrow: 'loan',
	building: 'property land',
	child: 'children',
	constitution: 'governing document',
	deadline: 'file months',
	decide: 'decision',
	hacked: 'cyber attack',
	hire: 'employ',
	husband: 'connected person',
	gdpr: 'data protection',
	invoices: 'accounting records',
	job: 'employ',
	kids: 'children',
	lawyer: 'advice',
	lend: 'loan',
	lent: 'loan',
	liable: 'liability',
	lobbying: 'political activity',
	mileage: 'travel expenses',
	mp: 'politicians',
	objects: 'purposes',
	paid: 'payment',
	petrol: 'travel expenses',
	phishing: 'cyber crime',
	premises: 'property land',
	protest: 'political activity',
	ransomware: 'cyber attack',
	receipts: 'accounting records',
	relative: 'connected person',
	rent: 'lease',
	salary: 'employ',
	scam: 'cyber crime fraud',
	solicitor: 'advice',
	spouse: 'connected person',
	stole: 'theft',
	stolen: 'theft',
	sued: 'liability',
	wages: 'employ',
	wife: 'connected person'
};

/** Cuts common endings, so that "paying" finds "payment" and "policies" finds "policy". */
function stem(word: string): string {
	for (let pass = 0; pass < 2; pass++) {
		const shorter = word.replace(
			/(ations?|ments?|ings?|ions?|ees?|ers?|ies|ied|ed|es|ly|al|s|y|e)$/,
			''
		);
		if (shorter.length < 3) break;
		word = shorter;
	}
	return word;
}

function words(text: string): string[] {
	const found =
		text
			.toLowerCase()
			.replace(/[’']s\b/g, '')
			.match(/[a-z0-9]+/g) ?? [];
	return found.filter((word) => word.length > 1 && !STOP_WORDS.has(word));
}

export function searchTerms(query: string): string[] {
	const typed = words(query);
	return [...new Set([...typed, ...typed.flatMap((word) => words(ALSO[word] ?? ''))].map(stem))];
}

export interface SearchIndex<Entry> {
	entries: { entry: Entry; counts: Map<string, number>; length: number }[];
	averageLength: number;
	/** How many entries hold each term. */
	spread: Map<string, number>;
}

const TITLE_WEIGHT = 3;

export function createIndex<Entry extends Pick<SearchEntry, 'title' | 'text' | 'questions'>>(
	all: Entry[]
): SearchIndex<Entry> {
	const spread = new Map<string, number>();
	const entries = all.map((entry) => {
		const counts = new Map<string, number>();
		const add = (text: string, weight: number) => {
			for (const word of words(text)) {
				const term = stem(word);
				counts.set(term, (counts.get(term) ?? 0) + weight);
			}
		};
		add([entry.title, ...(entry.questions ?? [])].join(' '), TITLE_WEIGHT);
		add(entry.text, 1);
		for (const term of counts.keys()) spread.set(term, (spread.get(term) ?? 0) + 1);
		return { entry, counts, length: [...counts.values()].reduce((sum, n) => sum + n, 0) };
	});
	const total = entries.reduce((sum, { length }) => sum + length, 0);
	return { entries, spread, averageLength: total / Math.max(1, entries.length) };
}

/** The indexed terms that a term stands for: itself, a half-typed word or a slip of the keys. */
function knownTerms<Entry>({ spread }: SearchIndex<Entry>, term: string): string[] {
	if (spread.has(term)) return [term];
	const known = [...spread.keys()];
	const begun = known.filter(
		(other) =>
			(term.length > 2 && other.startsWith(term)) || (other.length > 4 && term.startsWith(other))
	);
	return begun.length > 0 ? begun : known.filter((other) => oneSlipApart(term, other));
}

/** One letter added, missing, wrong or swapped with its neighbour, in a word of five or more. */
function oneSlipApart(a: string, b: string): boolean {
	if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
	let start = 0;
	while (start < a.length && a[start] === b[start]) start++;
	let end = 0;
	while (end < Math.min(a.length, b.length) - start && a.at(-1 - end) === b.at(-1 - end)) end++;
	const [x, y] = [a.slice(start, a.length - end), b.slice(start, b.length - end)];
	return (x.length <= 1 && y.length <= 1) || (x.length === 2 && x === y[1] + y[0]!);
}

/**
 * Entries that share a word with the query, best match first (BM25). Rare words count for more,
 * so a question typed in full still works. Entries far below the best match are left out.
 */
export function rank<Entry>(index: SearchIndex<Entry>, query: string, cutOff = 0.35): Entry[] {
	const terms = searchTerms(query).flatMap((term) => knownTerms(index, term));
	const size = index.entries.length;
	const scored = index.entries
		.map(({ entry, counts, length }) => {
			let score = 0;
			for (const term of terms) {
				const count = counts.get(term) ?? 0;
				if (count === 0) continue;
				const holders = index.spread.get(term)!;
				const rarity = Math.log(1 + (size - holders + 0.5) / (holders + 0.5));
				score +=
					(rarity * count * 2.2) / (count + 1.2 * (0.4 + (0.6 * length) / index.averageLength));
			}
			return { entry, score };
		})
		.filter(({ score }) => score > 0)
		.sort((a, b) => b.score - a.score);
	const best = scored[0]?.score ?? 0;
	return scored.filter(({ score }) => score >= best * cutOff).map(({ entry }) => entry);
}

/** Words in the query that no entry holds, as typed. Tells the reader what the answers leave out. */
export function unknownWords<Entry>(index: SearchIndex<Entry>, query: string): string[] {
	return [...new Set(words(query))].filter(
		(word) => !ALSO[word] && knownTerms(index, stem(word)).length === 0
	);
}

export function searchGuidance(
	index: SearchIndex<SearchEntry>,
	query: string,
	limit = 8
): SearchHit[] {
	const terms = searchTerms(query);
	return rank(index, query)
		.slice(0, limit)
		.map(({ id, title, source, text }) => ({ id, title, source, snippet: snippet(text, terms) }));
}

/** The line that holds most of the terms, cut to fit. */
function snippet(text: string, terms: string[], width = 180): string {
	const lines = text.split('\n').map((line) => line.replace(/^- /, '').replaceAll('**', ''));
	const holds = (line: string) => {
		const found = new Set(words(line).map(stem));
		return terms.filter((term) => found.has(term)).length;
	};
	const best = lines.reduce((a, b) => (holds(b) > holds(a) ? b : a));
	if (best.length <= width) return best;
	const cut = best.slice(0, width);
	return `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}
