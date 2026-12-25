import { error } from '@sveltejs/kit';
import { findSection, sourceOf } from '#lib/guidance/guidance.server.js';
import { TOPICS, topicById } from '#lib/rules/topics.js';

export function entries() {
	return TOPICS.map((topic) => ({ topic: topic.id }));
}

function citation(id: string) {
	const section = findSection(id);
	if (!section) throw new Error(`No section ${id}`);
	const source = sourceOf(section);
	const [sourceKey, anchor] = id.split('#') as [string, string];
	return {
		source: sourceKey,
		anchor,
		heading: section.heading,
		sourceTitle: source.title,
		updatedOn: source.public_updated_at.slice(0, 10)
	};
}

export type Citation = ReturnType<typeof citation>;

export function load({ params }) {
	const topic = topicById.get(params.topic);
	if (!topic) error(404, 'There is no such topic.');
	const ids = [
		...topic.rules.map((rule) => rule.section),
		...(topic.reviewBasis ? [topic.reviewBasis.section] : [])
	];
	return {
		topicId: topic.id,
		citations: Object.fromEntries(ids.map((id) => [id, citation(id)]))
	};
}
