import { redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { TAVILY_API_KEY } from '$app/env/private';
import catalogue from '#lib/data/opportunities.json';
import { validateOpportunities } from '#lib/funding/opportunities.js';
import { libraryQuery, searchLibrary } from '#lib/server/grant-library.js';
import { fromPlace } from '#lib/workspace/legacy-links.js';

const programmes = validateOpportunities(catalogue);

/** Most copies hold no award-by-award records, and then the screen offers no search of them. */
async function holdsAwards(): Promise<boolean> {
	try {
		const db = env.DB as D1Database | undefined;
		return Boolean(
			await db?.prepare("SELECT 1 FROM grant_library_meta WHERE key = 'active'").first()
		);
	} catch {
		return false;
	}
}

async function awardSearch(params: URLSearchParams) {
	const query = new URLSearchParams({
		q: params.get('award') ?? '',
		year: params.get('year') ?? '',
		page: params.get('page') || '1'
	});
	try {
		libraryQuery(query);
	} catch (error) {
		return { library: null, error: (error as Error).message };
	}
	const db = env.DB as D1Database | undefined;
	if (!db) return { library: null, error: null };
	try {
		return { library: await searchLibrary(db, query), error: null };
	} catch (error) {
		console.error('Award search failed', error);
		return { library: null, error: 'The award records could not be searched just now.' };
	}
}

export async function load({ url }: { url: URL }) {
	const moved = fromPlace(url.searchParams);
	if (moved) redirect(308, moved);
	return {
		programmes,
		webSearchAvailable: Boolean(TAVILY_API_KEY),
		now: new Date().toISOString(),
		awardsHeld: await holdsAwards(),
		awards: url.searchParams.get('tab') === 'awards' ? await awardSearch(url.searchParams) : null
	};
}
