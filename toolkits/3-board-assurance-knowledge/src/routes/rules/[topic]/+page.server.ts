import { error } from '@sveltejs/kit';
import { findSection, guidanceUpdatedOn, sourceOf } from '#lib/guidance/guidance.server.js';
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
		sourceTitle: source.title
	};
}

export function load({ params }) {
	const topic = topicById.get(params.topic);
	if (!topic) error(404, 'There is no such topic.');
	return {
		topicId: topic.id,
		citations: Object.fromEntries(topic.rules.map(({ section }) => [section, citation(section)])),
		guidanceUpdatedOn: guidanceUpdatedOn(topic)
	};
}
