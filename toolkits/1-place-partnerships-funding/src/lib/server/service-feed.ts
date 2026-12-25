/** Fetches one page of an allow-listed Open Referral UK feed. */
import type { ServiceFeed } from '../oruk/feeds.ts';
import { readServicePage, type ServicePage } from '../oruk/services.ts';

const PER_PAGE = 20;
const TIMEOUT_MS = 10_000;
const MAX_BYTES = 5_000_000;

async function getJson(url: URL, fetchFn: typeof fetch): Promise<unknown> {
	const response = await fetchFn(url, {
		// Shropshire refuses a request that names no client.
		headers: { accept: 'application/json', 'user-agent': 'open-data-client/0.1' },
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	if (!response.ok) throw new Error(`The feed answered with status ${response.status}.`);
	const body = await response.text();
	if (body.length > MAX_BYTES) throw new Error('The feed sent too much data for one page.');
	return JSON.parse(body);
}

/**
 * The v3 list endpoint may leave out locations, phones and costs. Where it does, each service on
 * the page is read again on its own; one that fails keeps its short form.
 */
async function withDetail(entry: unknown, base: string, fetchFn: typeof fetch): Promise<unknown> {
	if (!entry || typeof entry !== 'object') return entry;
	const { id } = entry as { id?: unknown };
	if (typeof id !== 'string' || 'service_at_locations' in entry) return entry;
	try {
		const detail = await getJson(new URL(`${base}/services/${encodeURIComponent(id)}`), fetchFn);
		return detail && typeof detail === 'object' ? { ...entry, ...detail } : entry;
	} catch {
		return entry;
	}
}

export async function loadServicePage(
	feed: ServiceFeed,
	query: { search: string; page: number },
	fetchFn: typeof fetch = fetch
): Promise<ServicePage> {
	const url = new URL(`${feed.baseUrl}/services`);
	url.searchParams.set('page', String(query.page));
	url.searchParams.set('per_page', String(PER_PAGE));
	if (query.search && feed.searchParam) url.searchParams.set(feed.searchParam, query.search);
	const list = await getJson(url, fetchFn);
	if (!list || typeof list !== 'object' || !('contents' in list) || !Array.isArray(list.contents))
		return readServicePage(list);
	const contents = await Promise.all(
		list.contents.slice(0, PER_PAGE).map((entry) => withDetail(entry, feed.baseUrl, fetchFn))
	);
	return readServicePage({ ...list, contents });
}
