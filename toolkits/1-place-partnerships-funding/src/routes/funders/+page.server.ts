import { redirect } from '@sveltejs/kit';
import { fromFunders } from '#lib/workspace/legacy-links.js';

export function load({ url }: { url: URL }) {
	redirect(308, fromFunders(url.searchParams));
}
