export interface SearchEntry {
	id: string;
	title: string;
	source: string;
	text: string;
}

export interface SearchHit {
	id: string;
	title: string;
	source: string;
	snippet: string;
}

const STOP_WORDS = new Set(
	'a an and are as at be by can do does for from how i if in is it my of on or our should the their to we what when who will with you your charity trustee trustees'.split(
		' '
	)
);

export function searchTerms(query: string): string[] {
	const words = query.toLowerCase().match(/[a-z0-9]+/g) ?? [];
	return [...new Set(words.filter((word) => word.length > 1 && !STOP_WORDS.has(word)))];
}

function count(haystack: string, term: string): number {
	return haystack.match(new RegExp(`\\b${term}`, 'g'))?.length ?? 0;
}

/** Whether the text holds every term, as the start of a word. */
export function matchesAll(text: string, terms: string[]): boolean {
	const lower = text.toLowerCase();
	return terms.every((term) => count(lower, term) > 0);
}

/** Sections that hold every search term, with those that name it in the title first. */
export function searchGuidance(entries: SearchEntry[], query: string, limit = 12): SearchHit[] {
	const terms = searchTerms(query);
	if (terms.length === 0) return [];
	return entries
		.filter((entry) => matchesAll(`${entry.title} ${entry.text}`, terms))
		.map((entry) => {
			const title = entry.title.toLowerCase();
			const text = entry.text.toLowerCase();
			const score = terms.reduce(
				(sum, term) => sum + 5 * count(title, term) + Math.min(count(text, term), 10),
				0
			);
			return { entry, score };
		})
		.sort((a, b) => b.score - a.score)
		.slice(0, limit)
		.map(({ entry }) => ({
			id: entry.id,
			title: entry.title,
			source: entry.source,
			snippet: snippet(entry.text, terms)
		}));
}

function snippet(text: string, terms: string[], width = 180): string {
	const flat = text.replaceAll('**', '').replace(/\n(- )?/g, ' ');
	const first = flat.search(new RegExp(`\\b(${terms.join('|')})`, 'i'));
	const wanted = Math.max(0, first - 60);
	const start = wanted === 0 ? 0 : flat.indexOf(' ', wanted) + 1;
	const piece = flat.slice(start, start + width);
	const end = start + width < flat.length ? piece.lastIndexOf(' ') : piece.length;
	return `${start > 0 ? '…' : ''}${piece.slice(0, end)}${start + width < flat.length ? '…' : ''}`;
}
