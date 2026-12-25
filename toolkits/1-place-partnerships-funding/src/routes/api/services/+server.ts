import { json } from '@sveltejs/kit';
import { SERVICE_FEEDS } from '#lib/oruk/feeds.js';
import { loadServicePage } from '#lib/server/service-feed.js';

export async function GET({ url }: { url: URL }) {
	const feed = SERVICE_FEEDS.find((f) => f.id === url.searchParams.get('feed'));
	if (!feed) return json({ error: 'Choose one of the listed feeds.' }, { status: 400 });
	const page = Number(url.searchParams.get('page') ?? 1);
	if (!Number.isInteger(page) || page < 1 || page > 10_000)
		return json({ error: 'Choose a valid page.' }, { status: 400 });
	const search = (url.searchParams.get('search') ?? '').trim().slice(0, 100);
	try {
		return json(await loadServicePage(feed, { search, page }), {
			headers: { 'cache-control': 'public, max-age=900' }
		});
	} catch (error) {
		console.error(`Service feed ${feed.id}:`, error);
		return json({ error: `${feed.name} could not be read just now.` }, { status: 502 });
	}
}
