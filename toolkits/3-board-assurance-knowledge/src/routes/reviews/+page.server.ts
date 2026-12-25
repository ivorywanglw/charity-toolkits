import { guidanceUpdatedOn } from '#lib/guidance/guidance.server.js';
import { TOPICS } from '#lib/rules/topics.js';

export function load() {
	return {
		/** Topic id to the day its guidance last changed. */
		guidanceDates: Object.fromEntries(TOPICS.map((topic) => [topic.id, guidanceUpdatedOn(topic)]))
	};
}
