import { json } from '@sveltejs/kit';
import { guidance, sourceOf } from '#lib/guidance/guidance.server.js';
import questions from '../../../../data/questions.json';
import type { SearchEntry } from '#lib/guidance/search.js';

export const prerender = true;

const asked = new Map<string, string[]>();
for (const { question, answers } of questions) {
	for (const { section } of answers) asked.set(section, [...(asked.get(section) ?? []), question]);
}

export function GET() {
	const entries: SearchEntry[] = guidance.sections.map((section) => ({
		id: section.id,
		title: section.title,
		source: sourceOf(section).title,
		text: section.text,
		questions: asked.get(section.id)
	}));
	return json(entries);
}
