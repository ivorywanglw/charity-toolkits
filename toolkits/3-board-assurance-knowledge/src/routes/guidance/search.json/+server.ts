import { json } from '@sveltejs/kit';
import { guidance, sourceOf } from '#lib/guidance/guidance.server.js';
import type { SearchEntry } from '#lib/guidance/search.js';

export const prerender = true;

export function GET() {
	const entries: SearchEntry[] = guidance.sections.map((section) => ({
		id: section.id,
		title: section.title,
		source: sourceOf(section).title,
		text: section.text
	}));
	return json(entries);
}
