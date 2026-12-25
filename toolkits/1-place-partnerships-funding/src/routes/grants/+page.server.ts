import { redirect } from '@sveltejs/kit';
import { fromGrants } from '#lib/workspace/legacy-links.js';

export function load({ url }: { url: URL }) {
	redirect(308, fromGrants(url.searchParams));
}
