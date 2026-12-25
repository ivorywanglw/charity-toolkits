import { json } from '@sveltejs/kit';
import { boardOverlaps } from '#lib/server/charity.js';
import { MAX_SHORTLIST } from '#lib/workspace/shortlist.js';

const ID = /^(ew|sc|ni)\/([A-Z0-9]{1,12})$/i;

export async function GET({ url }: { url: URL }) {
	const ids = [...new Set(url.searchParams.getAll('id'))];
	const parsed = ids.map((id) => ID.exec(id));
	// One more than the shortlist, for the charity doing the search.
	if (ids.length < 2 || ids.length > MAX_SHORTLIST + 1 || parsed.some((m) => !m))
		return json({ error: 'Provide between 2 charities and a full shortlist.' }, { status: 400 });
	const result = await boardOverlaps(
		parsed.map((m) => ({ country: m![1].toLowerCase() as 'ew' | 'sc' | 'ni', number: m![2] }))
	);
	// A register that did not answer may answer the next time someone asks.
	const keep = result.unread.length ? 'no-store' : 'public, max-age=3600';
	return json(result, { headers: { 'cache-control': keep } });
}
