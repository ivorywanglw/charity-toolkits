import { createIndex, rank } from '../guidance/search.js';
import { TOPICS } from './topics.js';
import type { Topic } from './types.js';

const index = createIndex(
	TOPICS.map((topic) => ({
		topic,
		title: topic.title,
		text: [
			...topic.situations,
			...topic.alsoCalled,
			...topic.boardDecides,
			...topic.usualDocuments,
			...topic.rules.map((rule) => rule.plain)
		].join(' ')
	}))
);

/** Topics that match a question, best first. */
export function findTopics(query: string): Topic[] {
	return rank(index, query, 0.5).map(({ topic }) => topic);
}
