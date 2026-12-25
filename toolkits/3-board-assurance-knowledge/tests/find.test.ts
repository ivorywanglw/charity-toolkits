import { expect, it } from 'vitest';
import { findTopics } from '../src/lib/rules/find.js';

it.each([
	['can we pay a trustee to fix the roof', 'trustee-payments'],
	['gdpr', 'data-and-cyber'],
	['data breach', 'data-and-cyber'],
	['accounts deadline', 'reporting'],
	['independent examination', 'reporting'],
	['safegaurding', 'safeguarding'],
	['fraud', 'serious-incidents'],
	['theft', 'serious-incidents'],
	['quorum', 'decisions'],
	['dbs', 'safeguarding'],
	['audit', 'reporting']
])('finds a topic for “%s”', (query, id) => {
	expect(
		findTopics(query)
			.slice(0, 2)
			.map((topic) => topic.id)
	).toContain(id);
});

it('finds no topic for a subject that none of them covers', () => {
	expect(findTopics('xylophone')).toEqual([]);
});
