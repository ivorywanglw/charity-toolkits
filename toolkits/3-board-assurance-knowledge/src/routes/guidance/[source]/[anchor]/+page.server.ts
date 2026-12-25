import { error } from '@sveltejs/kit';
import { findSection, guidance, sourceOf } from '#lib/guidance/guidance.server.js';
import { TOPICS } from '#lib/rules/topics.js';

export function entries() {
	return guidance.sections.map((section) => {
		const [source, anchor] = section.id.split('#') as [string, string];
		return { source, anchor };
	});
}

export function load({ params }) {
	const id = `${params.source}#${params.anchor}`;
	const section = findSection(id);
	if (!section) error(404, 'There is no such section in the guidance we hold.');
	return {
		section,
		source: sourceOf(section),
		fetchedAt: guidance.fetched_at,
		topics: TOPICS.filter((topic) => topic.rules.some((rule) => rule.section === id)).map(
			({ id, title }) => ({ id, title })
		)
	};
}
