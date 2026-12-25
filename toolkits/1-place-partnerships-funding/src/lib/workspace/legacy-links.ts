/** Where links to the old screens lead now. Pure, so every old address can be tested. */

const POSTCODE = /\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b/i;

/** `/funders` took its own copy of the search. Funding now reads the shared one. */
export function fromFunders(old: URLSearchParams): string {
	const returnTo = old.get('returnTo') ?? '';
	const next = new URLSearchParams(returnTo.startsWith('/?') ? returnTo.slice(2) : '');
	const purpose = old.get('purpose')?.trim();
	if (purpose) next.set('q', purpose.slice(0, 200));
	const id = /^(?:GB-CHC-|ew\/)(\d{1,8})$/i.exec(old.get('charityId') ?? '')?.[1];
	if (id && !next.has('number')) next.set('number', id);
	const postcode = POSTCODE.exec(old.get('area') ?? '');
	if (postcode && !next.has('postcode'))
		next.set('postcode', `${postcode[1]} ${postcode[2]}`.toUpperCase());
	return withQuery('/', next);
}

export function fromGrants(old: URLSearchParams): string {
	const next = new URLSearchParams();
	if (old.get('tab') !== 'awards') return '/';
	next.set('tab', 'awards');
	for (const [from, to] of [
		['q', 'award'],
		['year', 'year'],
		['page', 'page']
	] as const) {
		const value = old.get(from);
		if (value) next.set(to, value);
	}
	return withQuery('/', next);
}

/** `/?place=1&pmode=needs` switched Place on. The map now has a view of its own. */
export function fromPlace(old: URLSearchParams): string | null {
	if (!old.has('place') && !old.has('pmode')) return null;
	const next = new URLSearchParams(old);
	next.delete('place');
	next.delete('pmode');
	if (['1', 'true'].includes(old.get('place') ?? '') && !next.has('layers'))
		next.set('layers', `${old.get('pmode') || 'around'},peers`);
	return withQuery('/area', next);
}

function withQuery(path: string, query: URLSearchParams): string {
	const text = query.toString();
	return text ? `${path}?${text}` : path;
}
